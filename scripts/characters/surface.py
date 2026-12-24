"""Creases and textures shared by the characters."""
import os
from multiprocessing import get_context

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from shapes import rng, unit


def crowding(job):
    from mathutils import Vector
    points, normals = job
    out = np.ones(len(points))
    for i, (p, n) in enumerate(zip(points, normals)):
        near = 0.0
        for r in RAYS:
            d = r if r @ n > 0 else -r
            hit = TREE.ray_cast(Vector(p + n * 0.05), Vector(d), 1.6)[3]
            if hit is not None:
                near += (1 - hit / 1.6) * (d @ n)
        out[i] = near
    return out / (len(RAYS) * 0.5)


def occlusion(solid, points, normals, rays=20):
    """How much of the solid crowds each point, from 0 in the open to 1 in a deep crease."""
    global TREE, RAYS
    import bpy  # noqa: F401  (provides mathutils)
    from mathutils.bvhtree import BVHTree
    TREE = BVHTree.FromPolygons(solid.v.tolist(), solid.f.tolist())
    RAYS = unit(rng.normal(size=(rays, 3)))
    chunks = np.array_split(np.arange(len(points)), 32)
    with get_context('fork').Pool(4) as pool:
        return np.concatenate(pool.map(crowding, [(points[c], normals[c]) for c in chunks]))


def felt_maps(folder, size=512):
    """Tileable wool: curved fibres drawn over each other, plus the matching normals."""
    big = size * 2
    image = Image.new('L', (big, big), 128)
    draw = ImageDraw.Draw(image)
    for i in range(9000):
        p, a, bend = rng.uniform(0, big, 2), rng.uniform(0, 2 * np.pi), rng.normal(0, 0.12)
        path = []
        for _ in range(12):
            path.append(p.copy())
            p += np.array([np.cos(a), np.sin(a)]) * rng.uniform(7, 12)
            a += bend
        tone = int(np.clip(rng.normal(128, 38), 30, 250))
        for ox in (-big, 0, big):
            for oy in (-big, 0, big):
                q = [(x + ox, y + oy) for x, y in path]
                if min(x for x, _ in q) < big and max(x for x, _ in q) > 0 and min(y for _, y in q) < big and max(y for _, y in q) > 0:
                    draw.line(q, fill=tone, width=2 if i % 4 else 3)
    image = image.filter(ImageFilter.GaussianBlur(0.7)).resize((size, size), Image.LANCZOS)
    h = np.asarray(image, float) / 255
    base = np.clip(0.9 + (h - h.mean()) * 1.15, 0, 1)
    color = os.path.join(folder, 'felt.jpg')
    Image.fromarray((base * 255).astype(np.uint8)).convert('RGB').save(color, quality=80)
    dx, dy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0)
    n = unit(np.stack([-dx * 2.4, dy * 2.4, np.ones_like(h)], -1))
    normal = os.path.join(folder, 'normal.jpg')
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(normal, quality=80)
    return color, normal


def relief(folder, name, h, tone, depth):
    """Saves a tileable height image as a color map and its matching normals."""
    base = np.clip(tone + (h - h.mean()) * (1 - tone) * 5, 0, 1)
    color, normal = os.path.join(folder, name + '.jpg'), os.path.join(folder, name + '-normal.jpg')
    Image.fromarray((base * 255).astype(np.uint8)).convert('RGB').save(color, quality=78)
    dx, dy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0)
    n = unit(np.stack([-dx * depth, dy * depth, np.ones_like(h)], -1))
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(normal, quality=78)
    return color, normal


def noise(size, across, along):
    """Tileable noise from 0 to 1, blurred by a different amount in each direction."""
    f = np.fft.fftfreq(size)
    keep = np.exp(-2 * np.pi ** 2 * ((f[None] * across) ** 2 + (f[:, None] * along) ** 2))
    h = np.fft.ifft2(np.fft.fft2(rng.normal(size=(size, size))) * keep).real
    return np.clip(0.5 + h / h.std() / 6, 0, 1)
