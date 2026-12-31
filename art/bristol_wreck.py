"""The Bristol Fighter down between the lines: her nose dug in, her back
broken, the right wings crushed under her and the left ones in the air with
half their cloth gone. She is shaped as she lies, right side down, on ground
0.75 m under her middle (src/missions/eye/ground.ts)."""
import math
import random

import bpy

import bristol as whole
from aeroplane import Wing, torn, tube, untextured
from kit import cut, mesh_object, mirror_x, turn
from vehicle import finish as lay, hole, lips, name, paints, star
from wreck import Pieces, crumple, middle, shift

PITCH, ROLL, HIGH = 16, 17, 0.75


def mound(at, r, high, rng):
    """Earth thrown up round what dug into it."""
    n, verts, faces = 12, [], []
    for k, (q, h) in enumerate(((1.0, -0.12), (0.72, 0.55), (0.4, 1.0))):
        for i in range(n):
            a = 2 * math.pi * i / n
            s = rng.uniform(0.82, 1.2)
            verts.append((at[0] + math.cos(a) * r * q * s, at[1] + h * high * rng.uniform(0.75, 1.2), at[2] + math.sin(a) * r * 0.8 * q * s))
    verts.append((at[0], at[1] + high * 0.7, at[2]))
    for k in range(2):
        faces += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    faces += [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]
    return name(mesh_object("earth", verts, faces, "earth"), "earth")


def build():
    rng = random.Random(1918)
    whole.liveries()
    paints(earth=("#5a4730", "solid"), torn=("#9c8f6c", "solid"))
    body = Pieces(whole.cowling() + whole.body())
    body.drop(body.named("screen", "ring sight", "ring post", "bead", "stub left", "exhaust end right"))
    # Holes shot in her side and deck.
    skin = body.named("skin")[0]
    for at, out, r in (((-0.4, 0.1, 0.3), (-1, 0, 0), 0.2), ((-0.3, 0.2, 2.5), (-1, 0.1, 0), 0.26), ((0.1, 0.62, 2.75), (0, 1, 0), 0.2)):
        edge = star(rng, 6, r, 0.35)
        cutter, frame = hole(at, out, edge, 0.3)
        cut(skin, cutter)
        body += lips("cloth rag", frame, edge, rng, "torn", 1, 0.7, 0.008, 0.25)
    crumple(body.named("shell")[0], 0.07, 2.5)
    crumple(body.named("cowl")[0], 0.05, 2.0)
    shift(body.named("exhaust right"), by=(0.1, -0.15, 0.1), turns=((9, "y", (0.5, 0.2, -2.5)), (-6, "x", (0.5, 0.2, -2.5))))

    tail = Pieces(whole.tail())
    rudder = shift(whole.rudder(), turns=((24, "y", (0, 0, 0)),))
    shift(rudder, by=(0.03, 0.28, 4.28), turns=((7, "x", (0, 0.35, 4.28)),))
    planes = shift(whole.elevator(), turns=((-19, "x", (0, 0, 0)),))
    shift(planes, by=(0, 0.36, 4.02))
    tail += rudder + planes
    # Her back is broken behind the gunner: all that is aft sags.
    for o in [*body, *tail]:
        for v in o.data.vertices:
            z, y = -v.co.y, v.co.z
            k = max(0, min(1, (z - 2.25) / 0.35))
            if k:
                a = math.radians(23) * k
                dz, dy = z - 2.25, y - 0.1
                v.co.y, v.co.z = -(2.25 + dz * math.cos(a) + dy * math.sin(a) * 0.6), 0.1 - dz * math.sin(a) + dy * math.cos(a)
                v.co.x += 0.16 * k * dz

    # The left wings stand in the air, bare in places.
    up = Wing(**{**whole.UPPER, "x1": 0.7})
    low = Wing(**{**whole.LOWER, "x1": -0.35})
    left = Pieces(torn(up, "cloth", "pale", ((-3.7, -1.9),), rng) + torn(low, "cloth", "pale", ((-2.6, -1.2), (-5.95, -5.2)), rng))
    left += up.disc(-4.5, 0.62, whole.MARKS, True) + low.disc(-4.5, 0.62, whole.MARKS, False)
    for p in whole.rigging():
        q = mirror_x(p)
        q.name = p.name.split(".")[0]
        bpy.data.objects.remove(p, do_unlink=True)
        left.append(q)
    # Half the wires have parted.
    wires = left.named("wire")
    left.drop(wires[1::3])
    shift(left.named("strut", "shoe", where=lambda o: middle(o)[0] < -4.2 and middle(o)[2] > -1), by=(0, -0.08, 0), turns=((7, "x", (0, -0.7, -0.4)),))
    # Bent down a little toward their tips.
    for o in left:
        for v in o.data.vertices:
            v.co.z -= max(0, -v.co.x - 1.5) ** 2 * 0.022

    lean = [*body, *tail, *left]
    for o in lean:
        turn(o, -ROLL, "z", (0, 0, 0))
        turn(o, -PITCH, "x", (0, 0, 0))

    # The right ones broke at the first struts: a stump each, and the rest on the ground beside her.
    out = Pieces(lean)
    stump = torn(Wing(**{**whole.UPPER, "x0": 0.7, "x1": 2.5, "tip": 0.05, "aileron": None}), "cloth", "pale", ((1.6, 2.5),), rng)
    for o in stump:
        turn(o, -34, "z", (0.6, whole.TOP, -1.2))
        turn(o, -ROLL, "z", (0, 0, 0))
        turn(o, -PITCH, "x", (0, 0, 0))
    out += stump
    ground = -HIGH
    far = Wing(**{**whole.UPPER, "x0": 2.5, "y": 0, "z": -0.84, "rise": 0.0})
    flat_ = torn(far, "cloth", "pale", ((2.5, 3.7),), rng) + far.disc(4.5, 0.62, whole.MARKS, True)
    shift(flat_, by=(-0.35, ground + 0.12, -0.9), turns=((-23, "y", (3.4, 0, 0)), (3, "z", (2.5, 0, 0)), (4, "x", (0, 0, 0))))
    under = Wing(**{**whole.LOWER, "x0": 0.4, "y": 0, "z": -0.84, "rise": 0.0})
    crushed = torn(under, "cloth", "pale", ((1.4, 2.6), (4.2, 5.0)), rng)
    for o in crushed:
        # Buckled where it met the ground.
        for v in o.data.vertices:
            v.co.z += 0.2 * math.exp(-((v.co.x - 3.2) ** 2) * 2.2)
    shift(crushed, by=(0.1, ground + 0.1, 0.35), turns=((12, "y", (0.4, 0, 0)), (-3, "x", (0, 0, 0))))
    out += flat_ + crushed
    # Struts broken off among it, and a wheel that ran on.
    for a, b in (((1.3, 0.05, -1.0), (2.2, 0.75, -0.5)), ((2.6, 0.06, 0.9), (3.6, 0.2, 1.7)), ((3.2, 0.2, -0.3), (3.5, 1.05, -0.1)), ((1.9, 0.05, 1.5), (2.3, 0.05, 2.5))):
        out.append(tube("strut", (a[0], a[1] + ground, a[2]), (b[0], b[1] + ground, b[2]), 0.036, "spruce", 5, 0.03))
    gone = Pieces(whole.undercarriage())
    ran = gone.named("tyre", "wheel cover")
    gone.drop([p for p in gone if p not in ran])
    shift(ran, by=(-3.1, ground + 1.42 + 0.1, -2.9), turns=((78, "z", (0.8, -1.42, -1.5)), (8, "x", (0.8, -1.42, -1.5))))
    out += ran
    # One blade is left of the propeller; the other lies splintered.
    blades = Pieces(whole.propeller(1.45))
    snapped = blades.named("blade", "blade tip", where=lambda o: middle(o)[0] > 0)
    kept = [p for p in blades if p not in snapped]
    shift(kept, by=(0, 0.02, -3.24), turns=((57, "z", (0, 0.02, -3.24)), (-ROLL, "z", (0, 0, 0)), (-PITCH, "x", (0, 0, 0))))
    shift(snapped, by=(0.6, ground + 0.05, -4.1), turns=((90, "x", (0.6, ground + 0.05, -4.1)), (38, "y", (0.6, 0, -4.1))))
    out += blades
    nose = (0.1, ground - 0.02, -3.0)
    out.append(mound(nose, 1.05, 0.34, rng))
    out.append(mound((1.1, ground - 0.02, -2.2), 0.6, 0.2, rng))
    for _ in range(7):
        a, d = rng.uniform(0, 6.28), rng.uniform(1.2, 2.1)
        out.append(mound((nose[0] + math.cos(a) * d, ground - 0.02, nose[2] + math.sin(a) * d), rng.uniform(0.1, 0.2), 0.12, rng))
    return {"wreck": out}


def finish(ob):
    lay(ob, mud="#5a4730", mud_height=0, reach=0.45, deep=0.55, wear=0.2, burnt=0.02, fires=(((0, -0.2, -2.4), 1.3), ((0.5, 0, -1.2), 0.9)))
    untextured(ob)
