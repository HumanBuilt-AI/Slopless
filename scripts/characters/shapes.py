"""Signed distance fields, meshes and stitching used to sculpt the characters."""
import numpy as np
from skimage.measure import marching_cubes

rng = np.random.default_rng(7)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def hexed(s):
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def ramp(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def ellipsoid(p, c, r):
    q = p - np.array(c)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / np.square(r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cone(p, a, b, ra, rb):
    """Capsule whose radius changes from a to b."""
    a, b = np.array(a, float), np.array(b, float)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)


def join(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def lumps(p, scale=1.0):
    x, y, z = np.moveaxis(p * scale, -1, 0)
    return (np.sin(1.9 * x + 1.3 * z) * np.sin(2.3 * y - 0.7 * x + 1) + np.sin(3.1 * z + 1.7 * y) * np.sin(2.7 * x + 2)) / 2


def gradient(field, p, e=0.02):
    return unit(np.stack([field(p + d) - field(p - d) for d in np.eye(3) * e], -1))


def settle(field, p, lift=0.0):
    """Move points onto a field's surface, then out along the normal."""
    p = np.array(p, float)
    for _ in range(12):
        p -= gradient(field, p) * field(p)[..., None] * 0.8
    n = gradient(field, p)
    return p + n * lift, n


def cast(field, origin, direction):
    p = np.array(origin, float)
    d = unit(direction)
    for _ in range(120):
        p += d * field(p)[..., None] * 0.7
    return p


class Mesh:
    def __init__(self, v, f, c, n=None, uv=None):
        self.v, self.f = np.asarray(v, float), np.asarray(f, int)
        self.c = np.broadcast_to(np.asarray(c, float), self.v.shape).copy()
        if n is None:
            n = np.zeros_like(self.v)
            t = self.v[self.f]
            face = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            for i in range(3):
                np.add.at(n, self.f[:, i], face)
            n = unit(n)
        self.n, self.uv = n, uv
        self.w = None  # how much each joint moves each point, when the character bends


def merge(meshes):
    offset, faces = 0, []
    for m in meshes:
        faces.append(m.f + offset)
        offset += len(m.v)
    uv = np.concatenate([m.uv for m in meshes]) if all(m.uv is not None for m in meshes) else None
    out = Mesh(np.concatenate([m.v for m in meshes]), np.concatenate(faces),
               np.concatenate([m.c for m in meshes]), np.concatenate([m.n for m in meshes]), uv)
    if all(m.w is not None for m in meshes):
        out.w = np.concatenate([m.w for m in meshes])
    return out


def sculpt(field, lo, hi, step, color):
    axes = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    v, f, _, _ = marching_cubes(field(grid), 0, spacing=(step,) * 3)
    v = v + np.array(lo)
    n = gradient(field, v)
    t = v[f]
    facing = np.einsum('ij,ij->i', np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), n[f].mean(1))
    # Slivers can point either way, so turn the whole surface or none of it.
    if facing.sum() < 0:
        f = f[:, ::-1]
    return Mesh(v, f, color(v, n) if callable(color) else color, n)


def box_uv(m, tile=3.2):
    """Project each face along its main axis. The felt grain hides the joins."""
    normal = np.abs(m.n[m.f].mean(1))
    axis = normal.argmax(1)
    key = (m.f + axis[:, None] * len(m.v)).reshape(-1)
    used, f = np.unique(key, return_inverse=True)
    index, side = used % len(m.v), used // len(m.v)
    v = m.v[index]
    uv = np.where((side == 0)[:, None], v[:, [1, 2]], np.where((side == 1)[:, None], v[:, [0, 2]], v[:, [0, 1]]))
    out = Mesh(v, f.reshape(-1, 3), m.c[index], m.n[index], uv / tile + side[:, None] * 0.37)
    out.w = None if m.w is None else m.w[index]
    return out


def ball(c, r, color, nu=20, nv=12, frame=np.eye(3), shape=None):
    u, w = np.meshgrid(np.linspace(0, 2 * np.pi, nu, endpoint=False), np.linspace(0, np.pi, nv), indexing='ij')
    p = np.stack([np.cos(u) * np.sin(w), np.sin(u) * np.sin(w), np.cos(w)], -1).reshape(-1, 3)
    if shape:
        p = shape(p)
    i, j = [a.reshape(-1) for a in np.meshgrid(np.arange(nu), np.arange(nv - 1), indexing='ij')]
    a, b = i * nv + j, (i + 1) % nu * nv + j
    f = np.concatenate([np.stack([a, a + 1, b + 1], -1), np.stack([a, b + 1, b], -1)])
    if np.linalg.det(frame) < 0:
        f = f[:, ::-1]
    return Mesh(p * np.array(r) @ np.array(frame) + np.array(c), f, color)


def smooth(points, count=40):
    """Catmull-Rom curve through the points."""
    p = np.array(points, float)
    p = np.r_[[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]
    t = np.linspace(0, len(p) - 3 - 1e-6, count)
    i = t.astype(int)
    u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)


def tube(path, radius, color, sides=8, closed=False):
    path = np.asarray(path, float)
    radius = np.broadcast_to(radius, len(path))
    t = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0))
    up = np.array([0, 0, 1.0]) if abs(t[0][2]) < 0.9 else np.array([0, 1.0, 0])
    side, sideways = np.empty_like(path), unit(np.cross(t[0], up))
    for i in range(len(path)):
        sideways = unit(sideways - t[i] * (sideways @ t[i]))
        side[i] = sideways
    other = np.cross(t, side)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = side[:, None] * np.cos(a)[None, :, None] + other[:, None] * np.sin(a)[None, :, None]
    v = (path[:, None] + ring * radius[:, None, None]).reshape(-1, 3)
    n = ring.reshape(-1, 3)
    count = len(path)
    f = []
    for i in range(count if closed else count - 1):
        for j in range(sides):
            a0, b0 = i * sides + j, i * sides + (j + 1) % sides
            a1, b1 = ((i + 1) % count) * sides + j, ((i + 1) % count) * sides + (j + 1) % sides
            f += [[a0, b0, b1], [a0, b1, a1]]
    if not closed:
        v = np.r_[v, path[:1], path[-1:]]
        n = np.r_[n, -t[:1], t[-1:]]
        for j in range(sides):
            k = (j + 1) % sides
            f += [[count * sides, k, j], [count * sides + 1, (count - 1) * sides + j, (count - 1) * sides + k]]
    return Mesh(v, f, color, n)


def resample(path, step):
    path = np.asarray(path, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    at = np.linspace(0, s[-1], max(2, round(s[-1] / step) + 1))
    return np.stack([np.interp(at, s, path[:, i]) for i in range(3)], -1)


def dash(a, b, n, color, r):
    """One satin stitch: a plump thread that dips into the felt at both ends."""
    t = np.linspace(0, 1, 4)
    bulge = np.sin(np.pi * t) ** 0.6
    path = a + (b - a) * t[:, None] + n * (bulge * r * 0.9 - r * 0.35)[:, None]
    return tube(path, r * (0.45 + 0.55 * bulge), color, 5)


def rope(path, normals, color, r=0.046):
    """Stem stitch: short overlapping threads laid at a slant along a path."""
    pts = resample(path, r * 3.9)
    s = np.linspace(0, 1, len(path))
    n = unit(np.stack([np.interp(np.linspace(0, 1, len(pts)), s, normals[:, i]) for i in range(3)], -1))
    out = []
    for i in range(len(pts) - 1):
        t = unit(pts[i + 1] - pts[i])
        across = np.cross(n[i], t) * r * 0.55
        shade = 1 + 0.16 * (i % 2 - 0.5)
        out.append(dash(pts[i] - t * 0.05 - across, pts[i + 1] + t * 0.05 + across, n[i], np.clip(np.array(color) * shade, 0, 1), r))
    return out


def curl(size, turns=1.15, tail=1.1, flip=1):
    """A hooked spiral in 2D, starting from its loose end."""
    a = np.linspace(0, turns * 2 * np.pi, 34)
    r = size * (1 - 0.72 * a / a[-1])
    spiral = np.stack([np.cos(a) * r, -np.sin(a) * r], -1)
    t = np.linspace(1, 0, 9)[:-1, None]
    lead = spiral[0] + np.concatenate([-t * t * size * 0.7, t * size * tail], 1)
    return np.concatenate([lead, spiral]) * [flip, 1]


class Pad:
    """A felt feather. Local x runs across, y from the root to the tip."""

    def __init__(self, root, normal, down, width, length, thick=0.17, tilt=0.16):
        normal = unit(normal)
        down = unit(np.array(down, float) - normal * np.dot(down, normal))
        self.d = unit(down + normal * tilt)
        self.n = unit(normal - down * tilt)
        self.x = np.cross(self.d, self.n)
        self.root, self.w, self.l, self.t = np.array(root, float), width / 2, length, thick

    def outline(self, y):
        """Half width at y, from a narrower root to a round tip."""
        s = np.clip(2 * y / self.l - 1, -1, 1)
        return self.w * np.sqrt(1 - np.abs(s) ** 2.6) * (0.9 + 0.1 * s)

    def at(self, x, y, lift=0.0):
        x, y = np.asarray(x, float), np.asarray(y, float)
        edge = np.clip(np.abs(x) / np.maximum(self.outline(y), 1e-6), 0, 1)
        h = self.t * np.sqrt(np.clip(1 - np.abs(2 * y / self.l - 1) ** 2.6, 0, 1)) * (1 - edge ** 2.6) ** 0.5
        return self.root + x[..., None] * self.x + y[..., None] * self.d + (h + lift)[..., None] * self.n

    def mesh(self, color, edge=None):
        nu, nv = 16, 8
        a = np.linspace(0, 2 * np.pi, nu, endpoint=False)
        k = np.sin(np.linspace(0, np.pi, nv))
        side = np.cos(np.linspace(0, np.pi, nv))
        y = (0.5 + 0.5 * np.sin(a)[:, None] * k) * self.l
        s = 2 * y / self.l - 1
        x = np.cos(a)[:, None] * np.abs(np.cos(a)[:, None]) ** -0.15 * k * self.w * (0.9 + 0.1 * s)
        h = np.sign(side) * np.abs(side) ** 0.75 * self.t
        v = self.root + x[..., None] * self.x + y[..., None] * self.d + (h * np.ones_like(x))[..., None] * self.n
        i, j = [q.reshape(-1) for q in np.meshgrid(np.arange(nu), np.arange(nv - 1), indexing='ij')]
        p, q = i * nv + j, (i + 1) % nu * nv + j
        f = np.concatenate([np.stack([p, p + 1, q + 1], -1), np.stack([p, q + 1, q], -1)])
        c = np.ones((nu, nv, 1)) * np.array(color)
        if edge is not None:
            c = c + (np.array(edge) - c) * (ramp(0.55, 1, k) * 0.75)[None, :, None]
        return Mesh(v.reshape(-1, 3), f, c.reshape(-1, 3))

    def arc(self, color, scale=0.68):
        a = np.linspace(-0.12, np.pi + 0.12, 20)
        x, y = np.cos(a) * self.w * scale, self.l * (0.52 + 0.33 * np.sin(a))
        return rope(self.at(x, y, 0.01), np.repeat(self.n[None], 20, 0), color)

    def line(self, y0, y1, color, r=0.055):
        y = np.linspace(y0, y1, 6) * self.l
        return rope(self.at(y * 0, y, 0.015), np.repeat(self.n[None], 6, 0), color, r)

    def barbs(self, colors, start=0.45, stop=0.8, count=3, reach=0.55):
        out = []
        for i, y in enumerate(np.linspace(start, stop, count)):
            for s in (-1, 1):
                a, b = self.at([0, s * self.w * reach], [y * self.l, (y - 0.17) * self.l], 0.015)
                mid = self.at(s * self.w * reach / 2, (y - 0.085) * self.l, 0.015)
                c = np.array(colors[i % len(colors)])
                out.append(tube([a, mid, b], [0.03, 0.026, 0.012], c, 4))
        return out


def fuzz(m, count, length=0.34, keep=None):
    """Loose wool fibres that soften the silhouette."""
    t = m.v[m.f]
    area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
    if keep is not None:
        area = area * keep(t.mean(1))
    pick = rng.choice(len(t), count, p=area / area.sum())
    w = rng.dirichlet([1, 1, 1], count)[..., None]
    p = (t[pick] * w).sum(1)
    n = unit((m.n[m.f][pick] * w).sum(1))
    c = (m.c[m.f][pick] * w).sum(1)
    side = unit(np.cross(n, rng.normal(size=(count, 3))))
    size = length * rng.uniform(0.35, 1, (count, 1))
    lean = side * rng.uniform(0.6, 1.8, (count, 1))
    curve = np.cross(n, side) * rng.normal(0, 0.55, (count, 1))
    across = unit(np.cross(unit(n + lean), n)) * rng.uniform(0.004, 0.008, (count, 1))
    mid = p + (n * 0.42 + lean * 0.4) * size
    tip = p + (n * 0.5 + lean + curve) * size
    v = np.stack([p - across, p + across, mid - across * 0.8, mid + across * 0.8, tip], 1).reshape(-1, 3)
    f = (np.arange(count)[:, None, None] * 5 + np.array([[0, 1, 3], [0, 3, 2], [2, 3, 4]])).reshape(-1, 3)
    tone = c * rng.uniform(1.0, 1.35, (count, 1)) + rng.uniform(0.04, 0.2, (count, 1))
    return Mesh(v, f, np.clip(np.repeat(tone, 5, 0), 0, 1), np.repeat(n, 5, 0))
