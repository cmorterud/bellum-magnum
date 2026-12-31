"""The Saint-Chamond burnt out: the whole tank of saint_chamond.py, its nose
split open round the gun, the roof blown up over the dynamo, a hole through the
left side, one turret gone over and the left track run off ahead."""
import random

import bpy

import saint_chamond as whole
from kit import bevel, block, cut, turn, turned
from vehicle import finish as lay, hole, lips, paints, plate_bent, rounded, shell, star
from wreck import Pieces, copies, lose, middle, run, shift

X, PITCH = whole.X, whole.GEAR["pitch"]


def build():
    rng = random.Random(19)
    made = whole.build()
    paints(char=("#2b2620", "metal"), torn=("#8b8069", "metal"))
    parts = Pieces(made["hull"])
    named, drop = parts.named, parts.drop
    body = named("hull")[0]
    shell(body, 0.06)

    # The roof, burst over the dynamo.
    top = (0.0, 2.24, 0.95)
    drop(named("louvre frame", "louvre", "louvre dark", "sheet"))
    ragged = star(rng, 7, 0.95, 0.24, 1.1)
    cutter, frame = hole(top, (0, 1, 0), ragged, 0.3, up=(0, 0, -1))
    cut(body, cutter, keep=True)
    for o in named("roof strap", where=lambda o: abs(middle(o)[2] - top[2]) < 1.2):
        cut(o, cutter, keep=True)
    bpy.data.objects.remove(cutter, do_unlink=True)
    parts += lips("roof lip", frame, ragged, rng, "torn", 1, 0.8, 0.03, 0.1)
    # The after turret, thrown on its side; the pipe bent off its brackets.
    aft = named("cupola", "cupola lid", "cupola strap", "slit", where=lambda o: middle(o)[2] > 2.3 and middle(o)[1] > 2.2)
    shift(aft, by=(0.28, 0.22, 0.12), turns=((-63, "z", (0.6, 2.25, 2.86)), (30, "y", (0.6, 2.25, 2.86))))
    shift(named("silencer", "tail pipe"), by=(-0.12, 0.0, 0.15), turns=((-17, "y", (-0.95, 2.4, 2.3)), (6, "x", (0, 2.36, 2.3))))
    shift(named("cupola lid", where=lambda o: middle(o)[2] < 0), by=(0.72, -0.29, 0.1), turns=((-52, "z", (-0.6, 2.7, -2.72)), (10, "y", (-0.6, 2.7, -2.72))))
    # Inside: the dynamo, burnt, and ribs.
    parts.append(bevel(block("engine", (-0.5, 0.75, 0.2), (0.5, 1.45, 1.8), "char"), 0.06, 1))
    parts.append(turned("dynamo", [(-0.6, 0.2), (-0.5, 0.42), (0.1, 0.42), (0.18, 0.2)], "char", at=(0, 1.2, 0), axis="z", sides=10))
    parts += [turned("cylinder", [(1.4, 0.15), (1.78, 0.15), (1.82, 0.08)], "char", at=(0, 0, 0.42 + i * 0.38), axis="y", sides=7) for i in range(4)]
    parts += [turn(block("rib", (x - 0.04, 0.7, z - 0.04), (x + 0.04, 2.1, z + 0.04), "char"), a, "x", (0, 0.8, z)) for x, z, a in ((-1.1, 0.1, 8), (-1.1, 1.9, -12), (1.1, 0.4, -7))]

    # The nose has split: its shield hangs with the gun in it, a tear above.
    tear = (0.05, 1.86, -3.95)
    ragged = star(rng, 6, 0.42, 0.26, 0.8)
    cutter, frame = hole(tear, (0, 0.1, -1), ragged, 0.35)
    cut(body, cutter)
    parts += lips("nose lip", frame, ragged, rng, "torn", 1, 0.75, 0.028, 0.0)
    drop(named("window hole", "window lid"))
    drop(named("lamp", "lamp glass", where=lambda o: middle(o)[0] < 0))
    gun = copies(made["gun"])
    shift(gun, by=(0, 1.25, -4.72))
    hung = [*gun, *named("gun shield"), *named("rivets", where=lambda o: middle(o)[2] < -3.9)]
    shift(hung, by=(0.0, -0.2, -0.06), turns=((-17, "x", (0, 1.25, -3.8)), (-11, "y", (0, 1.25, -3.8))))
    bow = copies(made["machine gun"])
    shift(bow, by=(0.75, 1.6, -3.6), turns=((-24, "x", (0, 0, 0)), (17, "y", (0, 0, 0))))
    right = copies(made["machine gun"])
    shift(right, by=(1.4, 1.6, -0.5), turns=((-20, "x", (0, 0, 0)), (-68, "y", (0, 0, 0))))

    # A shell through the left side, aft of the gun's ball, and its plate sprung from the seam.
    hit = (-1.35, 1.45, -1.05)
    ragged = star(rng, 8, 0.45, 0.2, 1.1)
    cutter, frame = hole(hit, (-1, 0, 0), ragged, 0.35)
    for o in [body, *named("patch left", "strap left", "belt left")]:
        cut(o, cutter, keep=True)
    bpy.data.objects.remove(cutter, do_unlink=True)
    parts += lips("side lip", frame, ragged, rng, "torn", 1, 0.6, 0.025, 0.12)
    for o in named("rivets left"):
        lose(o, hit, 0.8)
    shift(named("ball left"), by=(-0.06, -0.12, 0.1), turns=((24, "y", (-1.35, 1.6, -0.5)), (14, "z", (-1.35, 1.6, -0.5))))
    # The door blown wide.
    shift(named("door left", "hinge left", "handle left", where=lambda o: 0.4 < middle(o)[2] < 1.3), turns=((104, "y", (-1.38, 1.5, 1.2)), (-7, "x", (0, 1.1, 1.2))))
    drop(named("slit lid left", where=lambda o: 0.4 < middle(o)[2] < 1.3))
    parts.append(block("doorway", (-1.362, 1.1, 0.52), (-1.345, 1.98, 1.14), "char"))
    drop([o for o in parts if not o.data.vertices])
    # A roof plate on the ground.
    sheet = plate_bent("roof plate", 1.3, 1.1, 0.03, rng, "body", 0.32)
    shift([sheet], by=(2.2, 0.12, 1.0), turns=((9, "z", (0, 0, 0)), (-22, "y", (0, 0, 0))))
    parts.append(sheet)

    # The right track whole but for what the hull hides; the left run off ahead of its wheel.
    loop = rounded(whole.GEAR["corners"])
    tracks = run(whole.shoe, PITCH, loop + loop[:1], lambda s: X)
    bpy.data.objects.remove(tracks.pop(), do_unlink=True)
    tracks += run(
        whole.shoe,
        PITCH,
        [(-5.0, 0.05), (-4.2, 0.04), (-3.4, 0.05), (-2.4, 0.03), (0.0, 0.03), (2.75, 0.03), (3.1, 0.14), (3.24, 0.34), (3.1, 0.58), (2.9, 0.66)],
        lambda s: -X - (0.6 * (1 - s / 2.8) ** 2 if s < 2.8 else 0),
    )
    keep = [o for o in tracks if middle(o)[1] < whole.GEAR["hidden"]]
    for o in tracks:
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    shift(named("end wheel left", where=lambda o: middle(o)[2] < 0), by=(-0.12, -0.03, -0.1), turns=((-13, "z", (-X, 0.3, 0)),))
    for group in ("gun", "machine gun", "shoe"):
        for o in made[group]:
            bpy.data.objects.remove(o, do_unlink=True)
    return {"wreck": parts + gun + bow + right + keep}


def finish(ob):
    lay(
        ob,
        mud="#5f4e36",
        mud_height=0.8,
        reach=0.6,
        deep=0.35,
        burnt=0.76,
        fires=(((0, 2.2, 0.95), 1.9), ((-1.35, 1.6, -1.05), 1.25), ((0, 1.8, -3.9), 1.2)),
    )
