"""Sculpts the Slopless paintbrush and writes an animated GLB with a transparent background.

    pip install numpy pillow scikit-image bpy
    python scripts/characters/paintbrush.py paintbrush.glb
"""
import os
import sys
import tempfile

import numpy as np
from scipy.interpolate import PchipInterpolator

from gltf import Glb, quat, yup
from shapes import (Mesh, ball, box_uv, cast, cone, ellipsoid, fuzz, hexed, join, lumps, merge, mix, ramp, rng,
                    sculpt, smooth, tube)
from surface import felt_maps, noise, occlusion, relief

ORANGE, SHOE, FELT, GLOVE, SOLE, TREAD = map(hexed, ('ee6c06', 'cf4c06', '332d38', 'e6dacb', 'dccfbd', '86503c'))
INK, BLUSH, TONGUE, STEEL, PAINT, STRAW, REED = map(hexed, ('17120f', 'da4a40', 'e4575c', 'd3d6da', 'f2ba00', 'f8e9cc', 'dcc49b'))

# Forms, in units of about a twelfth of the character's height. The brush stands upright here
# and the clips lean it.
FOOT, NECK, BAND, TUFT, TOP = 3.25, 5.6, 8.38, 9.12, 11.5  # heights up the brush
WIDTH = PchipInterpolator([0, 0.6, 1.3, 1.95, 2.45, 2.95, 3.5, 4.1, 5.2], [0.55, 0.55, 0.5, 0.52, 0.68, 0.98, 1.24, 1.34, 1.36])

JOINTS = {  # parent, pivot
    'Hips': (None, (0, 0, FOOT)), 'Chest': ('Hips', (0, 0, 4.7)), 'Head': ('Chest', (0, 0, 6.6)),
    'Tuft': ('Head', (0, 0, TUFT)), 'Drip': ('Tuft', (-1.72, -0.1, 11.1)),
    'Eyes': ('Head', (0, -0.5, 7.42)), 'Smiles': ('Head', (0, -0.5, 7.3)), 'Brows': ('Head', (0, -0.5, 8.1)),
    'Mouth': ('Head', (0, -0.5, 6.78)),
    'LeftArm': ('Chest', (-0.45, 0, 6.1)), 'LeftElbow': ('LeftArm', (-1.0, -0.1, 5.62)),
    'LeftWrist': ('LeftElbow', (-1.6, -0.27, 5.15)), 'LeftHand': ('LeftWrist', (-2.12, -0.4, 4.96)),
    'RightArm': ('Chest', (0.5, 0, 6.15)), 'RightElbow': ('RightArm', (1.5, -0.1, 5.98)),
    'RightWrist': ('RightElbow', (1.88, -0.22, 5.25)), 'RightHand': ('RightWrist', (1.5, -0.36, 4.66)),
    'LeftFoot': (None, (-1.42, -0.12, 1.86)), 'RightFoot': (None, (0.92, 0, 1.72)),
}
NAMES = list(JOINTS)


def bind(mesh, weights):
    """Ties a mesh to one joint by name, or to several with a weight for each point."""
    mesh.w = np.zeros((len(mesh.v), len(NAMES)))
    for name, w in ({weights: 1.0} if isinstance(weights, str) else weights(mesh.v)).items():
        mesh.w[:, NAMES.index(name)] = w
    return mesh


def spine(v):
    chest, head, tuft = ramp(3.9, 5.3, v[:, 2]), ramp(5.9, 7.0, v[:, 2]), ramp(TUFT + 0.1, TOP, v[:, 2])
    return dict(Hips=1 - chest, Chest=chest - head, Head=head - tuft, Tuft=tuft)


def along(path, names):
    """Bends a limb: each joint owns an even share of the path and hands over gradually."""
    path = np.asarray(path)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    s /= s[-1]

    def weights(v):
        near = np.concatenate([np.linalg.norm(chunk[:, None] - path[None], axis=-1).argmin(1) for chunk in np.array_split(v, 1 + len(v) // 4000)])
        t = s[near] * (len(names) - 1)
        return {name: np.clip(1 - np.abs(t - i), 0, 1) for i, name in enumerate(names)}
    return weights


def slab(x, y, w, d, r):
    """A flat bar with rounded edges, w and d from its middle."""
    a, b = x - w + r, np.abs(y) - d + r
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r


def handle(p):
    x, z = np.abs(p[..., 0]), p[..., 2] - FOOT
    side = np.where(z < 0.55, np.hypot(x, np.minimum(z - 0.55, 0)), x)
    depth = 0.4 + 0.12 * ramp(1.8, 3.6, z) - 0.05 * np.minimum(x, 1.4) ** 2
    d = slab(side, p[..., 1], WIDTH(np.clip(z, 0, 5.2)), depth, 0.24) * 0.8
    return np.maximum(d, z - 5.25) - 0.012 * lumps(p, 1.6)


def loft(z, w, d, color, power=4.0, count=72):
    """A tube with a rounded-rectangle outline that changes with height."""
    a = np.linspace(0, 2 * np.pi, count, endpoint=False)
    x, y = [np.sign(k) * np.abs(k) ** (2 / power) for k in (np.cos(a), np.sin(a))]
    z, w, d = np.broadcast_arrays(z, w, d)
    v = np.stack([x * w[:, None], y * d[:, None], z[:, None] * np.ones(count)], -1).reshape(-1, 3)
    i, j = [q.reshape(-1) for q in np.meshgrid(np.arange(len(z) - 1), np.arange(count), indexing='ij')]
    p, q, k = i * count + j, i * count + (j + 1) % count, count
    return Mesh(v, np.concatenate([np.stack([p, q, q + k], -1), np.stack([p, q + k, p + k], -1)]), color)


def decal(outline, center, lift, color):
    """A thin piece of clay laid on the front of the handle. Every edge point must see the center."""
    outline, center = np.asarray(outline, float), np.asarray(center, float)
    steps, rise = np.array([0.0, 0.45, 0.8, 0.93, 0.985, 1.0]), np.array([1, 1, 1, 0.85, 0.45, -0.3])
    flat = center + (outline - center) * steps[:, None, None]
    n = len(outline)
    flat = flat.reshape(-1, 2)
    p = cast(handle, np.stack([flat[:, 0], np.full(len(flat), -2.0), flat[:, 1]], -1), (0, 1, 0))
    p[:, 1] -= np.repeat(rise, n) * lift
    i, j = [q.reshape(-1) for q in np.meshgrid(np.arange(len(steps) - 1), np.arange(n), indexing='ij')]
    a, b = i * n + j, i * n + (j + 1) % n
    f = np.concatenate([np.stack([a, b, b + n], -1), np.stack([a, b + n, a + n], -1)])
    m = Mesh(p, f, color)
    if m.n[:, 1].mean() > 0:
        m = Mesh(p, f[:, ::-1], color)
    return m


def oval(center, w, h, count=48, turn=0.0):
    a = np.linspace(0, 2 * np.pi, count, endpoint=False)
    x, y = w * np.cos(a), h * np.sin(a)
    c, s = np.cos(turn), np.sin(turn)
    return np.stack([center[0] + x * c - y * s, center[1] + x * s + y * c], -1)


class Part:
    def __init__(self):
        self.wood, self.straw, self.strand, self.steel, self.paint, self.ink = [], [], [], [], [], []
        self.felt, self.fuzz, self.clay, self.shoe = [], [], [], []


def build_face(o):
    for s in (-1, 1):
        # A pie eye: an oval with a slice missing, drawn from a point the whole edge can see
        c, w, h = np.array([0.5 * s, 7.42]), 0.3, 0.53
        a = np.linspace(np.radians(34), np.radians(351), 54)
        edge = c + np.stack([w * np.cos(a), h * np.sin(a)], -1)
        apex = c + [0.02, 0.03]
        cut = [apex + (end - apex) * t for end, ts in ((edge[-1], np.linspace(1, 0, 6)[1:]), (edge[0], np.linspace(0, 1, 6)[1:-1])) for t in ts]
        o.ink.append(bind(decal(np.r_[edge, cut], apex - [0.16, 0.02], 0.03, INK), 'Eyes'))
        # Closed, happy eyes wait inside the handle until a clip brings them out.
        a = np.linspace(np.radians(12), np.radians(168), 21)
        arch = np.stack([0.5 * s + 0.31 * np.cos(a), a * 0 - 2, 7.2 + 0.36 * np.sin(a)], -1)
        o.ink.append(bind(tube(cast(handle, arch, (0, 1, 0)), 0.02 + 0.055 * np.sin(np.linspace(0, np.pi, 21)) ** 0.4, INK, 8), 'Smiles'))
        a = np.linspace(np.radians(38), np.radians(150), 15)
        a = a if s > 0 else np.pi - a
        brow = np.stack([0.53 * s + 0.24 * np.cos(a), a * 0 - 2, 7.99 + 0.17 * np.sin(a)], -1)
        o.ink.append(bind(tube(cast(handle, brow, (0, 1, 0)), 0.03 + 0.035 * np.sin(np.linspace(0, np.pi, 15)) ** 0.5, INK, 8), 'Brows'))
        o.clay.append(bind(decal(oval((0.94 * s, 6.93), 0.225, 0.225, 36), (0.94 * s, 6.93), 0.035, BLUSH), 'Head'))
    # The laughing mouth hangs from its top edge, so squashing it upward leaves a smile.
    x = np.linspace(-0.47, 0.47, 17)
    top = np.stack([x, 6.62 + 0.2 * (np.abs(x) / 0.47) ** 2.1], -1)
    a = np.linspace(0, np.pi, 26)[1:-1]
    low = np.stack([0.47 * np.cos(a) * (1 - 0.1 * np.sin(a)), 6.82 - 0.98 * np.sin(a) ** 0.8], -1)
    lips, c = np.r_[top, low], np.array([0, 6.2])
    o.ink.append(bind(decal(lips, c, 0.03, INK), 'Mouth'))
    c = np.array([0, 6.02])
    ray = lips - c
    order = np.argsort(np.arctan2(ray[:, 1], ray[:, 0]))
    a = np.linspace(-np.pi, np.pi, 40, endpoint=False)
    reach = np.interp(a, np.arctan2(ray[:, 1], ray[:, 0])[order], np.linalg.norm(ray, axis=1)[order], period=2 * np.pi)
    round_tongue = 0.27 / np.sqrt(np.cos(a) ** 2 + (np.sin(a) * 1.25) ** 2)
    r = np.minimum(reach - 0.045, round_tongue)
    o.clay.append(bind(decal(c + np.stack([r * np.cos(a), r * np.sin(a)], -1), c, 0.045, TONGUE), 'Mouth'))


def build_brush():
    o = Part()
    o.wood.append(bind(sculpt(handle, (-1.6, -0.8, FOOT - 0.2), (1.6, 0.8, FOOT + 5.4), 0.075,
                              lambda p, n: mix(ORANGE, ORANGE * [0.93, 0.84, 0.7], 0.3 + 0.3 * lumps(p * [2.2, 2, 0.5], 1.5))), spine))
    build_face(o)

    z = np.linspace(BAND - 0.08, TUFT, 40)
    t = (z - z[0]) / (z[-1] - z[0])
    bead = 0.055 * np.abs(np.sin(np.pi * 4 * t)) ** 0.7 * ramp(0, 0.04, t) * ramp(1, 0.96, t)
    o.steel.append(bind(loft(z, 1.4 + bead + 0.03 * t, 0.6 + bead, STEEL, 3.6), 'Head'))
    # Closes the band under the bristles.
    o.steel.append(bind(ball((0, 0, TUFT), (1.42, 0.6, 0.02), STEEL * 0.5), 'Head'))

    def outline(z):
        k = np.clip((z - TUFT) / (TOP - TUFT), 0, 1)
        return 1.31 + 0.41 * k ** 0.9, 0.53 + 0.13 * k
    z = np.linspace(TUFT - 0.1, TOP, 14)
    w, d = outline(z)
    o.straw.append(bind(loft(z, w - 0.035, d - 0.035, mix(REED * 0.75, REED, ramp(TUFT, TUFT + 0.8, np.repeat(z, 72)))), spine))
    a = np.linspace(0, 2 * np.pi, 2000)
    x, y = [np.sign(k) * np.abs(k) ** 0.5 for k in (np.cos(a), np.sin(a))]
    walk = np.r_[0, np.cumsum(np.hypot(np.diff(x * 1.5), np.diff(y * 0.6)))]
    count = 190  # thick enough to stay crisp when the character is small
    for i in range(count):
        at = (i + rng.uniform(-0.5, 0.5)) / count * walk[-1]
        px, py = np.interp(at, walk, x, period=walk[-1]), np.interp(at, walk, y, period=walk[-1])
        z = np.linspace(TUFT - 0.05, TOP - rng.uniform(0, 0.3), 6)
        w, d = outline(z)
        stray = 1 + rng.uniform(-0.012, 0.012) + rng.uniform(-0.008, 0.012) * np.linspace(0, 1, 6)
        drift = rng.normal(0, 0.03) * np.linspace(0, 1, 6)
        color = mix(REED, STRAW, rng.uniform(0, 1.15)).clip(0, 1) * rng.uniform(0.9, 1.05)
        path = np.stack([px * w * stray + drift, py * d * stray, z], -1)
        o.strand.append(bind(tube(path, np.linspace(0.046, 0.04, 6), mix(color * 0.75, color, ramp(TUFT, TUFT + 0.6, np.repeat(z, 5)).tolist() + [0, 1]), 5), spine))

    drips = [  # across, how far down, thickness at the root and at the bead; front first, then back
        (-1, -0.8, 10.42, 0.2, 0.25), (-1, 0.22, 9.86, 0.22, 0.34), (-1, 1.18, 10.86, 0.2, 0.22), (-1, -1.42, 10.9, 0.18, 0.2),
        (1, -1.1, 10.2, 0.2, 0.28), (1, -0.1, 10.75, 0.2, 0.24), (1, 0.85, 10.05, 0.2, 0.3), (1, 1.4, 10.8, 0.18, 0.2)]

    def paint(p):
        x, y, z = np.moveaxis(p, -1, 0)
        cap = slab(np.abs(x + 0.05), y, 1.92, 0.88, 0.5)
        wavy = 11.02 + 0.07 * np.sin(4.3 * x + 2 * y) + 0.05 * np.sin(9 * x)
        crest = 11.68 + 0.07 * lumps(p * [1, 1, 0], 1.3) - 0.05 * np.abs(x)
        d = -join(-cap, -(np.maximum(wavy - z, z - crest)), 0.22)
        d = join(d, ellipsoid(p, (-1.72, -0.2, 11.15), (0.36, 0.5, 0.42)), 0.2)
        for side, dx, low, r0, r1 in drips:
            w, dep = outline(low)
            d = join(d, cone(p, (dx, side * 0.72, 11.25), (dx, side * (dep + 0.07), low + r1), r0, r1), 0.16)
        return d - 0.02 * lumps(p, 2.2)
    o.paint.append(bind(sculpt(paint, (-2.1, -1.1, 9.3), (2.1, 1.1, 12), 0.066, PAINT), spine))

    def drop(p):
        return join(cone(p, (-1.72, -0.22, 11.1), (-1.8, -0.24, 10.45), 0.32, 0.24), cone(p, (-1.8, -0.24, 10.45), (-1.88, -0.24, 9.68), 0.19, 0.27), 0.12)
    o.paint.append(bind(sculpt(drop, (-2.5, -0.7, 9.2), (-1.2, 0.4, 11.7), 0.06, PAINT), 'Drip'))
    return o


def limb(o, path, r, names):
    path = smooth(path, 34)
    m = tube(path, r * (1 + 0.03 * np.sin(np.linspace(0, 19, len(path)))), FELT, 14)
    weights = along(path, names)
    o.felt.append(bind(m, weights))
    o.fuzz.append(bind(fuzz(m, 520, 0.12), weights))


def cuff(o, at, axis, big, small, joint, color):
    """A soft roll around the end of a limb."""
    axis = np.array(axis, float) / np.linalg.norm(axis)
    side = np.cross(axis, [0, 0, 1.0] if abs(axis[2]) < 0.9 else [0, 1.0, 0])
    side /= np.linalg.norm(side)
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False)[:, None]
    ring = np.array(at) + big * (np.cos(a) * side + np.sin(a) * np.cross(axis, side))
    o.clay.append(bind(tube(ring, small * (1 + 0.05 * np.sin(3 * a[:, 0] + 1)), color, 14, closed=True), joint))


def build_limbs():
    o = Part()
    limb(o, [(-0.3, 0.05, 6.2), (-0.9, -0.08, 5.74), (-1.5, -0.25, 5.2), (-2.15, -0.4, 4.95)], 0.25, ['LeftArm', 'LeftElbow', 'LeftWrist'])
    limb(o, [(0.35, 0.05, 6.12), (1.05, -0.02, 6.24), (1.68, -0.12, 5.88), (1.88, -0.22, 5.28), (1.5, -0.36, 4.66)], 0.25, ['RightArm', 'RightElbow', 'RightWrist'])
    limb(o, [(-0.12, 0, 4.0), (-0.6, -0.02, 3.72), (-1.06, -0.05, 3.18), (-1.34, -0.09, 2.55), (-1.42, -0.12, 1.75)], 0.3, ['Hips', 'LeftFoot'])
    limb(o, [(0.12, 0, 4.0), (0.62, 0, 3.7), (0.94, 0, 3.12), (1.0, 0, 2.45), (0.92, 0, 1.6)], 0.3, ['Hips', 'RightFoot'])

    # Open glove, palm toward the viewer
    palm = np.array([-2.86, -0.5, 4.94])
    fingers = [((-2.98, -0.52, 5.12), (-3.68, -0.6, 5.17)), ((-3.0, -0.52, 4.8), (-3.7, -0.6, 4.7)), ((-2.86, -0.5, 4.62), (-3.4, -0.58, 4.24))]

    def glove(p):
        d = ellipsoid(p, palm, (0.52, 0.33, 0.5))
        for a, b in fingers:
            d = join(d, cone(p, a, b, 0.2, 0.2), 0.07)
        d = join(d, cone(p, (-2.62, -0.58, 5.12), (-2.94, -0.72, 5.76), 0.22, 0.2), 0.12)
        return join(d, cone(p, (-2.7, -0.48, 4.95), (-2.2, -0.42, 4.97), 0.34, 0.3), 0.15) - 0.012 * lumps(p, 2.2)
    o.clay.append(bind(sculpt(glove, (-4.1, -1.2, 3.8), (-1.8, 0, 6.2), 0.066, GLOVE), 'LeftHand'))
    cuff(o, (-2.24, -0.42, 4.97), (1, 0.15, 0.1), 0.33, 0.17, 'LeftHand', GLOVE)

    # Fist resting on the hip
    def fist(p):
        d = ellipsoid(p, (1.06, -0.46, 4.16), (0.5, 0.42, 0.5))
        for k, (x, z) in enumerate([(0.72, 3.86), (1.0, 3.72), (1.3, 3.76)]):
            d = join(d, cone(p, (x + 0.04, -0.72, z + 0.42), (x, -0.62, z), 0.19, 0.19), 0.035)
        d = join(d, cone(p, (0.9, -0.62, 4.5), (0.56, -0.74, 4.32), 0.19, 0.18), 0.08)
        return join(d, cone(p, (1.1, -0.46, 4.25), (1.42, -0.38, 4.58), 0.36, 0.3), 0.15) - 0.012 * lumps(p, 2.2)
    o.clay.append(bind(sculpt(fist, (0.1, -1.3, 3.3), (2.1, 0.3, 5.2), 0.066, GLOVE), 'RightHand'))
    cuff(o, (1.43, -0.38, 4.6), (0.62, 0.15, 0.78), 0.33, 0.17, 'RightHand', GLOVE)

    for joint, turn, pitch, roll, sink in [('RightFoot', 56, 0, 0, 0), ('LeftFoot', -52, 47, -30, 0.1)]:
        shoe(o, joint, np.array(JOINTS[joint][1]), *np.radians([turn, pitch, roll]), sink)
    return o


def shoe(o, joint, ankle, turn, pitch, roll, sink):
    """Built pointing at the viewer, then rolled, tipped back on its heel and turned."""
    def sole(p, grow=0.0):
        return cone(p * [1, 1, 0], (0, 0.22, 0), (0, -1.32, 0), 0.68 + grow, 0.82 + grow)

    def slabbed(p, low, high, grow, r):
        a, b = sole(p, grow) + r, np.abs(p[..., 2] - (low + high) / 2) - (high - low) / 2 + r
        return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r

    def upper(p):
        d = join(ellipsoid(p, (0, -1.22, 0.55), (0.76, 0.86, 0.66)), cone(p, (0, 0.18, 0.5), (0, 0.06, 1.42), 0.62, 0.43), 0.3)
        d = join(d, cone(p, (0, 0.0, 1.05), (0, -1.0, 0.72), 0.48, 0.52), 0.25)
        return np.maximum(d, 0.2 - p[..., 2]) - 0.022 * lumps(p, 2.4)

    def tread(p):
        x, y = p[..., 0], p[..., 1]
        wave = y + 0.05 * np.sin(4 * x)
        lines = np.minimum(np.abs((wave / 0.27) % 1 - 0.5) * 0.27, np.abs(((x + 0.12 * np.floor(wave / 0.27)) / 0.46) % 1 - 0.5) * 0.46)
        return slabbed(p, -0.035, 0.1, -0.13, 0.03) + 0.05 * ramp(0.07, 0.02, lines) * (p[..., 2] < 0)
    box = (-1.05, -2.35, -0.2), (1.05, 1.15, 0.6)
    pieces = [('clay', sculpt(lambda p: slabbed(p, 0, 0.4, 0, 0.12) - 0.01 * lumps(p, 3), *box, 0.07, SOLE)),
              ('shoe', sculpt(upper, (-1, -2.3, 0.1), (1, 1.1, 2.1), 0.075, SHOE)),
              ('shoe', sculpt(tread, *box, 0.055, lambda p, n: mix(TREAD * 0.45, TREAD, ramp(0.0, -0.025, p[..., 2]))))]
    for k, y in enumerate((-0.42, -0.72, -1.0)):
        x = np.linspace(-0.4 - 0.03 * k, 0.4 + 0.03 * k, 13)
        lace = cast(upper, np.stack([x, y - 0.1 * np.sin(x * 2 + k), x * 0 + 2.2], -1), (0, 0, -1))
        pieces.append(('clay', tube(lace + [0, 0, 0.02], 0.045 + 0.045 * np.cos(x / 0.5 * np.pi / 2) ** 0.4, SOLE, 8)))
    ring = Part()
    cuff(ring, (0, 0.04, 1.62), (0, 0, 1), 0.42, 0.19, joint, SOLE)
    pieces.append(('clay', ring.clay[0]))
    cr, sr, cp, sp, ct, st = np.cos(roll), np.sin(roll), np.cos(pitch), np.sin(pitch), np.cos(turn), np.sin(turn)
    frame = (np.array([[ct, -st, 0], [st, ct, 0], [0, 0, 1]])
             @ np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]]) @ np.array([[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]]))
    for kind, m in pieces:
        m.v = (m.v - [0, 0.04, 1.62]) @ frame.T + ankle + [0, 0, -sink]
        m.n = m.n @ frame.T
        getattr(o, kind).append(bind(m, joint))


def shade(parts):
    """Darken the creases once, in the rest pose, so the clay keeps its depth in any light."""
    solid = merge([Mesh(m.v, m.f, m.c, m.n) for o in parts for k in ('wood', 'steel', 'paint', 'felt', 'clay', 'shoe') for m in getattr(o, k)])
    groups = [(m, strength) for o in parts for k, strength in (('wood', 0.8), ('straw', 0.7), ('strand', 0.55), ('clay', 0.8), ('shoe', 0.8), ('felt', 0.5), ('fuzz', 0.4))
              for m in getattr(o, k)]
    ao = occlusion(solid, np.concatenate([m.v for m, _ in groups]), np.concatenate([m.n for m, _ in groups]), 24)
    i = 0
    for m, strength in groups:
        k = np.clip(1 - strength * ao[i:i + len(m.v)], 0.3, 1)[:, None]
        m.c = m.c * k ** np.array([0.85, 1.0, 1.05])
        i += len(m.v)


# Animation. Turns are degrees around the glTF axes: x nods, y turns, z tilts. Shifts and scales are
# across, back and up, in the units above.

def clips():
    def wave(t, speed=1.0, phase=0.0):
        return np.sin(2 * np.pi * (t * speed + phase))

    def bump(t, a, b, c, d):
        return ramp(a, b, t) * (1 - ramp(c, d, t))

    def pose(t, blinks=(), smile=0.0, look=(0, 0), brow=0.0, mouth=1.0, mouth_wide=1.0, lean=(0, 0, 0), nod=(0, 0, 0), flop=(0, 0, 0),
             left=(0, 0, 0), left_turn=0.0, hand=(0, 0, 0), right=(0, 0, 0), fist=(0, 0, 0), bob=0.0, sway=0.0, squash=0.0, lift=0.0, tap=0.0, dangle=0.0, drip=0.0):
        """left and right list how far each joint of an arm bends, from the shoulder out."""
        shut = max([max(0, 1 - abs(t - at) / 0.035) for at in blinks], default=0)
        open_eye = max(0.07, 1 - shut) * (1 - smile) + 0.001
        return {
            'Paintbrush': dict(move=(0, 0, lift)),
            'Hips': dict(turn=(lean[0], lean[1], lean[2] + 1.5), move=(sway, 0, bob), size=(1 - squash * 0.6, 1 - squash * 0.6, 1 + squash)),
            'Chest': dict(turn=(0, 0, 3 + lean[2] * 0.5)),
            'Head': dict(turn=(nod[0], nod[1], nod[2] + 5)),
            'Tuft': dict(turn=flop), 'Drip': dict(turn=(0, 0, -7 - flop[2]), size=(1 - drip * 0.3, 1 - drip * 0.3, 1 + drip)),
            'Eyes': dict(move=(look[0], 0, look[1]), size=(1 + 0.12 * shut, 1, open_eye)),
            'Smiles': dict(size=(1, 1, 1) if smile > 0.5 else (0.001, 0.001, 0.001)),
            'Brows': dict(move=(0, 0, brow)),
            'Mouth': dict(size=(mouth_wide, 1, mouth)),
            'LeftArm': dict(turn=(0, left_turn, left[0])), 'LeftElbow': dict(turn=(0, 0, left[1])), 'LeftWrist': dict(turn=(0, 0, left[2])), 'LeftHand': dict(turn=hand),
            'RightArm': dict(turn=(0, 0, right[0])), 'RightElbow': dict(turn=(0, 0, right[1])), 'RightWrist': dict(turn=(0, 0, right[2])), 'RightHand': dict(turn=fist),
            'LeftFoot': dict(turn=(tap + dangle, 0, 0), move=(0, 0, -0.1 * dangle / 20)), 'RightFoot': dict(turn=(dangle, 0, 0), move=(0, 0, -0.1 * dangle / 20)),
        }

    def idle(t):
        taps = bump(t, 0.5, 0.52, 0.68, 0.7) * max(0, wave(t, 16))
        return pose(t, (0.18, 0.46, 0.86), bob=0.05 * wave(t, 2), squash=0.012 * wave(t, 2), lean=(0, 0, 1.2 * wave(t)), nod=(1.5 * wave(t, 2, 0.1), 5 * wave(t, 1, 0.1), 2.5 * wave(t, 1, 0.2)),
                    flop=(2 * wave(t, 2, -0.15), 0, 3 * wave(t, 1, 0.02)), left=(3 * wave(t, 2), 3 * wave(t, 2, -0.1), 3 * wave(t, 2, -0.2)), hand=(0, 0, 5 * wave(t, 2, -0.25)),
                    right=(-1.5 * wave(t, 2), 0, 0), brow=0.03 * wave(t, 2), mouth=0.94 + 0.05 * wave(t, 2), drip=0.06 + 0.06 * wave(t, 1, -0.2), tap=14 * taps)

    def greet(t):
        up = bump(t, 0, 0.2, 0.78, 1)
        swing = wave(t, 4) * bump(t, 0.12, 0.24, 0.72, 0.85)
        return pose(t, (0.5,), bob=0.06 * up + 0.05 * wave(t, 4) * up, lean=(0, 0, -4 * up), nod=(-3 * up, 0, -5 * up + 2 * swing), flop=(0, 0, -5 * swing - 3 * up), brow=0.12 * up,
                    left=(-6 * up, -44 * up + 5 * swing, -18 * up + 7 * swing), hand=(0, 0, -12 * up + 14 * swing), mouth=0.94 + 0.12 * up, mouth_wide=1 + 0.05 * up, right=(3 * up, 0, 0), drip=0.06 + 0.06 * swing)

    def talk(t):
        say = 0.62 + 0.26 * wave(t, 6) + 0.16 * wave(t, 9, 0.2)
        return pose(t, (0.2, 0.7), bob=0.04 * wave(t, 3), lean=(0, 0, 1.5 * wave(t)), nod=(2 * wave(t, 3), 4 * wave(t), 2.5 * wave(t, 2, 0.3)), flop=(1.5 * wave(t, 3, -0.15), 0, 3 * wave(t, 2, 0.1)),
                    left=(-12 - 8 * wave(t, 2), -8 - 8 * wave(t, 2, -0.1), -6 * wave(t, 2, -0.2)), hand=(0, 0, 9 * wave(t, 2, -0.2)), brow=0.05 + 0.05 * wave(t, 3), mouth=say, mouth_wide=1.02 - 0.12 * wave(t, 6), drip=0.06)

    def think(t):
        return pose(t, (0.62,), look=(-0.1, 0.12), brow=0.14, mouth=0.24, mouth_wide=0.66, bob=0.03 * wave(t, 2), lean=(0, 0, 2 + wave(t)), nod=(-4 + wave(t, 2), 8 + 3 * wave(t), 5 + 2 * wave(t, 1, 0.2)),
                    flop=(0, 0, 4 * wave(t, 1, -0.1)), left=(2 * wave(t, 2), 0, 0), tap=13 * max(0, wave(t, 6)), drip=0.08 + 0.08 * wave(t))

    def celebrate(t):
        up = bump(t, 0, 0.14, 0.84, 1)
        hop = abs(wave(t, 1.5)) * up
        land = (1 - abs(wave(t, 1.5))) * up
        return pose(t, smile=1.0 if 0.07 < t < 0.93 else 0.0, lift=0.8 * hop, squash=0.05 * hop - 0.09 * land, dangle=22 * hop, lean=(0, 0, 4 * wave(t, 1.5) * up), nod=(-4 * up, 0, (5 * wave(t, 1.5) - 7) * up),
                    flop=(0, 0, -7 * wave(t, 1.5, 0.12) * up), brow=0.12 * up, mouth=0.94 + 0.14 * up, mouth_wide=1 + 0.08 * up, left=(-22 * up, -42 * up + 5 * wave(t, 6) * up, -16 * up), hand=(0, 0, -4 * up + 12 * wave(t, 6) * up),
                    right=(38 * up, 58 * up, 62 * up), fist=(0, 0, 12 * wave(t, 6) * up), drip=0.06 + 0.2 * land)
    return [('Idle', 6.0, idle), ('Greet', 2.6, greet), ('Talk', 3.0, talk), ('Think', 4.0, think), ('Celebrate', 2.2, celebrate)]


def main(path):
    parts = dict(Brush=build_brush(), Limbs=build_limbs())
    shade(list(parts.values()))
    glb = Glb('Paintbrush')
    with tempfile.TemporaryDirectory() as folder:
        felt = [glb.texture(p) for p in felt_maps(folder, 256)]
        straw = [glb.texture(p) for p in relief(folder, 'straw', noise(256, 1.1, 60), 0.86, 3)]
        wood = [glb.texture(p) for p in relief(folder, 'wood', 0.6 * noise(512, 2.2, 90) + 0.4 * noise(512, 9, 40), 0.97, 5)]
        clay = glb.texture(relief(folder, 'clay', 0.35 * noise(256, 4, 4) + 0.65 * noise(256, 13, 13), 0.95, 4)[1])
    rough = dict(metallicFactor=0)

    def textured(maps, scale, **surface):
        return dict(normalTexture=dict(index=maps[1], scale=scale), pbrMetallicRoughness=dict(rough, baseColorTexture=dict(index=maps[0]), **surface))
    glb.doc['extensionsUsed'] = ['KHR_materials_sheen', 'KHR_materials_clearcoat']
    materials = dict(
        wood=glb.material(name='Painted wood', **textured(wood, 0.7, roughnessFactor=0.6)),
        straw=glb.material(name='Bristles', **textured(straw, 1.0, roughnessFactor=0.8)),
        strand=glb.material(name='Loose bristles', pbrMetallicRoughness=dict(rough, roughnessFactor=0.7)),
        steel=glb.material(name='Steel', pbrMetallicRoughness=dict(metallicFactor=1, roughnessFactor=0.24)),
        paint=glb.material(name='Wet paint', extensions={'KHR_materials_clearcoat': dict(clearcoatFactor=1, clearcoatRoughnessFactor=0.05)},
                           pbrMetallicRoughness=dict(rough, roughnessFactor=0.3)),
        ink=glb.material(name='Ink', pbrMetallicRoughness=dict(rough, roughnessFactor=0.6)),
        felt=glb.material(name='Felt', extensions={'KHR_materials_sheen': dict(sheenColorFactor=[0.12, 0.1, 0.15], sheenRoughnessFactor=0.5)}, **textured(felt, 1.3, roughnessFactor=0.97)),
        fuzz=glb.material(name='Fibres', doubleSided=True, pbrMetallicRoughness=dict(rough, roughnessFactor=1)),
        clay=glb.material(name='Clay', normalTexture=dict(index=clay, scale=0.35), pbrMetallicRoughness=dict(rough, roughnessFactor=0.75)),
        shoe=glb.material(name='Shoes', normalTexture=dict(index=clay, scale=0.45), pbrMetallicRoughness=dict(rough, roughnessFactor=0.45)),
    )
    tiled = dict(felt=3.2, straw=2.4, wood=4.0, clay=1.8, shoe=1.8)

    # The root holds every joint. Brush and Limbs hang on the same joints, so either can be hidden.
    first = 3
    at = {name: yup(pivot) for name, (_, pivot) in JOINTS.items()}
    skin = glb.skin([first + i for i in range(len(NAMES))], [at[n] for n in NAMES])
    children = [first + i for i, n in enumerate(NAMES) if not JOINTS[n][0]]
    glb.doc['nodes'].append(dict(name='Paintbrush', children=[1, 2] + children))
    triangles = 0
    for i, (name, part) in enumerate(parts.items()):
        primitives = []
        for kind, material in materials.items():
            if not getattr(part, kind):
                continue
            m = merge(getattr(part, kind))
            if kind in tiled:
                m = box_uv(m, tiled[kind])
            triangles += len(m.f)
            primitives.append(glb.primitive(m, material))
        glb.doc['meshes'].append(dict(name=name, primitives=primitives))
        glb.doc['nodes'].append(dict(name=name, mesh=i, skin=skin))
    moves = clips()
    start = moves[0][2](0)

    def track(name, p):
        """Rest, turned into the stored axes, plus what the pose adds."""
        base = at[name] - (at[JOINTS[name][0]] if JOINTS.get(name, (None,))[0] else 0) if name in at else np.zeros(3)
        size = p.get('size', (1, 1, 1))
        return dict(translation=base + yup(p.get('move', (0, 0, 0))), rotation=quat(*p.get('turn', (0, 0, 0))), scale=[size[0], size[2], size[1]])
    for name in NAMES:
        node = dict(name=name, children=[first + i for i, n in enumerate(NAMES) if JOINTS[n][0] == name],
                    **{k: np.asarray(v, float).tolist() for k, v in track(name, start.get(name, {})).items()})
        if not node['children']:
            del node['children']
        glb.doc['nodes'].append(node)

    index = {n['name']: i for i, n in enumerate(glb.doc['nodes'])}
    for name, length, pose in moves:
        times = np.linspace(0, length, int(length * 20) + 1)
        poses = [pose(t / length) for t in times]
        clock = glb.accessor(times, 'SCALAR', 5126, bounds=True)
        animation = dict(name=name, channels=[], samplers=[])
        for joint in poses[0]:
            tracks = [track(joint, p[joint]) for p in poses]
            for target, given in (('translation', 'move'), ('rotation', 'turn'), ('scale', 'size')):
                if given not in poses[0][joint]:
                    continue
                values = np.array([k[target] for k in tracks])
                animation['samplers'].append(dict(input=clock, output=glb.accessor(values, 'VEC4' if target == 'rotation' else 'VEC3', 5126)))
                animation['channels'].append(dict(sampler=len(animation['samplers']) - 1, target=dict(node=index[joint], path=target)))
        glb.doc['animations'].append(animation)
    glb.save(path)
    print(f'{path}: {triangles:,} triangles, {os.path.getsize(path) / 1e6:.1f} MB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'paintbrush.glb')
