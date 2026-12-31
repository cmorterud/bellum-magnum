"""The motorcycle blown over and burnt: on its right side, the fork torn round,
the front wheel off and buckled, the tank split. Built from motorcycle.py."""
import random

import bpy
from mathutils import Matrix

import motorcycle as whole
from kit import cut, to_blender, turn
from vehicle import finish as lay, hole, lips, paints, shell, star
from wreck import Pieces, copies, crumple, middle, shift


def buckle(obs, by):
    """A wheel folded like a crisp: across its middle, one half each way."""
    for o in obs:
        for v in o.data.vertices:
            y, z = v.co.z, -v.co.y
            v.co.x += by * (y * y - 0.6 * z * z) / 0.1 + by * y * z * 6


def build():
    rng = random.Random(3)
    made = whole.build()
    paints(char=("#2b2520", "metal"), torn=("#8b8069", "metal"))
    parts = Pieces(made["body"] + made["painted"])
    named, drop = parts.named, parts.drop
    drop(named("saddle", "pad", "roll", "strap", "bag flap", "belt", "tank line"))
    # The tank has gone up: open along its left side, which looks up now.
    tank = named("tank")[0]
    shell(tank, 0.01)
    ragged = star(rng, 5, 0.075, 0.3, 1.5)
    ragged = [(y * 1.5, x * 0.62) for x, y in ragged]
    c, frame = hole((-0.075, 0.745, -0.12), (-1, 0, 0), ragged, 0.04)
    cut(tank, c)
    parts += lips("tank lip", frame, ragged, rng, "torn", 1, 0.8, 0.008, 0.0)
    drop(named("board", where=lambda o: middle(o)[0] < 0))
    crumple(named("guard")[0], 0.09, 4.0)
    for o in named("bag"):
        crumple(o, 0.05, 6.0)
    back = copies(made["wheel"])
    shift(back, by=(0, whole.R, whole.AXLE), turns=((3, "z", (0, 0, 0)),))
    # The fork, torn round to the left with its bars.
    bars = Pieces(made["bars"] + made["bars painted"])
    bars.drop(bars.named("lens", "coil", "lever"))
    for o in bars.named("front guard"):
        crumple(o, 0.05, 4.0)
    shift(bars, by=whole.HEAD, turns=((38, "y", (0, 0, 0)), (11, "x", (0, 0, 0))))
    parts += back + bars
    # Over on its right side, propped on the bar's end and the board.
    for o in parts:
        turn(o, -79, "z", (0, 0, 0))
        o.data.transform(Matrix.Translation(to_blender((-0.35, 0.16, 0))))
    # Its front wheel lies ahead.
    front = copies(made["wheel"])
    buckle(front, 0.016)
    shift(front, by=(0.24, 0.04, -1.12), turns=((84, "z", (0, 0, 0)), (6, "x", (0, 0, 0))))
    for o in made["wheel"]:
        bpy.data.objects.remove(o, do_unlink=True)
    return {"wreck": parts + front}


def finish(ob):
    lay(ob, mud="#6b5236", mud_height=0.18, reach=0.25, deep=0.4, burnt=0.45, fires=(((0.35, 0.3, -0.1), 0.7), ((0.3, 0.3, 0.6), 0.45)))
