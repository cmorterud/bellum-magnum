"""The patrol car after a grenade under its engine: nose down on a bare hub,
the bonnet blown open, one mudguard curled up, the leather burnt off the seat
and the gun's post bent over. Built from patrol_car.py, standing on y = 0."""
import random

import bpy
from mathutils import Matrix, Vector, noise

import patrol_car as whole
from kit import block, cut, rod, to_blender, turn, turned
from mark_iv_wreck import shift
from vehicle import finish as lay, hole, lips, paints, plate_bent, shell, star


def crumple(ob, by, size=3.0, only=None):
    """Bends a piece about as fire and blast do; the same shake for near points, so it stays in one piece."""
    for v in ob.data.vertices:
        k = only(v.co) if only else 1
        v.co += Vector([noise.noise(v.co * size + Vector((7 * i, 0, 0))) for i in range(3)]) * by * k


def build():
    rng = random.Random(5)
    made = whole.build()
    paints(char=("#2b2520", "walnut"), torn=("#8b8069", "metal"), coil=("#5a4a3c", "metal"))
    parts = made["body"] + made["painted"]

    def named(*names, where=lambda o: True):
        return [o for o in parts if o.name.split(".")[0] in names and where(o)]

    def middle(o):
        c = [v.co for v in o.data.vertices]
        m = [(min(v[k] for v in c) + max(v[k] for v in c)) / 2 for k in range(3)]
        return (m[0], m[2], -m[1])

    def drop(obs):
        for o in obs:
            if o in parts:
                parts.remove(o)
            bpy.data.objects.remove(o, do_unlink=True)

    def copies(group):
        out = []
        for o in made[group]:
            c = o.copy()
            c.data = o.data.copy()
            bpy.context.scene.collection.objects.link(c)
            out.append(c)
        return out

    # The bonnet: its left half gone, the right half sprung up on its hinge; the engine bare under it.
    drop(named("bonnet", "hinge", "catch"))
    drop(named("slot", "louvre", where=lambda o: middle(o)[0] < 0))
    right = [(0.0, 1.19), (0.13, 1.172), (0.26, 1.127), (0.305, 1.05), (0.302, 0.68), (0.28, 0.68), (0.283, 1.045), (0.245, 1.107), (0.125, 1.15), (0.0, 1.168)]
    from kit import loft

    flap = loft("flap", [[(x, y, z) for x, y in right] for z in (-1.38, -1.1, -0.68)], "paint")
    flap.name = "flap"
    parts.append(flap)
    lid = [flap, *named("slot", "louvre")]
    shift(lid, by=(0.0, 0.0, 0.05), turns=((31, "z", (0, 1.185, 0)), (-5, "y", (0, 1.18, -0.7))))
    drop(named("engine"))
    parts += [
        block("engine", (-0.17, 0.36, -1.3), (0.17, 0.78, -0.6), "coil"),
        block("head", (-0.12, 0.78, -1.27), (0.12, 0.92, -0.63), "gunmetal"),
        rod("manifold", [(0.17, 0.74, -1.2), (0.26, 0.76, -1.15), (0.27, 0.74, -0.8), (0.18, 0.72, -0.7)], 0.035, "rust", sides=6, resolution=2),
    ]
    # A hole through the cowl from under it.
    cowl = named("cowl")[0]
    ragged = star(rng, 5, 0.2, 0.3)
    c, frame = hole((-0.42, 1.12, -0.5), (-0.45, 1, -0.2), ragged, 0.16, up=(0, 0, -1))
    shell(cowl, 0.02)
    cut(cowl, c)
    parts += lips("cowl lip", frame, ragged, rng, "torn", 1, 0.8, 0.012, 0.1)
    # Radiator pushed back, one lamp gone and one hanging.
    front = named("radiator", "core", "core bar")
    shift(front, turns=((17, "x", (0, 0.6, -1.45)), (-5, "z", (0, 0.6, -1.45))))
    drop(named("lamp", "lens", "lamp fork", where=lambda o: middle(o)[0] < 0))
    shift(named("lamp", "lens"), by=(0.03, -0.24, 0.0), turns=((48, "x", (0.47, 0.99, -1.4)),))
    drop(named("horn", "side lamp", "side lens", where=lambda o: middle(o)[0] < 0))
    # Mudguards: the front left one curled up and back, the others buckled.
    for g in named("mudguard left", where=lambda o: middle(o)[2] < 0):
        for v in g.data.vertices:
            k = max(0, (v.co.y - 1.15) / 0.65) ** 1.4
            v.co.z += 0.5 * k
            v.co.y -= 0.42 * k
            v.co.x -= 0.18 * k
        crumple(g, 0.09)
    for g in named("mudguard right", "mudguard left", where=lambda o: middle(o)[2] > 0 or middle(o)[0] > 0):
        crumple(g, 0.06, 2.4)
    # The leather is burnt away: springs in a bare frame.
    drop(named("cushion", "back rest", "seat roll", "side roll"))
    for x, z in ((-0.42, 0.1), (-0.16, 0.26), (0.12, 0.08), (0.18, 0.3), (0.42, 0.14)):
        for y, axis in ((0.67, "y"),):
            tall = rng.uniform(0.09, 0.17)
            parts.append(turned("coil", [(y, 0.075), (y + 0.02, 0.085), (y + 0.045, 0.05), (y + tall, 0.085)], "coil", at=(x, 0, z), axis=axis, sides=6))
    crumple(named("seat back")[0], 0.1, 2.0)
    drop(named("column", "hand brake", "pedal", "dial", "silencer", "tail pipe", "differential", "collar", "filler", "stay", "stake"))
    drop(named("spring")[1::2])
    parts.append(rod("column", [(-0.36, 0.62, -0.62), (-0.4, 1.12, -0.3)], 0.022, "black", sides=6))
    ring = copies("steering")
    shift(ring, by=(-0.4, 1.13, -0.29), turns=((52, "x", (0, 0, 0)), (18, "z", (0, 0, 0))))
    parts += ring
    # The bed: planks burnt through, the right rail gone, stores scattered.
    char = bpy.data.materials["char"]
    for i, o in enumerate(named("plank")):
        o.data.materials[0] = char
        cut(o, block("burn", (-2, 0, rng.uniform(1.0, 1.7)), (2, 2, 4), "char")) if i % 2 else None
    drop(named("rail", where=lambda o: middle(o)[0] > 0 and middle(o)[1] > 0.9))
    drop(named("tin", "tin cap", "tin handle", "tin strap", "sheet", "sheet strap", "spare pan", "tread", "tail lamp", "tail glass", "ammunition lid", "shovel", "blade"))
    for o in named("rail", "ammunition"):
        o.data.materials[0] = char
    shift(named("tailboard", where=lambda o: middle(o)[1] > 0.95), by=(0.1, -0.05, 0.06), turns=((-13, "z", (-0.65, 1, 1.7)),))
    # The spare has burnt down to its wire.
    shift(named("spare"), by=(0.0, -0.1, 0.02), turns=((9, "x", (0, 0.6, 1.8)),))
    # The post bent over to the right, its gun nose down over the side.
    px, pz = whole.GUN_S, -whole.GUN_F
    parts.append(rod("post", [(px, 0.75, pz), (px + 0.03, 1.15, pz), (px + 0.2, 1.5, pz - 0.03), (px + 0.52, 1.62, pz - 0.05)], 0.05, "steel", sides=8, resolution=3))
    g = copies("gun")
    for o in [o for o in g if o.name.startswith("grip")]:
        g.remove(o)
        bpy.data.objects.remove(o, do_unlink=True)
    shift(g, by=(px + 0.6, 1.6, pz - 0.06), turns=((-34, "x", (0, 0, 0)), (-58, "y", (0, 0, 0)), (28, "z", (0, 0, 0))))
    parts += g

    # On its wheels again: the back ones stand, rims bare on the left; the front right is splayed, the left lies beside it.
    A, T = whole.AXLE, whole.TRACK
    # Nose down onto the bare left hub.
    for o in parts:
        turn(o, -7.5, "x", (0, 0.0, A))
        turn(o, 5.5, "z", (T, 0, 0))
        o.data.transform(Matrix.Translation(to_blender((0, -0.02, 0))))
    wheels = []

    def put(turns, at, tyre=True, mirror=False):
        w = copies("wheel")
        for o in list(w):
            # The steel band shows only where the tyre has gone.
            if o.name.startswith("band" if tyre else "tyre"):
                w.remove(o)
                bpy.data.objects.remove(o, do_unlink=True)
        if mirror:
            shift(w, turns=((180, "y", (0, 0, 0)),))
        shift(w, by=at, turns=turns)
        wheels.extend(w)

    put(((3, "z", (0, 0, 0)),), (T, 0.4, A))
    put(((-7, "z", (0, 0, 0)),), (-T - 0.02, 0.34, A), tyre=False, mirror=True)
    put(((24, "y", (0, 0, 0)), (17, "z", (0, 0, 0))), (T + 0.05, 0.37, -A + 0.03))
    put(((82, "z", (0, 0, 0)), (6, "x", (0, 0, 0))), (-T - 0.62, 0.09, -A - 0.42), mirror=True)
    # A torn panel on the ground.
    sheet = plate_bent("panel", 0.62, 0.72, 0.012, rng, "paint", 0.4)
    shift([sheet], by=(-T - 0.75, 0.02, 0.25), turns=((24, "y", (0, 0, 0)), (5, "z", (0, 0, 0))))
    left = parts + wheels + [sheet]
    for group in ("wheel", "steering", "gun", "pan", "handle"):
        for o in made[group]:
            bpy.data.objects.remove(o, do_unlink=True)
    return {"wreck": left}


def finish(ob):
    lay(
        ob,
        mud="#6b5236",
        mud_height=0.4,
        reach=0.4,
        deep=0.35,
        burnt=0.42,
        fires=(((0, 0.7, -1.0), 1.5), ((0, 0.8, 0.3), 1.0), ((0.2, 0.7, 1.4), 0.9)),
    )
