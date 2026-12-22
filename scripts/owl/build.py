"""Sculpts the Slopless owl and writes an animated GLB with a transparent background.

    pip install numpy pillow scikit-image bpy
    python scripts/owl/build.py owl.glb
"""
import os
import sys
import tempfile
from multiprocessing import get_context

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from gltf import Glb, yup
from shapes import (Mesh, Pad, ball, box_uv, cast, cone, curl, dash, ellipsoid, fuzz, gradient, join,
                    lumps, merge, ramp, rng, rope, sculpt, settle, tube, unit)


def hexed(s):
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)]) / 255


TAUPE, SHADE, INDIGO, CREAM, OAT, LID = map(hexed, ('9a8372', '75614f', '574c86', 'ead9bd', 'c9b99f', 'bd907a'))
SKIN, NAIL, CLAW, BEAK, FOOT, GOLD = map(hexed, ('7f6b62', '6f5850', '4a3b38', '4b4345', '8b6656', 'f0c266'))
HONEY, AMBER, UMBER, INK = map(hexed, ('ffc247', 'd9791c', '5a2a12', '120c0a'))
EYE, EYE_SIZE = np.array([1.5, -1.86, 8.72]), 1.0
LID_OPEN, LID_LOW = 56, -56  # where the resting lids stop, in degrees above the middle of the eye
BLUSH = hexed('e0787a')
MOUTH = np.array([0, -2.45, 8.0])  # the beak and jaw shrink toward this point
PINK, ORANGE, YELLOW, LIME, GREEN, TEAL, BLUE, VIOLET, PURPLE, MAGENTA, RED = map(hexed, (
    'f2467f', 'f5853a', 'f3cb35', 'a5d63f', '5fcb5c', '34c4a6', '2fa9dc', '6a5ae0', 'a24bcf', 'dd3fae', 'ec4a45'))
RAINBOW = [PINK, ORANGE, YELLOW, LIME, TEAL, BLUE, VIOLET, MAGENTA]


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


# Forms, in units of about a twelfth of the owl's height

def disc(p):
    """Below 1 inside the heart-shaped face."""
    x, z = np.abs(p[..., 0]), p[..., 2]
    eye = np.hypot((x - 1.45) / 1.62, (z - 8.7) / 1.88)
    chin = np.hypot(x / 1.35, (z - 7.55) / 1.0)
    return join(eye, chin, 0.35)


def head(p):
    x = np.abs(p[..., 0])
    q = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = ellipsoid(p, (0, 0.1, 8.75), (3.3, 2.8, 2.9))
    d = join(d, ellipsoid(p, (0, 0.2, 7.5), (2.85, 2.5, 1.7)), 0.8)
    d = join(d, cone(q, (2.1, 0.3, 10.2), (2.96, 0.25, 11.72), 1.08, 0.27), 0.4)
    d = d + 0.9 * np.exp(-((q[..., 0] - 2.62) ** 2 + (q[..., 1] + 0.75) ** 2 * 0.9 + (q[..., 2] - 11.1) ** 2) / 0.16) * 0.3
    front = ramp(-0.6, -1.4, p[..., 1])
    m = disc(p)
    d = d - 0.2 * ramp(1.04, 0.8, m) * front + 0.1 * np.exp(-((m - 1.06) / 0.06) ** 2) * front
    # The brow folds over the face and meets above the beak.
    ridge = np.abs(p[..., 2] - (10.0 + 0.3 * x + 0.05 * x * x))
    d = d - 0.15 * np.exp(-(ridge / 0.34) ** 2) * front * ramp(2.9, 2.2, x)
    # Plump cheeks under the glasses
    d = d - 0.13 * np.exp(-((x - 1.75) / 0.75) ** 2 - ((p[..., 2] - 7.35) / 0.5) ** 2) * front
    # A hollow around each eyeball shows the lids evenly from corner to corner.
    d = -join(-d, np.linalg.norm(q - EYE, axis=-1) - EYE_SIZE * 1.05, 0.2)
    return d - 0.03 * lumps(p, 1.4)


def torso(p):
    d = ellipsoid(p, (0, 0.05, 4.15), (3.05, 3.0, 3.1))
    d = join(d, ellipsoid(p, (0, 0.15, 5.75), (2.55, 2.25, 1.35)), 1.1)
    return d - 0.03 * lumps(p, 1.2)


def legs(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    return cone(q, (1.3, -0.05, 2.1), (1.55, 0.1, 0.95), 1.05, 0.55) - 0.02 * lumps(p, 2)


def apron(p):
    """1 on the cream belly and 0 on the dark back."""
    a = np.abs(np.arctan2(p[..., 0], -p[..., 1]))
    wide = 0.98 + 0.55 * ramp(3.2, 1.3, p[..., 2]) - 0.25 * ramp(5.4, 6.6, p[..., 2])
    return ramp(wide + 0.08, wide - 0.08, a) * ramp(6.95, 6.6, p[..., 2])


def color_head(p, n):
    m = disc(p)
    face = ramp(1.05, 0.98, m) * ramp(-0.5, -1.1, p[..., 1])
    brow = ramp(1.5, 1.1, m) * ramp(0.2, -1.2, p[..., 1])
    c = mix(TAUPE, SHADE, 0.35 + 0.35 * lumps(p, 2.2))
    c = mix(c, INDIGO, np.clip(brow * 0.8, 0, 1))
    c = mix(c, INDIGO, 0.5 * ramp(10.9, 11.6, p[..., 2]) * ramp(0.5, -0.1, p[..., 1]))
    cream = mix(CREAM, OAT, 0.3 + 0.3 * lumps(p, 2.6))
    x = np.abs(p[..., 0])
    blush = np.exp(-((x - 1.95) / 0.62) ** 2 - ((p[..., 2] - 7.42) / 0.42) ** 2)
    socket = np.hypot((x - EYE[0]) / 1.12, (p[..., 2] - EYE[2]) / 1.02) / EYE_SIZE
    return mix(c, mix(mix(cream, BLUSH, 0.45 * blush), LID, 0.3 * ramp(1.05, 0.7, socket)), face)


def color_torso(p, n):
    c = mix(TAUPE, SHADE, 0.35 + 0.35 * lumps(p, 2.2))
    side = np.exp(-((np.abs(np.arctan2(p[..., 0], -p[..., 1])) - 1.35) / 0.35) ** 2)
    c = mix(c, INDIGO * 0.75, 0.75 * side)
    return mix(c, mix(OAT, CREAM, 0.35 + 0.3 * lumps(p, 2)), apron(p))


def on(field, points, lift=0.0):
    return settle(field, points, lift)


def swirl(field, center, right, size, color, flip=1, turn=0.0, tail=1.1, up=(0, 0, 1)):
    c, n = on(field, np.array(center, float))
    right = unit(np.array(right, float) - n * np.dot(right, n))
    over = unit(np.cross(n, right))
    if over @ np.array(up) < 0:
        over = -over
    s = curl(size * 1.15, tail=tail, flip=flip) @ np.array([[np.cos(turn), np.sin(turn)], [-np.sin(turn), np.cos(turn)]])
    p, normals = on(field, c + s[:, :1] * right + s[:, 1:] * over, 0.02)
    return rope(p, normals, color, 0.036)


def running(field, points, colors, length=0.34, gap=0.16, slant=0.0, r=0.055):
    """Separate stitches along a line. A slant turns them into a whipped edge."""
    p, n = on(field, points, 0.01)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]

    def at(v, t):
        return np.stack([np.interp(t, s, v[:, i]) for i in range(3)], -1)
    out = []
    for i, t in enumerate(np.arange(0.05, s[-1] - length, length + gap)):
        a, b, m = at(p, t), at(p, t + length), unit(at(n, t + length / 2))
        across = np.cross(m, unit(b - a)) * slant * length
        ends, _ = on(field, np.stack([a - across, b + across]), 0.01)
        out.append(dash(ends[0], ends[1], m, colors[i % len(colors)], r))
    return out


class Part:
    def __init__(self):
        self.felt, self.fuzz, self.thread, self.smooth, self.gold = [], [], [], [], []
        self.gloss, self.glass, self.lens, self.eye, self.spark = [], [], [], [], []


def build_head():
    o = Part()
    skull = sculpt(head, (-4, -3.6, 5.4), (4, 3.4, 12.6), 0.115, color_head)
    o.felt.append(skull)
    o.fuzz.append(fuzz(skull, 3800, keep=lambda p: 1 - 0.55 * ramp(1.05, 0.95, disc(p)) * (p[:, 1] < -1)))

    # Whipped stitches around the face and along the brow, up to each ear
    a = np.linspace(-0.55, 1.42, 120)
    for s in (-1, 1):
        rim = np.stack([1.45 + 1.62 * 1.08 * np.cos(a), np.full_like(a, -4.5), 8.7 - 1.88 * 1.08 * np.sin(a)], -1)
        rim = rim[rim[:, 0] > 0.9] * [s, 1, 1]
        o.thread += running(head, cast(head, rim, (0, 1, 0)), RAINBOW, 0.36, 0.05, 0.28 * s)
        x = np.linspace(0.06, 2.85, 60)
        brow = np.stack([x * s, np.full_like(x, -4.5), 10.02 + 0.3 * x + 0.06 * x * x], -1)
        colors = [VIOLET, BLUE, LIME, GREEN, TEAL, PINK, MAGENTA, PURPLE]
        o.thread += running(head, cast(head, brow, (0, 1, 0)), colors, 0.42, 0.02, 0.4 * s)
    x = np.linspace(-1.1, 1.1, 40)
    chin = np.stack([x, np.full_like(x, -4.5), 6.62 + 0.22 * x * x], -1)
    o.thread += running(head, cast(head, chin, (0, 1, 0)), [PURPLE, PINK, ORANGE, GREEN, MAGENTA], 0.32, 0.1, 0.3)

    # Overlapping crown feathers, from the forehead over to the nape
    crown = [(-131, 4), (-113, 5), (-95, 4), (-76, 5), (-58, 4), (-41, 5), (-25, 4), (-10, 3), (4, 2)]
    pads = []
    for row, (angle, n) in enumerate(crown):
        e = np.radians(-angle)
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.93
            p, m = on(head, np.array([x, 0.1 + 2.8 * np.cos(e), 8.75 + 2.9 * np.sin(e)]))
            down = np.cross([1.0, 0, 0], m)
            down = down if e < np.pi / 2 and down[2] < 0 or e >= np.pi / 2 and down[1] > 0 else -down
            forward = angle < -90
            if forward:
                down = -down if down[1] > 0 else down
            pads.append((Pad(p - unit(down) * 0.45, m, down, 1.0, 1.15 if not forward else 0.95, 0.13 if not forward else 0.09, 0.1 if not forward else 0.03), row + i))
    for pad, k in pads:
        o.felt.append(pad.mesh(TAUPE * (0.95 + 0.1 * rng.random()), mix(SHADE, INDIGO, 0.35)))
        o.thread += pad.line(0.32, 0.8, RAINBOW[(k * 3) % 8])
    o.fuzz.append(fuzz(merge(o.felt[1:]), 700, 0.26))

    for s in (-1, 1):
        o.thread += swirl(head, (3.2 * s, -0.7, 9.5), (0, 1, 0), 0.32, PINK, 1)
        o.thread += swirl(head, (3.2 * s, -0.15, 8.95), (0, 1, 0), 0.3, BLUE, -1)
        o.thread += swirl(head, (3.3 * s, -0.2, 7.55), (0, 1, 0), 0.3, TEAL, -1)
        o.thread += swirl(head, (3.2 * s, -0.8, 6.95), (0, 1, 0), 0.34, MAGENTA, -1)
        o.thread += swirl(head, (2.6 * s, 1.7, 9.7), (0, 1, 0), 0.32, PINK, 1)
        o.thread += swirl(head, (1.75 * s, 2.3, 8.1), (-s, 0, 0), 0.32, ORANGE, -1)
        o.thread += swirl(head, (2.0 * s, 2.2, 7.1), (-s, 0, 0), 0.3, PINK, 1)
        o.thread += swirl(head, (0.65 * s, 2.8, 7.2), (-s, 0, 0), 0.28, LIME, 1)

    # Upper beak and glasses
    def upper(p):
        p = MOUTH + (p - MOUTH) / 0.72
        q = np.stack([np.abs(p[..., 0]) * 1.05, p[..., 1], p[..., 2]], -1)
        d = join(cone(q, (0, -2.5, 8.42), (0, -3.05, 8.12), 0.26, 0.4), cone(q, (0, -3.05, 8.12), (0, -3.36, 7.56), 0.38, 0.09), 0.2)
        d = join(d, cone(q, (0.18, -2.85, 8.0), (0.74, -2.42, 7.9), 0.22, 0.07), 0.18)
        nostril = np.linalg.norm(q - np.array([0.2, -3.32, 8.33]), axis=-1)
        return (d + 0.09 * np.exp(-(nostril / 0.085) ** 2)) * 0.72
    o.smooth.append(sculpt(upper, (-1, -3.8, 7.2), (1, -2, 9), 0.06, lambda p, n: mix(BEAK, BEAK * 0.7, ramp(8.1, 7.4, p[..., 2]))))

    a = np.linspace(0, 2 * np.pi, 56, endpoint=False)
    for s in (-1, 1):
        ring = np.stack([1.56 * s + 1.1 * np.cos(a), -3.16 + 0.14 * (np.abs(1.56 * s + 1.1 * np.cos(a)) - 1.0) ** 2 / 1.5, EYE[2] - 0.02 + 1.1 * np.sin(a)], -1)
        o.gold.append(tube(ring, 0.06, GOLD, 8, closed=True))
        middle = ring.mean(0)
        v = np.r_[[middle], ring]
        i = np.arange(56)
        o.lens.append(Mesh(v, np.stack([i * 0, 1 + i, 1 + (i + 1) % 56], -1), np.ones(3), np.repeat([[0, -1.0, 0]], 57, 0)))
        hinge = ring[0] if s > 0 else ring[28]
        side = [hinge, hinge + [0.32 * s, 0.05, 0.02], [3.42 * s, -2.1, 8.9], [3.55 * s, -0.6, 8.95], [3.5 * s, 0.4, 8.95], [3.4 * s, 0.9, 8.75], [3.3 * s, 1.25, 8.4]]
        o.gold.append(tube(smooth(side), 0.055, GOLD, 8))
        o.gold.append(ball(side[-1], 0.085, GOLD, 10, 8))
        o.gold.append(ball(hinge + [0.12 * s, 0.02, 0.01], (0.17, 0.09, 0.1), GOLD, 12, 8))
    x = np.linspace(-0.5, 0.5, 13)
    o.gold.append(tube(np.stack([x, -3.13 - 0.12 * (1 - (x / 0.5) ** 2), 8.85 + 0.17 * (1 - (x / 0.5) ** 2)], -1), 0.06, GOLD, 8))
    return o


def smooth(points, count=40):
    """Catmull-Rom curve through the points."""
    p = np.array(points, float)
    p = np.r_[[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]
    t = np.linspace(0, len(p) - 3 - 1e-6, count)
    i = t.astype(int)
    u = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)


def eyelid(center, low, high, size, color, edge):
    """A strip of a sphere between two angles above the horizon, hinged at the corners of the eye."""
    side, up = np.radians(np.linspace(-88, 88, 25)), np.radians(np.linspace(low, high, 20))
    a, b = np.meshgrid(side, up, indexing='ij')
    n = np.stack([np.sin(a), -np.cos(a) * np.cos(b), np.cos(a) * np.sin(b)], -1).reshape(-1, 3)
    i, j = [q.reshape(-1) for q in np.meshgrid(np.arange(24), np.arange(19), indexing='ij')]
    p, q = i * 20 + j, (i + 1) * 20 + j
    f = np.concatenate([np.stack([p, q, q + 1], -1), np.stack([p, q + 1, p + 1], -1)])
    near = ramp(24, 0, np.abs(np.degrees(b) - edge)).reshape(-1)
    return Mesh(center + n * size, f, mix(color, color * 0.86, near), n)


def rim(center, angle, size, reach=80):
    a, b = np.radians(np.linspace(-reach, reach, 31)), np.radians(angle)
    return center + size * np.stack([np.sin(a), -np.cos(a) * np.cos(b), np.cos(a) * np.sin(b)], -1), np.cos(a)


def build_eyes():
    """Amber eyes, plus the lids that hinge over them. Each returned part turns around the x axis."""
    eyes, upper, lower = Part(), Part(), Part()
    soft = mix(LID, CREAM, 0.65)
    # Pairs of rings keep the edges of the pupil and iris crisp.
    rings = [(0, INK), (35, INK), (36.5, UMBER), (39, AMBER), (47, HONEY), (53.5, HONEY), (57, AMBER), (59.5, UMBER), (61, INK), (70, INK), (85, INK), (100, INK)]
    turn = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    for s in (-1, 1):
        c = EYE * [s, 1, 1]
        w = np.radians([r for r, _ in rings])
        n = np.stack([np.sin(w)[:, None] * np.cos(turn), -np.cos(w)[:, None] * np.ones(72), np.sin(w)[:, None] * np.sin(turn)], -1)
        # The face curves away, so aim each eye outward to center it between its lids.
        out = np.radians(8) * s
        n = n @ np.array([[np.cos(out), np.sin(out), 0], [-np.sin(out), np.cos(out), 0], [0, 0, 1]])
        color = np.stack([k for _, k in rings])[:, None] * np.ones((1, 72, 1))
        streak = 1 + 0.16 * np.sin(turn * 18 + 2 * np.sin(turn * 5)) * np.array([37 < r < 59 for r, _ in rings])[:, None]
        # Light falls through the iris and pools low, opposite the highlight.
        pool = 1 - 0.28 * np.sin(turn) * np.array([37 < r < 59 for r, _ in rings])[:, None]
        color = color * (streak * pool)[..., None]
        color = color / np.maximum(1, color.max(-1, keepdims=True))  # brighten without drifting to green
        i, j = [q.reshape(-1) for q in np.meshgrid(np.arange(len(rings) - 1), np.arange(72), indexing='ij')]
        a, b, k = i * 72 + j, (i + 1) * 72 + j, (j + 1) % 72
        f = np.concatenate([np.stack([a, (i + 1) * 72 + k, i * 72 + k], -1), np.stack([a, b, (i + 1) * 72 + k], -1)])
        eyes.eye.append(Mesh(c + n.reshape(-1, 3) * EYE_SIZE, f, color.reshape(-1, 3), n.reshape(-1, 3)))
        for x, z, r in ((-0.31, 0.34, 0.2), (0.3, -0.3, 0.095)):
            front = unit(np.array([x, -np.sqrt(EYE_SIZE ** 2 - x * x - z * z), z]))
            across = unit(np.cross(front, [0, 0, 1.0]))
            eyes.spark.append(ball(c + front * EYE_SIZE, (r, r, 0.012), np.ones(3), 20, 8, np.stack([across, np.cross(front, across), front])))

        upper.felt.append(eyelid(c, LID_OPEN, LID_OPEN + 107, EYE_SIZE * 1.04, soft, LID_OPEN))
        path, k = rim(c, LID_OPEN, EYE_SIZE * 1.04)
        upper.gloss.append(tube(path, 0.022 + 0.05 * k ** 0.7, INK, 8))
        lower.felt.append(eyelid(c, LID_LOW - 112, LID_LOW, EYE_SIZE * 1.03, soft, LID_LOW))
        path, k = rim(c, LID_LOW - 2, EYE_SIZE * 1.03)
        lower.felt.append(tube(path, 0.02 + 0.02 * k, mix(LID, CREAM, 0.8), 8))
    return eyes, upper, lower


def build_jaw():
    o = Part()

    def lower(p):
        p = MOUTH + (p - MOUTH) / 0.9
        q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
        d = join(cone(q, (0.0, -3.0, 7.42), (0.0, -2.5, 7.5), 0.17, 0.3), cone(q, (0.1, -3.0, 7.42), (0.6, -2.78, 7.72), 0.16, 0.075), 0.12)
        # The corners curl up into a smile.
        d = join(d, cone(q, (0.6, -2.78, 7.72), (0.78, -2.64, 8.0), 0.075, 0.035), 0.08)
        hollow = ellipsoid(p, (0, -2.85, 7.9), (0.56, 0.62, 0.4))
        return np.maximum(d, -hollow) * 0.9
    o.smooth.append(sculpt(lower, (-1, -3.6, 6.9), (1, -2, 8.2), 0.05, lambda p, n: mix(BEAK, BEAK * 0.6, ramp(7.35, 7.6, p[..., 2]))))
    o.smooth.append(ball((0, -2.78, 7.64), (0.27, 0.32, 0.11), hexed('d0696f'), 14, 10))
    return o


def build_torso():
    o = Part()
    body = sculpt(torso, (-3.5, -3.5, 0.6), (3.5, 3.5, 7.8), 0.14, color_torso)
    o.felt.append(body)
    o.fuzz.append(fuzz(body, 1800))
    rows = [  # height of each row's root, feathers, stitch colors
        (3.4, 6, [BLUE, PURPLE, VIOLET, MAGENTA, PURPLE, VIOLET], [MAGENTA, BLUE, MAGENTA, MAGENTA, PURPLE, PURPLE]),
        (4.2, 5, [TEAL, GREEN, LIME, BLUE, TEAL], [TEAL, GREEN, GREEN, TEAL, BLUE]),
        (4.95, 6, [ORANGE, YELLOW, YELLOW, YELLOW, YELLOW, ORANGE], [ORANGE, ORANGE, YELLOW, ORANGE, YELLOW, ORANGE]),
        (5.65, 5, [PINK, PINK, ORANGE, ORANGE, PINK], [PINK, PINK, PINK, MAGENTA, PINK]),
        (6.25, 6, [GREEN, BLUE, VIOLET, YELLOW, PURPLE, GREEN], []),
    ]
    first = len(o.felt)
    for z, n, arcs, stems in rows:
        for i in range(n):
            a = (i - (n - 1) / 2) * 0.355
            p = cast(torso, np.array([6 * np.sin(a), -6 * np.cos(a), z]), (-np.sin(a), np.cos(a), 0))
            normal = gradient(torso, p)
            pad = Pad(p + normal * 0.02, normal, (0, 0, -1), 1.2, 1.32, 0.19, 0.17)
            o.felt.append(pad.mesh(mix(CREAM, OAT, 0.12 + 0.2 * rng.random()), OAT * 0.93))
            o.thread += pad.arc(arcs[i])
            if stems:
                o.thread += pad.line(0.3, 0.62, stems[i])
    for z, n, colors in [(4.2, 3, [MAGENTA, BLUE, PINK]), (5.15, 4, [PINK, BLUE, VIOLET, PINK])]:
        for i in range(n):
            a = (i - (n - 1) / 2) * 0.33
            p = cast(torso, np.array([6 * np.sin(a), 6 * np.cos(a), z + 0.9]), (-np.sin(a), -np.cos(a), 0))
            normal = gradient(torso, p)
            pad = Pad(p, normal, (0, 0, -1), 1.05, 1.45, 0.17, 0.13)
            o.felt.append(pad.mesh(TAUPE, SHADE))
            o.thread += pad.line(0.2, 0.78, colors[i]) + pad.barbs([hexed('a5835f')])
    o.fuzz.append(fuzz(merge(o.felt[first:]), 1100, 0.24))
    for s in (-1, 1):
        for x, z, size, color, flip in [(2.15, 2.25, 0.3, BLUE, 1), (1.65, 2.0, 0.3, PINK, 1), (1.0, 1.75, 0.27, YELLOW, 1), (2.15, 6.15, 0.24, TEAL, -1)]:
            p = cast(torso, np.array([x * s, -6, z]), (0, 1, 0))
            o.thread += swirl(torso, p, (s, 0, 0), size, color if s < 0 or color is not YELLOW else BLUE, -flip)
        for x, z, size, color, flip in [(1.95, 5.9, 0.3, ORANGE, 1), (2.05, 5.2, 0.28, ORANGE, -1), (1.75, 4.3, 0.3, BLUE, 1), (0.85, 3.95, 0.3, MAGENTA, -1), (0.95, 2.95, 0.32, BLUE, -1)]:
            p = cast(torso, np.array([x * s, 6, z]), (0, -1, 0))
            o.thread += swirl(torso, p, (s, 0, 0), size, color, flip)
        for k, (colors, off) in enumerate([([MAGENTA], 0), ([LIME, GREEN], 0.22), ([BLUE], -0.3)]):
            t = np.linspace(0, 1, 40)
            a = (1.12 + off * 0.5 + 0.95 * t) * s
            z = 4.7 + off - 2.3 * np.sin(t * np.pi / 2) - (0.25 if k == 2 else 0)
            line = np.stack([5 * np.sin(a), -5 * np.cos(a), z], -1)
            o.thread += running(torso, cast(torso, line, np.stack([-np.sin(a), np.cos(a), a * 0], -1)), colors, 0.3, 0.12, r=0.042)
    return o


def build_tail():
    o = Part()
    down = np.array([0, 0.62, -0.78])
    normal = np.array([0, 0.78, 0.62])
    colors = [[BLUE, VIOLET], [PURPLE, ORANGE], [YELLOW, PURPLE, TEAL], [PINK, ORANGE], [BLUE, MAGENTA]]
    for i in (0, 4, 1, 3, 2):
        s = (i - 2) / 2
        pad = Pad((s * 1.15, 2.45 - 0.2 * abs(s), 3.0 - 0.1 * abs(s)), normal + [0.35 * s, 0, 0], down + [0.22 * s, 0, 0], 0.95, 2.75 - 0.4 * abs(s), 0.2, 0)
        o.felt.append(pad.mesh(TAUPE, mix(SHADE, INDIGO, 0.3)))
        o.thread += pad.line(0.25, 0.88, colors[i][0]) + pad.barbs(colors[i], 0.5, 0.85, 4)
    for i in range(5):
        s = (i - 2) / 2
        pad = Pad((s * 1.6, 2.62 - 0.45 * s * s, 3.35), normal + [0.6 * s, 0, 0], down, 0.95, 1.05, 0.2, 0.1)
        o.felt.append(pad.mesh(TAUPE, SHADE))
    o.fuzz.append(fuzz(merge(o.felt), 500, 0.26))
    return o


def build_legs():
    o = Part()
    leg = sculpt(legs, (-2.8, -1.5, 0.3), (2.8, 1.5, 3), 0.13, lambda p, n: mix(OAT, CREAM, 0.4 + 0.3 * lumps(p, 2)))
    o.felt.append(leg)
    o.fuzz.append(fuzz(leg, 700, 0.3, keep=lambda p: p[:, 2] < 2.2))
    for s in (-1, 1):
        ankle = np.array([1.62 * s, 0.05, 0.62])
        tips = [(-0.72, -1.25), (0.0, -1.55), (0.72, -1.2), (0.05, 0.95)]

        def foot(p):
            d = cone(p, ankle, ankle + [0, 0, 0.5], 0.42, 0.4)
            for x, y in tips:
                end = ankle + [x * s, y, -0.38]
                mid = ankle + [x * s * 0.55, y * 0.5, -0.08]
                d = join(d, join(cone(p, ankle, mid, 0.34, 0.27), cone(p, mid, end, 0.27, 0.24), 0.08), 0.12)
            return d + 0.018 * np.sin(np.hypot(p[..., 0] - ankle[0], p[..., 1] - ankle[1]) * 26)
        o.felt.append(sculpt(foot, ankle - [1.4, 2.1, 0.75], ankle + [1.4, 1.6, 1.1], 0.09, lambda p, n: mix(FOOT, FOOT * 0.8, 0.5 + 0.5 * lumps(p, 5))))
        for x, y in tips:
            away = unit(np.array([x * s, y, 0]))
            base = ankle + [x * s, y, -0.36]
            o.smooth.append(tube(smooth([base, base + away * 0.24 + [0, 0, 0.06], base + away * 0.42 + [0, 0, -0.03], base + away * 0.54 + [0, 0, -0.2]], 9), np.array([0.2, 0.2, 0.19, 0.17, 0.145, 0.115, 0.08, 0.045, 0.01]), CLAW, 12))
    return o


def build_wing(s, phone):
    """s is the side. The thumb is up on -1, the phone is in 1."""
    o = Part()
    wrist = np.array([4.75 * s, -1.55, 5.0]) if phone else np.array([3.35 * s, -2.35, 4.75])
    elbow = np.array([4.1 * s, -0.4, 4.7]) if phone else np.array([3.85 * s, -0.9, 4.5])

    def arm(p):
        lean = p - np.array([3.35 * s, 0.75, 4.95])
        lean = np.stack([lean[..., 0] + 0.38 * s * lean[..., 2], lean[..., 1], lean[..., 2]], -1)
        d = ellipsoid(lean, (0, 0, 0), (0.62, 1.55, 1.75))
        d = join(d, cone(p, (2.95 * s, 0.1, 5.95), elbow, 0.75, 0.62), 0.4)
        return join(d, cone(p, elbow, wrist, 0.6, 0.5), 0.3) - 0.03 * lumps(p, 1.8)
    m = sculpt(arm, (min(1.8 * s, 5.8 * s), -3.4, 2.6), (max(1.8 * s, 5.8 * s), 3, 7.3), 0.13, lambda p, n: mix(TAUPE, SHADE, 0.35 + 0.35 * lumps(p, 2.2)))
    o.felt.append(m)
    rows = [  # root height, feathers, width, length, stitches
        (4.35, [-0.35, 0.35, 1.05, 1.72], 0.95, 2.0, [RED, ORANGE, RED, PINK], [ORANGE, GREEN, BLUE]),
        (5.15, [-0.65, 0.05, 0.75, 1.42, 2.0], 0.92, 1.5, [YELLOW, GREEN, GREEN, LIME, YELLOW], [LIME, GREEN]),
        (5.95, [-0.45, 0.25, 0.92, 1.55], 0.86, 1.15, [VIOLET, BLUE, BLUE, BLUE], [TEAL]),
    ]
    for z, ys, w, l, stems, barbs in rows:
        for i, y in enumerate(ys):
            p = cast(arm, np.array([7.0 * s, y, z]), (-s, 0, 0))
            normal = unit(gradient(arm, p) * [1, 0.6, 0.3])
            pad = Pad(p, normal, (0.12 * s, 0.24, -1), w, l, 0.2, 0.06)
            o.felt.append(pad.mesh(mix(TAUPE, INDIGO, 0.12), mix(SHADE, INDIGO, 0.6)))
            o.thread += pad.line(0.22, 0.82, stems[i]) + pad.barbs(barbs, 0.5, 0.82, 3)
    for y, color, flip in [(-0.55, ORANGE, 1), (0.2, ORANGE, -1), (0.95, PINK, 1)]:
        o.thread += swirl(arm, cast(arm, np.array([6 * s, y, 6.45]), (-s, 0, -0.25)), (0, 1, 0), 0.24, color, flip)
    o.fuzz.append(fuzz(merge(o.felt), 1300, 0.28))

    if phone:
        center = np.array([4.35 * s, -2.55, 6.25])
        tilt = np.radians(9) * s
        right = unit([np.cos(tilt), 0.22 * s, -np.sin(tilt)])
        up = unit(np.array([np.sin(tilt), 0.12, np.cos(tilt)]))
        up = unit(up - right * (up @ right))
        front = np.cross(right, up)

        def local(x, y, z):
            return center + right * x + up * y + front * z
        palm = local(1.05 * s, -0.95, -0.45)

        def hand(p):
            d = join(ellipsoid(p, palm, (0.6, 0.45, 0.85)), cone(p, wrist, palm, 0.5, 0.5), 0.3)
            for k in range(3):
                y = -0.3 - 0.52 * k
                knuckle = local(1.4 * s, y, 0.0)
                d = join(d, join(cone(p, palm, knuckle, 0.3, 0.29), cone(p, knuckle, local(1.0 * s, y - 0.02, 0.36), 0.28, 0.24), 0.08), 0.07)
            return d - 0.015 * lumps(p, 3)
        for k in range(3):
            y = -0.32 - 0.52 * k
            o.smooth.append(ball(local(0.82 * s, y, 0.4), (0.3, 0.13, 0.19), NAIL, 16, 10, frame=np.stack([right, front, up])))
        # Rounded slab with a soft iridescent screen
        half, r = np.array([1.08, 1.85]), 0.22
        corner = np.linspace(0, np.pi / 2, 7)
        edge = np.concatenate([
            np.stack([sx * (half[0] - r) + r * np.cos(corner + q), sy * (half[1] - r) + r * np.sin(corner + q)], -1)
            for sx, sy, q in [(1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, 1.5 * np.pi)]])
        rim = local(edge[:, :1], edge[:, 1:], 0.0)
        o.smooth.append(tube(rim, 0.065, hexed('d9d6ea'), 8, closed=True))
        for z in (0.05, -0.05):
            gx, gy = np.meshgrid(np.linspace(0, 1, 9), np.arange(len(edge)), indexing='ij')
            flat = edge[gy.reshape(-1)] * gx.reshape(-1, 1)
            u, w = flat[:, 0] / half[0] * s, flat[:, 1] / half[1]
            c = mix(hexed('7fb0e8'), hexed('8f7df0'), ramp(-0.5, 0.4, u))
            c = mix(c, hexed('e58ad8'), ramp(0.1, 1, u) * ramp(-0.2, 0.9, w))
            c = mix(c, hexed('e9b7a0'), 0.8 * ramp(0.1, -0.5, w) * ramp(0.9, -0.6, u))
            c = mix(c, hexed('8fe0c0'), ramp(-0.2, -0.9, w) * ramp(-0.5, 0.8, u))
            n = len(edge)
            i, j = [q.reshape(-1) for q in np.meshgrid(np.arange(8), np.arange(n), indexing='ij')]
            f = np.concatenate([np.stack([i * n + j, i * n + n + j, i * n + n + (j + 1) % n], -1), np.stack([i * n + j, i * n + n + (j + 1) % n, i * n + (j + 1) % n], -1)])
            o.glass.append(Mesh(local(flat[:, :1], flat[:, 1:], z), f if z > 0 else f[:, ::-1], c, np.repeat([front * np.sign(z)], len(flat), 0)))
        reach = (palm - 1.6, palm + 1.7)
    else:
        palm = np.array([3.2 * s, -2.75, 4.85])
        inward = np.array([-s, 0.0, 0.0])

        def hand(p):
            d = join(ellipsoid(p, palm, (0.55, 0.52, 0.8)), cone(p, wrist, palm, 0.5, 0.5), 0.3)
            for k in range(4):
                z = 5.32 - 0.36 * k
                outer = np.array([3.45 * s, -3.12, z])
                d = join(d, cone(p, outer, outer + inward * (0.75 - 0.04 * k) + [0, 0.08, 0], 0.235, 0.215), 0.05)
            thumb = np.array([3.2 * s, -2.85, 5.45])
            return join(d, cone(p, thumb, thumb + [0.02 * s, -0.02, 0.62], 0.27, 0.25), 0.12) - 0.015 * lumps(p, 3)
        o.smooth.append(ball((3.21 * s, -2.89, 6.35), (0.23, 0.22, 0.44), NAIL, 18, 12))
        reach = (palm - 1.5, palm + 1.9)
    o.felt.append(sculpt(hand, *reach, 0.085, lambda p, n: mix(SKIN, SKIN * 0.82, 0.5 + 0.5 * lumps(p, 4))))
    o.fuzz.append(fuzz(o.felt[-1], 420, 0.2))
    return o


# Shading

def occlusion(job):
    from mathutils import Vector
    points, normals, rays = job
    out = np.ones(len(points))
    for i, (p, n) in enumerate(zip(points, normals)):
        near = 0.0
        for r in rays:
            d = r if r @ n > 0 else -r
            hit = TREE.ray_cast(Vector(p + n * 0.05), Vector(d), 1.6)[3]
            if hit is not None:
                near += (1 - hit / 1.6) * (d @ n)
        out[i] = near
    return out / (len(rays) * 0.5)


def shade(parts):
    """Darken the creases once, in the rest pose, so the felt keeps its depth in any light."""
    global TREE
    import bpy  # noqa: F401  (provides mathutils)
    from mathutils.bvhtree import BVHTree
    # The lids slide out from under the brow, so they keep their own even tone.
    lids = [parts.pop(name) for name in ('Eyes', 'UpperLids', 'LowerLids')]
    solid = merge([Mesh(m.v, m.f, m.c, m.n) for o in parts.values() for m in o.felt + o.smooth] + lids[0].eye)
    TREE = BVHTree.FromPolygons(solid.v.tolist(), solid.f.tolist())
    rays = unit(rng.normal(size=(20, 3)))
    meshes = [m for o in parts.values() for m in o.felt + o.smooth + o.fuzz + o.thread]
    v, n = np.concatenate([m.v for m in meshes]), np.concatenate([m.n for m in meshes])
    chunks = np.array_split(np.arange(len(v)), 32)
    with get_context('fork').Pool(4) as pool:
        ao = np.concatenate(pool.map(occlusion, [(v[c], n[c], rays) for c in chunks]))
    i = 0
    for o in parts.values():
        for group, strength in ((o.felt, 1.0), (o.smooth, 0.7), (o.fuzz, 0.8), (o.thread, 0.4)):
            for m in group:
                k = np.clip(1 - strength * ao[i:i + len(m.v)], 0.26, 1)[:, None]
                m.c = m.c * k ** np.array([0.92, 1.0, 0.94])
                i += len(m.v)
    parts.update(zip(('Eyes', 'UpperLids', 'LowerLids'), lids))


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


# Animation. Angles are degrees around the glTF axes: x nods, y turns, z tilts.

def quat(x, y, z):
    x, y, z = np.radians([x, y, z]) / 2
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz]


def clips():
    def wave(t, speed=1.0, phase=0.0):
        return np.sin(2 * np.pi * (t * speed + phase))

    def bump(t, a, b, c, d):
        return ramp(a, b, t) * (1 - ramp(c, d, t))

    def lids(t, blinks=(), smile=0.0, rest=0.0):
        """Degrees the upper and lower lids close by. A smile lifts the lower lid until they meet in an arch."""
        shut = max([max(0, 1 - abs(t - at) / 0.03) for at in blinks], default=0) * (1 - smile)
        return dict(lids=(max(rest, (LID_OPEN + 23) * shut, (LID_OPEN - 21) * smile), max((-29 - LID_LOW) * shut, (19 - LID_LOW) * smile)))

    def idle(t):
        return dict(gaze=0, **lids(t, (0.28, 0.76, 0.84)), lift=0, breath=0.012 * wave(t, 2), head=(1.5 * wave(t, 2, 0.1), 5 * wave(t), 3 * wave(t, 1, 0.2)),
                    jaw=6 + 2 * wave(t, 2), thumb=(0, 0, 2.5 * wave(t, 2, 0.15)), phone=(1.5 * wave(t, 2), 0, -2 * wave(t, 2, 0.1)), tail=(3 * wave(t, 2), 4 * wave(t), 0))

    def greet(t):
        up = bump(t, 0, 0.22, 0.74, 1)
        return dict(gaze=0, **lids(t, (0.5,)), lift=0.35 * up * abs(wave(t, 1.5)), breath=0.02 * wave(t, 3) * up, head=(-5 * up, 0, 9 * up + 3 * wave(t, 3) * up),
                    jaw=12 * up, thumb=(-22 * up, 0, -(24 * up + 11 * wave(t, 4) * up)), phone=(0, 0, 8 * up), tail=(8 * wave(t, 4) * up, 0, 0))

    def talk(t):
        return dict(gaze=0, **lids(t, (0.2, 0.7)), lift=0, breath=0.012 * wave(t, 2), head=(2.5 * wave(t, 3), 4 * wave(t), 3 * wave(t, 2, 0.3)),
                    jaw=9 + 6 * wave(t, 6) + 4 * wave(t, 9, 0.2), thumb=(-5 + 4 * wave(t, 2), 0, -4 - 4 * wave(t, 3)), phone=(3 * wave(t, 2, 0.4), 0, 3 * wave(t, 1)), tail=(2 * wave(t, 2), 0, 0))

    def think(t):
        return dict(gaze=15, **lids(t, (0.6,)), lift=0, breath=0.012 * wave(t, 2), head=(6 + 1.5 * wave(t, 2), 20 + 3 * wave(t), -7 + 2 * wave(t, 1, 0.2)),
                    jaw=0, thumb=(0, 0, 2 * wave(t, 2)), phone=(-7 + 2 * wave(t, 2), 0, -5 + 1.5 * wave(t)), tail=(0, 5 * wave(t, 2), 0))

    def celebrate(t):
        up = bump(t, 0, 0.12, 0.86, 1)
        return dict(gaze=0, **lids(t, smile=up), lift=1.1 * up * abs(wave(t, 1.5)), breath=-0.05 * up * wave(t, 3, 0.25), head=(-7 * up, 0, 7 * wave(t, 1.5) * up),
                    jaw=14 * up, thumb=(-12 * up, 0, -(38 * up + 10 * wave(t, 3) * up)), phone=(-8 * up, 0, 26 * up + 8 * wave(t, 3) * up), tail=(10 * wave(t, 3) * up, 0, 0))
    return [('Idle', 5.0, idle), ('Greet', 2.6, greet), ('Talk', 3.0, talk), ('Think', 4.0, think), ('Celebrate', 2.2, celebrate)]


def main(path):
    parts = dict(Legs=build_legs(), Torso=build_torso(), Tail=build_tail(), Head=build_head(), Jaw=build_jaw(),
                 ThumbWing=build_wing(-1, False), PhoneWing=build_wing(1, True))
    parts.update(zip(('Eyes', 'UpperLids', 'LowerLids'), build_eyes()))
    shade(parts)
    glb = Glb()
    with tempfile.TemporaryDirectory() as folder:
        color, normal = [glb.texture(p) for p in felt_maps(folder)]
    rough = dict(metallicFactor=0)
    sheen = {'KHR_materials_sheen': dict(sheenColorFactor=[0.2, 0.18, 0.19], sheenRoughnessFactor=0.55)}
    glb.doc['extensionsUsed'] = ['KHR_materials_sheen']
    materials = dict(
        felt=glb.material(name='Felt', extensions=sheen, normalTexture=dict(index=normal, scale=1.3),
                          pbrMetallicRoughness=dict(rough, roughnessFactor=0.97, baseColorTexture=dict(index=color))),
        fuzz=glb.material(name='Fibres', doubleSided=True, pbrMetallicRoughness=dict(rough, roughnessFactor=1)),
        thread=glb.material(name='Thread', pbrMetallicRoughness=dict(rough, roughnessFactor=0.5)),
        smooth=glb.material(name='Horn', pbrMetallicRoughness=dict(rough, roughnessFactor=0.42)),
        gold=glb.material(name='Gold', pbrMetallicRoughness=dict(metallicFactor=1, roughnessFactor=0.24)),
        gloss=glb.material(name='Lashes', pbrMetallicRoughness=dict(rough, roughnessFactor=0.2)),
        eye=glb.material(name='Eyes', pbrMetallicRoughness=dict(rough, roughnessFactor=0.28)),
        spark=glb.material(name='Highlights', emissiveFactor=[1, 1, 1], pbrMetallicRoughness=dict(rough, roughnessFactor=1)),
        glass=glb.material(name='Phone', alphaMode='BLEND', pbrMetallicRoughness=dict(rough, roughnessFactor=0.15, baseColorFactor=[1, 1, 1, 0.55])),
        lens=glb.material(name='Lenses', alphaMode='BLEND', doubleSided=True, pbrMetallicRoughness=dict(rough, roughnessFactor=0.05, baseColorFactor=[1, 1, 1, 0.07])),
    )
    tree = {  # parent, pivot
        'Owl': (None, (0, 0, 0)), 'Legs': ('Owl', (0, 0, 0)), 'Torso': ('Owl', (0, 0, 1.2)), 'Tail': ('Torso', (0, 2.2, 3.1)),
        'Head': ('Torso', (0, 0.2, 6.5)), 'Jaw': ('Head', (0, -2.45, 7.75)),
        'Eyes': ('Head', (0, *EYE[1:])), 'UpperLids': ('Head', (0, *EYE[1:])), 'LowerLids': ('Head', (0, *EYE[1:])),
        'ThumbWing': ('Torso', (-2.8, 0.3, 6.1)), 'PhoneWing': ('Torso', (2.8, 0.3, 6.1)),
    }
    names = list(tree)
    rest = {}
    triangles = 0
    for name, (parent, pivot) in tree.items():
        base = np.array(tree[parent][1] if parent else (0, 0, 0))
        rest[name] = yup(np.array(pivot, float) - base)
        node = dict(name=name, translation=rest[name].tolist(), children=[names.index(k) for k in names if tree[k][0] == name])
        if not node['children']:
            del node['children']
        if name in parts:
            primitives = []
            for kind, material in materials.items():
                group = getattr(parts[name], kind)
                if not group:
                    continue
                m = merge(group)
                if kind == 'felt':
                    m = box_uv(m)
                m.v = m.v - np.array(pivot)
                triangles += len(m.f)
                primitives.append(glb.primitive(m, material))
            glb.doc['meshes'].append(dict(name=name, primitives=primitives))
            node['mesh'] = len(glb.doc['meshes']) - 1
        glb.doc['nodes'].append(node)

    for name, length, pose in clips():
        times = np.linspace(0, length, int(length * 15) + 1)
        poses = [pose(t / length) for t in times]
        clock = glb.accessor(times, 'SCALAR', 5126, bounds=True)
        tracks = [('Owl', 'translation', [rest['Owl'] + [0, p['lift'], 0] for p in poses]),
                  ('Torso', 'scale', [[1 - p['breath'] * 0.6, 1 + p['breath'], 1 - p['breath'] * 0.6] for p in poses]),
                  ('Head', 'rotation', [quat(*p['head']) for p in poses]),
                  ('Jaw', 'rotation', [quat(p['jaw'], 0, 0) for p in poses]),
                  ('Eyes', 'rotation', [quat(-p['gaze'], 0, 0) for p in poses]),
                  ('UpperLids', 'rotation', [quat(p['lids'][0], 0, 0) for p in poses]),
                  ('LowerLids', 'rotation', [quat(-p['lids'][1], 0, 0) for p in poses]),
                  ('ThumbWing', 'rotation', [quat(*p['thumb']) for p in poses]),
                  ('PhoneWing', 'rotation', [quat(*p['phone']) for p in poses]),
                  ('Tail', 'rotation', [quat(*p['tail']) for p in poses])]
        animation = dict(name=name, channels=[], samplers=[])
        for node, target, values in tracks:
            kind = 'VEC4' if target == 'rotation' else 'VEC3'
            animation['samplers'].append(dict(input=clock, output=glb.accessor(np.array(values), kind, 5126)))
            animation['channels'].append(dict(sampler=len(animation['samplers']) - 1, target=dict(node=names.index(node), path=target)))
        glb.doc['animations'].append(animation)
    glb.save(path)
    print(f'{path}: {triangles:,} triangles, {os.path.getsize(path) / 1e6:.1f} MB')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'owl.glb')
