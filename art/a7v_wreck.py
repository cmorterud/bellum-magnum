"""The A7V burnt out: the whole tank of a7v.py, its shells gone up under the
turret and thrown it over on the roof, a hole through the left side, that
side's skirt hanging and its track run off, the gun dropped in its slot."""
import random

import bpy

import a7v as whole
from kit import bevel, block, cut, turn, turned
from vehicle import finish as lay, hole, lips, paints, plate_bent, shell, star
from wreck import Pieces, copies, lose, middle, run, shift

X, PITCH = whole.X, whole.GEAR["pitch"]


def build():
    rng = random.Random(7)
    made = whole.build()
    paints(char=("#2b2620", "metal"), torn=("#8b8069", "metal"))
    parts = Pieces(made["hull"])
    named, drop = parts.named, parts.drop
    guns = Pieces()

    def lay_gun(kind, at, turns):
        g = copies(made[kind])
        shift(g, by=at, turns=turns)
        guns.extend(g)

    # The roof, open where the turret stood.
    top = (0.0, 2.38, -0.6)
    body = named("hull")[0]
    shell(body, 0.06)
    ragged = star(rng, 7, 0.86, 0.3, 1.0)
    cutter, frame = hole(top, (0, 1, 0), ragged, 0.3, up=(0, 0, -1))
    cut(body, cutter)
    parts += lips("roof lip", frame, ragged, rng, "torn", 1, 0.85, 0.03, 0.12)
    drop(named("plank", "sheet", "hatch handle", "cab hatch"))
    # The turret on its side against the exhausts.
    cab = named("cab", "cab roof", "cab hole", "cab flap")
    drop([o for o in cab if o.name.startswith("cab flap")][::3])
    cab = named("cab", "cab roof", "cab hole", "cab flap")
    shift(cab, by=(0.62, 0.36, 1.55), turns=((-38, "z", (0, 2.4, -0.68)), (24, "x", (0, 2.4, -0.68)), (21, "y", (0, 2.4, -0.68))))
    drop(named("silencer", "tail pipe", where=lambda o: middle(o)[0] > 0))
    shift(named("silencer", "tail pipe"), by=(0.05, -0.03, 0.1), turns=((14, "y", (-0.9, 2.5, 2.9)),))
    # Inside: engines, burnt, and ribs.
    for s in (-1, 1):
        parts.append(bevel(block("engine", (s * 0.45 - 0.28, 0.7, -0.9), (s * 0.45 + 0.28, 1.5, 0.6), "char"), 0.05, 1))
        parts += [turned("cylinder", [(1.45, 0.14), (1.8, 0.14), (1.84, 0.08)], "char", at=(s * 0.45, 0, -0.68 + i * 0.38), axis="y", sides=7) for i in range(4)]
    parts += [turn(block("rib", (x - 0.04, 0.6, z - 0.04), (x + 0.04, 2.2, z + 0.04), "char"), a, "x", (0, 0.8, z)) for x, z, a in ((-1.2, -1.2, 9), (-1.2, 0.9, -14), (1.2, -0.9, -7))]

    # A shell through the left side, by the door.
    hit = (-1.55, 1.55, 1.75)
    ragged = star(rng, 8, 0.46, 0.2, 1.12)
    cutter, frame = hole(hit, (-1, 0, 0), ragged, 0.35)
    cut(body, cutter, keep=True)
    for o in named("strap left", "belt left"):
        cut(o, cutter, keep=True)
    bpy.data.objects.remove(cutter, do_unlink=True)
    parts += lips("side lip", frame, ragged, rng, "torn", 1, 0.6, 0.025, 0.15)
    for o in named("rivets left"):
        lose(o, hit, 0.85)
    drop([o for o in named("rivets left", "strap left", "belt left") if not o.data.vertices])
    drop(named("handle left"))
    # The door, off one hinge.
    shift(named("door left", "hinge left"), by=(-0.22, -0.62, 0.35), turns=((31, "x", (0, 1.6, 2.1)), (14, "z", (-1.55, 1.3, 0)), (-24, "y", (-1.55, 1.3, 2.42))))

    # The left skirt: its front half still bolted, the rest torn down and out.
    skirt = named("skirt left")[0]
    back = copies([skirt])[0]
    cut(skirt, block("cutter", (-3, 0, 0.12), (0, 2, 4), "torn"))
    cut(back, block("cutter", (-3, 0, -4), (0, 2, 0.16), "torn"))
    parts.append(back)
    loose = [back, *named("vent left", where=lambda o: middle(o)[2] > 0.5), *named("step left")]
    shift(loose, by=(-0.1, -0.16, 0.0), turns=((-27, "z", (-1.57, 1.2, 0)), (7, "x", (0, 1.2, 0.2)), (5, "y", (-1.57, 1.2, 0.2))))
    # A roof plate on the ground.
    sheet = plate_bent("roof plate", 1.2, 1.0, 0.03, rng, "body", 0.3)
    shift([sheet], by=(2.35, 0.12, -1.35), turns=((8, "z", (0, 0, 0)), (28, "y", (0, 0, 0))))
    parts.append(sheet)

    # The guns: the big one nose down, two of the Maxims gone.
    lay_gun("gun", (0, 1.42, -3.55), ((0, "x", (0, 0, 0)),))
    shift(guns, turns=((-19, "x", (0, 1.42, -3.2)), (9, "y", (0, 1.42, -3.3))))
    shift(guns, by=(0, 0.0, -0.36))
    for at, down, left in (((1.62, 1.45, -1.6), -17, -72), ((-1.62, 1.45, -1.6), 8, 80), ((1.62, 1.45, 0.8), -12, -110), ((0.8, 1.6, 3.35), -21, 176)):
        lay_gun("machine gun", at, ((down, "x", (0, 0, 0)), (left, "y", (0, 0, 0))))

    # The right track whole but for what the hull hides; the left run off behind the tail and lying where it fell.
    from vehicle import rounded

    loop = rounded(whole.GEAR["corners"])
    hidden = lambda tracks: [o for o in tracks if middle(o)[1] < whole.GEAR["hidden"]]
    right = run(whole.shoe, PITCH, loop + loop[:1], lambda s: X)
    bpy.data.objects.remove(right.pop(), do_unlink=True)
    left = run(whole.shoe, PITCH, [(5.1, 0.05), (4.2, 0.04), (3.4, 0.05), (2.6, 0.03), (0.0, 0.03), (-2.75, 0.03), (-3.12, 0.12), (-3.28, 0.32), (-3.15, 0.56), (-2.9, 0.66)], lambda s: -X - (0.55 * (1 - s / 2.6) ** 2 if s < 2.6 else 0))
    keep = hidden(right) + hidden(left)
    for o in right + left:
        if o not in keep:
            bpy.data.objects.remove(o, do_unlink=True)
    shift(named("end wheel left", where=lambda o: middle(o)[2] > 0), by=(-0.12, -0.03, 0.1), turns=((-13, "z", (-X, 0.3, 0)),))
    for group in ("gun", "machine gun", "shoe"):
        for o in made[group]:
            bpy.data.objects.remove(o, do_unlink=True)
    return {"wreck": parts + guns + keep}


def finish(ob):
    lay(
        ob,
        mud="#5b4a34",
        mud_height=0.8,
        reach=0.6,
        deep=0.35,
        burnt=0.56,
        fires=(((0, 2.2, -0.6), 1.9), ((-1.55, 1.7, 1.75), 1.25), ((0, 1.6, -3.4), 0.8)),
    )
