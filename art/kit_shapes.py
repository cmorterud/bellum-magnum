"""Low shapes for what soldiers wear, in the game's own axes (x right, y up, -z
forward, metres): sheets, bags, tubes and flat pieces, then the light on them.

A Shape is a heap of faces. Its corners get their slopes by the angle between
faces, their texture places from one sheet laid through the piece, and their shade from how
much of the sky the rest of the piece leaves them."""
import math

import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = 2 * math.pi


def ease(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bump(x, w):
    return math.exp(-((x / w) ** 2))


def turn(degrees):
    """The engine's turn: about x, then y, then z."""
    x, y, z = (math.radians(d) for d in degrees)
    return Matrix.Rotation(z, 3, "Z") @ Matrix.Rotation(y, 3, "Y") @ Matrix.Rotation(x, 3, "X")


class Shape:
    def __init__(self):
        self.verts, self.faces, self.dark = [], [], []

    def face(self, places, dark=1.0):
        self.faces.append([self.vert(p) for p in places])
        self.dark.append(dark)

    def vert(self, p):
        self.verts.append(Vector(p))
        return len(self.verts) - 1

    def grid(self, at, cols, rows, *, around=True, dark=lambda r: 1.0):
        """at(c, r): `cols` round (or across), `rows` from top to bottom, seen from the side where c runs to the left."""
        first = len(self.verts)
        wide = cols if around else cols + 1
        self.verts += [Vector(at(c, r)) for r in range(rows + 1) for c in range(wide)]
        for r in range(rows):
            for c in range(cols):
                d = (c + 1) % wide
                q = [first + r * wide + c, first + r * wide + d, first + (r + 1) * wide + d, first + (r + 1) * wide + c]
                self.faces.append(q)
                self.dark.append(dark(r))
        return first

    def cap(self, first, count, up, dark=1.0):
        ring = list(range(first, first + count))
        self.faces.append(ring if not up else ring[::-1])
        self.dark.append(dark)

    def add(self, other, at=(0, 0, 0), rot=(0, 0, 0), size=(1, 1, 1)):
        m, first = turn(rot), len(self.verts)
        self.verts += [m @ Vector(a * b for a, b in zip(v, size)) + Vector(at) for v in other.verts]
        flip = size[0] * size[1] * size[2] < 0
        self.faces += [[first + i for i in (f[::-1] if flip else f)] for f in other.faces]
        self.dark += other.dark
        return self

    def outward(self):
        """Turned inside out if its faces look in."""
        volume = sum(self.verts[f[0]].dot(self.verts[f[k]].cross(self.verts[f[k + 1]])) for f in self.faces for k in range(1, len(f) - 1))
        if volume < 0:
            self.faces = [f[::-1] for f in self.faces]
        return self

    def box(self):
        lo = Vector(min(v[k] for v in self.verts) for k in range(3))
        hi = Vector(max(v[k] for v in self.verts) for k in range(3))
        return (lo + hi) / 2, hi - lo


def lathe(rings, cols, *, close=False, dark=lambda r: 1.0):
    """Round the y axis: rings(a) gives (radius across, radius along, y) from the top out and down.
    `a` runs from the right (+x) over the back (+z)."""
    s = Shape()
    n = len(rings(0.0))

    def at(c, r):
        a = TAU * c / cols
        w, d, y = rings(a)[r]
        return (w * math.cos(a), y, d * math.sin(a))

    first = s.grid(at, cols, n - 1, dark=dark)
    if close:
        s.cap(first, cols, True)
        s.cap(first + (n - 1) * cols, cols, False)
    return s


def oval_ring(cols, w, d, square):
    out = []
    for c in range(cols):
        a = TAU * (c + 0.5) / cols
        x, z = math.cos(a), math.sin(a)
        out.append((w * math.copysign(abs(x) ** (2 / square), x), d * math.copysign(abs(z) ** (2 / square), z)))
    return out


def bag(rings, cols=12, square=5.0):
    """A closed bag: rings of (y, half width, half depth, middle z) from the top down."""
    s = Shape()

    def at(c, r):
        y, w, d, z = rings[r]
        x, k = oval_ring(cols, w, d, square)[c]
        return (x, y, k + z)

    first = s.grid(at, cols, len(rings) - 1)
    s.cap(first, cols, True)
    s.cap(first + (len(rings) - 1) * cols, cols, False)
    return s


def tube(points, radius, sides=6, closed=False, caps=True, flat=1.0):
    """A cord, pole or roll along points; `radius` one number or one a point."""
    s = Shape()
    pts = [Vector(p) for p in points]
    n = len(pts)
    radii = radius if isinstance(radius, (list, tuple)) else [radius] * n
    ways = []
    for i in range(n):
        a = pts[(i - 1) % n] if closed or i else pts[i]
        b = pts[(i + 1) % n] if closed or i < n - 1 else pts[i]
        ways.append((b - a).normalized())
    side = ways[0].cross(Vector((0, 0, 1)))
    if side.length < 0.2:
        side = ways[0].cross(Vector((1, 0, 0)))
    rings = []
    for p, w, r in zip(pts, ways, radii):
        side = (side - w * side.dot(w)).normalized()
        other = w.cross(side)
        rings.append([p + (side * math.cos(TAU * k / sides) + other * math.sin(TAU * k / sides) * flat) * r for k in range(sides)])
    if closed:
        rings.append(rings[0])
    first = s.grid(lambda c, r: rings[r][-c % sides], sides, len(rings) - 1)
    if caps and not closed:
        s.cap(first, sides, True)
        s.cap(first + (len(rings) - 1) * sides, sides, False)
    return s.outward()


def slab(outline, thick, *, back=True):
    """A flat piece: an (x, y) outline, anticlockwise as seen from +z, `thick` in z about 0."""
    s = Shape()
    n, h = len(outline), thick / 2
    s.verts = [Vector((x, y, h)) for x, y in outline] + [Vector((x, y, -h)) for x, y in outline]
    s.faces = [list(range(n)), *([list(range(2 * n - 1, n - 1, -1))] if back else [])]
    s.faces += [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    s.dark = [1.0] * len(s.faces)
    return s


def block(w, h, d, chamfer=0.0, open_back=False):
    """A box about 0, its upright edges cut off by `chamfer`; its back (+z) may be left open against the man."""
    c = chamfer
    front = [(-w / 2 + c, -d / 2), (w / 2 - c, -d / 2)]
    sides = [(w / 2, -d / 2 + c), (w / 2, d / 2)] if c else [(w / 2, d / 2)]
    left = [(-w / 2, d / 2), (-w / 2, -d / 2 + c)] if c else [(-w / 2, d / 2)]
    ring = front + sides + left
    s = Shape()
    n = len(ring)
    s.verts = [Vector((x, h / 2, z)) for x, z in ring] + [Vector((x, -h / 2, z)) for x, z in ring]
    s.faces = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        if open_back and ring[i][1] == ring[j][1] == d / 2:
            continue
        s.faces.append([i, j, j + n, i + n])
    s.dark = [1.0] * len(s.faces)
    return s


def rows_of(shape, tree, box, angle, dim):
    """Corners and triangles, in the unit box: place, slope, texture place, shade."""
    middle, size = box
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in shape.verts]
    bm.verts.ensure_lookup_table()
    marks = bm.faces.layers.float.new("dark")
    for f, d in zip(shape.faces, shape.dark):
        if len({tuple(round(c, 6) for c in shape.verts[i]) for i in f}) < 3 or len(set(f)) < 3:
            continue
        try:
            bm.faces.new([vs[i] for i in f])[marks] = d
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update()
    lean, long = math.cos(math.radians(angle)), max(size)
    corners, rows, tris = {}, [], []
    sky = [Vector((math.cos(k * 2.39996) * math.sqrt(1 - z * z), math.sin(k * 2.39996) * math.sqrt(1 - z * z), z)) for k in range(40) for z in [(k + 0.5) / 40]]
    for f in bm.faces:
        out = []
        for loop in f.loops:
            v = loop.vert
            n = Vector()
            for g in v.link_faces:
                if g is f or g.normal.dot(f.normal) > lean:
                    n += g.normal * g.calc_area()
            n = n.normalized() if n.length > 1e-12 else f.normal.copy()
            u = [(v.co[k] - middle[k]) / long + 0.5 for k in range(3)]
            # One slanted sheet through it all: no seams, so no corner is kept twice.
            uv = (0.5 + 0.55 * (u[0] - 0.5) + 0.45 * (u[2] - 0.5), 0.5 + 0.7 * (u[1] - 0.5) + 0.12 * (u[0] - 0.5) - 0.18 * (u[2] - 0.5))
            key = (v.index, *(round(c * 40) for c in n), round(f[marks], 2))
            if key not in corners:
                quat = Vector((0, 0, 1)).rotation_difference(n)
                shut = 0.0
                for way in sky:
                    hit = tree.ray_cast(v.co + n * 0.002, quat @ way, dim)
                    if hit[0] is not None:
                        shut += way.z * (1 - hit[3] / dim)
                shade = (1 - 0.62 * min(1, shut / 14)) * f[marks]
                q = Vector(n[k] * size[k] for k in range(3)).normalized()
                corners[key] = len(rows)
                # Shade in coarse steps, which pack smaller and can't be told apart.
                rows.append((*((v.co[k] - middle[k]) / size[k] for k in range(3)), *q, *uv, round(shade * 24) / 24))
            out.append(corners[key])
        tris.append(out)
    bm.free()
    return np.array(rows), np.array(tris, np.uint16)


def tree_of(shapes):
    verts, faces = [], []
    for s in shapes:
        first = len(verts)
        verts += s.verts
        faces += [[first + i for i in f] for f in s.faces]
    return BVHTree.FromPolygons(verts, faces)
