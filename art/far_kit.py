"""What the scenery beyond a battlefield's edge is made with: masonry cut to an
outline with its windows out of it, broken tops, heaps, roofs and poles.

Everything is in the game's own axes (metres, y up). Nobody comes nearer than
the wire, so a piece is its outline, its openings and its light and dark. A
piece is made of materials that only say what a part is ("wall", "roof",
"trim", "dark"...): the game gives each its colour (src/beyond-models.ts), and
the corners carry the shade."""
import math
import random

import bpy
from mathutils import Matrix, Vector, noise
from mathutils.geometry import tessellate_polygon

from kit import to_blender


def rough(x, y, seed=0, size=1.0):
    """Smooth unevenness between -1 and 1."""
    return noise.noise(Vector((x * size + seed * 7.31, y * size - seed * 3.17, seed * 1.93)))


class Far:
    """Gathers the pieces of one model."""

    def __init__(self, seed=1):
        self.parts = []
        self.r = random.Random(seed)
        self.seed = seed
        self.pose = Matrix.Identity(4)

    def at(self, x=0, y=0, z=0, yaw=0, tip=0, roll=0):
        """Everything made inside `with` stands there: turned about y, then tipped about its own x and rolled about its own z."""
        far = self

        class Stand:
            def __enter__(self):
                self.was = far.pose
                far.pose = far.pose @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(tip, 4, "X") @ Matrix.Rotation(roll, 4, "Z")

            def __exit__(self, *_):
                far.pose = self.was

        return Stand()

    def emit(self, role, verts, faces, shades):
        """Faces wound to be seen from outside; a shade for each face, or a list of one for each of its corners."""
        me = bpy.data.meshes.new(role)
        me.from_pydata([to_blender(self.pose @ Vector(v)) for v in verts], [], [tuple(f) for f in faces])
        layer = me.color_attributes.new("Shade", "FLOAT_COLOR", "CORNER")
        me.color_attributes.active_color = layer
        me.color_attributes.render_color_index = 0
        for f, shade in zip(me.polygons, shades):
            for k, li in enumerate(f.loop_indices):
                s = max(0.0, min(1.0, shade[k] if isinstance(shade, (list, tuple)) else shade))
                layer.data[li].color = (s, s, s, 1)
        me.materials.append(bpy.data.materials.get(role) or bpy.data.materials.new(role))
        ob = bpy.data.objects.new(role, me)
        bpy.context.scene.collection.objects.link(ob)
        self.parts.append(ob)
        return ob

    def panel(self, role, outline, holes=(), thick=0.45, at=(0, 0, 0), yaw=0.0, shade=1.0, back=True, foot=0.0, reveal=0.55, inside=0.7, rim=True):
        """A wall in its own plane: u along it, v up, its outer face at `at` looking along +z (before `yaw`),
        and `thick` behind that. `foot`: how much darker it is at the ground. `rim`: whether its own edge shows."""

        def area(p):
            return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, [*p[1:], p[0]]))

        outline = list(outline) if area(outline) > 0 else list(reversed(outline))
        holes = [list(h) if area(h) < 0 else list(reversed(h)) for h in holes]
        loops = [outline, *holes]
        flat = [p for loop in loops for p in loop]
        n = len(flat)
        verts = [(u, v, 0) for u, v in flat] + [(u, v, -thick) for u, v in flat]
        faces, shades = [], []

        def wet(v):
            return 1 - foot * max(0.0, 1 - max(0.0, v) / 1.6)

        for a, b, c in tessellate_polygon([[Vector((u, v, 0)) for u, v in loop] for loop in loops]):
            pa, pb, pc = flat[a], flat[b], flat[c]
            turn = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0])
            if abs(turn) < 1e-7:
                continue
            tri = (a, b, c) if turn > 0 else (a, c, b)
            faces.append(tri)
            shades.append([shade * wet(flat[i][1]) for i in tri])
            if back:
                faces.append(tuple(n + i for i in reversed(tri)))
                shades.append(shade * inside)
        start = 0
        for k, loop in enumerate(loops):
            m = len(loop)
            for i in range(m):
                a, b = start + i, start + (i + 1) % m
                du, dv = flat[b][0] - flat[a][0], flat[b][1] - flat[a][1]
                if k == 0 and (not rim or (dv == 0 and flat[a][1] <= 0.01)):
                    continue  # it stands on the ground
                up = -du / (math.hypot(du, dv) or 1)  # 1 where the edge looks up
                faces.append((a, n + a, n + b, b))
                # Broken tops and sills catch the light, the sides of an opening lie in shade.
                shades.append(shade * (reveal + (1.0 - reveal) * max(0.0, up) if up > 0 else reveal * (0.8 if up < -0.5 else 1)))
            start += m
        with self.at(*at, yaw=yaw):
            return self.emit(role, verts, faces, shades)

    def flat(self, role, corners, shade=1.0):
        """One face, its corners anticlockwise as it is looked at."""
        return self.emit(role, corners, [tuple(range(len(corners)))], [shade])

    def box(self, role, at, size, yaw=0.0, tip=0.0, roll=0.0, shade=1.0, bottom=False, top=1.06):
        """A block standing on `at`."""
        w, h, d = size[0] / 2, size[1], size[2] / 2
        v = [(-w, 0, -d), (w, 0, -d), (w, 0, d), (-w, 0, d), (-w, h, -d), (w, h, -d), (w, h, d), (-w, h, d)]
        f = [(3, 2, 6, 7), (1, 0, 4, 5), (2, 1, 5, 6), (0, 3, 7, 4), (7, 6, 5, 4)]
        s = [0.96, 0.9, 0.93, 0.93, top]
        if bottom:
            f.append((0, 1, 2, 3))
            s.append(0.55)
        with self.at(*at, yaw=yaw, tip=tip, roll=roll):
            return self.emit(role, v, f, [shade * k for k in s])

    def beam(self, role, a, b, w, t=None, shade=1.0, ends=True):
        """A timber from a to b, `w` wide and `t` deep."""
        a, b, t = Vector(a), Vector(b), t or w
        way = (b - a).normalized()
        side = way.cross(Vector((0, 1, 0)))
        side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
        up = side.cross(way)
        v = [p + side * i * w / 2 + up * j * t / 2 for p in (a, b) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        s = [0.6, 0.86, 1.0, 0.86]
        if ends:
            f += [(3, 2, 1, 0), (4, 5, 6, 7)]
            s += [0.9, 0.9]
        return self.emit(role, v, f, [shade * k for k in s])

    def lathe(self, role, rings, sides=10, at=(0, 0, 0), shade=1.0, cap=True, ruffle=0.0, tip=0.0, yaw=0.0, roll=0.0, foot=1.0):
        """Rings of (height, radius[, shade]) round the upright, from the bottom."""
        v, f, s = [], [], []
        for k, ring in enumerate(rings):
            for i in range(sides):
                a = 6.283185 * i / sides
                q = 1 + ruffle * rough(i * 1.7, ring[0], self.seed, 0.9)
                v.append((math.cos(a) * ring[1] * q, ring[0], math.sin(a) * ring[1] * q))
        tone = [shade * (ring[2] if len(ring) > 2 else 1) for ring in rings]
        for k in range(len(rings) - 1):
            for i in range(sides):
                a, b = k * sides + i, k * sides + (i + 1) % sides
                f.append((a, a + sides, b + sides, b))
                s.append([tone[k], tone[k + 1], tone[k + 1], tone[k]])
        if cap and rings[-1][1] > 0.01:
            f.append(tuple(reversed(range((len(rings) - 1) * sides, len(rings) * sides))))
            s.append(tone[-1])
        with self.at(*at, yaw=yaw, tip=tip, roll=roll):
            return self.emit(role, v, f, s)

    def heap(self, role, at, size, sides=9, rings=((0, 1), (0.45, 0.72), (0.85, 0.36)), lumpy=0.3, shade=1.0, seed=0):
        """A mound, uneven all round."""
        v, f, s = [], [], []
        seed += self.seed
        for k, (h, r) in enumerate(rings):
            for i in range(sides):
                a = 6.283185 * (i + 0.5 * (k % 2)) / sides
                q = 1 + lumpy * rough(i * 1.9, k * 1.3, seed)
                y = h * (1 + lumpy * 0.9 * rough(i * 1.4 + 9, k * 2.1, seed)) if k else -0.15
                v.append((math.cos(a) * r * q * size[0] / 2, y * size[1], math.sin(a) * r * q * size[2] / 2))
        v.append((0, size[1], 0))
        for k in range(len(rings) - 1):
            for i in range(sides):
                a, b = k * sides + i, k * sides + (i + 1) % sides
                c, d = a + sides, b + sides
                f += [(a, c, b), (b, c, d)] if k % 2 == 0 else [(a, c, d), (a, d, b)]
                s += [shade * (0.78 + 0.12 * k + 0.08 * rough(i * 3.1, k, seed)) for _ in range(2)]
        top, last = len(v) - 1, (len(rings) - 1) * sides
        for i in range(sides):
            f.append((last + i, top, last + (i + 1) % sides))
            s.append(shade * (0.98 + 0.05 * rough(i, 7, seed)))
        with self.at(*at):
            return self.emit(role, v, f, s)

    def rubble(self, at, size, blocks=5, role="wall", timbers=2):
        """What came down of a wall: a heap with blocks and beams lying out of it."""
        r = self.r
        self.heap(role, at, size, sides=8, rings=((0, 1), (0.6, 0.6)), lumpy=0.45, shade=0.82, seed=r.randrange(99))
        for _ in range(blocks):
            a, k = r.random() * 6.28, 0.25 + 0.4 * r.random()
            b = 0.35 + 0.5 * r.random()
            self.box(role, (at[0] + math.cos(a) * size[0] * k, at[1] + size[1] * 0.5 * (1 - k) - 0.1, at[2] + math.sin(a) * size[2] * k), (b * 1.4, b * 0.8, b), yaw=r.random() * 3, tip=r.random() - 0.5, roll=r.random() - 0.5, shade=0.95)
        for _ in range(timbers):
            a, long = r.random() * 6.28, max(size[0], size[2]) * (0.35 + 0.3 * r.random())
            c = Vector((at[0], at[1] + size[1] * 0.75, at[2]))
            way = Vector((math.cos(a), 0.25 + 0.5 * r.random(), math.sin(a))).normalized() * long
            self.beam("wood", c - way * 0.55, c + way, 0.2, shade=0.9)

    def crumble(self, u0, u1, height, openings=(), step=0.8, jag=0.5, course=0.3):
        """The broken top of a wall, from u1 back to u0: masonry goes a few courses at a time, and a
        window whose lintel is gone leaves its jambs standing. Returns the top and the openings still whole."""
        r = self.r
        whole, gone = [], []
        for o in openings:
            a, b, sill, head = o[:4]
            low = min(height(a), height((a + b) / 2), height(b))
            (whole if low > head + 0.45 else gone if low > sill + 0.2 else []).append(o)
        cuts = sorted({u0, u1, *(u for o in gone for u in o[:2])})
        spots = []
        for a, b in zip(cuts, cuts[1:]):
            n = max(1, round((b - a) / step))
            spots += [a + (b - a) * (k + (0.5 * (r.random() - 0.5) if k else 0)) / n for k in range(n)]
        spots.append(u1)
        tops = []
        for a, b in zip(spots, spots[1:]):
            mid = (a + b) / 2
            top = height(mid) + jag * (r.random() - 0.7)
            for o in gone:
                if o[0] - 0.01 < mid < o[1] + 0.01:
                    top = min(top, o[2] + 0.02)
            for o in whole:
                if a < o[1] + 0.25 and b > o[0] - 0.25:
                    top = max(top, o[3] + 0.4)
            tops.append(max(0.25, round(top / course) * course + 0.06 * r.random()))
        # Never a tidy flight of steps: here and there a course hangs on or has gone.
        for k in range(1, len(tops) - 1):
            if tops[k - 1] < tops[k] < tops[k + 1] or tops[k - 1] > tops[k] > tops[k + 1]:
                if r.random() < 0.4:
                    tops[k] = r.choice((tops[k - 1], tops[k + 1]))
        line = []
        for (a, b), top in zip(zip(spots, spots[1:]), tops):
            line += [(a + (0.05 + 0.12 * r.random() if line else 0), top), (b, top + 0.3 * (r.random() - 0.5))]
        return list(reversed(line)), whole


def window(o, kind="square"):
    """An opening's outline from (left, right, sill, head)."""
    a, b, low, high = o[:4]
    if kind == "square":
        return [(a, low), (b, low), (b, high), (a, high)]
    half, mid = (b - a) / 2, (a + b) / 2
    if kind == "round":
        spring = high - half
        return [(a, low), (b, low), *[(mid + half * math.cos(t), spring + half * math.sin(t)) for t in (0, 0.63, 1.26, 1.88, 2.51, 3.1416)]]
    # Pointed: two arcs struck from the other side's foot.
    spring = high - half * 1.732
    right = [(a + 2 * half * math.cos(t), spring + 2 * half * math.sin(t)) for t in (0, 0.35, 0.7, 1.0472)]
    left = [(b - (u - a), v) for u, v in reversed(right[:-1])]
    return [(a, low), (b, low), *right, *left]


def finish(ob):
    """Texture places nobody reads: one flat sheet, which the packed file keeps as eight numbers."""
    me = ob.data
    layer = me.uv_layers.new(name="UVMap")
    for loop in me.loops:
        p = me.vertices[loop.vertex_index].co
        layer.data[loop.index].uv = (p.x, p.y)
