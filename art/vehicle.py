"""What tanks, cars, field guns and aeroplanes share: paint by name, rivets,
clean blast holes with bent lips, and a finish that lays mud, shade, wear and
soot into the corners. All of a vehicle is one material in the game, the
soldiers' and vehicles' atlas (src/model-surfaces.ts), so colour lives here."""
import math

import bmesh
import bpy
from mathutils import Vector, noise

from kit import bevel, block, mesh_object, mirror_x, to_blender

# Where each surface lies in the game's atlas: modelTiles in src/model-surfaces.ts.
TILES = {"metal": (0, 1, 1), "walnut": (1, 1, 1), "leather": (2, 0, 1), "webbing": (1, 0, 1), "solid": (3.5, 1, 0.5)}
PAINTS = {}


def linear(hex_):
    return [(int(hex_[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]


# What a cut leaves behind: raw, burnt edges.
PAINTS["dark"] = (linear("#2a241d"), "metal")
PAINTS["torn"] = (linear("#8b8069"), "metal")
CHAR = Vector(linear("#231d18"))


def paints(**named):
    """`body=("#6b6447", "metal")`: a colour as the eye sees it, and its surface."""
    for name, (hex_, surface) in named.items():
        PAINTS[name] = (linear(hex_), surface)
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*linear(hex_), 1)


# ---- Shapes ------------------------------------------------------------------


def name(ob, n):
    ob.name = n
    return ob


def box(n, lo, hi, m, edge=0.0):
    b = name(block(n, lo, hi, m), n)
    return bevel(b, edge, 1) if edge else b


def side(parts):
    """The right side's pieces and the same on the left."""
    out = []
    for p in parts:
        q = mirror_x(p)
        q.name = p.name.split(".")[0] + " left"
        p.name = p.name.split(".")[0] + " right"
        out += [p, q]
    return out


def rounded(corners, steps=7):
    """(z, y, r) corners to a smooth closed outline: the same curve as src/render/blender-tank.ts runs its track on."""
    out, n = [], len(corners)
    for i, (z, y, r) in enumerate(corners):
        ends = []
        for o in (corners[i - 1], corners[(i + 1) % n]):
            d = math.hypot(o[0] - z, o[1] - y)
            k = min(r, d / 2.05) / d
            ends.append((z + (o[0] - z) * k, y + (o[1] - y) * k))
        for s in range(steps if r else 1):
            t = s / (steps - 1) if r else 0
            u = 1 - t
            out.append(tuple(u * u * a + 2 * u * t * c + t * t * b for a, c, b in zip(ends[0], (z, y), ends[1])))
    return out


def area(o):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(o, o[1:] + o[:1])) / 2


def inset(outline, by):
    """The outline drawn in by so many metres."""
    o = outline if area(outline) > 0 else outline[::-1]
    out, n = [], len(o)
    for i in range(n):
        a, b, c = Vector(o[i - 1]), Vector(o[i]), Vector(o[(i + 1) % n])
        e, f = (b - a).normalized(), (c - b).normalized()
        n1, n2 = Vector((-e.y, e.x)), Vector((-f.y, f.x))
        m = n1 + n2
        m = m / max(0.4, m.dot(n1))
        out.append(tuple(b + m * by))
    return out


def clip(outline, k, lo, hi):
    """The part of a convex outline between two values of its coordinate `k`."""
    for limit, keep in ((lo, 1), (hi, -1)):
        out = []
        for a, b in zip(outline, outline[1:] + outline[:1]):
            da, db = (a[k] - limit) * keep, (b[k] - limit) * keep
            if da >= 0:
                out.append(a)
            if (da < 0) != (db < 0):
                t = da / (da - db)
                out.append(tuple(x + (y - x) * t for x, y in zip(a, b)))
        outline = out
    return outline


def along(outline, step, closed=True):
    """Points every `step` metres round an outline."""
    pts = outline + outline[:1] if closed else outline
    total = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
    n = max(1, round(total / step))
    want, run, out = [i * total / n for i in range(n if closed else n + 1)], 0, []
    for a, b in zip(pts, pts[1:]):
        d = math.dist(a, b)
        while want and want[0] <= run + d + 1e-6:
            t = (want.pop(0) - run) / max(d, 1e-9)
            out.append(tuple(x + (y - x) * t for x, y in zip(a, b)))
        run += d
    return out


def rivets(name, places, out, material, r=0.03, high=0.018, sides=4):
    """Low domes, all one mesh: a big flat cone each, which the ink leaves alone."""
    n = Vector(out).normalized()
    a = n.orthogonal().normalized()
    b = n.cross(a)
    verts, faces = [], []
    for p in places:
        p, k = Vector(p), len(verts)
        for i in range(sides):
            t = 2 * math.pi * i / sides
            verts.append(tuple(p - n * 0.002 + (a * math.cos(t) + b * math.sin(t)) * r))
        verts.append(tuple(p + n * high))
        faces += [(k + i, k + (i + 1) % sides, k + sides) for i in range(sides)]
    ob = mesh_object(name, verts, faces, material)
    # Open cones have no inside to tell from: turn each to face out.
    way = to_blender(tuple(n))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.dot(way) < 0])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def shell(ob, by, open_ends=False):
    """Hollows a closed piece: walls `by` thick, inside its old outline."""
    if open_ends:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.x) > 0.99], context="FACES")
        bm.to_mesh(ob.data)
        bm.free()
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("s", "SOLIDIFY")
    m.thickness = by
    m.offset = -1
    m.use_even_offset = True
    bpy.ops.object.modifier_apply(modifier="s")
    return ob


def star(rng, points, radius, rough=0.3, squash=1.0):
    """A ragged outline: (angle, reach) pairs, far and near by turns."""
    out = []
    for i in range(points * 2):
        a = math.pi * (i + rng.uniform(-0.42, 0.42)) / points
        r = radius * (1 + rough * (0.75 if i % 2 else -0.55) + rng.uniform(-0.2, 0.2))
        out.append((math.cos(a) * r, math.sin(a) * r * squash))
    return out


def hole(at, out, outline, deep=1.0, up=(0, 1, 0)):
    """A cutter of that outline, and the frame it was drawn in."""
    n = Vector(out).normalized()
    v = Vector(up) - n * Vector(up).dot(n)
    v = v.normalized() if v.length > 1e-3 else n.orthogonal().normalized()
    u = v.cross(n)
    c = Vector(at)
    frame = lambda x, y, z: tuple(c + u * x + v * y + n * z)
    k = len(outline)
    verts = [frame(x, y, -deep) for x, y in outline] + [frame(x, y, deep) for x, y in outline]
    faces = [tuple(range(k)), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
    return mesh_object("cutter", verts, faces, "dark"), frame


def lips(name, frame, outline, rng, material, bend=1, long=0.8, thick=0.025, skip=0.15):
    """Plate torn back round a hole: one bent tongue from each point of the
    ragged edge to the next, curling out (bend 1) or in (-1)."""
    parts, k = [], len(outline)
    for i in range(0, k, 2):
        a, b, tip = Vector(outline[(i + 1) % k]), Vector(outline[i - 1]), Vector(outline[i])
        if rng.random() < skip:
            continue
        mid = (a + b) / 2
        reach = max(0.12, mid.length * long * rng.uniform(0.55, 1.1))
        # Its root lies along the hole's rim; it folds back over the plate as it leaves it.
        away = mid.normalized()
        rows = []
        for s, wide in ((0, 1.0), (0.45, 0.72), (1, 0.12)):
            turn = math.radians(38 + 62 * s) * rng.uniform(0.9, 1.1)
            c = mid + away * (reach * s * math.cos(turn) * 0.55)
            h = reach * s * math.sin(turn)
            rows.append([(c + (e - mid) * wide, h) for e in (a, b)])
        verts, faces = [], []
        for side in (0, 1):
            for row in rows:
                for p, h in row:
                    q = p + away * (thick * side)
                    verts.append(frame(q.x, q.y, bend * (h + (0 if side else thick * 0.4))))
        for s in range(2):
            j = s * 2
            faces += [(j, j + 1, j + 3, j + 2), (6 + j, 6 + j + 2, 6 + j + 3, 6 + j + 1), (j, j + 2, j + 8, j + 6), (j + 1, j + 7, j + 9, j + 3)]
        faces += [(4, 5, 11, 10), (0, 6, 7, 1)]
        parts.append(mesh_object(name, verts, faces, material))
    return parts


# ---- Finish ------------------------------------------------------------------


def atlas(ob):
    """Texture places: one flat sheet a side, the whole vehicle inside one tile,
    since the plate the game lays over it (src/vehicle-surfaces.ts) carries the detail. Wood has its grain along the piece."""
    me = ob.data
    layer = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name="UVMap")
    names = [m.name for m in me.materials]
    pad = 3 / 128
    for f in me.polygons:
        surface = PAINTS[names[f.material_index]][1]
        x, y, side = TILES[surface]
        n = [abs(c) for c in f.normal]
        k = n.index(max(n))
        centre = f.center
        for li in f.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            a, b = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[k]
            if surface == "metal":
                u, v = 0.5 + a / 9.5, 0.5 + b / 9.5
            else:
                ca, cb = ((centre.y, centre.z), (centre.x, centre.z), (centre.x, centre.y))[k]
                u, v = 0.5 + (a - ca) * 0.3, 0.5 + (b - cb) * 0.3
            u, v = (pad + max(0, min(1, c)) * (1 - 2 * pad) for c in (u, v))
            # The file keeps v upside down, as glTF has it.
            layer.data[li].uv = ((x + side * u) / 4, 1 - (y + side * v) / 2)


def shade(ob, reach, samples=48):
    """How open each corner is to the sky, 0 to 1, from Cycles."""
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.world = s.world or bpy.data.worlds.new("w")
    s.world.light_settings.distance = reach
    me = ob.data
    ao = me.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = ao
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    out = [c.color[0] for c in me.color_attributes["AO"].data]
    me.color_attributes.remove(me.color_attributes["AO"])
    return out


def standing_out(me):
    """How far each corner stands out from those next to it: where paint wears."""
    bend, count = [0.0] * len(me.vertices), [0] * len(me.vertices)
    for e in me.edges:
        a, b = (me.vertices[i] for i in e.vertices)
        d = b.co - a.co
        if d.length < 1e-7:
            continue
        d.normalize()
        for v, way in ((a, d), (b, -d)):
            bend[v.index] += max(-1, min(1, -v.normal.dot(way)))
            count[v.index] += 1
    return [max(0, min(1, (b / max(1, c) - 0.1) / 0.35)) for b, c in zip(bend, count)]


def plates(me, vary=0.09):
    """A tone for each loose piece, by where it lies."""
    near = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        near[a].append(b)
        near[b].append(a)
    out = [None] * len(near)
    for i in range(len(near)):
        if out[i] is None:
            p = me.vertices[i].co
            h = math.sin(round(p.x, 2) * 12.7 + round(p.y, 2) * 7.3 + round(p.z, 2) * 31.1) * 437.58
            t, todo = 1 + (h - math.floor(h) - 0.5) * 2 * vary, [i]
            out[i] = t
            while todo:
                for j in near[todo.pop()]:
                    if out[j] is None:
                        out[j] = t
                        todo.append(j)
    return out


def finish(ob, mud="#4d3f2c", mud_height=1.0, reach=0.6, deep=0.42, wear=0.35, fires=(), burnt=0.0, at=(0, 0, 0), round_=None):
    """Colour in every corner: its paint, mud from the ground up, shade, worn
    edges, and for a wreck soot round `fires` ((x, y, z), metres) and rust beyond."""
    me = ob.data
    atlas(ob)
    open_ = shade(ob, reach)
    out = standing_out(me)
    names = [m.name for m in me.materials]
    paint = [None] * len(me.vertices)
    for f in me.polygons:
        for i in f.vertices:
            paint[i] = names[f.material_index]
    tone = plates(me)
    layer = me.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    dirt = Vector(linear(mud))
    fires = [(to_blender(p), r) for p, r in fires]
    lift = to_blender(at)
    # Lighter or darker by the piece itself (aeroplane.py); 0 is a piece that says nothing.
    tint = me.attributes.get("tint")
    for v in me.vertices:
        rgb, surface = PAINTS[paint[v.index] or names[0]]
        p = v.co + lift
        c = Vector(rgb)
        n = noise.noise(p * 1.3) * 0.6 + noise.noise(p * 4.1) * 0.4
        # Each plate was painted, and has weathered, a little apart from its neighbour.
        c = c * (1 + n * 0.16) * tone[v.index] * ((tint.data[v.index].value or 1) if tint else 1)
        k = max(0, min(1, 1 - (p.z + n * 0.35) / mud_height)) ** 1.2 * 0.9 if mud_height else 0
        if round_:
            # A wheel is dirty from its rim in, whichever way it stands.
            k = max(0, min(1, (math.hypot(p.y, p.z) + n * 0.08 - round_[0]) / (round_[1] - round_[0]))) * 0.6
        # Mud lies thickest in the corners and wears off the edges.
        k *= 0.75 + 0.5 * (1 - open_[v.index])
        c = c.lerp(dirt * (0.9 + n * 0.3), min(1, k))
        if surface == "metal" and open_[v.index] > 0.55:
            c = c * (1 + wear * out[v.index] * (1 - k))
        if burnt:
            heat = max([0, *(1 - (p - q).length / r for q, r in fires)])
            soot = max(0, min(1, burnt + heat * 1.35 + n * 0.55))
            # Paint and lime burn off, and plate torn a moment ago still shines.
            soot *= 0.45 if paint[v.index] == "torn" else 1
            rust = max(0, min(1, n * 1.7 + 0.4)) * max(0, min(1, 1.2 - heat * 1.1))
            c = c.lerp(CHAR, soot * 0.88)
            c = c.lerp(Vector((0.12, 0.048, 0.018)), rust * (0.68 if surface == "metal" else 0.12))
            # The comic look dyes what is greener than it is red slate blue; burnt paint has no side.
            k = min(1, burnt * 4)
            c.y += (min(c.y, c.x * 0.84) - c.y) * k
            c.z += (min(c.z, c.y) - c.z) * k
        c = c * (deep + (1 - deep) * min(1, open_[v.index] * 1.12))
        if v.normal.z < -0.5:
            c = c * 0.75
        layer.data[v.index].color = (*(max(0, min(1, q)) for q in c), 1)
    me.color_attributes.active_color = me.color_attributes["Shade"]
    me.color_attributes.render_color_index = 0
    # One material in the game.
    one = bpy.data.materials.get("vehicle") or bpy.data.materials.new("vehicle")
    me.materials.clear()
    me.materials.append(one)
    for f in me.polygons:
        f.material_index = 0


def plate_bent(name, wide, long, thick, rng, material, bend, cells=4):
    """A torn sheet of plate, curled along one way, lying flat at the origin."""
    verts, faces, n = [], [], cells + 1
    for side in (0, 1):
        for i in range(n):
            for j in range(n):
                u, v = i / cells - 0.5, j / cells - 0.5
                edge = i in (0, cells) or j in (0, cells)
                r = random_at(rng, i, j) * 0.09 if edge else 0
                verts.append((u * wide * (1 + r), bend * (u * u * 1.6 + v * u) + side * thick, v * long * (1 - r)))
    at = lambda s, i, j: s * n * n + i * n + j
    for i in range(cells):
        for j in range(cells):
            faces.append((at(1, i, j), at(1, i + 1, j), at(1, i + 1, j + 1), at(1, i, j + 1)))
            faces.append((at(0, i, j), at(0, i, j + 1), at(0, i + 1, j + 1), at(0, i + 1, j)))
    rim = [(i, 0) for i in range(cells)] + [(cells, j) for j in range(cells)] + [(i, cells) for i in range(cells, 0, -1)] + [(0, j) for j in range(cells, 0, -1)]
    for a, b in zip(rim, rim[1:] + rim[:1]):
        faces.append((at(0, *a), at(0, *b), at(1, *b), at(1, *a)))
    return mesh_object(name, verts, faces, material)


_ragged = {}


def random_at(rng, i, j):
    """The same shake for both faces of a sheet."""
    return _ragged.setdefault((id(rng), i, j), rng.uniform(-1, 1))


def ringed(name, profile, material, at=(0, 0, 0), axis="x", sides=24):
    """Lathe work with a hole through it: a closed (along, radius) outline."""
    k, verts, faces = len(profile), [], []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        for along_, r in profile:
            c, s = r * math.cos(a), r * math.sin(a)
            p = {"z": (c, s, along_), "x": (along_, c, s), "y": (c, along_, s)}[axis]
            verts.append(tuple(p[q] + at[q] for q in range(3)))
        for j in range(k):
            n = (j + 1) % k
            faces.append((i * k + j, i * k + n, (i + 1) % sides * k + n, (i + 1) % sides * k + j))
    return mesh_object(name, verts, faces, material)


def sweep(name, path, section, x, material):
    """A closed section of (aside, outward) points drawn along a (z, y) path: mudguards."""
    rings = []
    for i, (z, y) in enumerate(path):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        n = (-d.y, d.x) if d.x >= 0 or abs(d.y) > 0.999 else (-d.y, d.x)
        rings.append([(x + s, y + n[1] * o, z + n[0] * o) for s, o in section])
    from kit import loft

    return loft(name, rings, material)
