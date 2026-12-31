"""What is left of a brick bay of a house once it is broken: the ways made
ahead that src/wall-presets.ts chooses from (its plan comes in out/wall_breaks.json).

One panel a shape, 2.5 m long, along x with its middle at 0, its foot at y 0
and the street at -z. `low` is the panel on the ground, `mid` either of the two
above it; then what is open under and over it, `c` closed and `o` open; `ww` is
wide open both ways. A hole that runs on into the next panel has the same width
there. Each comes twice: `far-` before its name is the same hole with a tenth of
the triangles, for a wall across the field. Materials: `face` the street side and `inside` the room side, which the
game paints like the rest of the house, and `core` the broken brick."""
import json
import math
import os
import random

import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

from finish import paint
from kit import to_blender

plan = json.load(open(os.path.join(os.path.dirname(__file__), "out", "wall_breaks.json")))
HALF, THICK = plan["bay"] / 2, plan["thick"] / 2
MATERIALS = ("face", "inside", "core")
BRICK = plan["bay"] / 11
SHAPES = ["low-oc", "low-oo", "low-ww", "mid-cc", "mid-co", "mid-oc", "mid-oo", "mid-ww"]
# The game's brick tile: 7 bricks across, 20 courses up, every other course half a brick along.
TILE = (7, 20)


class Mesh:
    def __init__(self):
        self.verts, self.faces, self.mats, self.uvs = [], [], [], []

    def face(self, points, material, uvs=None):
        k = len(self.verts)
        self.verts += [tuple(p) for p in points]
        self.faces.append(tuple(range(k, k + len(points))))
        self.mats.append(MATERIALS.index(material))
        self.uvs.append(uvs or [(0.5, 0.5)] * len(points))


class Hole:
    """The hole in one panel: how far any point lies outside it."""

    def __init__(self, name):
        self.name = name
        row, form = name.split("-")
        self.seed, self.wide = SHAPES.index(name) * 7.3, form == "ww"
        self.height = 1.0 if row == "low" else 1.25
        l, r = plan["wide"] if form == "ww" else plan["narrow"]
        self.u, self.a = (l + r) / 2, (r - l) / 2
        self.under, self.over = row == "low" or form[0] in "ow", form[1] in "ow"
        if row == "low":
            self.v, self.b = 0.0, plan["low"]
        elif self.under and not self.over:
            self.v, self.b = 0.35, self.height - plan["head"] - 0.35
        elif self.over and not self.under:
            self.v, self.b = 0.8, 0.72
        else:
            self.v, self.b = self.height / 2 - 0.02, self.height / 2 - 0.15

    def shut(self, dv):
        """Whether the hole closes that way."""
        return not (self.over if dv > 0 else self.under)

    def bend(self, u, v):
        """How far the hole's line wanders there. Less at a seam, where the next panel's hole has to meet it."""
        ends = [d for d, open_ in ((v, self.under and self.v), (self.height - v, self.over)) if open_]
        near = max(0.0, min(1.0, min(ends, default=1) / 0.3))
        near = near * near * (3 - 2 * near)
        p = Vector((u * 1.7, v * 1.7, self.seed))
        du = 0.17 * noise.noise(p) + 0.07 * noise.noise(p * 2.6)
        dv = 0.17 * noise.noise(p + Vector((9, 4, 3))) if self.shut(v - self.v) else 0
        # The widest hole draws in half way at a seam, to the narrower one that may follow it.
        draw = 0.1 * (1 - near) * (-1 if u > self.u else 1) if self.wide else 0
        near *= 1 if ends else 1.4
        return du * near + draw, dv * near

    def out(self, u, v, grow=0.0):
        x, y = u, v
        for _ in range(3):
            du, dv = self.bend(x, y)
            x, y = u - du, v - dv
        u, v = x, y
        du, dv = (u - self.u) / (self.a + grow), (v - self.v) / (self.b + grow)
        if not self.shut(v - self.v):
            dv = 0
        n = 2.7
        return ((abs(du) ** n + abs(dv) ** n) ** (1 / n) - 1) * min(self.a, self.b if self.shut(1) or self.shut(-1) else self.a)

    def edge(self, grow, rough, seed, step=0.11, plain=False):
        """Lines along the hole's edge, `grow` outside it, ragged. Open ends run past the panel.
        `plain`: as many points whatever the `grow`, so that two such lines can be joined."""
        a, b, n = self.a + grow, self.b + grow, 2.7
        lines, points = [], []

        def arc(start, end):
            count = max(4, int(abs(end - start) * (self.a + self.b if plain else a + b) / 2 / step))
            for i in range(count + 1):
                t = start + (end - start) * i / count
                c, s = math.cos(t), math.sin(t)
                k = (abs(c / a) ** n + abs(s / b) ** n) ** (-1 / n)
                points.append((self.u + c * k, self.v + s * k))

        def straight(side, v0, v1):
            count = max(2, int(abs(v1 - v0) / step))
            points.extend((self.u + side * a, v0 + (v1 - v0) * i / count) for i in range(count + 1))

        top, bottom = self.height, 0.0
        if self.over and self.under:
            straight(1, bottom, top)
            lines, points = [points], []
            straight(-1, top, bottom)
            lines.append(points)
        elif self.under:
            if self.v > 0.05:
                straight(1, bottom, self.v)
            arc(0, math.pi)
            if self.v > 0.05:
                straight(-1, self.v, bottom)
            lines = [points]
        elif self.over:
            straight(-1, top, self.v)
            arc(math.pi, 2 * math.pi)
            straight(1, self.v, top)
            lines = [points]
        else:
            arc(0, 2 * math.pi)
            lines = [points[:-1]]
        out = []
        for line in lines:
            ragged = []
            for u, v in line:
                if ragged and math.dist(ragged[-1], (u, v)) < 0.03 and not plain:
                    continue
                d = Vector((u - self.u, (v - self.v) if self.shut(v - self.v) else 0)).normalized()
                k = rough * (noise.noise(Vector((u * 5, v * 5, seed))) + 0.4 * noise.noise(Vector((u * 13, v * 13, seed + 9))))
                # At a seam with the next panel every shape has the same width.
                seam = min(1, min(v if self.under else 1, (self.height - v) if self.over else 1) / 0.12)
                k *= max(0.0, seam)
                bu, bv = self.bend(u, v)
                p = (u + d.x * k + bu, v + d.y * k + bv)
                ragged.append((max(-HALF + 0.03, min(HALF - 0.03, p[0])), max(0.0 if self.under else 0.045, min(self.height - (0 if self.over else 0.045), p[1]))))
            out.append(ragged)
        return out, not (self.under or self.over)


def sheet(m, hole, material, z, grow, rough, seed, deep, lines=None):
    """Plaster or dressed brick, come away in a ragged line round the hole, and its broken rim."""
    made, closed = hole.edge(grow, rough, seed)
    lines = lines or made
    h, out = hole.height, -1 if z < 0 else 1
    points, edges = [], []

    def run(line, loop):
        k = len(points)
        points.extend(Vector(p) for p in line)
        edges.extend((k + i, k + i + 1) for i in range(len(line) - 1))
        if loop:
            edges.append((k + len(line) - 1, k))

    for line in lines:
        run(line, closed)
    # A few places along the outside, for the weather to show on.
    run([(-HALF, 0), (0, 0), (HALF, 0), (HALF, h / 2), (HALF, h), (0, h), (-HALF, h), (-HALF, h / 2)], True)
    verts, _, faces, *_ = delaunay_2d_cdt(points, edges, [], 0, 1e-5)
    rim = [Vector(p) for line in lines for p in line]

    def solid(p):
        """Outside the ragged line: count the times a line to the bay's end crosses it."""
        hits = 0
        for line in lines:
            pairs = zip(line, line[1:] + ([line[0]] if closed else []))
            for a, b in pairs:
                if (a[1] > p.y) != (b[1] > p.y) and p.x < a[0] + (p.y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]):
                    hits += 1
        # To the right of a line that runs up through the panel is wall again.
        return hits % 2 == 0

    for f in faces:
        c = sum((verts[i] for i in f), Vector((0, 0))) / len(f)
        if not solid(c) or c.y < 0 or c.y > h or abs(c.x) > HALF:
            continue
        ring = [(verts[i].x, verts[i].y, z) for i in f]
        # Counter-clockwise from the front is toward +z.
        m.face(ring if out > 0 else ring[::-1], material)
    for line in lines if deep else ():
        for a, b in zip(line, line[1:] + ([line[0]] if closed else [])):
            if (a[1] <= 1e-6 and b[1] <= 1e-6) or (a[1] >= h - 1e-6 and b[1] >= h - 1e-6):
                continue
            quad = [(*a, z), (*b, z), (*b, z - out * deep), (*a, z - out * deep)]
            # It faces into the hole.
            n = (Vector(quad[1]) - Vector(quad[0])).cross(Vector(quad[2]) - Vector(quad[1]))
            into = Vector((hole.u - a[0], (hole.v - a[1]) if hole.shut(a[1] - hole.v) else 0, 0))
            m.face(quad if n.dot(into) > 0 else quad[::-1], material)


def brick(m, lo, hi, rand, turn=0.0, tip=0.0, jag=0.0, side=1):
    """One brick, painted from one brick of the game's tile. `jag`: broken off short at the end toward the hole."""
    c = [(a + b) / 2 for a, b in zip(lo, hi)]
    corner = {}
    for i in range(8):
        p = [hi[k] if i >> k & 1 else lo[k] for k in range(3)]
        if jag and (p[0] > c[0]) == (side > 0):
            p[0] -= side * jag * rand.random()
        corner[i] = p
    spin = Matrix.Rotation(turn, 4, "Y") @ Matrix.Rotation(tip, 4, "Z")
    at = Vector(c)
    pts = {i: at + spin @ (Vector(p) - at) for i, p in corner.items()}
    # Never out through the plaster.
    for q in pts.values():
        q.z = max(-THICK + 0.004, min(THICK - 0.004, q.z))
    row, col = rand.randrange(TILE[1]), rand.randrange(TILE[0])
    shift = 0.5 if row % 2 else 0

    def uv(s, t, whole=True):
        # The ends and beds keep clear of the mortar round the brick.
        if not whole:
            s, t = 0.15 + s * 0.45, 0.2 + t * 0.6
        return ((col - shift + s + 1) / TILE[0], (row + t) / TILE[1])

    for face, whole in (((0, 2, 3, 1), 1), ((4, 5, 7, 6), 1), ((0, 4, 6, 2), 0), ((1, 3, 7, 5), 0), ((2, 6, 7, 3), 0), ((0, 1, 5, 4), 0)):
        square = [(0, 0), (0, 1), (1, 1), (1, 0)] if face[1] - face[0] == 2 else [(0, 0), (1, 0), (1, 1), (0, 1)]
        m.face([pts[i] for i in face], "core", [uv(*s, whole) for s in square])


def seen(m):
    """Leaves out every face that nobody could see, or only through a chink."""
    tree = BVHTree.FromPolygons(m.verts, m.faces)
    rand = random.Random(5)
    ways = []
    while len(ways) < 40:
        v = Vector((rand.uniform(-1, 1), rand.uniform(-1, 1), rand.uniform(-1, 1)))
        if 0.1 < v.length < 1:
            ways.append(v.normalized())
    kept = Mesh()
    for f, mat, uvs in zip(m.faces, m.mats, m.uvs):
        p = [Vector(m.verts[i]) for i in f]
        n = (p[1] - p[0]).cross(p[2] - p[1])
        if n.length < 1e-9:
            continue
        n.normalize()
        c = sum(p, Vector()) / len(p)
        spots = [c] + [c.lerp(q, 0.8) for q in p]
        free = sum(tree.ray_cast(s + n * 0.002, w if w.dot(n) > 0 else -w, 1.2)[0] is None for s in spots for w in ways)
        if free > (0.05 * len(spots) * len(ways) if MATERIALS[mat] == "core" else 0):
            kept.face(p, MATERIALS[mat], uvs)
    return kept


def panel(name):
    hole, rand = Hole(name), random.Random(name)
    m, h = Mesh(), hole.height
    seed = SHAPES.index(name) * 3.7
    sheet(m, hole, "face", -THICK, 0.075, 0.075, seed, 0.022)
    sheet(m, hole, "inside", THICK, 0.15, 0.11, seed + 20, 0.022)
    courses = round(h / 0.0795)
    rise = h / courses
    # Three leaves. The blast went in: the hole is wider on the room side.
    for leaf, (z0, z1, wider, length) in enumerate(
        ((-THICK + 0.012, -0.11, 0.0, BRICK), (-0.11, 0.11, 0.015, BRICK * 0.75), (0.11, THICK - 0.012, 0.055, BRICK))
    ):
        count = round(plan["bay"] / length)
        for row in range(courses):
            y0, y1 = row * rise, (row + 1) * rise
            off = (row + leaf) % 2 * length / 2
            for i in range(-1, count + 1):
                x0, x1 = max(-HALF, -HALF + i * length + off), min(HALF, -HALF + (i + 1) * length + off)
                if x1 - x0 < 0.03:
                    continue
                x, y = (x0 + x1) / 2, (y0 + y1) / 2
                d = hole.out(x, y) - wider + 0.05 * noise.noise(Vector((x * 4, y * 4, seed + leaf)))
                # Something always stays to close the hole.
                if (row == 0 and not hole.under) or (row == courses - 1 and not hole.over):
                    d = max(d, 0.04)
                if d < 0.0 or d > (0.2, 0.24, 0.3)[leaf]:
                    continue
                gap, last = 0.0035, d < 0.075
                if last and 0 < row < courses - 1 and rand.random() < 0.12:
                    continue
                push = (rand.random() - 0.5) * (0.02 if last else 0.006)
                brick(
                    m,
                    (x0 + gap, y0 + gap * 0.7, z0 + push),
                    (x1 - gap, y1 - gap * 0.7, z1 + push),
                    rand,
                    turn=(rand.random() - 0.5) * (0.22 if last else 0.02),
                    tip=(rand.random() - 0.5) * (0.09 if last else 0.0),
                    jag=0.07 if last and rand.random() < 0.6 else 0.0,
                    side=1 if x < hole.u else -1,
                )
    # Mortar behind the bricks, so that nothing shows through the joints.
    lines, closed = hole.edge(0.17, 0.0, 0)
    for line in lines:
        for a, b in zip(line, line[1:] + ([line[0]] if closed else [])):
            quad = [(*a, -THICK + 0.02), (*b, -THICK + 0.02), (*b, THICK - 0.02), (*a, THICK - 0.02)]
            n = (Vector(quad[1]) - Vector(quad[0])).cross(Vector(quad[2]) - Vector(quad[1]))
            into = Vector((hole.u - a[0], (hole.v - a[1]) if hole.shut(a[1] - hole.v) else 0, 0))
            m.face(quad if n.dot(into) > 0 else quad[::-1], "core")
    ends(m, hole)
    if not hole.under:
        # On the courses left along the foot of the hole.
        def foot(x):
            row = int(hole.v / rise)
            while row > 1 and hole.out(x, (row - 0.5) * rise) < 0.03:
                row -= 1
            return row * rise

        lying(m, rand, hole.u - hole.a * 0.6, hole.u + hole.a * 0.6, foot, 6)
    elif name.startswith("low"):
        for s in (-1, 1):
            foot = hole.u + s * hole.a
            lying(m, rand, min(foot, foot - s * 0.28), max(foot, foot - s * 0.28), lambda x: 0.0, 5)
    return seen(m)


def far_panel(name):
    """The same hole seen from across the field: two sheets, and the broken brick as one band folded round its edge."""
    hole, m = Hole(name), Mesh()
    seed = SHAPES.index(name) * 3.7
    line = lambda grow, rough, more=0: hole.edge(grow, rough, seed + more, 0.3, True)[0]
    closed = not (hole.under or hole.over)
    face, inside = line(0.085, 0.05), line(0.16, 0.06, 20)
    sheet(m, hole, "face", -THICK, 0, 0, 0, 0, face)
    sheet(m, hole, "inside", THICK, 0, 0, 0, 0, inside)
    # Where the brick breaks off, on the street side and on the wider room side.
    folds = [(face, -THICK), (line(0.015, 0.03, 5), -THICK + 0.02), (line(0.05, 0.03, 9), THICK - 0.02), (inside, THICK)]
    for (one, z0), (two, z1) in zip(folds, folds[1:]):
        for p, q in zip(one, two):
            pairs = list(zip(p, q))
            for (a, c), (b, d) in zip(pairs, pairs[1:] + (pairs[:1] if closed else [])):
                quad = [(*a, z0), (*b, z0), (*d, z1), (*c, z1)]
                n = (Vector(quad[2]) - Vector(quad[0])).cross(Vector(quad[3]) - Vector(quad[1]))
                if n.length < 1e-7:
                    continue
                into = Vector((hole.u - a[0], (hole.v - a[1]) if hole.shut(a[1] - hole.v) else 0, (z0 + z1) / 2 * 2))
                flat = abs(n.y) > abs(n.x)
                uv = lambda v: ((v[2] + (v[0] if flat else 0)) * 0.625 + 4, (v[1] + (v[2] if flat else 0)) * 0.625 + 4)
                quad = quad if n.dot(into) > 0 else quad[::-1]
                m.face(quad, "core", [uv(v) for v in quad])
    ends(m, hole)
    return m


def ends(m, hole):
    """The panel's own four ends, which show where the wall beside, over or under it has gone."""
    h, t, k = hole.height, THICK - 0.004, 0.625

    def quad(p):
        flat = lambda q: ((q[0] + q[2]) * k + 4, (q[1] + q[2] * 0.0) * k + 4)
        m.face(p, "core", [flat(q) for q in p])

    for x in (-HALF, HALF):
        p = [(x, 0, -t), (x, 0, t), (x, h, t), (x, h, -t)]
        quad(p if x < 0 else p[::-1])
    for y, open_ in ((0, hole.under), (h, hole.over)):
        l, r = hole.u - hole.a - 0.1, hole.u + hole.a + 0.1
        for x0, x1 in ((-HALF, l), (r, HALF)) if open_ else ((-HALF, HALF),):
            if x1 - x0 < 0.02:
                continue
            p = [(x0, y, -t), (x1, y, -t), (x1, y, t), (x0, y, t)]
            quad(p if y == 0 else p[::-1])


def lying(m, rand, x0, x1, foot, count):
    """Loose brick where it came to rest."""
    for i in range(count):
        half = rand.random() < 0.45
        size = (0.11 if half else 0.215, 0.066, 0.102)
        x, z = rand.uniform(x0, x1), rand.uniform(-0.13, 0.15)
        y = min(foot(x - 0.05), foot(x + 0.05))
        brick(
            m,
            (x - size[0] / 2, y, z - size[2] / 2),
            (x + size[0] / 2, y + size[1], z + size[2] / 2),
            rand,
            turn=rand.uniform(0, math.pi),
            tip=rand.uniform(-0.25, 0.25),
            jag=0.04 if half else 0,
        )


def build():
    colours = {"face": (0.42, 0.36, 0.26, 1), "inside": (0.3, 0.34, 0.27, 1), "core": (0.2, 0.09, 0.055, 1)}
    for name, colour in colours.items():
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = colour
        mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    groups = {}
    for name in [far + s for s in SHAPES for far in ("", "far-")]:
        m = far_panel(name[4:]) if name.startswith("far-") else panel(name)
        me = bpy.data.meshes.new(name)
        me.from_pydata([to_blender(v) for v in m.verts], [], m.faces)
        for mat in MATERIALS:
            me.materials.append(bpy.data.materials[mat])
        layer = me.uv_layers.new(name="UVMap")
        for poly, mat, uvs in zip(me.polygons, m.mats, m.uvs):
            poly.material_index = mat
            for li, uv in zip(poly.loop_indices, uvs):
                layer.data[li].uv = uv
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        groups[name] = [ob]
    return groups


def finish(ob):
    """Shade in the joints and the depth of the break, and the blast's soot round it."""
    far = ob.name.startswith("far-")
    paint(ob, None, reach=0.22, samples=48, dark=0.42, wear=0.25, worn=("core",))
    me, hole = ob.data, Hole(ob.name.replace("far-", ""))
    # From afar the band stands for bricks with dark joints and hollows between them.
    broken = {i for f in me.polygons if me.materials[f.material_index].name == "core" for i in f.vertices} if far else ()
    shade = me.color_attributes.active_color
    for v, c in zip(me.vertices, shade.data):
        x, y = v.co.x, v.co.z
        d = hole.out(x, y) + 0.12 * noise.noise(Vector((x * 3, y * 3, 2)))
        soot = 0.72 + 0.28 * max(0, min(1, d / 0.3))
        k = c.color[0] * soot * (0.72 if v.index in broken else 1)
        c.color = (k, k, k, 1)
