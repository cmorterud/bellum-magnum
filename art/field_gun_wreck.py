"""A field gun knocked out: down on its left hub with that wheel off beside it,
the other wheel broken at the top, the shield holed and folded back, and the
barrel burst at the muzzle. One script for the three guns of field_gun.py."""
import math
import random

import bpy
from mathutils import Matrix

import field_gun as whole
from kit import block, cut, to_blender, turn
from vehicle import finish as lay, hole, lips, paints, star
from wreck import Pieces, crumple, middle, shift, split


def make(model):
    rng = random.Random({"qf18": 5, "fk96": 9, "m1897": 14}[model])
    made = whole.make(model)
    s = whole.Shape(model)
    paints(torn=("#8b8069", "metal"), char=("#2b2620", "metal"))
    parts = Pieces(made["carriage"])
    named, drop = parts.named, parts.drop
    kinds = ("tyre", "felloe", "hub", "hub band", "spoke")

    # The barrel has burst: cut short, its end peeled open.
    tube = Pieces(made["slide"])
    at = -1.78 + rng.uniform(-0.1, 0.1)
    barrel = tube.named("barrel")[0]
    cut(barrel, block("cutter", (-1, -1, -4), (1, 1, at), "char"))
    tube.drop(tube.named("bore"))
    r = 0.066
    ring = [(math.cos(k * math.pi / 5 + 0.2) * r * (1.25 if k % 2 == 0 else 1.0), math.sin(k * math.pi / 5 + 0.2) * r * (1.25 if k % 2 == 0 else 1.0)) for k in range(10)]
    _, frame = hole((0, 0, at), (0, 0, -1), ring, 0.05)
    bpy.data.objects.remove(_, do_unlink=True)
    tube += lips("barrel lip", frame, ring, rng, "torn", 1, 3.4, 0.014, 0.0)
    tube.drop(tube.named("hoop")[:1])
    shift(tube, by=(0, whole.BORE, 0.34))
    cradle = Pieces(made["cradle"])
    cradle.drop(cradle.named("handwheel arm", "sight arm", "notch", "fore post", "shaft"))
    shift(cradle, by=(0, whole.BORE, 0))
    shift(cradle.named("handwheel"), by=(-0.25, -0.9, 0.5), turns=((80, "x", (-0.25, whole.BORE - 0.16, 0.36)),))
    shift(cradle.named("spring case", "case band", "case rope"), by=(0.05, 0.03, -0.12), turns=((5, "y", (0, 0, 0)), (4, "x", (0, whole.BORE, 0))))
    laid = [*tube, *cradle.named("trough", "recoil cylinder", "spring case", "case band", "case rope", "arc", "roller")]
    shift(laid, turns=((-9, "x", (0, whole.BORE, 0)), (5, "y", (0, 0, 0))))
    # The gun's hoses and door are gone; its breech hangs open.
    shift(tube.named("breech arm"), by=(0.03, -0.05, 0.05), turns=((40, "z", (0, whole.BORE, 0)),))

    # The shield: a hole through its right half, its top and left edge folded back by the blast.
    sheet = named("shield")[0]
    hit = (0.42, 1.12, -s.forward)
    ragged = star(rng, 7, 0.15, 0.24)
    cutter, frame = hole(hit, (0, 0, -1), ragged, 0.12)
    for o in (sheet, *named("cross strap")):
        cut(o, cutter, keep=True)
    bpy.data.objects.remove(cutter, do_unlink=True)
    parts += lips("shield lip", frame, ragged, rng, "torn", -1, 0.8, 0.008, 0.1)
    drop(named("port lid"))
    drop(named("fold", where=lambda o: middle(o)[0] < -0.4))
    plate_ = named("shield", "fold", "angle", "rivets", "cross strap", "shield lip")
    split([sheet, *named("cross strap", "angle")], 3)
    for o in plate_:
        for v in o.data.vertices:
            x, y, z = v.co.x, v.co.z, -v.co.y
            # Folding about an upright line on the left, and leaning back towards the top.
            k = max(0, -0.12 - x)
            z += k * k * 0.95 + max(0, y - 0.95) ** 2 * 0.5
            v.co.x, v.co.y = x + k * k * 0.35, -z
    drop(named("stay", where=lambda o: middle(o)[0] < 0))
    crumple(named("apron")[0], 0.1, 3.0)

    # The right wheel: a bite out of its top, spokes broken short.
    away = block("cutter", (0.2, s.r + 0.26, -0.5), (2, 3, 0.24), "char")
    turn(away, 24, "x", (0, s.r, 0))
    for o in named(*kinds, where=lambda o: middle(o)[0] > 0):
        cut(o, away, keep=True)
    bpy.data.objects.remove(away, do_unlink=True)
    drop([o for o in parts if not o.data.vertices])
    # The left one, off its axle, lies on the ground with two spokes gone.
    left = named(*kinds, where=lambda o: middle(o)[0] < -0.4)
    gone = [o for o in left if o.name.startswith("spoke")][2:4]
    left = [o for o in left if o not in gone]
    drop(gone)
    fixed = named("carrier", "round")
    lean = [o for o in [*parts, *tube, *cradle] if o not in left and o not in fixed]
    drop_ = math.degrees(math.asin(min(0.6, (s.r - 0.09) / (2 * s.half))))
    for o in lean:
        turn(o, drop_, "z", (s.half, 0.0, 0))
        # Its trail stays on the ground.
        turn(o, -5, "x", (0, 0.1, 0))
    shift(left, by=(-0.95, -s.r + 0.1, 0.42), turns=((84, "z", (-s.half, s.r, 0)), (4, "x", (-s.half, s.r, 0))))
    # One carrier thrown over, its rounds about.
    box_ = named("carrier", where=lambda o: middle(o)[0] > 0)
    shift(box_, by=(0.12, 0.075, 0.1), turns=((96, "z", (0.85, 0.1, 1.35)),))
    for i, o in enumerate(named("round", where=lambda o: middle(o)[0] > 0.3)):
        m = middle(o)
        o.data.transform(Matrix.Translation(to_blender(tuple(-q for q in m))))
        turn(o, 90, "x", (0, 0, 0))
        turn(o, rng.uniform(0, 180), "y", (0, 0, 0))
        o.data.transform(Matrix.Translation(to_blender((0.7 + rng.uniform(-0.35, 0.5), 0.05, 1.2 + i * 0.13 + rng.uniform(-0.1, 0.1)))))
    return {"wreck": parts + tube + cradle}


def finish(ob):
    lay(ob, mud="#5f4c34", mud_height=0.4, reach=0.35, deep=0.4, burnt=0.62, fires=(((0.4, 0.9, -0.2), 0.8), ((-0.4, 0.4, 0.1), 0.8), ((0, 0.6, -1.7), 0.6)))
