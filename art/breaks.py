"""What the scripts of the broken walls share (wall_breaks.py, timber_breaks.py):
the plan that the game's rules print, the holes and where they run, and the
making of the models from it."""
import json
import math
import os
import sys

import bpy
from mathutils import Vector, noise

from finish import paint
from kit import to_blender

plan = json.load(open(os.path.join(os.path.dirname(__file__), "out", sys.argv[1] + ".json")))
HALF = plan["bay"] / 2
MATERIALS = ("face", "inside", "core")
# A panel's row and what is open under and over it. The place in the list sets its luck.
SHAPES = ["low-oc", "low-oo", "low-ww", "mid-cc", "mid-co", "mid-oc", "mid-oo", "mid-ww", "pier", "sill"]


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

    half = HALF

    def __init__(self, name):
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

    def into(self, u, v):
        """The way into the hole from a place on its edge."""
        return Vector((self.u - u, (self.v - v) if self.shut(v - self.v) else 0, 0))

    def solid(self, p, lines):
        """Whether wall is left there, outside the ragged lines: count the times a line to the bay's end crosses them."""
        hits, closed = 0, not (self.under or self.over)
        for line in lines:
            for a, b in zip(line, line[1:] + ([line[0]] if closed else [])):
                if (a[1] > p.y) != (b[1] > p.y) and p.x < a[0] + (p.y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]):
                    hits += 1
        return hits % 2 == 0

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


class Pier:
    """What stands beside a window or a door, broken back to a strip at the bay's end, which is at the left."""

    half, height, under, over = plan["pier"]["length"] / 2, plan["pier"]["height"], True, True
    seed = 41.0

    def at(self, v, grow=0.0):
        """Where the strip ends at that height. True to the plan at the head and the foot."""
        near = min(1.0, min(v, self.height - v) / 0.3)
        bend = 0.13 * noise.noise(Vector((3.1, v * 1.5, self.seed))) + 0.05 * noise.noise(Vector((1.7, v * 4, self.seed)))
        return -self.half + plan["pier"]["stays"] - grow + bend * near

    def out(self, u, v):
        return self.at(v) - u

    def into(self, u, v):
        return Vector((1, 0, 0))

    def solid(self, p, lines):
        for a, b in zip(lines[0], lines[0][1:]):
            if a[1] <= p.y <= b[1]:
                return p.x < a[0] + (p.y - a[1]) / max(1e-9, b[1] - a[1]) * (b[0] - a[0])
        return False

    def edge(self, grow, rough, seed, step=0.11, plain=False):
        count, line = round(self.height / step), []
        for i in range(count + 1):
            v = self.height * i / count
            k = rough * (noise.noise(Vector((2, v * 5, seed))) + 0.4 * noise.noise(Vector((2, v * 13, seed + 9))))
            line.append((max(-self.half + 0.02, self.at(v, grow) + k), v))
        return [line], False


class Sill:
    """The wall under a window, broken down to its foot. It stays a little higher where it was bonded into the piers."""

    half, height, under, over = plan["sill"]["length"] / 2, plan["sill"]["height"], False, True
    seed = 57.0

    def at(self, u, grow=0.0):
        """How high it stands there."""
        side = max(0.0, 1 - (self.half - abs(u)) / 0.2)
        return plan["sill"]["stays"] - grow + 0.05 * noise.noise(Vector((u * 3, 4.2, self.seed))) + 0.3 * side * side

    def out(self, u, v):
        return self.at(u) - v

    def into(self, u, v):
        return Vector((0, 1, 0))

    def solid(self, p, lines):
        for a, b in zip(lines[0], lines[0][1:]):
            if a[0] <= p.x <= b[0]:
                return p.y < a[1] + (p.x - a[0]) / max(1e-9, b[0] - a[0]) * (b[1] - a[1])
        return False

    def edge(self, grow, rough, seed, step=0.11, plain=False):
        count, line = round(self.half * 2 / step), []
        for i in range(count + 1):
            u = -self.half + self.half * 2 * i / count
            k = rough * (noise.noise(Vector((u * 5, 2, seed))) + 0.4 * noise.noise(Vector((u * 13, 2, seed + 9))))
            line.append((u, max(0.03, self.at(u, grow) + k)))
        return [line], False


def hole_of(name):
    return Pier() if name == "pier" else Sill() if name == "sill" else Hole(name)


def facing(quad, way):
    """The same corners, turned to face that way."""
    n = (Vector(quad[2]) - Vector(quad[0])).cross(Vector(quad[3]) - Vector(quad[1]))
    return quad if n.dot(way) > 0 else quad[::-1]


def ends(m, hole, thick, material="core"):
    """The panel's own four ends, which show where the wall beside, over or under it has gone."""
    h, t, k = hole.height, thick - 0.004, 0.625

    def quad(p):
        flat = lambda q: ((q[0] + q[2]) * k + 4, (q[1] + q[2] * 0.0) * k + 4)
        m.face(p, material, [flat(q) for q in p])

    if isinstance(hole, Sill):
        h = hole.at(hole.half) - 0.17
    for x in (-hole.half,) if isinstance(hole, Pier) else (-hole.half, hole.half):
        p = [(x, 0, -t), (x, 0, t), (x, h, t), (x, h, -t)]
        quad(p if x < 0 else p[::-1])
    if isinstance(hole, Sill):
        return
    if isinstance(hole, Pier):
        for y in (0, h):
            p = [(-hole.half, y, -t), (hole.at(y, 0.06), y, -t), (hole.at(y, 0.06), y, t), (-hole.half, y, t)]
            quad(p if y == 0 else p[::-1])
        return
    for y, open_ in ((0, hole.under), (h, hole.over)):
        l, r = hole.u - hole.a - 0.1, hole.u + hole.a + 0.1
        for x0, x1 in ((-HALF, l), (r, HALF)) if open_ else ((-HALF, HALF),):
            if x1 - x0 < 0.02:
                continue
            p = [(x0, y, -t), (x1, y, -t), (x1, y, t), (x0, y, t)]
            quad(p if y == 0 else p[::-1])


def build(names, make, colours):
    """A mesh for each name, of what `make` says stands in the panel."""
    for name, colour in colours.items():
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = colour
        mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    groups = {}
    for name in names:
        m = make(name)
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
    me, hole = ob.data, hole_of(ob.name.replace("far-", "").replace("wood-", ""))
    # From afar the band stands for bricks with dark joints and hollows between them.
    broken = {i for f in me.polygons if me.materials[f.material_index].name == "core" for i in f.vertices} if far else ()
    shade = me.color_attributes.active_color
    for v, c in zip(me.vertices, shade.data):
        x, y = v.co.x, v.co.z
        d = hole.out(x, y) + 0.12 * noise.noise(Vector((x * 3, y * 3, 2)))
        soot = 0.72 + 0.28 * max(0, min(1, d / 0.3))
        k = c.color[0] * soot * (0.72 if v.index in broken else 1)
        c.color = (k, k, k, 1)
