"""The Bristol Fighter as her crew see her, in the Dawn Patrol: the pilot's
cockpit with all he has before him, and the stitches in the cloth beside him.
Where he sits, his four dials and his sights are those of src/flight/brisfit.ts;
the game turns the dials' hands itself. Groups: `body`, `far` (the same machine
from 60 m away), `glass` (his windscreen), and the parts that turn."""
import math
import random

import bristol as whole
from aeroplane import Wing, airman, airman_paints, bar, facing, grained, stitches, tube, untextured, wire
from kit import cross, loft, mesh_object, rod, turned
from vehicle import box, finish as lay, name, paints, ringed, rivets, side

DASH = -0.14
DIALS = ((-0.26, 0.4, 0.075), (-0.085, 0.43, 0.085), (0.1, 0.43, 0.085), (0.27, 0.4, 0.07))
RIB = 0.4


def extra():
    airman_paints()
    paints(
        thread=("#26241b", "solid"),
        palethread=("#6d6248", "solid"),
        cord=("#b7a57c", "solid"),
        board=("#6e4a2c", "walnut"),
        ply=("#a37d4c", "walnut"),
        floor=("#7d6443", "walnut"),
        ink=("#efe6cb", "solid"),
        redink=("#b8372a", "solid"),
        lace=("#94835e", "solid"),
        enamel=("#6f2a22", "solid"),
        paper=("#d9cda6", "solid"),
        field=("#9aa06f", "solid"),
        canvas=("#8d8262", "solid"),
        rubbered=("#2b2723", "solid"),
        pane=("#dfe8e6", "solid"),
    )


def top(x, z, grow=0.0):
    """How high the deck stands at x."""
    w, h, y = whole.back(z)
    w += grow
    k = max(0, 1 - (x / w) ** 2)
    return y + (h + grow) * 0.7 + whole.hump(z) * math.sqrt(k)


def dial(x, y, r, kind):
    """A brass bezel, a black face let into the board, and its marks: longer at every third."""
    z, out = DASH, []
    out.append(turned("bezel", [(z - 0.004, r + 0.016), (z + 0.01, r + 0.015), (z + 0.017, r + 0.006), (z + 0.013, r), (z + 0.006, r - 0.001)], "brass", at=(x, y, 0), sides=22))
    out.append(turned("face", [(z + 0.002, r), (z + 0.0085, r)], "dial", at=(x, y, 0), sides=22))
    marks = {"ink": ([], []), "redink": ([], [])}

    def bar_(a, r0, r1, half, m):
        v, f = marks[m]
        c, s, k = math.cos(a), math.sin(a), len(v)
        v += [(x + c * q - s * h, y + s * q + c * h, z + 0.0105) for q, h in ((r0, -half), (r1, -half), (r1, half), (r0, half))]
        f.append((k, k + 1, k + 2, k + 3))

    steps = 24
    for i in range(steps + 1):
        a = math.radians(225 - 270 * i / steps)
        long = i % 4 == 0
        bar_(a, r * (0.7 if long else 0.8), r * 0.92, r * (0.028 if long else 0.014), "ink")
    # Where he had better not go: too slow, or an engine turned too fast, or a tank run dry.
    low, high = {"speed": (0, 6), "height": (0, 0), "revs": (20, 24), "petrol": (0, 4)}[kind]
    for i in range(low, high):
        a, b = (math.radians(225 - 270 * q / steps) for q in (i, i + 1))
        v, f = marks["redink"]
        k = len(v)
        v += [(x + math.cos(t) * q, y + math.sin(t) * q, z + 0.0102) for t, q in ((a, r * 0.93), (b, r * 0.93), (b, r * 0.985), (a, r * 0.985))]
        f.append((k, k + 1, k + 2, k + 3))
    for m, (v, f) in marks.items():
        if v:
            out.append(name(mesh_object("mark", v, f, m), "mark"))
            facing(out[-1])
    out.append(turned("pin", [(z + 0.01, 0.008), (z + 0.022, 0.006)], "brass", at=(x, y, 0), sides=8))
    for i in range(3):
        a = math.radians(90 + 120 * i)
        out.append(turned("screw", [(z + 0.012, 0.005), (z + 0.019, 0.004)], "steel", at=(x + math.cos(a) * (r + 0.011), y + math.sin(a) * (r + 0.011), 0), sides=5))
    return out


def cockpit():
    out = []
    # The board: one plank of walnut, cut to the deck over it.
    w, h, y = whole.back(DASH)
    half, foot = w - 0.03, 0.2

    def on_board(u, v):
        x = (u * 2 - 1) * half
        t = min(0.57, top(x, DASH, -0.03) - 0.012)
        return (x, foot + (t - foot) * v, DASH)

    out.append(facing(name(grained("board", "board", on_board, 22, 16, 1.3, 0.66), "board")))
    out.append(box("board foot", (-half, foot - 0.018, DASH - 0.02), (half, foot + 0.004, DASH + 0.014), "frame"))
    for (x, y_, r), kind in zip(DIALS, ("speed", "height", "revs", "petrol")):
        out += dial(x, y_, r, kind)
    # Under them: two brass switches on their plate, a bubble that shows her lean, a petrol cock and a pressure gauge.
    out.append(box("plate", (-0.29, 0.225, DASH), (-0.15, 0.29, DASH + 0.006), "brass", 0.003))
    for x in (-0.255, -0.185):
        out += [turned("switch", [(DASH + 0.004, 0.018), (DASH + 0.016, 0.014)], "black", at=(x, 0.257, 0), sides=10), tube("lever", (x, 0.257, DASH + 0.012), (x, 0.28, DASH + 0.045), 0.006, "brass", 6, 0.0085)]
    level = [(x, 0.262 + 0.9 * x * x, DASH + 0.012) for x in (-0.1, -0.05, 0, 0.05, 0.1)]
    out.append(name(rod("level", level, 0.012, "ink", sides=8, resolution=3), "level"))
    out.append(name(rod("level holder", [(a, b - 0.006, c - 0.009) for a, b, c in level], 0.017, "brass", sides=6, resolution=3), "level holder"))
    out.append(tube("bubble", (-0.012, 0.266, DASH + 0.021), (0.014, 0.266, DASH + 0.021), 0.006, "black", 6))
    out += [turned("cock", [(DASH, 0.026), (DASH + 0.012, 0.024), (DASH + 0.02, 0.01)], "brass", at=(0.19, 0.257, 0), sides=12), box("cock arm", (0.184, 0.225, DASH + 0.018), (0.196, 0.289, DASH + 0.03), "redink", 0.004)]
    out += [turned("gauge", [(DASH, 0.03), (DASH + 0.014, 0.029), (DASH + 0.018, 0.022)], "brass", at=(0.275, 0.262, 0), sides=14), turned("gauge face", [(DASH + 0.012, 0.022), (DASH + 0.0155, 0.022)], "ink", at=(0.275, 0.262, 0), sides=12), box("gauge hand", (0.273, 0.262, DASH + 0.015), (0.277, 0.279, DASH + 0.018), "black")]
    # Pipes from them, away under the board.
    for a in (((0.275, 0.236, DASH + 0.006), (0.29, 0.17, DASH + 0.02), (0.3, 0.06, -0.2), (0.3, -0.06, -0.3)), ((0.19, 0.232, DASH + 0.006), (0.18, 0.16, DASH + 0.03), (0.21, 0.05, -0.2), (0.21, -0.06, -0.32))):
        out.append(name(rod("pipe", a, 0.007, "brass", sides=6, resolution=4), "pipe"))
    # The compass stands before his knees, on a shelf of its own, with its card under glass.
    c = (0, 0.1, 0.03)
    out.append(box("shelf", (-0.12, 0.028, -0.12), (0.12, 0.046, 0.11), "frame", 0.006))
    out.append(turned("compass", [(0.046, 0.07), (0.056, 0.082), (0.1, 0.082), (0.118, 0.076), (0.12, 0.066), (0.108, 0.064)], "brass", at=(c[0], 0, c[2]), axis="y", sides=20))
    out.append(turned("card", [(0.1, 0.064), (0.11, 0.064)], "ink", at=(c[0], 0, c[2]), axis="y", sides=20))
    verts, faces = [], []
    for i in range(16):
        a, k = math.pi * i / 8 + 0.35, len(verts)
        r0, half_ = (0.012, 0.009) if i % 4 == 0 else (0.03, 0.004) if i % 2 == 0 else (0.048, 0.002)
        verts += [(c[0] + math.cos(a) * q - math.sin(a) * s, 0.1115, c[2] + math.sin(a) * q + math.cos(a) * s) for q, s in ((r0, -half_), (0.06, 0), (r0, half_))]
        faces.append((k, k + 1, k + 2))
    out.append(facing(name(mesh_object("points", verts, faces, "black"), "points"), (0, 1, 0)))
    # The stick with its spade grip, bound with cord, and the gun's trigger in it; the bar his feet are on.
    out.append(name(rod("stick", [(0, -0.31, 0.34), (0, -0.16, 0.31), (0, -0.05, 0.27)], 0.016, "black", sides=8, resolution=4), "stick"))
    out.append(turned("boot", [(-0.318, 0.075), (-0.3, 0.07), (-0.25, 0.035), (-0.21, 0.02)], "leather", at=(0, 0, 0.335), axis="y", sides=12))
    grip = [(math.sin(a) * 0.058, 0.02 - math.cos(a) * 0.07, 0.25 + math.cos(a) * 0.022) for a in [math.pi * (0.04 + i / 10 * 1.92) for i in range(11)]]
    out.append(name(rod("grip", grip, 0.0135, "cord", sides=8, resolution=3), "grip"))
    out.append(tube("grip bar", (-0.056, 0.022, 0.248), (0.056, 0.022, 0.248), 0.009, "steel", 6))
    out.append(box("trigger", (-0.013, 0.018, 0.252), (0.013, 0.05, 0.268), "brass", 0.004))
    out.append(tube("rudder bar", (-0.27, -0.24, -0.09), (0.27, -0.24, -0.09), 0.02, "frame", 8))
    out += side([box("toe strap", (0.13, -0.24, -0.1), (0.24, -0.2, -0.065), "leather", 0.008), wire((0.265, -0.24, -0.09), (0.31, -0.2, 0.94))])
    # Boards under him, each with its own grain; the floor rises with the belly.
    ground = lambda z: whole.back(z)[2] - whole.back(z)[1] * 0.93
    for i in range(5):
        x0, x1 = -0.3 + i * 0.12, -0.3 + i * 0.12 + 0.113
        plank = grained("plank", "floor", lambda u, v, a=x0, b=x1: (a + (b - a) * v, ground(-0.12 + 1.1 * u), -0.12 + 1.1 * u), 8, 5, 2.1 * i, 0.7)
        out.append(facing(name(plank, "plank"), (0, 1, 0)))
    # On his left the throttle and the mixture on their quadrant; on his right the hand pump and the flare pistol.
    q = (-0.335, 0.16, 0.12)
    out.append(turned("quadrant", [(q[0] - 0.006, 0.07), (q[0] + 0.012, 0.07)], "brass", at=(0, q[1], q[2]), axis="x", sides=18))
    for lean, long, x, m in ((-34, 0.15, 0.012, "board"), (12, 0.12, 0.028, "enamel")):
        a = math.radians(lean)
        tip = (q[0] + x + 0.012, q[1] + math.cos(a) * long, q[2] + math.sin(a) * long)
        out.append(tube("throttle", (q[0] + x, q[1], q[2]), tip, 0.0065, "steel", 6))
        out.append(turned("knob", [(-0.022, 0.006), (-0.016, 0.017), (0.0, 0.021), (0.016, 0.017), (0.022, 0.006)], m, at=tip, axis="y", sides=10))
    out.append(turned("quadrant pin", [(q[0] + 0.01, 0.014), (q[0] + 0.042, 0.011)], "steel", at=(0, q[1], q[2]), axis="x", sides=8))
    out += [tube("pump", (0.325, -0.06, 0.14), (0.33, 0.13, 0.11), 0.021, "brass", 12), tube("pump rod", (0.33, 0.13, 0.11), (0.331, 0.2, 0.1), 0.007, "steel", 6), tube("pump handle", (0.29, 0.2, 0.1), (0.345, 0.2, 0.1), 0.013, "board", 8)]
    out += [box("holster", (0.275, -0.02, 0.5), (0.315, 0.13, 0.62), "leather", 0.012), tube("butt", (0.297, 0.1, 0.53), (0.297, 0.19, 0.6), 0.02, "board", 8)]
    # A map in its case, folded to today's country: fields, a road and the line drawn on it in red.
    def on_map(u, v, lift=0.0):
        return (0.1 + 0.19 * u, 0.0 + 0.05 * v + lift, 0.48 - 0.24 * v)

    n = [on_map(u, v, h) for h in (-0.012, 0.004) for u, v in ((-0.06, -0.05), (1.06, -0.05), (1.06, 1.05), (-0.06, 1.05))]
    out.append(name(mesh_object("map board", n, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "leather"), "map board"))
    chart = grained("map", "paper", lambda u, v: on_map(u, v, 0.006), 6, 6, 0.4, 0.86)
    out.append(facing(name(chart, "map"), (0, 1, 0)))
    verts, faces = {"field": [], "redink": [], "black": []}, {"field": [], "redink": [], "black": []}
    rng = random.Random(11)

    def ink(m, points, half_, lift=0.008):
        for (a, b), (c_, d) in zip(points, points[1:]):
            n = math.hypot(c_ - a, d - b) or 1
            s, t, k = -(d - b) / n * half_, (c_ - a) / n * half_, len(verts[m])
            verts[m].extend(on_map(p + s * e, r + t * e, lift) for p, r, e in ((a, b, -1), (c_, d, -1), (c_, d, 1), (a, b, 1)))
            faces[m].append((k, k + 1, k + 2, k + 3))

    for _ in range(9):
        a, b = rng.uniform(0.08, 0.8), rng.uniform(0.08, 0.9)
        ink("field", [(a, b), (a + rng.uniform(0.06, 0.16), b + rng.uniform(-0.03, 0.03))], rng.uniform(0.03, 0.07), 0.0072)
    ink("black", [(0.05, 0.2), (0.35, 0.35), (0.6, 0.62), (0.95, 0.7)], 0.006)
    ink("black", [(0.3, 0.95), (0.35, 0.35), (0.5, 0.05)], 0.005)
    ink("redink", [(0.62, 0.02), (0.7, 0.25), (0.62, 0.5), (0.74, 0.72), (0.7, 0.97)], 0.011)
    for m in verts:
        out.append(facing(name(mesh_object("ink", verts[m], faces[m], m), "ink"), (0, 1, 0)))
    # His seat: a bucket of ply with a leather cushion, and the belt over it.
    out.append(box("seat", (-0.21, -0.09, 0.42), (0.21, -0.03, 0.86), "leather", 0.025))
    back_ = [[(math.cos(a) * 0.235, y_, 0.66 + math.sin(a) * 0.24) for a in [math.pi * i / 10 for i in range(11)]] for y_ in (-0.1, 0.36)]
    verts = back_[0] + back_[1]
    out.append(name(mesh_object("seat back", verts, [(i, i + 1, i + 12, i + 11) for i in range(10)], "ply"), "seat back"))
    # The side frames, braced with wire, and a rib of the floor.
    for z0, z1 in ((-0.05, 0.35), (0.35, 0.98)):
        w0, w1 = whole.back(z0)[0] - 0.035, whole.back(z1)[0] - 0.035
        out += side([wire((w0, -0.22, z0), (w1, 0.12, z1)), wire((w0, 0.12, z0), (w1, -0.2, z1))])
    return out


def deck():
    """What lies between him and the engine, and the edge he leans on."""
    out = []
    # The edge of the opening, padded and laced: round before him, and along both sides.
    z = -0.085
    arc = [(math.cos(a) * (whole.back(z)[0] - 0.004), 0) for a in [math.pi * i / 14 for i in range(15)]]
    pts = [(x, top(x, z) - 0.004, z) for x, _ in arc]
    out.append(name(rod("coaming front", pts, 0.03, "leather", sides=10, resolution=3), "coaming front"))
    verts, faces = [], []
    for i in range(1, 22):
        a = math.pi * (0.2 + 0.6 * i / 22)
        x = math.cos(a) * (whole.back(z)[0] - 0.004)
        y, k = top(x, z), len(verts)
        n = (math.cos(a), math.sin(a))
        t = (-n[1], n[0])
        for q, h in ((-0.034, -0.012), (0.028, 0.012)):
            verts += [(x + n[0] * 0.031 + t[0] * (h + e), y + n[1] * 0.031 + t[1] * (h + e) - 0.004, z + q) for e in (-0.0026, 0.0026)]
        faces.append((k, k + 1, k + 3, k + 2))
    out.append(facing(name(mesh_object("lace", verts, faces, "lace"), "lace"), (0, 1, 0)))
    # The metal of the cowling reaches back over the gun; behind it the cloth is laced down either side.
    for z0, z1, m, lift in ((-1.4, -0.72, "cowl", 0.007),):
        rings = []
        for z in (z0, -1.15, -0.9, z1):
            w = whole.back(z)[0] + 0.002
            rings.append([(x * w, top(x * w * 0.999, z) + lift, z) for x in [math.cos(math.pi * i / 16) for i in range(17)]])
        verts = [p for r in rings for p in r]
        faces = [(j * 17 + i, j * 17 + i + 1, j * 17 + i + 18, j * 17 + i + 17) for j in range(3) for i in range(16)]
        out.append(facing(name(mesh_object("deck plate", verts, faces, m), "deck plate"), (0, 1, 0)))
        places = [(x * whole.back(z)[0] * 0.98, top(x * whole.back(z)[0] * 0.98, z) + lift, z) for z in (z0 + 0.03, z1 - 0.02) for x in [math.cos(math.pi * i / 18) for i in range(1, 18)]]
        out.append(rivets("rivet", places, (0, 1, 0), "steel", 0.0085, 0.005, 5))
    verts, faces = [], []
    for s in (-1, 1):
        for i in range(9):
            z = -0.68 + i * 0.062
            x, k = s * whole.back(z)[0] * 0.55, len(verts)
            e = s * 0.022
            for a, b in (((x - e, z), (x + e, z + 0.03)), ((x + e, z), (x - e, z + 0.03))):
                k = len(verts)
                verts += [(px, top(px, pz) + 0.005, pz) for px, pz in ((a[0], a[1] - 0.002), (a[0], a[1] + 0.002), (b[0], b[1] + 0.002), (b[0], b[1] - 0.002))]
                faces.append((k, k + 1, k + 2, k + 3))
    out.append(facing(name(mesh_object("lace", verts, faces, "lace"), "lace"), (0, 1, 0)))
    # The gun's breech stands up out of the plate, with its cover, crank and the chute for its belt.
    out.append(box("breech", (-0.05, 0.52, -1.42), (0.05, 0.72, -0.98), "black", 0.012))
    out.append(box("cover", (-0.042, 0.72, -1.4), (0.042, 0.733, -1.02), "steel", 0.006))
    out.append(turned("crank", [(0.05, 0.028), (0.064, 0.026)], "steel", at=(0, 0.66, -1.08), axis="x", sides=10))
    out.append(tube("crank arm", (0.066, 0.66, -1.08), (0.07, 0.735, -1.02), 0.009, "steel", 6))
    out.append(box("chute", (0.05, 0.6, -1.32), (0.17, 0.68, -1.2), "cowl", 0.012))
    # Fillers for oil and water, with their brass caps.
    for x, y, z in ((-0.2, 0.47, -1.85), (0.0, 0.5, -3.0)):
        out.append(turned("filler", [(y - 0.03, 0.055), (y + 0.02, 0.05), (y + 0.025, 0.062), (y + 0.05, 0.06), (y + 0.058, 0.02)], "brass", at=(x, 0, z), axis="y", sides=12))
    # His sights: ring and bead (src/flight/hud.ts aims by them).
    out.append(ringed("ring sight", [(-0.0045, 0.069), (-0.0045, 0.077), (0.0045, 0.077), (0.0045, 0.069)], "black", at=(0, 0.96, -1.05), axis="z", sides=24))
    out.append(ringed("ring sight", [(-0.004, 0.026), (-0.004, 0.032), (0.004, 0.032), (0.004, 0.026)], "black", at=(0, 0.96, -1.05), axis="z", sides=14))
    for i in range(4):
        a = math.pi / 4 + math.pi / 2 * i
        c, s = math.cos(a), math.sin(a)
        out.append(tube("spoke", (c * 0.029, 0.96 + s * 0.029, -1.05), (c * 0.072, 0.96 + s * 0.072, -1.05), 0.0028, "black", 4))
    out.append(tube("ring post", (0, 0.72, -1.05), (0, 0.89, -1.05), 0.008, "black", 6))
    out.append(tube("bead post", (0, 0.5, -1.9), (0, 0.95, -1.9), 0.008, "black", 5, 0.005))
    out.append(turned("bead", [(-0.012, 0.003), (-0.008, 0.01), (0, 0.013), (0.008, 0.01), (0.012, 0.003)], "brass", at=(0, 0.957, -1.9), sides=8))
    return out


# His screen: a pane before him and one swept back each side. (x, y, z) of its foot and its head.
PANES = (((-0.24, -0.2), (-0.13, -0.33)), ((-0.13, -0.33), (0.13, -0.33)), ((0.13, -0.33), (0.24, -0.2)))


def screen():
    frame, glass = [], []
    for (x0, z0), (x1, z1) in PANES:
        foot = [(x, top(x, z) + 0.004, z) for x, z in ((x0, z0), (x1, z1))]
        head = [(x * 0.9, 0.875 if abs(x) < 0.2 else 0.82, z + 0.07) for x, z in ((x1, z1), (x0, z0))]
        c = foot + head
        for a, b in zip(c, c[1:] + c[:1]):
            frame.append(tube("screen frame", a, b, 0.0055, "steel", 5))
        # The light catches it along the top.
        verts, faces, n = [], [], 6
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = i / n, j / n
                p = [c[0][k] * (1 - u) + c[1][k] * u for k in range(3)]
                q = [c[3][k] * (1 - u) + c[2][k] * u for k in range(3)]
                verts.append(tuple(p[k] * (1 - v) + q[k] * v for k in range(3)))
        faces = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(n) for j in range(n)]
        glass.append(name(mesh_object("pane", verts, faces, "pane"), "pane"))
    return frame, glass


def near_wings(cloth="cloth", pale="pale", seed=3):
    """With the ribs as close as they are, and stitched where somebody can see it."""
    rng = random.Random(seed)
    up_, low = Wing(**{**whole.UPPER, "rib": RIB, "closed": True}), Wing(**{**whole.LOWER, "rib": RIB, "closed": True})
    out = up_.make(cloth, pale) + low.make(cloth, pale)
    out += stitches(up_, False, "palethread", pale, 3.4, rng) + stitches(low, True, "thread", cloth, 3.4, rng)
    for s in (-1, 1):
        out += up_.disc(s * 4.5, 0.62, whole.MARKS, True) + low.disc(s * 4.5, 0.62, whole.MARKS, False)
    # Boards to tread on beside the body.
    each = []
    for i in range(8):
        z = low.z + low.chord * (0.22 + i * 0.09)
        a, b = low.on(0.52, z, True, 0.014), low.on(0.9, z, True, 0.014)
        each.append(box("batten", (0.52, a[1] - 0.004, z - 0.017), (0.9, b[1] + 0.012, z + 0.017), "ply"))
    v = [low.on(x, low.z + low.chord * f, True, 0.008) for f in (0.18, 0.4, 0.65, 0.9) for x in (0.5, 0.92)]
    each.append(facing(name(mesh_object("tread", v, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(3)], "floor"), "tread"), (0, 1, 0)))
    # The struts are bound with cord, so that they won't splinter.
    for x in (2.45, 4.75):
        u, d = whole.TOP + x * whole.RISE, whole.LOW + x * whole.RISE + 0.1
        for a, b in ((0.21, 0.22), (1.19, 1.2)):
            for k in (0.33, 0.66):
                p, q = ((x, d + (u - d) * t, (whole.Z2 + a) * (1 - t) + (whole.Z1 + b) * t) for t in (k, k + 0.035))
                each.append(bar("binding", p, q, 0.059, 0.028, "cord"))
    # What tightens each wire, where he can see it.
    x, u, d = 2.45, whole.TOP + 2.45 * whole.RISE, whole.LOW + 2.45 * whole.RISE + 0.1
    for dz in (0.21, 1.19):
        for a, b in (((0.45, whole.LOW + 0.1135, whole.Z2 + dz), (x, u, whole.Z1 + dz)), ((x, d, whole.Z2 + dz), (0.45, whole.TOP + 0.0135, whole.Z1 + dz))):
            p, q = (tuple(m + (n - m) * k for m, n in zip(a, b)) for k in (0.07, 0.12))
            each.append(tube("turnbuckle", p, q, 0.016, "brass", 6))
    return out + side(each)


def without(parts, *names):
    """Takes pieces out of a list and out of the scene."""
    import bpy

    kept = []
    for p in parts:
        if any(p.name.split(".")[0] == n for n in names):
            bpy.data.objects.remove(p, do_unlink=True)
        else:
            kept.append(p)
    return kept


OFFICE = ("dash", "dial rim", "dial", "stick", "grip", "screen", "ring sight", "ring post", "bead", "pilot's seat", "pilot's back", "floor")


def far(cowling=whole.cowling, marks=whole.MARKS):
    """From another machine a good way off: her outline and her colours."""
    out = without(cowling() + whole.body(), *OFFICE, "louvre right", "louvre left", "stub right", "stub left", "cowl strap", "frame right", "frame left", "longeron right", "longeron left", "drum right", "drum left", "gunner's seat", "frame line right", "frame line left", "gunner's wall", "shutter")
    for o in ({**whole.UPPER, "rib": 0.9}, {**whole.LOWER, "rib": 0.9}):
        w = Wing(**o, fine=False)
        out += w.make("cloth", "pale")
        for s in (-1, 1):
            out += w.disc(s * 4.5, 0.62, marks, o["y"] > 0, 12)
    each = without(whole.rigging() + whole.undercarriage(), "wire", "shoe", "turnbuckle")
    return out + side(each) + without(whole.tail(), "wire right", "wire left")


def men():
    """Both of them in their seats, as they are from another machine a good way off."""
    from mathutils import Matrix

    aft = airman(arms="gun", far=True)
    for o in aft:
        o.data.transform(Matrix.Translation((0, -1.62, 1.32)) @ Matrix.Rotation(math.pi, 4, "Z"))
    return airman((0, 0.96, 0.5), far=True) + aft


def build():
    whole.liveries()
    extra()
    frame, glass = screen()
    body = without(whole.cowling() + whole.body(), *OFFICE) + cockpit() + deck() + frame + near_wings()
    body += side(whole.rigging() + whole.undercarriage()) + whole.tail()
    return {
        "body": body,
        "far": far(),
        "glass": glass,
        "rudder": whole.rudder(),
        "elevator": whole.elevator(True),
        "propeller": whole.propeller(1.45),
        "pilot": airman(),
        "observer": airman(arms="gun"),
        "men": men(),
    }


def finish(ob):
    lay(ob, mud_height=0, reach=0.3 if ob.name == "body" else 0.45, deep=0.55, wear=0.2)
    untextured(ob)
    if ob.name == "glass":
        see_through(ob)


def see_through(ob):
    """Only as much of the glass shows as catches the light: a slant of it, and its edges."""
    a = ob.data.color_attributes["Shade"]
    for v in ob.data.vertices:
        streak = max(0, math.sin((v.co.x * 9 + v.co.z * 14))) ** 6
        a.data[v.index].color = (0.8, 0.86, 0.85, 0.05 + 0.13 * streak)
