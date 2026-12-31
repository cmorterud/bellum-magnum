"""The Mark IV burnt out: the whole tank of mark_iv.py, its magazine gone up
through the roof, a shell through the left side, that sponson sprung from its
bolts and the left track parted at the nose. It stays within a hand's breadth of
where the battle's collision has the tank, but for the track before it."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

import mark_iv as whole
from kit import bevel, block, cut, rod, to_blender, turn, turned
from vehicle import finish as lay, hole, lips, paints, plate_bent, shell, star


def lose(ob, at, r, k=(1, 1, 1)):
    """Takes away the loose pieces of a part (rivets) that lie near a point."""
    c = to_blender(at)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    d = lambda v: Vector([(a - b) * w for a, b, w in zip(v.co, c, (k[0], k[2], k[1]))]).length
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if any(d(w) < r for f in v.link_faces for w in f.verts)], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def shift(obs, by=(0, 0, 0), turns=()):
    for o in obs:
        for degrees, axis, about in turns:
            turn(o, degrees, axis, about)
        o.data.transform(Matrix.Translation(to_blender(by)))


def run(path, x=lambda s: 0.0, flat=0.0, gaps=()):
    """Track shoes laid along (z, y) points, `x(s)` aside after s metres."""
    from vehicle import along

    out = []
    pts = along(path, whole.GEAR["pitch"], closed=False)
    for i, (z, y) in enumerate(pts):
        if i in gaps:
            continue
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        s = i * whole.GEAR["pitch"]
        o = whole.shoe()[0]
        m = Matrix.Translation(to_blender((x(s), y, z)))
        yaw = math.atan2(x(s + 0.2) - x(s - 0.2), 0.4)
        m = m @ Matrix.Rotation(-yaw * math.copysign(1, b[0] - a[0]), 4, "Z") @ Matrix.Rotation(math.atan2(b[1] - a[1], -(b[0] - a[0])) + math.pi, 4, "X")
        o.data.transform(m)
        out.append(o)
    return out


def build():
    rng = random.Random(11)
    whole.WHOLE = False
    made = whole.build()
    paints(char=("#2c2620", "metal"), torn=("#8b8069", "metal"))
    parts = made["hull"]
    for o in made["shoe"]:
        bpy.data.objects.remove(o, do_unlink=True)

    def named(*names, where=lambda o: True):
        return [o for o in parts if o.name.split(".")[0] in names and where(o)]

    def middle(o):
        c = [v.co for v in o.data.vertices]
        m = [(min(v[k] for v in c) + max(v[k] for v in c)) / 2 for k in range(3)]
        return (m[0], m[2], -m[1])

    def drop(obs):
        for o in obs:
            parts.remove(o)
            bpy.data.objects.remove(o, do_unlink=True)

    # The roof, blown up and out from inside.
    top = (0.05, 2.3, -0.15)
    belly = named("hull")[0]
    shell(belly, 0.06)
    ragged = star(rng, 7, 0.82, 0.34, 1.15)
    cutter, frame = hole(top, (0, 1, 0), ragged, 0.3, up=(0, 0, -1))
    cut(belly, cutter, keep=True)
    for o in named("roof strap", where=lambda o: abs(middle(o)[2] - top[2]) < 1.3):
        cut(o, cutter, keep=True)
    bpy.data.objects.remove(cutter, do_unlink=True)
    parts += lips("roof lip", frame, ragged, rng, "torn", 1, 1.0, 0.03, 0)
    for o in named("roof rivets"):
        lose(o, top, 1.2)
    drop([o for o in named("roof rivets") if not o.data.vertices])
    drop(named("hatch rim", "hatch handle", "ventilator", "sheet", "tin", "chute lip left", where=lambda o: middle(o)[0] > -1 or middle(o)[2] > 1))
    lid = named("hatch")
    shift(lid, by=(0.62, 0.1, 1.75), turns=((24, "x", (0, 2.38, -1.06)), (31, "y", (0, 2.38, -1.06))))
    # Inside: the engine, burnt.
    parts += [bevel(block("engine", (-0.4, 0.75, -0.3), (0.4, 1.5, 1.4), "char"), 0.05, 1)]
    parts += [turned("cylinder", [(1.45, 0.15), (1.85, 0.15), (1.9, 0.1)], "char", at=(0, 0, -0.1 + i * 0.36), axis="y", sides=8) for i in range(4)]
    parts += [turn(block("rib", (x - 0.04, 0.6, z - 0.04), (x + 0.04, 2.26, z + 0.04), "char"), a, "x", (0, 0.8, z)) for x, z, a in ((-1.0, -0.8, 9), (-1.0, 0.4, -12), (1.0, -0.9, -7), (1.0, 0.5, 14))]

    # The shell came in behind the left sponson.
    hit = (-1.72, 1.15, 1.42)
    ragged = star(rng, 6, 0.47, 0.32)
    cutter, frame = hole(hit, (-1, 0, 0), ragged, 0.3)
    bed, _ = hole((-1.72, 1.2, -0.62), (-1, 0, 0), [(-0.98, -0.42), (0.95, -0.42), (0.95, 0.42), (-0.98, 0.42)], 0.32)
    for o in named("frame left"):
        shell(o, 0.05)
        cut(o, cutter, keep=True)
        cut(o, bed, keep=True)
    for o in named("side left"):
        cut(o, cutter, keep=True)
        cut(o, bed, keep=True)
    for o in named("strap left"):
        cut(o, cutter, keep=True)
    for o in (cutter, bed):
        bpy.data.objects.remove(o, do_unlink=True)
    parts += lips("side lip", frame, ragged, rng, "torn", 1, 0.55, 0.025, 0.2)
    for o in named("strap rivets left"):
        lose(o, hit, 0.75)
    drop([o for o in named("strap rivets left") if not o.data.vertices])
    drop(named("chute left", where=lambda o: 0.8 < middle(o)[2] < 1.6))

    # The sponson hangs from its lower edge, its gun nose down in the mud.
    hung = named("sponson left", "drum left", "slot left", "sponson strap left", "sponson rivets left", "ball left")
    barrels = []
    for s in (-1, 1):
        g = [o.copy() for o in made["gun"]]
        for o in g:
            o.data = o.data.copy()
            bpy.context.scene.collection.objects.link(o)
            o.data.transform(Matrix.Translation(to_blender((0, 0, -0.62))))
        shift(g, by=(s * 2.15, 1.25, -1.25), turns=((-13 if s < 0 else -9, "x", (0, 0, 0)), (62 if s < 0 else -74, "y", (0, 0, 0))))
        barrels += g
        if s < 0:
            hung += g
    for g in (*made["gun"], *made["machine gun"]):
        bpy.data.objects.remove(g, do_unlink=True)
    shift(hung, by=(-0.1, -0.1, 0.05), turns=((13, "z", (-1.75, 0.62, 0)), (-6, "x", (0, 0.7, 0.3))))
    parts += barrels

    # The cab: its roof thrown back on edge, a visor gone.
    cab = named("cab")[0]
    shell(cab, 0.04)
    mouth, _ = hole((0.06, 2.68, -2.48), (0, 1, 0), star(rng, 6, 0.52, 0.2, 0.8), 0.2, up=(0, 0, -1))
    cut(cab, mouth)
    shift(named("cab roof"), by=(0.3, -0.04, 0.72), turns=((-52, "x", (0, 2.67, -2.0)), (13, "z", (0, 2.67, -2.0))))
    drop(named("visor flap", where=lambda o: middle(o)[0] < 0))

    # Rails: the left one snapped and curled over the hole, the right one bowed.
    drop(named("rail", "rail post", where=lambda o: True))
    flat = dict(strap=(0.045, 0.028), resolution=3)
    parts += [
        rod("rail", [(-0.96, 2.2, -3.0), (-0.96, 2.6, -2.95), (-0.96, 2.77, -2.6), (-0.98, 2.78, -1.6), (-1.1, 2.95, -1.15), (-1.35, 3.12, -1.0)], 0, "iron", **flat),
        rod("rail", [(-0.96, 2.2, 3.28), (-0.96, 2.7, 3.15), (-0.96, 2.77, 2.8), (-0.96, 2.76, 1.6), (-1.0, 2.62, 0.9), (-1.12, 2.5, 0.55)], 0, "iron", **flat),
        rod("rail", [(0.96, 2.2, -3.0), (0.96, 2.6, -2.95), (0.96, 2.77, -2.6), (0.98, 2.75, -1.3), (1.2, 2.62, -0.2), (0.98, 2.75, 0.9), (0.96, 2.77, 2.8), (0.96, 2.7, 3.15), (0.96, 2.2, 3.28)], 0, "iron", **flat),
    ]
    parts += [block("rail post", (x - 0.03, 2.28, 1.86), (x + 0.03, 2.77, 1.94), "iron") for x in (-0.96, 0.96)]
    # The beam has burnt through; its right end lies on the track.
    drop(named("beam chain"))
    beam = named("beam", "beam iron")
    burnt = named("beam")[0]
    b = lambda o: o.data.materials.__setitem__(0, bpy.data.materials["char"])
    cut(burnt, block("cutter", (0.5, 2, 2), (3, 4, 4), "char"))
    drop([o for o in beam if o is not burnt and middle(o)[0] > 0.5])
    shift([o for o in beam if o in parts], turns=((-8, "z", (-1.0, 2.8, 2.5)), (7, "y", (-1.0, 2.8, 2.5))))
    stump = bevel(block("beam end", (0.62, 2.5, 2.25), (1.66, 2.75, 2.55), "oak"), 0.025, 1)
    parts.append(turn(stump, -38, "y", (1.4, 2.6, 2.4)))
    shift(named("exhaust", "silencer"), by=(0.12, -0.05, 0.1), turns=((-9, "y", (0.45, 2.4, 2.4)),))
    # A roof plate, come down against the right side.
    sheet = plate_bent("roof plate", 1.15, 1.0, 0.03, rng, "body", 0.32)
    shift([sheet], by=(2.12, 0.55, 1.75), turns=((-66, "z", (0, 0, 0)), (12, "y", (0, 0, 0))))
    parts.append(sheet)

    # The right track whole; the left run back over the top and hanging off the horn, its end on the ground.
    loop = whole.LOOP
    tracks = run(loop + loop[:1], lambda s: whole.X)
    bpy.data.objects.remove(tracks.pop(), do_unlink=True)
    front = [(-2.95, 2.42), (-3.55, 2.17), (-3.98, 1.86), (-4.2, 1.5), (-4.24, 1.0), (-4.32, 0.5), (-4.55, 0.16), (-4.95, 0.05), (-5.6, 0.04), (-6.1, 0.05)]
    over = [p for p in loop if p[1] > 2.3 and p[0] < 0][::-1]
    tail = [p for p in loop if p[0] > 2.4 or (p[1] < 0.2 and p[0] > -2.3)]
    k = loop.index(min(tail, key=lambda p: p[0]))
    # The outline runs nose, top, tail, bottom: from the top's middle on to the foot of the nose.
    order = loop[loop.index(max((p for p in loop if p[1] > 2.4), key=lambda p: -p[0])) :] + loop[: k + 1]
    tracks += run(front[::-1] + order[1:], lambda s: -whole.X - (0.32 * math.sin(max(0, 1.9 - s) * 1.7) if s < 1.9 else 0))
    return {"wreck": parts + tracks}


def finish(ob):
    lay(
        ob,
        mud="#5d432a",
        mud_height=0.8,
        reach=0.7,
        deep=0.3,
        burnt=0.52,
        fires=(((0.05, 2.3, -0.15), 2.6), ((-1.7, 1.15, 1.4), 1.5), ((0.1, 2.6, -2.4), 1.7), ((-2.2, 1.4, -0.6), 1.7), ((0.6, 2.8, 2.4), 1.0)),
    )
