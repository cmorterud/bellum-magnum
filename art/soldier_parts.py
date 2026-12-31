"""What a soldier wears, piece by piece: the same pieces, joints and sizes as
the shapes made in code (src/character-geometry.ts), each in its unit box.

Each piece is a fine sheet round the limb, with its folds drawn on it one by
one: where a tailor's cloth is pulled and where it bunches. The fine sheet then
gives its folds to a coarse one: its shape, its way of catching the light
(normals) and, on the tunic, its shade."""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc
from glbfile import Glb
from kit import to_blender

UPPER, FORE = 0.34, 0.36  # armLengths in src/weapons.ts
TAU = 2 * math.pi


def ease(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bump(x, w):
    return math.exp(-((x / w) ** 2))


def through(keys, x):
    """A smooth line through (place, value) pairs."""
    if x <= keys[0][0]:
        return keys[0][1]
    for i in range(len(keys) - 1):
        a, b = keys[i], keys[i + 1]
        if x <= b[0]:
            p, q = keys[max(0, i - 1)], keys[min(len(keys) - 1, i + 2)]
            t = (x - a[0]) / (b[0] - a[0])
            m = (b[1] - p[1]) / (b[0] - p[0]) * (b[0] - a[0])
            n = (q[1] - a[1]) / (q[0] - a[0]) * (b[0] - a[0])
            return (2 * t**3 - 3 * t * t + 1) * a[1] + (t**3 - 2 * t * t + t) * m + (3 * t * t - 2 * t**3) * b[1] + (t**3 - t * t) * n
    return keys[-1][1]


def tube(name, at, cols, rows, start=0.0):
    """A sheet round a limb: at(u, v) in metres, u once round it from +x over +z, v from bottom to top.
    Its texture begins at `start`."""
    verts = [to_blender(at((c / cols + start) % 1, r / rows)) for r in range(rows + 1) for c in range(cols)]
    faces = [
        ((r - 1) * cols + c, r * cols + c, r * cols + (c + 1) % cols, (r - 1) * cols + (c + 1) % cols)
        for r in range(1, rows + 1)
        for c in range(cols)
    ]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    layer = me.uv_layers.new(name="UVMap")
    for f in me.polygons:
        r, c = f.index // cols, f.index % cols
        for li, (dc, dr) in zip(f.loop_indices, ((0, 0), (0, 1), (1, 1), (1, 0))):
            layer.data[li].uv = ((c + dc) / cols, (r + dr) / rows)
    return ob


def ovals(size, wide, deep, square=1.0, centre=lambda y: 0.0):
    """at(u, v) for a limb: half widths over its height, in the unit box of `size`."""

    def at(u, v):
        a, y = u * TAU, v - 0.5
        c, s = math.cos(a), math.sin(a)
        return (
            through(wide, y) * math.copysign(abs(c) ** square, c) * size[0],
            y * size[1],
            (through(deep, y) * math.copysign(abs(s) ** square, s) + centre(y)) * size[2],
        )

    return at


class Fold:
    """A crease along (u, v) points, u once round the limb. `wide` and `deep` in
    metres; the cloth it takes stands up beside it, on the `lean` side."""

    def __init__(self, points, wide=0.016, deep=0.008, lean=1.0):
        self.points, self.wide, self.deep, self.lean = points, wide, deep, lean

    def line(self, steps=24):
        n = len(self.points) - 1
        keys = [(i / n, p) for i, p in enumerate(self.points)]
        return [(through([(k, p[0]) for k, p in keys], i / steps), through([(k, p[1]) for k, p in keys], i / steps)) for i in range(steps + 1)]


def creased(at, folds, steps=24):
    """`at` with the folds in it, and how deep in a crease each place lies."""
    drawn = []
    for f in folds:
        line = [Vector(at(u % 1, min(1, max(0, v)))) for u, v in f.line(steps)]
        drawn.append((f, line))

    def out(u, v):
        p = Vector(at(u, v))
        n = (Vector(at((u + 0.002) % 1, v)) - Vector(at((u - 0.002) % 1, v))).cross(Vector(at(u, min(1, v + 0.002))) - Vector(at(u, max(0, v - 0.002))))
        n.normalize()
        if n.x * p.x + n.z * p.z < 0:
            n = -n
        push = low = 0.0
        for f, line in drawn:
            best, side, along = 9.0, 0.0, 0.0
            for i in range(len(line) - 1):
                a, d = line[i], line[i + 1] - line[i]
                t = min(1, max(0, (p - a).dot(d) / (d.length_squared or 1)))
                gap = p - (a + d * t)
                if gap.length < best:
                    best, along = gap.length, (i + t) / (len(line) - 1)
                    side = gap.dot(n.cross(d).normalized()) if d.length else 0
            # Pinched at its root, running out to nothing at its end.
            w = f.wide * (0.55 + 0.6 * along)
            k = f.deep * ease(0, 0.12, along) * (1 - ease(0.55, 1, along)) if len(f.points) < 9 else f.deep
            if best > 4 * w:
                continue
            crease = math.exp(-((best / w) ** 2))
            beside = math.exp(-(((side * f.lean - 1.7 * w) / (1.1 * w)) ** 2)) * math.exp(-(max(0, best - abs(side)) / w) ** 2)
            push += k * (0.9 * beside - crease)
            low += k / 0.008 * crease
        return p + n * push, min(1, low)

    return out


def cloth(name, size, wide, deep, folds, *, cols=72, rows=80, square=1.0, centre=lambda y: 0.0, at=None, start=0.0):
    at = at or ovals(size, wide, deep, square, centre)
    bent = creased(at, folds)
    low = []

    def place(u, v):
        p, k = bent(u % 1, v)
        low.append(k)
        return p

    ob = tube(name, place, cols, rows, start)
    return {"fine": ob, "low": low, "size": size, "at": bent}


# u: 0 the man's right (+x), 0.25 his back, 0.5 his left, 0.75 his front. An
# elbow's inside is its front, a knee's its back.
def sleeve():
    """From the shoulder down. It runs up into the shoulder, so no ball of cloth shows there."""
    return cloth(
        "sleeve",
        (0.14, UPPER + 0.045, 0.15),
        [(-0.5, 0.38), (-0.4, 0.44), (-0.12, 0.44), (0.2, 0.5), (0.38, 0.55), (0.5, 0.5)],
        [(-0.5, 0.41), (-0.4, 0.47), (-0.12, 0.45), (0.2, 0.5), (0.38, 0.54), (0.5, 0.48)],
        [
            Fold([(0.74, 0.1), (0.95, 0.16), (1.18, 0.27)], 0.017, 0.011),
            Fold([(0.76, 0.12), (0.58, 0.2), (0.36, 0.34)], 0.017, 0.011, -1),
            Fold([(0.72, 0.2), (0.9, 0.3), (1.08, 0.46)], 0.016, 0.008),
            Fold([(0.7, 0.03), (0.45, 0.06), (0.25, 0.12)], 0.013, 0.008, -1),
            Fold([(0.62, 0.88), (0.74, 0.74), (0.9, 0.62)], 0.018, 0.008, -1),
            Fold([(0.38, 0.9), (0.26, 0.76), (0.12, 0.6)], 0.018, 0.008),
        ],
    )


def foresleeve():
    return cloth(
        "foresleeve",
        (0.116, FORE, 0.126),
        [(-0.5, 0.37), (-0.42, 0.45), (-0.3, 0.43), (0.05, 0.5), (0.32, 0.55), (0.5, 0.47)],
        [(-0.5, 0.37), (-0.42, 0.45), (-0.3, 0.42), (0.05, 0.49), (0.32, 0.54), (0.5, 0.47)],
        [
            Fold([(0.75, 0.9), (0.95, 0.83), (1.2, 0.7)], 0.015, 0.01, -1),
            Fold([(0.76, 0.86), (0.55, 0.76), (0.34, 0.6)], 0.015, 0.01),
            Fold([(0.7, 0.76), (0.88, 0.62), (1.02, 0.44)], 0.015, 0.007, -1),
            Fold([(0.2, 0.17), (0.45, 0.13), (0.72, 0.19)], 0.012, 0.007),
            Fold([(0.65, 0.1), (0.9, 0.14), (1.12, 0.11)], 0.012, 0.007),
            Fold([(0.4, 0.42), (0.55, 0.3), (0.62, 0.2)], 0.013, 0.005),
        ],
    )


def breech():
    """Full in the thigh, drawn in over the knee."""
    return cloth(
        "breech",
        (0.212, 0.46, 0.222),
        [(-0.5, 0.36), (-0.43, 0.41), (-0.3, 0.46), (0.05, 0.57), (0.25, 0.6), (0.4, 0.55), (0.5, 0.47)],
        [(-0.5, 0.4), (-0.43, 0.46), (-0.3, 0.49), (0.05, 0.54), (0.25, 0.57), (0.4, 0.55), (0.5, 0.48)],
        [
            Fold([(0.25, 0.09), (0.45, 0.15), (0.66, 0.28)], 0.028, 0.019),
            Fold([(0.24, 0.1), (0.04, 0.17), (-0.18, 0.3)], 0.028, 0.019, -1),
            Fold([(0.22, 0.2), (0.4, 0.32), (0.56, 0.5)], 0.028, 0.014),
            Fold([(0.7, 0.06), (0.9, 0.1), (1.1, 0.07)], 0.017, 0.009),
            Fold([(0.52, 0.93), (0.68, 0.84), (0.84, 0.68)], 0.03, 0.017, -1),
            Fold([(0.98, 0.93), (0.84, 0.82), (0.72, 0.62)], 0.028, 0.014),
            Fold([(0.3, 0.9), (0.14, 0.78), (0.02, 0.6)], 0.024, 0.009),
        ],
        start=0.5,
    )


def trouser():
    """Mostly under the puttee: only its top shows, bloused over the puttee's edge."""
    return cloth(
        "trouser",
        (0.135, 0.4, 0.15),
        [(-0.5, 0.33), (-0.2, 0.42), (0.1, 0.5), (0.18, 0.66), (0.32, 0.74), (0.5, 0.58)],
        [(-0.5, 0.34), (-0.2, 0.43), (0.1, 0.5), (0.18, 0.64), (0.32, 0.72), (0.5, 0.58)],
        [
            Fold([(0.1, 0.94), (0.2, 0.84), (0.22, 0.7)], 0.014, 0.01),
            Fold([(0.55, 0.95), (0.6, 0.84), (0.57, 0.7)], 0.014, 0.009),
            Fold([(0.85, 0.95), (0.8, 0.83), (0.84, 0.7)], 0.014, 0.009),
            Fold([(0.36, 0.92), (0.38, 0.82), (0.34, 0.7)], 0.014, 0.009),
        ],
        start=0.5,
    )


COAT = (0.53, 0.55, 0.33)


def coat():
    """The tunic, collar to belt: pulled from the armpits to the buttons, gathered
    over the belt, sagging at the small of the back, with a pocket on each breast."""
    wide = [(-0.5, 0.42), (-0.43, 0.465), (-0.2, 0.4), (0.06, 0.45), (0.28, 0.5), (0.4, 0.42), (0.47, 0.3), (0.5, 0.24)]
    deep = [(-0.5, 0.43), (-0.42, 0.455), (-0.2, 0.39), (0.08, 0.44), (0.28, 0.44), (0.42, 0.35), (0.5, 0.25)]

    def at(u, v):
        y, a = v - 0.5, u * TAU
        c, s = math.cos(a), math.sin(a)
        x = through(wide, y) * math.copysign(abs(c) ** 0.8, c)
        z = through(deep, y) * s * (1 + 0.1 * bump(y - 0.18, 0.2) if s < 0 else 0.93)
        x, h, z = x * COAT[0], (y - 0.1 * max(0, (y - 0.28) / 0.22) * c * c) * COAT[1], z * COAT[2]
        if s < 0:
            # A breast pocket: a bag of cloth with a pleat, and its flap over it.
            for side in (-1, 1):
                px, py = (x - side * 0.115) / 0.055, (y - 0.17) / 0.115
                bag = (1 - ease(0.86, 1.06, abs(px))) * (1 - ease(0.86, 1.06, abs(py)))
                flap = bag * ease(0.3, 0.4, py + 0.22 * (1 - abs(px)))
                z -= 0.01 * bag + 0.009 * flap
            # The right side buttons over the left.
            z -= 0.009 * ease(-0.034, -0.026, x) * (1 - ease(0.03, 0.06, x)) * ease(-0.5, -0.46, y)
        return x, h, z

    folds = [
        # Armpit to buttons.
        Fold([(0.97, 0.6), (0.89, 0.53), (0.8, 0.47)], 0.022, 0.011, -1),
        Fold([(0.53, 0.58), (0.6, 0.5), (0.69, 0.42)], 0.022, 0.011),
        Fold([(0.98, 0.5), (0.9, 0.4), (0.8, 0.31)], 0.02, 0.009, -1),
        Fold([(0.52, 0.48), (0.6, 0.37), (0.69, 0.27)], 0.02, 0.009),
        # Under the arms.
        Fold([(0.02, 0.62), (0.06, 0.5), (0.11, 0.42)], 0.022, 0.011),
        Fold([(0.48, 0.64), (0.44, 0.52), (0.39, 0.45)], 0.022, 0.011, -1),
        # The small of the back, and the long drags down from the shoulder blades.
        Fold([(0.06, 0.3), (0.19, 0.24), (0.33, 0.27)], 0.022, 0.01),
        Fold([(0.45, 0.36), (0.33, 0.31), (0.2, 0.36)], 0.022, 0.009),
        Fold([(0.16, 0.78), (0.19, 0.6), (0.2, 0.42)], 0.024, 0.008),
        Fold([(0.35, 0.8), (0.32, 0.62), (0.3, 0.46)], 0.024, 0.008, -1),
    ]
    # Gathered by the belt.
    folds += [Fold([(u, 0.03), (u + 0.012 * (i % 3 - 1), 0.12), (u + 0.02 * (i % 2), 0.2 + 0.05 * (i % 3))], 0.014, 0.008) for i, u in enumerate((0.03, 0.11, 0.2, 0.31, 0.4, 0.48, 0.57, 0.64, 0.86, 0.93))]
    return cloth("coat", COAT, wide, deep, folds, cols=120, rows=100, at=at)


def boot():
    """An ankle boot: a thick sole standing proud, a round toe cap, laces in a gap up the instep."""
    size = (0.142, 0.17, 0.315)
    # Height, half width, how far it reaches to the toe and to the heel.
    rings = [(-0.5, 0.51, -0.53, 0.49), (-0.485, 0.55, -0.55, 0.51), (-0.36, 0.56, -0.555, 0.51), (-0.33, 0.48, -0.5, 0.465), (-0.2, 0.55, -0.545, 0.475), (-0.05, 0.53, -0.5, 0.455), (0.08, 0.43, -0.31, 0.43), (0.22, 0.34, -0.1, 0.395), (0.4, 0.35, -0.03, 0.39), (0.5, 0.36, -0.01, 0.385)]

    def at(u, v):
        y, a = v - 0.5, u * TAU
        c, s = math.cos(a), math.sin(a)
        w, toe, heel = (through([(r[0], r[k]) for r in rings], y) for k in (1, 2, 3))
        mid, half = (toe + heel) / 2, (heel - toe) / 2
        k = 0.78 if y < -0.34 else 0.88
        z = mid + half * math.copysign(abs(s) ** k, s)
        # Narrow at the waist of the foot, broad across the ball.
        narrow = 1 - 0.16 * bump(z - 0.12, 0.14) * (1 - ease(-0.1, 0.2, y)) - 0.05 * ease(0.2, 0.4, z)
        x = w * narrow * math.copysign(abs(c) ** k, c)
        # The heel stands on the ground, the waist of the sole does not.
        lift = 0.07 * ease(0.16, 0.12, 0) + 0.075 * ease(-0.02, 0.05, z) * (1 - ease(0.17, 0.19, z)) if y < -0.47 else 0
        return x * size[0], (y + lift) * size[1], z * size[2]

    ob = cloth("boot", size, None, None, [Fold([(0.62, 0.42), (0.75, 0.5), (0.88, 0.42)], 0.01, 0.005), Fold([(0.6, 0.55), (0.75, 0.62), (0.9, 0.55)], 0.01, 0.004)], cols=56, rows=70, at=at)
    return ob


def puttee():
    """The band wound up the calf: each turn laps the one below it, thick enough to see."""
    size = (0.152, 0.34, 0.165)
    turns = 5
    wide = [(-0.5, 0.36), (-0.3, 0.37), (0, 0.45), (0.25, 0.5), (0.5, 0.46)]
    deep = [(-0.5, 0.37), (-0.3, 0.38), (0, 0.46), (0.25, 0.51), (0.5, 0.46)]

    def at(u, v):
        y, a = v - 0.5, u * TAU
        c, s = math.cos(a), math.sin(a)
        # Wound at a slant, the lap falling away sharply under each turn's lower edge.
        t = (v * turns + 0.5 * math.sin(a) + u) % 1
        lap = 0.0065 * (1 - t) * ease(0, 0.1, t) * ease(0, 0.05, v)
        calf = 0.07 * bump(y - 0.12, 0.22) * max(0, s)
        return (through(wide, y) * size[0] + lap) * c, y * size[1], ((through(deep, y) + calf) * size[2] + lap) * s

    return cloth("puttee", size, None, None, [], cols=60, rows=110, at=at)


def hem():
    """The tunic's skirt under the belt: gathered at the top, flaring, open at the front and lifting a little behind."""
    size = (0.53, 0.18, 0.36)
    wide = [(-0.62, 0.55), (-0.5, 0.53), (0.05, 0.47), (0.4, 0.41), (0.5, 0.4)]
    deep = [(-0.62, 0.58), (-0.5, 0.555), (0.05, 0.47), (0.4, 0.4), (0.5, 0.39)]

    def at(u, v):
        a = u * TAU
        c, s = math.cos(a), math.sin(a)
        y = -0.62 + 1.12 * v - 0.08 * (1 - v) * max(0, s) + 0.05 * (1 - v) * bump(u - 0.75, 0.05)
        flow = 1 - ease(0.1, 0.95, v)
        roll = 0.013 * flow * (abs(math.sin(4.5 * a + 0.4)) ** 0.7 - 0.6) - 0.016 * flow * bump(u - 0.745, 0.012)
        return (through(wide, y) * size[0] + roll) * c, y * size[1], (through(deep, y) * size[2] + roll) * s

    return cloth("hem", size, None, None, [], cols=110, rows=30, at=at)


PIECES = {
    "puttee": (puttee, 282, 90, False),
    "hem": (hem, (24, (0, 0.05, 0.45, 1)), (10, (0, 0.4, 1)), False),
    "coat": (coat, 684, 112, True),
    "boot": (boot, (14, (0, 0.15, 0.17, 0.32, 0.48, 0.62, 0.8, 1)), (8, (0, 0.15, 0.32, 0.5, 0.7, 1)), False),
    # name: how to make it, triangles near and far, does it carry shade.
    "sleeve": (sleeve, 172, 72, False),
    "foresleeve": (foresleeve, 172, 72, False),
    "breech": (breech, 162, 60, False),
    "trouser": (trouser, 118, 60, False),
}


def coarse(piece, name, triangles):
    """The same sheet with few triangles: so many, placed where it bends, or on
    a net of (columns, heights) where an edge must stay clean."""
    fine = piece["fine"]
    if isinstance(triangles, tuple):
        cols, heights = triangles
        return tube(name, lambda u, v: piece["at"](u, heights[round(v * (len(heights) - 1))])[0], cols, len(heights) - 1)
    ob = bpy.data.objects.new(name, fine.data.copy())
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("few", "DECIMATE")
    m.ratio = triangles / (2 * len(fine.data.polygons))
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def build():
    out = {}
    for name, (make, near, far, _) in PIECES.items():
        piece = make()
        lift = max(v.co.length for v in piece["fine"].data.vertices)
        assert lift < 1, f"{name} blew away"
        out[name] = {**piece, "near": coarse(piece, name + " near", near), "far": coarse(piece, name + " far", far)}
        print(name, len(out[name]["near"].data.polygons), len(out[name]["far"].data.polygons), flush=True)
    return out


def lit(piece, ob):
    """The coarse sheet's corners, each lit and shaded as the fine sheet is there, with its two ends closed.
    In the unit box: positions, normals, texture places, shade, triangles."""
    fine, size = piece["fine"].data, piece["size"]
    points = [v.co for v in fine.vertices]
    tree = BVHTree.FromPolygons(points, [tuple(f.vertices) for f in fine.polygons])
    me = ob.data
    layer = me.uv_layers[0].data
    corners, rows, tris = {}, [], []

    def add(key, p, n, uv, shade):
        if key not in corners:
            # Blender's (x, -z, y) back to the game's axes, then into the box, where a normal shrinks the other way.
            q = Vector((n.x * size[0], n.z * size[1], -n.y * size[2])).normalized()
            corners[key] = len(rows)
            rows.append((p.x / size[0], p.z / size[1], -p.y / size[2], *q, *uv, shade))
        return corners[key]

    looks = []
    for v in me.vertices:
        near, _, face, _ = tree.find_nearest(v.co)
        around = fine.polygons[face].vertices
        share = poly_3d_calc([points[i] for i in around], near)
        n = sum((fine.vertices[i].normal * w for i, w in zip(around, share)), Vector())
        looks.append((n.normalized(), sum(piece["low"][i] * w for i, w in zip(around, share))))
    for f in me.polygons:
        # A face that folds over takes its light from its neighbours only as far as it still faces that way.
        out = []
        for li, i in zip(f.loop_indices, f.vertices):
            n, low = looks[i]
            if n.dot(f.normal) < 0.2:
                n = (n + f.normal * 1.2).normalized()
                key = (i, *(round(c * 50) for c in (*n, *layer[li].uv)))
            else:
                key = (i, *(round(c * 500) for c in layer[li].uv))
            out.append(add(key, me.vertices[i].co, n, layer[li].uv, 1 - 0.5 * low))
        tris.extend([out[0], out[k], out[k + 1]] for k in range(1, len(out) - 1))
    # The two open ends.
    ends = {}
    for e in me.edges:
        ends.setdefault(tuple(sorted(e.vertices)), 0)
    for f in me.polygons:
        for a, b in f.edge_keys:
            ends[(a, b)] += 1
    rims = [me.vertices[i].co for pair, n in ends.items() if n == 1 for i in pair]
    middle = sum(p.z for p in rims) / len(rims)
    for up in (-1, 1):
        rim = [p for p in rims if (p.z > middle) == (up > 0)]
        centre = sum(rim, Vector()) / len(rim)
        n = Vector((0, 0, up))
        hub = add((up, "hub"), centre, n, (0.5, 0.5), 1)
        for (a, b), count in ends.items():
            if count != 1 or (me.vertices[a].co.z > middle) != (up > 0):
                continue
            p, q = me.vertices[a].co, me.vertices[b].co
            if (p - centre).cross(q - centre).z * up < 0:
                a, b, p, q = b, a, q, p
            edge = [add((up, i), w, n, (0.5 + 0.5 * (w.x - centre.x) / size[0], 0.5 + 0.5 * (w.y - centre.y) / size[2]), 1) for i, w in ((a, p), (b, q))]
            tris.append([hub, *edge])
    # Neither axis turns a triangle over: (x, -z, y) is a turn, not a mirror.
    return np.array(rows), np.array(tris, np.uint16)


def write(groups, path):
    file = Glb("cloth")
    total = 0
    for name, piece in groups.items():
        for detail in ("near", "far"):
            rows, tris = lit(piece, piece[detail])
            half = round(float(np.abs(rows[:, :3]).max()), 6)
            pad = np.zeros((len(rows), 1))
            shade = rows[:, 8:9] if PIECES[name][3] else np.ones((len(rows), 1))
            file.mesh(
                f"{name}-{detail}",
                half,
                {
                    "POSITION": (np.rint(np.concatenate([rows[:, :3] / half, pad], 1) * 32767).astype(np.int16), True, 3),
                    "NORMAL": (np.rint(np.concatenate([rows[:, 3:6], pad], 1) * 127).astype(np.int8), True, 3),
                    "TEXCOORD_0": (np.rint(np.clip(rows[:, 6:8], 0, 1) * 65535).astype(np.uint16), True),
                    "COLOR_0": (np.rint(np.repeat(np.clip(shade, 0, 1), 4, 1) * 255).astype(np.uint8), True),
                },
                tris.reshape(-1),
            )
            total += len(tris)
            print(name, detail, len(tris), "triangles", len(rows), "corners", flush=True)
    file.save(path)
