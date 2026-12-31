"""The goods yard of Railhead: what stands on its sidings, and what stands round them.

Every piece lies on y 0, the yard's floor. Wagons and the engine lie along z
about their middle, the engine's chimney towards -z; a wall's piece looks towards
+z from z 0. src/railway-models.ts puts them where the map has them, inside
the boxes the rules know."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from mathutils.bvhtree import BVHTree

from kit import bevel, cross, cut, loft, mesh_object, plate, rod, to_blender, turned
from vehicle import box, finish as lay, name, paints, ringed, rivets

MANY_PIECES = True
RAIL = 0.19
WIDE = 1.25


def colours():
    paints(
        oxide=("#844735", "walnut"),
        oxide_door=("#743c2c", "walnut"),
        oak=("#6d563b", "walnut"),
        deal=("#8a6f49", "walnut"),
        plank=("#77624a", "walnut"),
        fence=("#5a4a39", "walnut"),
        gate=("#67533c", "walnut"),
        post=("#40342a", "walnut"),
        gap=("#1c1814", "solid"),
        iron=("#34322f", "metal"),
        black=("#262523", "metal"),
        bright=("#625e57", "metal"),
        rail=("#6a645c", "metal"),
        roof=("#494643", "webbing"),
        engine=("#33493d", "metal"),
        panel=("#3f594a", "metal"),
        red=("#93372a", "metal"),
        brass=("#b8934a", "metal"),
        glass=("#14181b", "solid"),
        lamp=("#cfc7b0", "metal"),
        board=("#cfc6b0", "solid"),
        coal=("#232220", "solid"),
        sheet=("#6d6a4c", "webbing"),
        rope=("#a08e68", "webbing"),
        leather=("#4a382b", "leather"),
        crane=("#35423c", "metal"),
        tin=("#626763", "metal"),
        brick=("#824a38", "solid"),
        brick_dark=("#6f3d2d", "solid"),
        brick_pale=("#91604a", "solid"),
        blue_brick=("#454041", "solid"),
        stone=("#8d877b", "solid"),
        shell=("#9b843f", "metal"),
        shell_green=("#747a55", "metal"),
        nose=("#74402f", "metal"),
    )


# ---- Shapes ------------------------------------------------------------------


def put(ob, at=(0, 0, 0), yaw=0.0):
    """Turned about the vertical, then moved, in the game's axes."""
    ob.data.transform(Matrix.Translation(to_blender(at)) @ Matrix.Rotation(yaw, 4, "Z"))
    return ob


def copied(p, matrix):
    q = p.copy()
    q.data = p.data.copy()
    bpy.context.scene.collection.objects.link(q)
    q.data.transform(matrix)
    if matrix.determinant() < 0:
        q.data.flip_normals()
    q.name = p.name
    q["twin"] = 1
    return q


def both(make):
    """What stands on one side, and again on the other, turned half round. The file holds
    it once ("van half"): the second is here only to shade the first."""
    out = make()
    for p in out:
        p["half"] = "half"
    return out + [copied(p, Matrix.Rotation(math.pi, 4, "Z")) for p in out]


def pair(parts):
    """The right side's pieces, and their mirror images on the left ("engine mirror")."""
    for p in parts:
        p["half"] = "mirror"
    return parts + [copied(p, Matrix.Diagonal((-1, 1, 1, 1))) for p in parts]


def faced(ob, out):
    """An open sheet has no inside to tell from: turns each face to look `out`."""
    way = to_blender(out)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.dot(way) < 0])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def boards(n, at, along, up, out, count, wide, high, m, rng=None, gap=0.014, deep=0.03, uneven=0.0, ends=False):
    """Boards side by side: each a face with its long edges planed off, so that a groove runs between them.
    `at` is the first one's corner; `along`, `up` and `out` are unit vectors, `high` runs up each board."""
    a, u, o, p = Vector(along), Vector(up), Vector(out), Vector(at)
    verts, faces = [], []
    for i in range(count):
        proud = rng.uniform(-0.006, 0.006) if rng else 0
        top = high + (rng.uniform(-uneven, uneven) if uneven else 0)
        k = len(verts)
        for s, t, d in ((0, 0, -deep), (gap, 0, proud), (wide - gap, 0, proud), (wide, 0, -deep)):
            for h in (0, top):
                verts.append(tuple(p + a * (i * wide + s) + u * h + o * d))
        faces += [(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 5, k + 4), (k + 4, k + 5, k + 7, k + 6)]
        if ends:
            for h in (0, 1):
                faces.append((k + h, k + 2 + h, k + 4 + h, k + 6 + h))
    ob = mesh_object(n, verts, faces, m)
    # The ends look along the boards, everything else out.
    ob_out = to_blender(tuple(o))
    ob_up = to_blender(tuple(u))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    mid = to_blender(tuple(p + u * high / 2))
    turn = []
    for f in bm.faces:
        if abs(f.normal.dot(ob_up)) > 0.9:
            if f.normal.dot(ob_up) * (f.calc_center_median() - mid).dot(ob_up) < 0:
                turn.append(f)
        elif f.normal.dot(ob_out) < 0:
            turn.append(f)
    bmesh.ops.reverse_faces(bm, faces=turn)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def beam(n, a, b, wide, thick, m, out=(1, 0, 0)):
    """A flat bar from a to b, `wide` across and `thick` along `out`."""
    p, q, o = Vector(a), Vector(b), Vector(out).normalized()
    w = (q - p).normalized().cross(o).normalized() * wide / 2
    t = o * thick / 2
    ring = lambda c: [tuple(c - w - t), tuple(c + w - t), tuple(c + w + t), tuple(c - w + t)]
    return name(loft(n, [ring(p), ring(q)], m), n)


def pipe(n, a, b, r, m, sides=5):
    """A straight round bar from a to b."""
    p, q = Vector(a), Vector(b)
    d = (q - p).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    ring = lambda c: [tuple(c + (u * math.cos(2 * math.pi * k / sides) + v * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)]
    return name(loft(n, [ring(p), ring(q)], m), n)


def bolts(places, out, r=0.024):
    return rivets("bolts", places, out, "black", r=r, high=0.02)


def link(at, turned_=False):
    ob = ringed("link", [(-0.016, 0.05), (0, 0.034), (0.016, 0.05), (0, 0.066)], "black", axis="x" if turned_ else "z", sides=7)
    ob.data.transform(Matrix.Diagonal((1, 1, 1.7, 1)))
    return put(ob, at)


def lump(rng, at, size, m):
    """A lump of coal: a cube cut by a few flat planes."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    for _ in range(4):
        n = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0.3, 0.8))).normalized()
        c = bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=n * rng.uniform(0.75, 1.05), plane_no=n, clear_outer=True)
        edges = [e for e in c["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.contextual_create(bm, geom=edges)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.25)
    # What lies in the heap is never seen.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context="FACES")
    spin = Matrix.Rotation(rng.uniform(0, 6.28), 3, "Z")
    s = [size * rng.uniform(0.75, 1.2) for _ in range(3)]
    vs = {v: i for i, v in enumerate(bm.verts)}
    where = [spin @ Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2] * 0.75)) for v in bm.verts]
    verts = [(at[0] + p.x, at[1] + p.z, at[2] - p.y) for p in where]
    faces = [tuple(vs[v] for v in f.verts) for f in bm.faces]
    bm.free()
    return mesh_object("coal", verts, faces, m)


# ---- What every wagon has ----------------------------------------------------


def wheel(x, y, z, tread, m, spokes, sides, rim=0.07):
    """A spoked wheel on the right-hand rail, its face towards +x."""
    flange = tread + 0.035
    out = [ringed("tyre", [(-0.07, tread - rim), (-0.075, flange), (-0.045, flange), (-0.035, tread + 0.004), (0.055, tread - 0.004), (0.055, tread - rim)], m, at=(x, y, z), sides=sides)]
    out.append(turned("hub", [(-0.06, 0.1), (0.05, 0.1), (0.07, 0.075), (0.075, 0.03)], m, at=(x, y, z), axis="x", sides=7))
    for i in range(spokes):
        a = 2 * math.pi * (i + 0.5) / spokes
        c, s = math.cos(a), math.sin(a)
        ring = lambda r, w, d: [(x - d, y + c * r - s * w, z + s * r + c * w), (x - d, y + c * r + s * w, z + s * r - c * w), (x + d, y + c * r + s * w, z + s * r - c * w), (x + d, y + c * r - s * w, z + s * r + c * w)]
        out.append(name(loft("spoke", [ring(0.08, 0.034, 0.03), ring(tread - rim + 0.01, 0.026, 0.024)], m), "spoke"))
    return out


def axle():
    """A wagon's axle: wheels, guides, grease boxes, springs and brake blocks, about the axle's own place along the wagon."""
    y = 0.63
    out = [turned("axle", [(-0.95, 0.055), (0.95, 0.055)], "black", at=(0, y, 0), axis="x", sides=6)]

    def half():
        p = wheel(0.75, y, 0, y - RAIL, "iron", 8, 16)
        # The guides the box slides in, and the box with its lid.
        p.append(name(plate("guide", [(-0.42, 0.86), (0.42, 0.86), (0.2, 0.5), (0.13, 0.44), (-0.13, 0.44), (-0.2, 0.5)], 0.93, 0.95, "iron"), "guide"))
        p.append(box("grease box", (0.92, 0.5, -0.12), (1.09, 0.74, 0.12), "black", 0.02))
        p.append(box("grease lid", (1.085, 0.56, -0.08), (1.11, 0.7, 0.08), "iron"))
        # Its spring: leaves, each shorter than the one above.
        for k in range(4):
            long = 0.62 - 0.13 * k
            sag = lambda z: 0.12 * (z / 0.62) ** 2
            path = [(-long, 0.79 - 0.034 * k + sag(long)), (0, 0.79 - 0.034 * k), (long, 0.79 - 0.034 * k + sag(long))]
            top = [(z, v + 0.028) for z, v in path[::-1]]
            p.append(name(plate("spring", path + top, 0.97, 1.05, "iron"), "spring"))
        p.append(box("buckle", (0.96, 0.66, -0.05), (1.06, 0.84, 0.05), "black"))
        for s in (-1, 1):
            p.append(box("shackle", (0.97, 0.87, s * 0.62 - 0.035), (1.05, 0.99, s * 0.62 + 0.035), "black"))
        # The brake block hangs against the tread.
        p.append(name(plate("brake block", [(0.45, 0.45), (0.53, 0.42), (0.55, 0.8), (0.48, 0.78), (0.455, 0.62)], 0.7, 0.8, "oak"), "brake block"))
        p.append(beam("brake hanger", (0.75, 0.62, 0.53), (0.75, 0.95, 0.5), 0.05, 0.03, "iron"))
        return p

    return out + both(half)


def buffers(y=0.8):
    """The +z end of anything on the line: a beam, two buffers, the hook and its chain. Its face stands at z 0."""
    out = [box("headstock", (-WIDE + 0.02, 0.62, -0.17), (WIDE - 0.02, 0.96, -0.02), "oxide", 0.012)]
    for s in (-1, 1):
        x = s * 0.85
        out.append(turned("buffer case", [(-0.03, 0.15), (0.0, 0.15), (0.02, 0.11), (0.14, 0.095)], "black", at=(x, y, 0), sides=8))
        out.append(turned("buffer", [(0.12, 0.05), (0.2, 0.05), (0.21, 0.17), (0.235, 0.18), (0.25, 0.14), (0.258, 0.05)], "iron", at=(x, y, 0), sides=10))
        out.append(bolts([(x + a, y + b, -0.02) for a in (-0.17, 0.17) for b in (-0.12, 0.12)], (0, 0, 1)))
        out.append(box("end strap", (s * 1.1 - 0.05, 0.64, -0.03), (s * 1.1 + 0.05, 0.94, -0.005), "black"))
    out.append(name(plate("hook", [(-0.05, 0.84), (0.1, 0.83), (0.13, 0.9), (0.18, 0.89), (0.18, 0.78), (0.12, 0.73), (-0.05, 0.76)], -0.025, 0.025, "black"), "hook"))
    out += [link((0, 0.68, 0.12), True), link((0, 0.54, 0.12)), link((0, 0.41, 0.12), True)]
    return out


def frame(half):
    """Solebars and floor under a body `half` its length."""
    out = [box("floor", (-1.08, 0.74, -half + 0.12), (1.08, 0.84, half - 0.12), "gap")]

    def right():
        p = [box("solebar", (1.0, 0.64, -half + 0.12), (1.09, 0.93, half - 0.12), "iron")]
        for y in (0.63, 0.905):
            p.append(box("flange", (1.08, y, -half + 0.12), (1.15, y + 0.03, half - 0.12), "iron"))
        # The brake's lever along the frame, and its guide.
        p.append(beam("lever", (1.17, 0.68, -0.35), (1.17, 0.57, 1.0), 0.05, 0.025, "bright"))
        p.append(beam("lever guide", (1.14, 0.4, 0.95), (1.14, 0.92, 0.95), 0.06, 0.03, "iron"))
        p.append(name(plate("vee", [(-0.16, 0.64), (0.16, 0.64), (0.04, 0.42), (-0.04, 0.42)], 1.04, 1.07, "iron"), "vee"))
        return p

    out += both(right)
    out.append(turned("brake shaft", [(-1.08, 0.03), (1.08, 0.03)], "iron", at=(0, 0.47, 0), axis="x", sides=6))
    return out


# ---- Wagons ------------------------------------------------------------------


def van():
    rng = random.Random(3)
    half, foot, eave, face = 3.25, 0.86, 3.0, 1.2
    out = frame(half)
    out.append(box("inside", (-face + 0.03, foot, -half + 0.06), (face - 0.03, eave + 0.05, half - 0.06), "gap"))
    door = 0.92

    def side():
        p = []
        for lo, hi in ((-half + 0.1, -door), (door, half - 0.1)):
            count = round((hi - lo) / 0.2)
            p.append(boards("side", (face, foot, lo), (0, 0, 1), (0, 1, 0), (1, 0, 0), count, (hi - lo) / count, eave - foot, "oxide", rng))
            # A brace leans from the foot by the door up to the corner.
            a, b = (lo + 0.07, hi - 0.07) if lo > 0 else (hi - 0.07, lo + 0.07)
            p.append(beam("brace", (face + 0.028, foot + 0.1, a), (face + 0.028, eave - 0.52, b), 0.1, 0.045, "iron"))
            # Air for the horses: a louvre under the eaves.
            mid = (lo + hi) / 2
            p.append(box("louvre back", (face - 0.01, eave - 0.42, mid - 0.4), (face + 0.012, eave - 0.1, mid + 0.4), "gap"))
            for k in range(4):
                y = eave - 0.42 + k * 0.08
                p.append(name(loft("slat", [[(face + 0.05, y, z), (face + 0.05, y + 0.02, z), (face, y + 0.09, z), (face, y + 0.07, z)] for z in (mid - 0.38, mid + 0.38)], "oxide_door"), "slat"))
            for z in (mid - 0.42, mid + 0.42):
                p.append(box("louvre post", (face, eave - 0.45, z - 0.035), (face + 0.055, eave - 0.07, z + 0.035), "iron"))
        # Uprights, and rails at foot and eaves.
        for z in (-half + 0.07, -door - 0.05, door + 0.05, half - 0.07):
            p.append(box("upright", (face - 0.03, foot - 0.02, z - 0.06), (face + 0.045, eave, z + 0.06), "iron", 0.01))
            p.append(bolts([(face + 0.045, y, z) for y in (1.0, 1.6, 2.2, 2.8)], (1, 0, 0)))
        p.append(box("foot rail", (face - 0.03, foot - 0.04, -half + 0.03), (face + 0.04, foot + 0.1, half - 0.03), "iron", 0.01))
        p.append(box("eaves", (face - 0.03, eave - 0.07, -half + 0.03), (face + 0.04, eave + 0.03, half - 0.03), "iron", 0.01))
        # The sliding door, on rollers from a rail.
        p.append(box("door back", (face - 0.02, foot + 0.04, -door), (face + 0.01, eave - 0.12, door), "gap"))
        p.append(boards("door", (face + 0.045, foot + 0.05, -door + 0.02), (0, 0, 1), (0, 1, 0), (1, 0, 0), 9, (2 * door - 0.04) / 9, eave - foot - 0.2, "oxide_door", rng))
        for y in (foot + 0.13, 1.9, eave - 0.27):
            p.append(box("door ledge", (face + 0.03, y - 0.055, -door + 0.03), (face + 0.075, y + 0.055, door - 0.03), "oxide_door", 0.008))
        for lo, hi in ((foot + 0.18, 1.85), (1.95, eave - 0.32)):
            p.append(beam("door brace", (face + 0.055, lo, -door + 0.12), (face + 0.055, hi, door - 0.12), 0.1, 0.035, "oxide_door"))
        p.append(box("door rail", (face + 0.02, eave - 0.13, -door - 0.05), (face + 0.08, eave - 0.07, 2.6), "black"))
        for z in (-0.6, 0.6):
            p.append(turned("roller", [(face + 0.05, 0.07), (face + 0.09, 0.07), (face + 0.1, 0.03)], "black", at=(0, eave - 0.1, z), axis="x", sides=8))
            p.append(box("hanger", (face + 0.075, eave - 0.36, z - 0.03), (face + 0.09, eave - 0.1, z + 0.03), "black"))
        p.append(name(rod("handle", [(face + 0.06, 1.35, -0.7), (face + 0.12, 1.37, -0.7), (face + 0.12, 1.63, -0.7), (face + 0.06, 1.65, -0.7)], 0.016, "bright", sides=5, resolution=2), "handle"))
        p.append(box("hasp", (face + 0.05, 1.45, -door - 0.1), (face + 0.09, 1.53, -door + 0.16), "bright"))
        # Its number board: two strokes, no letters.
        p.append(box("number", (face + 0.012, 1.12, 2.3), (face + 0.03, 1.5, 3.05), "board"))
        for y, w in ((1.36, 0.54), (1.21, 0.36)):
            p.append(box("stroke", (face + 0.028, y, 2.4), (face + 0.034, y + 0.055, 2.4 + w), "gap"))
        # A step board under the door.
        p.append(box("step", (1.02, 0.36, -1.0), (1.22, 0.4, 1.0), "oak", 0.008))
        for z in (-0.8, 0.8):
            p.append(beam("step iron", (1.06, 0.38, z), (1.06, 0.66, z), 0.05, 0.025, "iron", (0, 0, 1)))
        return p

    out += both(side)

    def end():
        z = half - 0.03
        p = [boards("end", (-face + 0.05, foot, z), (1, 0, 0), (0, 1, 0), (0, 0, 1), 12, (2 * face - 0.1) / 12, eave - foot + 0.02, "oxide", rng)]
        for x in (-face + 0.05, -0.42, 0.42, face - 0.05):
            p.append(box("end post", (x - 0.05, foot - 0.02, z - 0.02), (x + 0.05, eave + 0.1, z + 0.055), "iron", 0.01))
        for y in (foot + 0.03, eave - 0.05):
            p.append(box("end rail", (-face + 0.03, y - 0.05, z - 0.02), (face - 0.03, y + 0.05, z + 0.045), "iron"))
        return p

    out += both(end)
    # A ladder up the +z end.
    z = half + 0.06
    for x in (0.62, 1.0):
        out.append(box("ladder", (x - 0.02, 0.95, z - 0.02), (x + 0.02, eave + 0.05, z + 0.015), "black"))
    for k in range(7):
        out.append(box("rung", (0.62, 1.1 + 0.29 * k, z - 0.012), (1.0, 1.14 + 0.29 * k, z + 0.02), "black"))
    # The roof: canvas over bent boards, a batten at each seam.
    arc = lambda up, w: [(x * w, eave + 0.03 + up + 0.23 * (1 - x * x)) for x in [-1 + k / 5 for k in range(11)]]
    out.append(name(cross("roof", arc(0.035, 1.29) + arc(0, 1.27)[::-1], -half - 0.05, half + 0.05, "roof"), "roof"))
    for z in (-half - 0.05, -1.1, 1.1, half + 0.01):
        out.append(name(cross("roof batten", arc(0.05, 1.295) + arc(0.02, 1.27)[::-1], z, z + 0.05, "black"), "roof batten"))
    return out


def open_wagon():
    rng = random.Random(5)
    half, foot, top, face = 2.75, 0.86, 1.45, 1.2
    out = frame(half)
    door = 0.72
    planks = 3
    high = (top - foot - 0.02) / planks

    def side():
        p = []
        for lo, hi in ((-half + 0.05, -door), (-door, door), (door, half - 0.05)):
            mid = lo == -door
            p.append(boards("side", (face + (0.02 if mid else 0), foot, lo + 0.01), (0, 1, 0), (0, 0, 1), (1, 0, 0), planks, high, hi - lo - 0.02, "oxide_door" if mid else "oxide", rng, gap=0.02))
        p.append(box("side back", (face - 0.09, foot, -half + 0.05), (face - 0.03, top - 0.02, half - 0.05), "oxide_door"))
        p.append(box("capping", (face - 0.1, top - 0.03, -half + 0.03), (face + 0.03, top, half - 0.03), "iron", 0.008))
        for z in (-door - 0.06, door + 0.06, -half + 0.45, half - 0.45):
            p.append(box("stanchion", (face - 0.01, 0.7, z - 0.04), (face + 0.04, top - 0.02, z + 0.04), "iron", 0.008))
        for z in (-0.45, 0.45):
            p.append(box("door strap", (face + 0.015, foot - 0.05, z - 0.04), (face + 0.04, top - 0.05, z + 0.04), "black"))
            p.append(turned("hinge", [(z - 0.09, 0.035), (z + 0.09, 0.035)], "black", at=(face + 0.035, foot - 0.05, 0), sides=6))
        for s in (-1, 1):
            p.append(box("corner iron", (face - 0.01, foot, s * (half - 0.14) - 0.12), (face + 0.025, top - 0.02, s * (half - 0.14) + 0.12), "iron"))
            p.append(bolts([(face + 0.025, foot + 0.12 + 0.19 * k, s * (half - 0.14) + d) for k in range(3) for d in (-0.07, 0.07)], (1, 0, 0)))
            p.append(name(rod("door pin", [(face + 0.04, top - 0.16, s * door), (face + 0.07, top - 0.16, s * door), (face + 0.07, top - 0.28, s * door)], 0.014, "bright", sides=4, resolution=2), "door pin"))
        p.append(box("number", (face + 0.004, foot + 0.12, 1.35), (face + 0.012, foot + 0.42, 2.0), "board"))
        for y, w in ((foot + 0.3, 0.45), (foot + 0.18, 0.3)):
            p.append(box("stroke", (face + 0.01, y, 1.43), (face + 0.016, y + 0.05, 1.43 + w), "gap"))
        return p

    out += both(side)

    def end():
        z = half - 0.04
        p = [boards("end", (-face + 0.02, foot, z), (0, 1, 0), (1, 0, 0), (0, 0, 1), planks, high, 2 * face - 0.04, "oxide", rng, gap=0.02)]
        p.append(box("end back", (-face + 0.05, foot, z - 0.09), (face - 0.05, top - 0.02, z - 0.03), "oxide_door"))
        p.append(box("capping", (-face, top - 0.03, z - 0.1), (face, top, z + 0.03), "iron", 0.008))
        for x in (-0.55, 0.55):
            p.append(box("end post", (x - 0.05, 0.75, z - 0.01), (x + 0.05, top - 0.02, z + 0.06), "iron", 0.01))
        for s in (-1, 1):
            p.append(box("corner iron", (s * (face - 0.12) - 0.12, foot, z - 0.01), (s * (face - 0.12) + 0.12, top - 0.02, z + 0.025), "iron"))
        return p

    out += both(end)
    # Coal to the brim: a low heap, and lumps enough to hide that it is one.
    n, m = 6, 11
    verts = []
    for i in range(n + 1):
        for j in range(m + 1):
            x, z = (i / n - 0.5) * 2.26, (j / m - 0.5) * 5.3
            edge = min(i, n - i, j, m - j)
            verts.append((x, top - 0.2 + min(edge, 2) * 0.06 + rng.uniform(-0.03, 0.03), z))
    faces = [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(n) for j in range(m)]
    out.append(faced(mesh_object("heap", verts, faces, "coal"), (0, 1, 0)))

    def lumps():
        p = []
        for _ in range(34):
            x, z = rng.uniform(-1.02, 1.02), rng.uniform(0, 2.5)
            edge = min(1, (1.1 - abs(x)) * 1.6, (2.65 - abs(z)) * 1.6)
            p.append(lump(rng, (x, top - 0.18 + 0.11 * edge, z), rng.uniform(0.08, 0.16), "coal"))
        return p

    return out + both(lumps)


def crate(at, w, h, d, rng):
    """A stout case with two iron bands round it."""
    x, y, z = at
    out = [box("case", (x - w / 2 + 0.05, y, z - d / 2 + 0.05), (x + w / 2 - 0.05, y + h - 0.03, z + d / 2 - 0.05), "gap")]
    rows = max(3, round(h / 0.24))
    for yaw, wide, deep in ((0, w, d), (math.pi / 2, d, w), (math.pi, w, d), (-math.pi / 2, d, w)):
        parts = [boards("case side", (-wide / 2 + 0.03, 0, deep / 2 - 0.03), (0, 1, 0), (1, 0, 0), (0, 0, 1), rows, (h - 0.02) / rows, wide - 0.06, "deal", rng, gap=0.016)]
        for s in (-1, 1):
            parts.append(box("case batten", (s * (wide / 2 - 0.09) - 0.06, 0, deep / 2 - 0.035), (s * (wide / 2 - 0.09) + 0.06, h - 0.01, deep / 2), "oak", 0.008))
        for s in (-1, 1):
            if yaw in (math.pi / 2, -math.pi / 2):
                parts.append(box("band", (s * wide * 0.2 - 0.025, 0, deep / 2 - 0.02), (s * wide * 0.2 + 0.025, h + 0.004, deep / 2 + 0.006), "black"))
        out += [put(p, (x, y, z), yaw) for p in parts]
    count = round(d / 0.24)
    out.append(boards("case lid", (x - w / 2, y + h - 0.005, z - d / 2), (0, 0, 1), (1, 0, 0), (0, 1, 0), count, d / count, w, "deal", rng, gap=0.016, deep=0.024, ends=True))
    for s in (-1, 1):
        out.append(box("band", (x - w / 2, y + h - 0.01, z + s * d * 0.2 - 0.025), (x + w / 2, y + h + 0.008, z + s * d * 0.2 + 0.025), "black"))
    return out


def sheeted(at, w, h, d, rng):
    """A load under a tarpaulin, roped down."""
    x, y, z = at
    sides, rows = 28, []
    for t, grow, up in ((0, 1.0, 0.0), (0.5, 0.965, 0.5), (0.85, 0.94, 0.88), (0.96, 0.88, 0.97), (1, 0.6, 1.0)):
        row = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            c, s = math.cos(a), math.sin(a)
            q = 7
            r = (abs(c) ** q + abs(s) ** q) ** (-1 / q)
            fold = (0.035 * (1 - t) * math.sin(k * 2.7 + 1) + 0.012 * math.sin(k * 1.3)) if t < 0.9 else 0
            row.append((x + c * r * (w / 2) * (grow - 0.03) + c * fold, y + h * up + (0.02 * math.sin(k * 1.9) if t == 0 else 0), z + s * r * (d / 2) * (grow - 0.03) + s * fold))
        rows.append(row)
    out = [name(loft("tarpaulin", rows, "sheet"), "tarpaulin")]
    for s in (-0.28, 0.28):
        k = h + 0.012
        for pts in (
            [(-w / 2 - 0.02, 0.0, s * d), (-w / 2 * 0.93, k * 0.9, s * d), (-w / 2 * 0.75, k, s * d), (w / 2 * 0.75, k, s * d), (w / 2 * 0.93, k * 0.9, s * d), (w / 2 + 0.02, 0.0, s * d)],
        ):
            out.append(name(rod("rope", [(x + a, y + b, z + c) for a, b, c in pts], 0.02, "rope", sides=5, resolution=1), "rope"))
    return out


def flat():
    rng = random.Random(7)
    half, top = 2.5, 1.1
    out = frame(half)
    out.append(box("bed", (-1.2, 0.86, -half + 0.03), (1.2, top - 0.03, half - 0.03), "gap"))
    out += both(lambda: [boards("deck", (-1.22, top, 0), (0, 0, 1), (1, 0, 0), (0, 1, 0), 12, half / 12, 2.44, "plank", rng, gap=0.014)])

    def side():
        p = [box("curb", (1.17, 0.88, -half), (1.245, top - 0.01, half), "oxide", 0.01)]
        for z in (-2.1, 0, 2.1):
            p.append(box("pocket", (1.18, 0.78, z - 0.08), (1.25, top + 0.01, z + 0.08), "iron", 0.008))
            p.append(name(loft("stake", [[(1.14, y, z - w), (1.14, y, z + w), (1.225, y, z + w), (1.225, y, z - w)] for y, w in ((top - 0.05, 0.045), (top + 0.46, 0.04), (top + 0.5, 0.02))], "oak"), "stake"))
        for z in (-1.35, -0.7, 0.7, 1.35):
            p.append(ringed("ring", [(-0.012, 0.05), (0, 0.04), (0.012, 0.05), (0, 0.062)], "black", at=(1.255, 0.98, z), axis="x", sides=7))
        return p

    out += both(side)
    out += [box("end curb", (-1.22, 0.88, s * half - 0.035), (1.22, top - 0.01, s * half + 0.035), "oxide", 0.01) for s in (-1, 1)]
    out += crate((0, top, -1.1), 1.5, 1.2, 1.5, rng)
    out += sheeted((0, top, 1.2), 1.4, 0.95, 1.3, rng)
    return out


# ---- The engine --------------------------------------------------------------


def engine():
    out = []
    deck = 1.0
    axles = (-1.9, 0.0, 1.9)
    y = 0.66
    out.append(box("between the frames", (-0.5, 0.5, -3.0), (0.5, 0.98, 3.0), "gap"))

    def right():
        p = [name(plate("frame", [(-3.12, 0.62), (3.12, 0.62), (3.12, 0.99), (-3.12, 0.99)], 0.52, 0.57, "red"), "frame")]
        for z in axles:
            p += wheel(0.74, y, z, y - RAIL, "red", 10, 20, 0.075)
            # The weight that balances the rods, and the pin they turn on.
            fan = [(math.cos(a) * r, math.sin(a) * r) for r, way in ((0.41, 1), (0.24, -1)) for a in [math.radians(65 + 50 * way * (k / 2 - 1) + 25) for k in range(5)][:5]]
            p.append(name(plate("weight", [(z + a, y + b) for a, b in fan], 0.745, 0.79, "red"), "weight"))
            p.append(turned("pin", [(0.78, 0.075), (0.95, 0.075), (0.965, 0.04)], "bright", at=(0, y - 0.18, z), axis="x", sides=8))
        p.append(name(plate("coupling rod", [(-1.99, y - 0.225), (1.99, y - 0.225), (1.99, y - 0.135), (-1.99, y - 0.135)], 0.86, 0.905, "bright"), "coupling rod"))
        p.append(beam("driving rod", (0.94, y - 0.18, 0.0), (0.94, y + 0.02, -1.75), 0.085, 0.045, "bright"))
        # Cylinder, its slide bars and valve chest.
        p.append(turned("cylinder", [(-3.02, 0.12), (-3.0, 0.24), (-2.93, 0.255), (-2.9, 0.225), (-2.36, 0.225), (-2.33, 0.255), (-2.26, 0.24), (-2.24, 0.08)], "engine", at=(0.965, y + 0.02, 0), sides=14))
        p.append(turned("piston rod", [(-2.26, 0.032), (-1.75, 0.032)], "bright", at=(0.965, y + 0.02, 0), sides=6))
        for q in (0.11, -0.09):
            p.append(box("slide bar", (0.92, y + q, -2.28), (1.01, y + q + 0.035, -1.35), "bright"))
        p.append(box("crosshead", (0.9, y - 0.07, -1.86), (1.03, y + 0.12, -1.66), "bright", 0.012))
        p.append(box("valve chest", (0.76, 0.88, -2.95), (1.16, 0.99, -2.3), "black"))
        # The running board, with a deep edge.
        p.append(box("running board", (0.5, deck - 0.01, -3.15), (1.24, deck + 0.045, 3.15), "black"))
        p.append(box("valance", (1.2, 0.9, -3.15), (1.235, deck + 0.02, 3.15), "engine"))
        # The side tank: a rounded shoulder, a raised panel, a plate and its rivets.
        a, b, lo, hi = 0.55, 1.225, deck + 0.04, 2.02
        shoulder = [(b - 0.16 + 0.16 * math.cos(t), hi - 0.16 + 0.16 * math.sin(t)) for t in [math.pi / 2 * k / 4 for k in range(5)]]
        p.append(name(cross("tank", [(a, lo), (b, lo), *shoulder, (a, hi)], -2.35, 0.86, "engine"), "tank"))
        p.append(box("tank panel", (b - 0.01, lo + 0.14, -2.18), (b + 0.012, hi - 0.24, 0.68), "panel", 0.006))
        p.append(rivets("tank rivets", [(b, yy, z) for z in (-2.28, 0.78) for yy in [lo + 0.06 + 0.1 * k for k in range(8)]] + [(b, lo + 0.06, -2.18 + 0.12 * k) for k in range(25)], (1, 0, 0), "engine", r=0.02, high=0.014))
        p.append(box("maker's plate", (b + 0.008, 1.42, -1.05), (b + 0.028, 1.66, -0.45), "brass", 0.008))
        p.append(turned("filler", [(hi - 0.01, 0.16), (hi + 0.06, 0.16), (hi + 0.08, 0.18), (hi + 0.11, 0.17), (hi + 0.13, 0.05)], "engine", at=(0.9, 0, -1.85), axis="y", sides=12))
        # Steps up to the cab.
        p.append(name(plate("step plate", [(1.75, 0.9), (2.35, 0.9), (2.28, 0.32), (1.82, 0.32)], 1.12, 1.15, "black"), "step plate"))
        for yy in (0.33, 0.62):
            p.append(box("step", (1.05, yy, 1.8), (1.24, yy + 0.035, 2.3), "bright"))
        # A handrail along the boiler, on knobs.
        p.append(pipe("handrail", (0.56, 2.3, -2.6), (0.56, 2.3, 0.84), 0.02, "brass"))
        for z in (-2.45, -1.0, 0.45):
            p.append(turned("knob", [(0.46, 0.02), (0.54, 0.02), (0.57, 0.035), (0.59, 0.02)], "brass", at=(0, 2.3, z), axis="x", sides=6))
        return p

    out += pair(right())
    mid, r = 1.82, 0.62
    out.append(turned("boiler", [(-2.5, r), (0.9, r)], "engine", at=(0, mid, 0), sides=22))
    for z in (-1.75, -0.85, 0.05, 0.72):
        out.append(ringed("boiler band", [(z - 0.03, r - 0.01), (z - 0.03, r + 0.018), (z + 0.03, r + 0.018), (z + 0.03, r - 0.01)], "brass", at=(0, mid, 0), axis="z", sides=22))
    # The smokebox, its door and the wheel that shuts it.
    out.append(turned("smokebox", [(-3.0, 0.5), (-3.02, 0.6), (-3.0, 0.665), (-2.97, 0.675), (-2.5, 0.675), (-2.47, 0.655), (-2.47, 0.6)], "black", at=(0, mid, 0), sides=22))
    out.append(turned("smokebox door", [(-3.0, 0.52), (-3.045, 0.51), (-3.09, 0.42), (-3.12, 0.25), (-3.13, 0.05)], "black", at=(0, mid, 0), sides=18))
    out.append(rivets("smokebox rivets", [(math.cos(k * math.pi / 12) * 0.635, mid + math.sin(k * math.pi / 12) * 0.635, -3.005) for k in range(24)], (0, 0, -1), "iron", r=0.022, high=0.018))
    for q in (0.2, -0.2):
        out.append(box("door strap", (-0.6, mid + q - 0.035, -3.115), (0.24, mid + q + 0.035, -3.085), "iron"))
        out.append(turned("door hinge", [(mid + q - 0.07, 0.035), (mid + q + 0.07, 0.035)], "iron", at=(-0.58, 0, -3.07), axis="y", sides=6))
    out.append(turned("door boss", [(-3.12, 0.07), (-3.17, 0.06), (-3.18, 0.03)], "bright", at=(0, mid, 0), sides=8))
    for a, z in ((0.5, -3.185), (2.0, -3.2)):
        c, s = math.cos(a), math.sin(a)
        out.append(beam("door handle", (-c * 0.05, mid - s * 0.05, z), (c * 0.27, mid + s * 0.27, z), 0.035, 0.025, "bright", (0, 0, 1)))
    out.append(name(cross("saddle", [(-0.55, deck), (0.55, deck), (0.42, 1.36), (-0.42, 1.36)], -2.95, -2.52, "black"), "saddle"))
    top = mid + 0.66
    out.append(turned("chimney", [(top - 0.12, 0.34), (top - 0.03, 0.3), (top + 0.05, 0.215), (top + 0.14, 0.185), (top + 0.7, 0.2)], "black", at=(0, 0, -2.74), axis="y", sides=16))
    out.append(ringed("chimney cap", [(top + 0.68, 0.19), (top + 0.7, 0.235), (top + 0.76, 0.275), (top + 0.83, 0.27), (top + 0.87, 0.235), (top + 0.87, 0.17), (top + 0.7, 0.15)], "brass", at=(0, 0, -2.74), axis="y", sides=16))
    out.append(turned("chimney throat", [(top + 0.6, 0.18), (top + 0.74, 0.18)], "gap", at=(0, 0, -2.74), axis="y", sides=10))
    # Dome, sand box, safety valves.
    crown = mid + r
    out.append(turned("dome", [(crown - 0.14, 0.4), (crown - 0.05, 0.35), (crown + 0.05, 0.28), (crown + 0.26, 0.27), (crown + 0.37, 0.24), (crown + 0.45, 0.16), (crown + 0.48, 0.05)], "brass", at=(0, 0, -0.85), axis="y", sides=16))
    out.append(turned("sand box", [(crown - 0.12, 0.3), (crown + 0.16, 0.27), (crown + 0.22, 0.22), (crown + 0.25, 0.08)], "engine", at=(0, 0, -1.75), axis="y", sides=14))
    out.append(turned("valve seat", [(crown - 0.1, 0.24), (crown + 0.05, 0.2), (crown + 0.09, 0.2)], "brass", at=(0, 0, 0.35), axis="y", sides=12))
    for x in (-0.09, 0.09):
        out.append(turned("safety valve", [(crown + 0.05, 0.05), (crown + 0.3, 0.045), (crown + 0.32, 0.065), (crown + 0.36, 0.05)], "brass", at=(x, 0, 0.35), axis="y", sides=8))
    # The cab: plates with a rounded opening each side and dark behind them.
    lo, hi, fore, aft = deck + 0.04, 3.0, 0.86, 3.2
    out.append(box("cab inside", (-1.12, lo, fore + 0.06), (1.12, hi, aft - 0.06), "glass"))

    def cab():
        sheet = box("cab side", (1.185, lo, fore), (1.225, hi, aft), "engine")
        corners = [(1.45, 2.02), (2.55, 2.02), (2.55, 2.84), (1.45, 2.84)]
        from vehicle import inset, rounded

        hole = rounded([(z, q, 0.2) for z, q in corners], 5)
        cut(sheet, plate("hole", hole, 1.0, 1.5, "engine"))
        p = [name(sheet, "cab side")]
        outer = inset(hole, -0.045)
        inner = hole if (outer and len(outer) == len(hole)) else hole
        ring = [name(plate("bead", outer, 1.215, 1.245, "brass"), "bead")]
        cut(ring[0], plate("hole", inner, 1.0, 1.5, "brass"))
        p += [name(ring[0], "bead")]
        p.append(box("cab panel", (1.215, lo + 0.12, 1.0), (1.237, 1.86, 3.05), "panel", 0.006))
        p.append(rivets("cab rivets", [(1.225, q, z) for z in (fore + 0.06, aft - 0.06) for q in [lo + 0.08 + 0.14 * k for k in range(13)]], (1, 0, 0), "engine", r=0.02, high=0.014))
        for z in (1.32, 2.68):
            p.append(name(rod("cab rail", [(1.235, 1.2, z), (1.25, 1.26, z), (1.25, 1.95, z), (1.235, 2.0, z)], 0.018, "brass", sides=5, resolution=1), "cab rail"))
        return p

    out += pair(cab())
    for z, w in ((fore, -1), (aft, 1)):
        out.append(box("cab end", (-1.2, lo, min(z, z - w * 0.04)), (1.2, hi, max(z, z - w * 0.04)), "engine"))
        for x in (-0.76, 0.76) if w < 0 else (-0.5, 0.5):
            out.append(ringed("window rim", [(z - w * 0.01, 0.19), (z + w * 0.03, 0.2), (z + w * 0.03, 0.235), (z - w * 0.01, 0.245)], "brass", at=(x, 2.6, 0), axis="z", sides=14))
            out.append(turned("window", [(z, 0.2), (z + w * 0.012, 0.195)], "glass", at=(x, 2.6, 0), sides=14))
    arc = lambda up, w: [(x * w, hi - 0.02 + up + 0.21 * (1 - x * x)) for x in [-1 + k / 5 for k in range(11)]]
    out.append(name(cross("cab roof", arc(0.04, 1.26) + arc(0, 1.24)[::-1], fore - 0.08, aft + 0.04, "black"), "cab roof"))
    out.append(name(cross("roof rib", arc(0.055, 1.265) + arc(0.03, 1.25)[::-1], 1.98, 2.04, "iron"), "roof rib"))
    # Rear sheet: a coal door, a tool box, a lamp; the whistle on the front.
    out.append(box("tool box", (-0.9, deck + 0.03, aft - 0.02), (-0.2, deck + 0.4, aft + 0.045), "black", 0.012))
    out.append(turned("whistle", [(2.55, 0.02), (2.78, 0.02), (2.79, 0.05), (2.94, 0.05), (2.97, 0.02)], "brass", at=(0.34, 0, fore - 0.14), axis="y", sides=8))
    for z, w, x in ((-3.02, -1, 0.72), (3.2, 1, 0.6)):
        base = deck + 0.04
        out.append(box("lamp", (x - 0.1, base, z - 0.09), (x + 0.1, base + 0.26, z + 0.05 if w > 0 else z + 0.09), "lamp", 0.015))
        out.append(turned("lamp top", [(base + 0.25, 0.09), (base + 0.31, 0.05), (base + 0.34, 0.05)], "black", at=(x, 0, z - 0.01), axis="y", sides=8))
        out.append(turned("lens", [(z + (0.05 if w > 0 else -0.09), 0.065), (z + (0.05 if w > 0 else -0.09) + w * 0.03, 0.05)], "brass", at=(x, base + 0.14, 0), sides=10))
    return out


# ---- The trolley -------------------------------------------------------------


def trolley():
    rng = random.Random(11)
    w, d, h = 2.3, 4.8, 0.2
    out = [box("bed", (-w / 2 + 0.06, 0.09, -d / 2 + 0.05), (w / 2 - 0.06, h - 0.03, d / 2 - 0.05), "gap")]
    out += both(lambda: trolley_end(rng, w, d, h))
    return out


def trolley_end(rng, w, d, h):
    out = [boards("deck", (-w / 2 + 0.05, h, 0), (0, 0, 1), (1, 0, 0), (0, 1, 0), 11, (d / 2 - 0.05) / 11, w - 0.1, "plank", rng)]
    for s in (1,):
        out.append(box("rim", (s * (w / 2 - 0.035) - 0.035, 0.06, -d / 2), (s * (w / 2 - 0.035) + 0.035, h + 0.015, d / 2), "iron", 0.01))
        out.append(box("rim", (-w / 2, 0.06, s * (d / 2 - 0.035) - 0.035), (w / 2, h + 0.015, s * (d / 2 - 0.035) + 0.035), "iron", 0.01))
        out.append(bolts([(s * w / 2, 0.14, -2.1 + 0.6 * k) for k in range(8)], (s, 0, 0)))
        for e in (-1, 1):
            out.append(turned("wheel", [(-0.05, 0.1), (-0.04, 0.15), (0.01, 0.13), (0.03, 0.05)], "black", at=(s * 0.3, 0.17, e * 1.5), axis="x", sides=10))
        z0 = s * 1.85
        for i in range(6):
            for j in range(3):
                x, z = (i - 2.5) * 0.3, z0 + (j - 1) * 0.28
                kind = "shell" if (i + j) % 2 else "shell_green"
                out.append(turned("shell", [(h + 0.02, 0.12), (h + 0.05, 0.128), (h + 0.62, 0.124)], kind, at=(x, 0, z), axis="y", sides=8))
                out.append(turned("shell band", [(h + 0.6, 0.134), (h + 0.67, 0.128)], "bright", at=(x, 0, z), axis="y", sides=8))
                out.append(turned("shell nose", [(h + 0.66, 0.122), (h + 0.79, 0.1), (h + 0.9, 0.055), (h + 0.98, 0.02)], "nose", at=(x, 0, z), axis="y", sides=8))
        a, b, top = 0.95, 0.45, 1.05
        for i in (-1, 1):
            for k in (-1, 0, 1):
                out.append(box("cage post", (k * (a - 0.045) - 0.045, h, z0 + i * (b - 0.02) - 0.03), (k * (a - 0.045) + 0.045, h + top - (0.3 if k == 0 else 0), z0 + i * (b - 0.02) + 0.03), "oak", 0.008))
            for y in (0.12, 0.42, 0.7):
                out.append(box("cage slat", (-a, h + y, z0 + i * b - 0.02), (a, h + y + 0.12, z0 + i * b + 0.02), "deal", 0.006))
                out.append(box("cage slat", (i * a - 0.02, h + y, z0 - b), (i * a + 0.02, h + y + 0.12, z0 + b), "deal", 0.006))
    return out


# ---- The yard ----------------------------------------------------------------


def track():
    """One sleeper's length of line, 68 cm: the sleeper with its chairs. The rails are their own piece."""
    rng = random.Random(13)
    out = []
    rows = []
    for k in range(5):
        x = -1.15 + 2.3 * k / 4
        w, h = 0.105 + rng.uniform(-0.012, 0.008), 0.085 + rng.uniform(-0.012, 0.004)
        rows.append([(x, 0, -w - 0.01), (x, h - 0.015, -w), (x, h, -w + 0.025), (x, h, w - 0.025), (x, h - 0.015, w), (x, 0, w + 0.01)])
    out.append(name(loft("sleeper", rows, "post"), "sleeper"))
    for s in (-1, 1):
        x = s * 0.72
        out.append(name(cross("chair", [(x - 0.13, 0.08), (x + 0.13, 0.08), (x + 0.11, 0.1), (x + 0.055, 0.15), (x - 0.055, 0.15), (x - 0.11, 0.1)], -0.06, 0.06, "iron"), "chair"))
    return out


def rail():
    """A metre of rail, standing on y 0: stretched along z to the line's length."""
    s = [(-0.055, 0), (0.055, 0), (0.05, 0.02), (0.014, 0.035), (0.014, 0.075), (0.034, 0.085), (0.034, 0.11), (-0.034, 0.11), (-0.034, 0.085), (-0.014, 0.075), (-0.014, 0.035), (-0.05, 0.02)]
    return [name(cross("rail", s, -0.5, 0.5, "rail"), "rail")]


def bridge():
    """The footbridge's deck, trestles and screens; its flights are a piece each."""
    rng = random.Random(17)
    reach, w, clear, top = 10.3, 1.4, 3.55, 3.75
    return both(lambda: bridge_half(rng, reach, w, clear, top))


def bridge_half(rng, reach, w, clear, top):
    out = [boards("deck", (0, top, w / 2), (1, 0, 0), (0, 0, -1), (0, 1, 0), 41, reach / 41, w, "plank", rng, ends=True)]
    out.append(box("deck under", (0, top - 0.035, -w / 2 + 0.02), (reach, top - 0.028, w / 2 - 0.02), "gap"))
    for s in (-1, 1):
        z = s * (w / 2 - 0.1)
        # A girder of plate and angles down each side.
        out.append(box("girder", (0, clear, z - 0.015), (reach, top - 0.035, z + 0.015), "crane"))
        for y in (clear, top - 0.06):
            out.append(box("girder flange", (0, y, z - 0.07), (reach, y + 0.025, z + 0.07), "crane"))
        out.append(rivets("girder rivets", [(0.3 + 0.62 * k, clear + 0.09, z + s * 0.016) for k in range(17)], (0, 0, s), "crane", r=0.022))
        for x in (5, 9.6):
            z2 = s * (w / 2 - 0.12)
            # A leg of four angles laced together reads as an I from every side.
            for a in (-1, 1):
                out.append(box("leg flange", (x + a * 0.085 - 0.015, 0.05, z2 - 0.1), (x + a * 0.085 + 0.015, clear, z2 + 0.1), "crane"))
            out.append(box("leg web", (x - 0.08, 0.05, z2 - 0.018), (x + 0.08, clear, z2 + 0.018), "crane"))
            out.append(box("foot plate", (x - 0.17, 0, z2 - 0.16), (x + 0.17, 0.05, z2 + 0.16), "iron", 0.01))
            out.append(bolts([(x + a * 0.13, 0.05, z2 + b * 0.12) for a in (-1, 1) for b in (-1, 1)], (0, 1, 0)))
            for a in (-1, 1):
                out.append(beam("knee", (x + a * 0.08, clear - 0.42, z2), (x + a * 0.46, clear + 0.02, z2), 0.06, 0.03, "crane", (0, 0, 1)))
        for x in (7,):
            z3 = s * (w / 2 - 0.04)
            out.append(boards("screen", (x - 1.4, top, z3 + s * 0.03), (1, 0, 0), (0, 1, 0), (0, 0, s), 12, 2.8 / 12, 0.93, "plank", rng, uneven=0.012, ends=True))
            out.append(boards("screen", (x - 1.4, top, z3 - s * 0.02), (1, 0, 0), (0, 1, 0), (0, 0, -s), 12, 2.8 / 12, 0.93, "plank", rng, uneven=0.012, ends=True))
            for y in (0.16, 0.72):
                out.append(box("screen ledge", (x - 1.4, top + y, z3 - s * 0.045 - 0.018), (x + 1.4, top + y + 0.1, z3 - s * 0.045 + 0.018), "oak"))
            for q in (-1.3, 0, 1.3):
                out.append(box("screen post", (x + q - 0.05, top - 0.02, z3 - s * 0.075 - 0.03), (x + q + 0.05, top + 0.97, z3 - s * 0.075 + 0.03), "post", 0.01))
            out.append(box("screen cap", (x - 1.42, top + 0.93, z3 - 0.07), (x + 1.42, top + 0.965, z3 + 0.07), "oak", 0.008))
    # Braces between the outer legs.
    for x in (9.6,):
        for lean in (-1, 1):
            out.append(beam("cross brace", (x + lean * 0.03, 0.35, -lean * 0.52), (x + lean * 0.03, 3.3, lean * 0.52), 0.07, 0.02, "crane"))
        out.append(box("tie", (x - 0.02, 1.78, -0.55), (x + 0.02, 1.86, 0.55), "crane"))
    return out


def flight():
    """The bridge's steps going down towards +x, their top step against x 0."""
    rng = random.Random(19)
    w, top, steps, tread = 1.4, 3.75, 16, 0.32
    out = []
    for i in range(steps):
        x, h = (steps - i - 0.5) * tread, top * (i + 1) / (steps + 1)
        out.append(box("tread", (x - tread / 2 - 0.01, h - 0.05, -w / 2 + 0.03), (x + tread / 2 + 0.03, h, w / 2 - 0.03), "plank", 0.01))
        out.append(box("riser", (x + tread / 2 - 0.03, h - 0.22, -w / 2 + 0.06), (x + tread / 2, h - 0.04, w / 2 - 0.06), "post"))
        for s in (-1, 1):
            # Boarded in below, a board and a half to a step.
            out.append(boards("skirt", (x - tread / 2, 0, s * (w / 2 - 0.04)), (1, 0, 0), (0, 1, 0), (0, 0, s), 1, tread, max(0.05, h - 0.12), "fence", rng))
    n = top / (steps + 1)
    run = steps * tread
    for s in (-1, 1):
        z = s * (w / 2 - 0.025)
        out.append(beam("string", (run + 0.05, n * 0.55, z), (0.0, top - n * 0.45, z), 0.24, 0.05, "oak", (0, 0, 1)))
    out.append(box("flight back", (-0.02, 0, -w / 2 + 0.05), (0.02, top - n - 0.05, w / 2 - 0.05), "fence"))
    return out


def crane():
    """A water crane, its arm out towards +x and its leather bag hanging from it."""
    h = 4.2
    out = [box("plinth", (-0.35, 0, -0.35), (0.35, 0.2, 0.35), "stone", 0.03)]
    out.append(turned("column foot", [(0.2, 0.3), (0.26, 0.3), (0.3, 0.24), (0.42, 0.2), (0.46, 0.235), (0.52, 0.235), (0.56, 0.19)], "crane", axis="y", sides=12))
    out.append(bolts([(math.cos(k * math.pi / 3) * 0.26, 0.26, math.sin(k * math.pi / 3) * 0.26) for k in range(6)], (0, 1, 0)))
    flutes = 20
    rings = []
    for y, r in ((0.54, 0.175), (3.3, 0.14)):
        rings.append([(math.cos(2 * math.pi * k / flutes) * (r if k % 2 else r * 0.86), y, math.sin(2 * math.pi * k / flutes) * (r if k % 2 else r * 0.86)) for k in range(flutes)])
    out.append(name(loft("column", rings, "crane"), "column"))
    out.append(turned("column head", [(3.28, 0.15), (3.32, 0.21), (3.4, 0.21), (3.44, 0.165), (3.5, 0.165), (3.54, 0.22), (3.9, 0.22), (3.96, 0.17), (4.06, 0.12), (4.12, 0.045), (4.16, 0.06), (4.2, 0.02)], "crane", axis="y", sides=12))
    out.append(name(rod("arm", [(0.1, 3.72, 0), (1.35, 3.74, 0), (1.8, 3.74, 0), (1.86, 3.68, 0), (1.86, 3.3, 0)], 0.105, "crane", sides=10, resolution=4), "arm"))
    for x in (0.26, 1.2):
        out.append(turned("arm collar", [(x, 0.105), (x + 0.01, 0.145), (x + 0.06, 0.145), (x + 0.07, 0.105)], "crane", at=(0, 3.73, 0), axis="x", sides=10))
    out.append(pipe("stay", (0.05, 4.08, 0), (1.5, 3.86, 0), 0.022, "iron"))
    folds = [(3.34, 0.13), (3.28, 0.15), (3.2, 0.12), (3.1, 0.135), (3.0, 0.115), (2.88, 0.13), (2.75, 0.105), (2.6, 0.12), (2.45, 0.1), (2.42, 0.06)]
    out.append(turned("bag", folds, "leather", at=(1.86, 0, 0), axis="y", sides=9))
    # The wheel that opens it.
    out.append(turned("spindle", [(0.14, 0.03), (0.36, 0.03)], "iron", at=(0, 1.15, 0), sides=6))
    out.append(ringed("hand wheel", [(0.31, 0.17), (0.325, 0.155), (0.34, 0.17), (0.325, 0.187)], "red", at=(0, 1.15, 0), axis="z", sides=14))
    for a in (0.3, 0.3 + math.pi / 2):
        c, s = math.cos(a) * 0.17, math.sin(a) * 0.17
        out.append(beam("wheel arm", (-c, 1.15 - s, 0.325), (c, 1.15 + s, 0.325), 0.03, 0.02, "red", (0, 0, 1)))
    return out


def corrugated(n, a, b, c, m, wave=0.17, rise=0.018):
    """A sheet of corrugated iron: from the line a-b up to a line through c, its waves running up."""
    a, b, c = Vector(a), Vector(b), Vector(c)
    along, up = b - a, c - a
    o = along.cross(up).normalized()
    if o.y < 0:
        o = -o
    steps = round(along.length / wave) * 4
    verts = []
    for i in range(steps + 1):
        lift = o * (rise * (0, 1, 0, -1)[i % 4])
        for t in (0, 1):
            verts.append(tuple(a + along * (i / steps) + up * t + lift))
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(steps)]
    return faced(mesh_object(n, verts, faces, m), tuple(o))


def store():
    """The ration store: a boarded hut under corrugated iron, its windows towards +x and its door towards -x."""
    rng = random.Random(23)
    w, d, h, wall = 3.2, 6.5, 3.2, 2.4
    out = [box("inside", (-w / 2 + 0.06, 0, -d / 2 + 0.06), (w / 2 - 0.06, wall, d / 2 - 0.06), "gap")]
    rows = 9

    def lapped(yaw, wide, deep):
        # Each board's foot stands over the one below.
        verts, faces = [], []
        for i in range(rows):
            y, k = 0.12 + i * (wall - 0.12) / rows, len(verts)
            up = (wall - 0.12) / rows
            proud = rng.uniform(-0.003, 0.003)
            for s in (-1, 1):
                x = s * (wide / 2 - 0.03)
                verts += [(x, y, deep / 2 - 0.05), (x, y, deep / 2 - 0.012 + proud), (x, y + up + 0.01, deep / 2 - 0.045)]
            faces += [(k + 1, k + 4, k + 5, k + 2), (k, k + 3, k + 4, k + 1)]
        ob = mesh_object("weatherboard", verts, faces, "plank")
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.dot(Vector((0, -1, -0.4))) < 0])
        bm.to_mesh(ob.data)
        bm.free()
        return put(ob, yaw=yaw)

    for yaw, wide, deep in ((0, w, d), (math.pi, w, d), (math.pi / 2, d, w), (-math.pi / 2, d, w)):
        out.append(lapped(yaw, wide, deep))
    for s in (-1, 1):
        for e in (-1, 1):
            out.append(box("corner board", (s * (w / 2 - 0.055) - 0.075, 0, e * (d / 2 - 0.055) - 0.075), (s * (w / 2 - 0.055) + 0.065, wall, e * (d / 2 - 0.055) + 0.075), "post", 0.01))
    out.append(box("footing", (-w / 2 + 0.01, 0, -d / 2 + 0.01), (w / 2 - 0.01, 0.13, d / 2 - 0.01), "blue_brick", 0.015))
    # The gables, boarded upright, and the roof over them.
    over, eave = 0.24, 0.17
    rise = h - wall
    for e in (-1, 1):
        n = 14
        for i in range(n):
            x0, x1 = (-w / 2 + 0.04) + (w - 0.08) * i / n, (-w / 2 + 0.04) + (w - 0.08) * (i + 1) / n
            top = lambda x: wall + rise * (1 - abs(x) / (w / 2)) - 0.03
            q = e * (d / 2 - 0.02)
            verts = [(x0 + 0.012, wall - 0.05, q), (x1 - 0.012, wall - 0.05, q), (x1 - 0.012, top(x1), q), (x0 + 0.012, top(x0), q), (x0, wall - 0.05, q - e * 0.03), (x1, wall - 0.05, q - e * 0.03), (x1, top(x1), q - e * 0.03), (x0, top(x0), q - e * 0.03)]
            out.append(faced(mesh_object("gable", verts, [(0, 1, 2, 3), (0, 3, 7, 4), (1, 2, 6, 5)], "plank"), (0, 0, e)))
        for s in (-1, 1):
            out.append(beam("barge board", (0, h - 0.03, e * (d / 2 + 0.13)), (s * (w / 2 + over), wall - rise * over / (w / 2) - 0.03, e * (d / 2 + 0.13)), 0.15, 0.03, "post", (0, 0, 1)))
    drop = rise * over / (w / 2)
    for s in (-1, 1):
        x = s * (w / 2 + over)
        out.append(corrugated("roof", (x, wall - drop + 0.02, -d / 2 - 0.15), (x, wall - drop + 0.02, d / 2 + 0.15), (0, h, -d / 2 - 0.15), "tin"))
        # From below: the eaves' boards.
        out.append(faced(mesh_object("eaves", [(x, wall - drop - 0.01, -d / 2 - 0.14), (x, wall - drop - 0.01, d / 2 + 0.14), (s * w / 2, wall - 0.03, d / 2 + 0.14), (s * w / 2, wall - 0.03, -d / 2 - 0.14)], [(0, 1, 2, 3)], "post"), (0, -1, 0)))
    out.append(pipe("ridge", (0, h, -d / 2 - 0.16), (0, h, d / 2 + 0.16), 0.06, "tin", 6))
    # Windows, their shutters folded back.
    f = w / 2
    for z in (-1.6, 1.6):
        out.append(box("window", (f - 0.03, 1.08, z - 0.43), (f + 0.005, 1.92, z + 0.43), "glass"))
        for a, b, c, e in ((-0.48, 0.48, 1.02, 1.1), (-0.48, 0.48, 1.9, 1.98), (-0.48, -0.41, 1.05, 1.95), (0.41, 0.48, 1.05, 1.95), (-0.02, 0.02, 1.05, 1.95), (-0.45, 0.45, 1.48, 1.52)):
            out.append(box("window frame", (f - 0.02, c, z + a), (f + 0.035, e, z + b), "board"))
        for s in (-1, 1):
            a = z + s * 0.71 - 0.21
            out.append(boards("shutter", (f + 0.045, 1.05, a), (0, 0, 1), (0, 1, 0), (1, 0, 0), 3, 0.14, 0.9, "gate", rng))
            for y in (1.17, 1.72):
                out.append(box("shutter ledge", (f + 0.03, y, a), (f + 0.062, y + 0.09, a + 0.42), "gate"))
    # The door, its steps, a notice board and a fire bucket.
    f = -w / 2
    out.append(boards("door", (f - 0.035, 0.12, 0.72), (0, 0, 1), (0, 1, 0), (-1, 0, 0), 6, 0.16, 1.9, "gate", rng))
    for y in (0.3, 1.0, 1.72):
        out.append(box("door ledge", (f - 0.065, y, 0.74), (f - 0.03, y + 0.12, 1.66), "gate"))
    for y in (0.36, 1.78):
        out.append(box("door hinge", (f - 0.075, y - 0.025, 1.1), (f - 0.06, y + 0.025, 1.7), "black"))
    for a, b, c, e in ((0.62, 0.72, 0, 2.1), (1.68, 1.78, 0, 2.1), (0.62, 1.78, 2.02, 2.12)):
        out.append(box("door frame", (f - 0.05, c, a), (f + 0.03, e, b), "post"))
    out.append(box("latch", (f - 0.1, 1.0, 0.8), (f - 0.06, 1.05, 0.92), "bright"))
    out.append(box("door step", (f - 0.24, 0, 0.7), (f, 0.11, 1.7), "stone", 0.015))
    out.append(box("notices", (f - 0.04, 1.15, -1.25), (f - 0.01, 1.85, -0.35), "post"))
    for z, y, a, b in ((-1.15, 1.42, 0.34, 0.36), (-0.73, 1.3, 0.3, 0.46)):
        out.append(box("notice", (f - 0.05, y, z), (f - 0.038, y + b, z + a), "board"))
    out.append(turned("bucket", [(1.0, 0.1), (1.0, 0.105), (1.24, 0.135), (1.25, 0.12)], "red", at=(f - 0.16, 0, -2.0), axis="y", sides=10))
    out.append(name(rod("bucket handle", [(f - 0.16, 1.24, -2.12), (f - 0.12, 1.42, -2.0), (f - 0.16, 1.24, -1.88)], 0.01, "black", sides=4, resolution=2), "bucket handle"))
    # A stove pipe through the roof.
    out.append(turned("stove pipe", [(2.6, 0.075), (3.42, 0.075), (3.43, 0.15), (3.5, 0.06), (3.52, 0.02)], "black", at=(-0.8, 0, -2.1), axis="y", sides=8))
    return out


def fence(i):
    """2.75 m of the close-boarded fence, looking towards +z; its post stands on x 0."""
    rng = random.Random(31 + i)
    wide, h, n = 2.75, 4.2, 11
    out = [boards("fence", (0, 0, 0.0), (1, 0, 0), (0, 1, 0), (0, 0, 1), n, wide / n, h - 0.02, "fence", rng, gap=0.018, deep=0.04, uneven=0.09)]
    for y in (0.45, 2.05, 3.65):
        out.append(name(plate("fence rail", [(0.0, y - 0.075), (0.075, y - 0.06), (0.075, y + 0.045), (0.0, y + 0.085)], 0, wide, "post"), "fence rail"))
    out.append(name(loft("fence post", [[(-w, y, 0.0), (w, y, 0.0), (w, y, w * 1.8), (-w, y, w * 1.8)] for y, w in ((0, 0.1), (h + 0.08, 0.09), (h + 0.16, 0.04))], "post"), "fence post"))
    if i:
        # A board put on across, where one had split.
        out.append(beam("patch", (0.5, 1.1, 0.03), (1.7, 1.42, 0.03), 0.2, 0.03, "gate", (0, 0, 1)))
    return out


def gate():
    """The double gate over a siding, looking towards +z, about its middle."""
    rng = random.Random(37)
    h = 4.0
    out = [box("gate back", (-1.8, 0.05, 0.0), (1.8, h, 0.02), "gap")]
    for s in (-1, 1):
        lo = 0.03 if s > 0 else -1.77
        out.append(boards("gate leaf", (lo, 0.08, 0.075), (1, 0, 0), (0, 1, 0), (0, 0, 1), 8, 1.74 / 8, h - 0.12, "gate", rng, uneven=0.01))
        for y in (0.35, 2.0, 3.55):
            out.append(box("gate ledge", (lo + 0.02, y - 0.1, 0.06), (lo + 1.72, y + 0.1, 0.125), "oak", 0.01))
        hinge, latch = s * 1.7, s * 0.12
        for a, b in ((0.47, 1.88), (2.12, 3.43)):
            out.append(beam("gate brace", (hinge, a, 0.095), (latch, b, 0.095), 0.15, 0.05, "oak", (0, 0, 1)))
        for y in (0.35, 3.55):
            out.append(box("strap hinge", (min(hinge + s * 0.12, hinge - s * 1.1), y - 0.035, 0.12), (max(hinge + s * 0.12, hinge - s * 1.1), y + 0.035, 0.14), "black"))
        out.append(name(loft("gate post", [[(s * 1.95 - w, y, -0.02), (s * 1.95 + w, y, -0.02), (s * 1.95 + w, y, 2 * w), (s * 1.95 - w, y, 2 * w)] for y, w in ((0, 0.17), (4.42, 0.16), (4.6, 0.05))], "post"), "gate post"))
    out.append(box("gate bar", (-0.75, 1.5, 0.13), (0.75, 1.62, 0.2), "post", 0.012))
    for x in (-0.55, 0.55):
        out.append(box("bar iron", (x - 0.04, 1.44, 0.12), (x + 0.04, 1.68, 0.225), "black"))
    return out


def bricks(rng, count, lo, hi, z, keep):
    """A few bricks standing a hair proud of the wall, some darker and some paler: enough to say brick."""
    kinds = {"brick": ([], []), "brick_dark": ([], []), "brick_pale": ([], [])}
    used = set()
    for _ in range(count * 6):
        if len(used) == count:
            break
        row, col = rng.randrange(int((hi[1] - lo[1]) / 0.15)), rng.randrange(int((hi[0] - lo[0]) / 0.32))
        x, y = lo[0] + col * 0.32 + (0.16 if row % 2 else 0), lo[1] + row * 0.15
        if (row, col) in used or x + 0.3 > hi[0] or not keep(x, y):
            continue
        used.add((row, col))
        # They keep company, two or three in a row.
        verts, faces = kinds[rng.choice(("brick_dark", "brick_dark", "brick_pale", "brick"))]
        k, p = len(verts), 0.022
        verts += [(x, y, z), (x + 0.29, y, z), (x + 0.29, y + 0.125, z), (x, y + 0.125, z), (x + 0.012, y + 0.012, z + p), (x + 0.278, y + 0.012, z + p), (x + 0.278, y + 0.113, z + p), (x + 0.012, y + 0.113, z + p)]
        faces += [(k + 4, k + 5, k + 6, k + 7), (k, k + 1, k + 5, k + 4), (k + 1, k + 2, k + 6, k + 5), (k + 2, k + 3, k + 7, k + 6), (k + 3, k, k + 4, k + 7)]
    return [faced(mesh_object("bricks", v, f, m), (0, 0, 1)) for m, (v, f) in kinds.items() if v]


def shed(i):
    """4.4 m of the goods shed's wall, looking towards +z about its middle, with a pier at its left edge: a boarded window, or a loading door."""
    rng = random.Random(41 + i)
    half, h = 2.2, 4.2
    out = [faced(mesh_object("wall", [(-half + 0.55 * i_, 0.6 * j, 0) for j in range(8) for i_ in range(9)], [(j * 9 + i_, j * 9 + i_ + 1, j * 9 + i_ + 10, j * 9 + i_ + 9) for j in range(7) for i_ in range(8)], "brick"), (0, 0, 1))]
    # Its plinth of blue brick, the pier, and the courses that step out under the coping.
    out.append(name(plate("plinth", [(0, 0), (0.09, 0), (0.09, 0.5), (0.04, 0.58), (0, 0.58)], -half, half, "blue_brick"), "plinth"))
    out.append(box("pier", (-half - 0.28, 0, 0), (-half + 0.28, h - 0.42, 0.13), "brick_dark", 0.012))
    out.append(box("pier foot", (-half - 0.33, 0, 0), (-half + 0.33, 0.62, 0.17), "blue_brick", 0.015))
    out.append(box("course", (-half, h - 0.44, 0), (half, h - 0.3, 0.09), "brick_pale", 0.008))
    for k in range(11):
        x = -half + 0.2 + 0.4 * k
        out.append(box("dentil", (x - 0.09, h - 0.3, 0), (x + 0.09, h - 0.14, 0.09), "brick_dark"))
    out.append(box("cornice", (-half, h - 0.15, 0), (half, h, 0.13), "brick_pale", 0.01))
    out.append(name(plate("coping", [(-1.05, h), (0.18, h), (0.18, h + 0.07), (0.1, h + 0.13), (-1.05, h + 0.13)], -half, half, "stone"), "coping"))
    if i:
        wide, sill, spring, z = 1.25, 0.0, 2.75, 0.1
        out.append(box("door back", (-wide, 0.02, 0.0), (wide, spring + 0.1, 0.03), "gap"))
        for s in (-1, 1):
            lo = 0.015 if s > 0 else -wide + 0.02
            out.append(boards("shed door", (lo, 0.06, z), (1, 0, 0), (0, 1, 0), (0, 0, 1), 6, (wide - 0.035) / 6, spring - 0.06, "gate", rng))
            for y in (0.3, 1.45, 2.5):
                out.append(box("shed ledge", (lo, y - 0.08, z - 0.01), (lo + wide - 0.035, y + 0.08, z + 0.045), "oak", 0.008))
            out.append(beam("shed brace", (lo + 0.1, 0.38, z + 0.02), (lo + wide - 0.14, 1.37, z + 0.02), 0.13, 0.04, "oak", (0, 0, 1)))
            out.append(box("hanger", (s * 0.65 - 0.035, spring - 0.45, z + 0.03), (s * 0.65 + 0.035, spring + 0.14, z + 0.06), "black"))
            out.append(turned("roller", [(z + 0.0, 0.08), (z + 0.06, 0.08), (z + 0.075, 0.03)], "black", at=(s * 0.65, spring + 0.14, 0), sides=8))
        out.append(box("door track", (-wide - 0.35, spring + 0.1, z - 0.04), (wide + 0.35, spring + 0.18, z + 0.03), "iron"))
        out.append(box("lintel", (-wide - 0.2, spring + 0.24, 0), (wide + 0.2, spring + 0.5, 0.07), "stone", 0.015))
        keep = lambda x, y: (abs(x + 0.15) > wide + 0.35 or y > spring + 0.6) and x > -half + 0.35
    else:
        wide, sill, spring = 0.72, 1.75, 2.75
        steps = 8
        bow = [(math.cos(math.pi * (0.5 + 0.36 * (1 - 2 * k / steps))) * wide / math.sin(math.pi * 0.36), spring - 0.36 + math.sin(math.pi * (0.5 + 0.36 * (1 - 2 * k / steps))) * wide / math.sin(math.pi * 0.36) * 0.7) for k in range(steps + 1)]
        base = bow[0][1]
        out.append(name(cross("window back", [(-wide, sill), (wide, sill), *bow[::-1]], 0.0, 0.012, "gap"), "window back"))
        # Voussoirs round the arch.
        for k in range(steps):
            a, b = Vector(bow[k]), Vector(bow[k + 1])
            c = Vector((0, base - 0.5))
            o = lambda p, g: tuple(p + (p - c).normalized() * g)
            e = 0.012
            out.append(name(cross("arch", [o(a.lerp(b, e), 0), o(b.lerp(a, e), 0), o(b.lerp(a, e), 0.24), o(a.lerp(b, e), 0.24)], 0, 0.055 if k % 2 else 0.045, "brick_pale"), "arch"))
        out.append(box("sill", (-wide - 0.14, sill - 0.14, 0), (wide + 0.14, sill, 0.12), "stone", 0.012))
        for s in (-1, 1):
            out.append(box("jamb", (s * (wide + 0.045) - 0.05, sill, 0), (s * (wide + 0.045) + 0.05, base + 0.03, 0.05), "brick_pale"))
        # Boarded over, not carefully.
        for y, lean in ((1.82, 0.02), (2.1, -0.035), (2.38, 0.03), (2.62, -0.02)):
            out.append(beam("window board", (-wide + 0.03, y + 0.07 - lean, 0.035), (wide - 0.03, y + 0.07 + lean, 0.035), 0.2, 0.03, "plank", (0, 0, 1)))
        keep = lambda x, y: not (abs(x + 0.15) < wide + 0.4 and sill - 0.3 < y < 3.35) and x > -half + 0.35
    out += bricks(rng, 46, (-half + 0.3, 0.65), (half - 0.3, h - 0.5), 0.0, keep)
    return out


def corner():
    """The brick pier at each corner of the yard, about its middle."""
    h = 4.6
    out = [box("corner pier", (-0.7, 0, -0.7), (0.7, h - 0.2, 0.7), "brick_dark", 0.02), box("corner foot", (-0.76, 0, -0.76), (0.76, 0.62, 0.76), "blue_brick", 0.02)]
    out.append(name(loft("corner cap", [[(-w, y, -w), (w, y, -w), (w, y, w), (-w, y, w)] for y, w in ((h - 0.2, 0.74), (h - 0.2, 0.82), (h - 0.08, 0.82), (h + 0.12, 0.3))], "stone"), "corner cap"))
    return out


# What casts a shadow. The rest is too small for its own, or lies on something that does:
# it is a group apart ("van fine"), drawn without one (src/railway-models.ts).
CASTS = {
    "inside", "floor", "solebar", "roof", "tyre", "headstock", "buffer case", "step", "side back", "end back", "heap", "case", "tarpaulin", "stake", "bed",
    "boiler", "smokebox", "chimney", "dome", "sand box", "tank", "cylinder", "running board", "cab inside", "cab roof", "between the frames",
    "shell", "cage post", "cage slat", "deck under", "girder", "leg web", "screen", "cross brace", "tread", "flight back", "string",
    "plinth", "column", "column head", "arm", "bag", "barge board", "stove pipe", "gate post", "coping", "corner pier", "corner cap",
}


def unseen(parts):
    """Takes off the faces nobody can see: a board's back against the wall behind it."""
    verts, faces, whose = [], [], []
    for p in parts:
        first = len(verts)
        verts += [v.co.copy() for v in p.data.vertices]
        for f in p.data.polygons:
            faces.append([first + i for i in f.vertices])
            whose.append((p, f.index))
    tree = BVHTree.FromPolygons(verts, faces)
    ways = [Vector((math.cos(a) * math.sin(b), math.sin(a) * math.sin(b), math.cos(b))) for b in (0.1, 0.75, 1.2, 1.45) for a in [k * 1.2566 + b for k in range(5)]]
    gone = {}
    for (p, index), corners in zip(whose, faces):
        if p.get("twin"):
            continue
        n = p.data.polygons[index].normal
        q = n.to_track_quat("Z", "Y")
        mid = sum((verts[i] for i in corners), Vector()) / len(corners)
        spots = [mid, *(mid.lerp(verts[i], k) for k in (0.6, 0.3, 0.97) for i in corners)]
        if not any(tree.ray_cast(at + n * 0.0015, q @ w, 0.7)[0] is None for at in spots for w in ways):
            gone.setdefault(p.name, (p, []))[1].append(index)
    for p, list_ in gone.values():
        bm = bmesh.new()
        bm.from_mesh(p.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in list_], context="FACES")
        bm.to_mesh(p.data)
        bm.free()
    return [p for p in parts if p.data.polygons]


def split(groups):
    out = {}
    for key, parts in groups.items():
        for p in unseen(parts):
            casts = p.name.split(".")[0] in CASTS
            half = f" {p['half']}" if p.get("half") else ""
            # The company's own colour, which the game may change for another's.
            half += " paint" if p.data.materials[0].name.startswith("oxide") else ""
            fine = "" if casts else " fine"
            twin = " twin" if p.get("twin") else ""
            out.setdefault(f"{key}{half}{fine}{twin}", []).append(p)
    return out


def shades(a, b):
    """What stands together darkens the other's corners."""
    whole = lambda n: n.replace(" twin", "").replace(" fine", "").replace(" paint", "").replace(" half", "").replace(" mirror", "")
    return whole(a) == whole(b)


def exported(n):
    return not n.endswith(" twin")


def build():
    colours()
    return split({
        "axle": axle(),
        "end": buffers(),
        "van": van(),
        "open": open_wagon(),
        "flat": flat(),
        "engine": engine(),
        "trolley": trolley(),
        "track": track(),
        "rail": rail(),
        "bridge": bridge(),
        "flight": flight(),
        "crane": crane(),
        "store": store(),
        "fence_0": fence(0),
        "fence_1": fence(1),
        "gate": gate(),
        "shed_0": shed(0),
        "shed_1": shed(1),
        "corner": corner(),
    })


ROLLING = ("axle", "end", "van", "open", "flat", "engine", "trolley")


def finish(ob):
    if not exported(ob.name):
        return
    if ob.name.split(" ")[0] in ROLLING:
        lay(ob, mud="#3f372d", mud_height=0.7, reach=0.3, deep=0.56)
    else:
        lay(ob, mud="#453b30", mud_height=0.5, reach=0.3, deep=0.62, wear=0.2)
    # The game lays its own grain over paint, by where a face lies: nothing here needs a place on a picture.
    for p in ob.data.uv_layers[0].data:
        p.uv = (0, 0)
