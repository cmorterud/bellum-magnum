"""The French two-seater that carries the party to the airship (Burn the
Airship): the Bristol's size and seats, which the ride's rules know
(src/missions/airship-ride.ts), under French cloth, with the round aluminium
nose of the Salmson 2 and its turning ring of shutters. A man lies on her
lower right wing, so that wing and that side are the ones to be near."""
import math

import bristol as whole
import bristol_flown as flown
from aeroplane import airman, facing, tube
from bristol_flown import finish, near_wings, without  # noqa: F401
from vehicle import box, name, ringed, rivets, side
from kit import loft, turned


def livery():
    whole.liveries("#b9a676", "#cfc194", ("#a8261d", "#e9e4d6", "#2d4a86"))
    flown.extra()
    from vehicle import paints

    paints(cowl=("#a9aaa2", "metal"), shutter=("#8d8f88", "metal"), thread=("#5f5439", "solid"))


def nose(near=True):
    """A drum of bare metal from the airscrew to the wings, faired into the flat sides behind it."""
    sides = 24 if near else 16

    def hoop(z, w, h, k, y=0.0):
        return [(math.copysign(abs(math.cos(a)) ** k, math.cos(a)) * w, y + math.copysign(abs(math.sin(a)) ** k, math.sin(a)) * h, z) for a in [2 * math.pi * i / sides for i in range(sides)]]

    out = [
        name(loft("cowl", [hoop(-2.9, 0.55, 0.55, 1), hoop(-2.45, 0.56, 0.56, 1), hoop(-1.95, 0.525, 0.54, 0.85), hoop(-1.38, 0.484, 0.517, 0.6)], "cowl"), "cowl"),
        ringed("lip", [(-2.9, 0.55), (-3.04, 0.52), (-3.09, 0.46), (-3.06, 0.41), (-2.96, 0.41)], "cowl", axis="z", sides=sides),
        turned("engine", [(-2.99, 0.42), (-2.98, 0.42)], "black", sides=sides),
    ]
    # The shutters open round the front like the petals of a flower; the cylinders stand behind them.
    n = 18 if near else 9
    blades = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        t = 0.05 if near else 0.09
        q = [(c * r - s * w, s * r + c * w, z) for r, w, z in ((0.19, -t * 0.45, -3.05), (0.42, -t, -3.05), (0.42, t * 0.7, -3.0), (0.19, t * 0.3, -3.0))]
        blades.append(q)
    from kit import mesh_object

    verts = [p for q in blades for p in q] + [(p[0], p[1], p[2] + 0.012) for q in blades for p in q]
    k = len(verts) // 2
    faces = []
    for i in range(n):
        f = (i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3)
        faces += [f, tuple(j + k for j in f[::-1])]
    out.append(facing(name(mesh_object("shutter", verts, faces, "shutter"), "shutter"), (0, 0, -1)))
    out.append(turned("boss", [(-3.16, 0.1), (-3.12, 0.19), (-3.0, 0.21)], "steel", sides=14))
    out.append(tube("gun", (0.12, 0.5, -2.6), (0.12, 0.5, -1.4), 0.05, "black", 8))
    # One short pipe low on the left, clear of the man on the wing.
    out.append(tube("exhaust", (-0.5, -0.12, -2.3), (-0.6, -0.2, -1.2), 0.065, "exhaust", 8))
    if not near:
        return out
    for z in (-2.86, -2.4, -1.45):
        r = 0.553 if z < -2.8 else 0.562
        if z < -2:
            out.append(ringed("cowl strap", [(z - 0.022, r - 0.004), (z - 0.022, r + 0.006), (z + 0.022, r + 0.006), (z + 0.022, r - 0.004)], "steel", axis="z", sides=sides))
    each = []
    for i in range(6):
        a = math.radians(-32 + i * 13)
        for z in (-2.28,):
            c, s = math.cos(a), math.sin(a)
            each.append(tube("louvre", (c * 0.552, s * 0.552, z), (c * 0.545, s * 0.545, z + 0.26), 0.013, "shutter", 5, 0.02))
    out += side(each)
    for z in (-2.62, -1.98):
        places = [(math.cos(a) * 0.56, math.sin(a) * 0.56, z) for a in [math.pi * i / 12 for i in range(24)]]
        for way in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)):
            k = [p for p in places if (p[0] * way[0] + p[1] * way[1]) > 0.56 * 0.72]
            if k and z < -2.5:
                out.append(rivets("rivet", k, way, "steel", 0.011, 0.006, 5))
    return out


def build():
    livery()
    frame, glass = flown.screen()
    without(glass, "pane")
    body = nose() + without(whole.body(), *flown.OFFICE) + flown.cockpit() + without(flown.deck(), "filler", "breech", "cover", "crank", "crank arm", "chute", "bead", "bead post", "ring sight", "ring post", "spoke") + frame + near_wings()
    body += side(whole.rigging() + whole.undercarriage()) + whole.tail()
    return {
        "body": body,
        "far": flown.far(lambda: nose(False)),
        "rudder": whole.rudder(),
        "elevator": whole.elevator(True),
        "propeller": whole.propeller(1.45),
        "pilot": airman(),
        "observer": airman(arms="gun"),
    }
