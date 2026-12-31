"""The enemy's scouts in the Dawn Patrol, seen from a few metres as well as
from far: the Albatros D.V and the Fokker Dr.I, each in the paint of whoever
flies it. As long and as wide as src/flight/aircraft.ts makes them, whose
wings and hubs they share. Groups: `body`, and `far` from 60 m away."""
import math

from aeroplane import Wing, airman, airman_paints, bar, facing, flat, strut, tube, untextured, wheel, wire
from kit import cut, loft, mesh_object, rod, turned
from vehicle import box, finish as lay, name, paints, ringed, rivets, side

LOOKS = {
    # Varnished ply and painted cloth: a squadron's own.
    "albatros": dict(body="#b98d4d", nose="#7d2b22", top="#5f5a52", under="#8d9aa0", tail="#b98d4d", band="#e4ded0"),
    # The ones who lead: black with bone, red, and the two blue brothers.
    "black": dict(body="#1f1d1f", nose="#bdb6a6", top="#232225", under="#3a393d", tail="#e4ded0", band="#e4ded0"),
    "triplane": dict(body="#a3201a", nose="#a3201a", top="#a3201a", under="#c0463c", tail="#e6e1d3", band="#a3201a"),
    "brother": dict(body="#23588f", nose="#d9a92c", top="#23588f", under="#6f9cc0", tail="#d9a92c", band="#d9a92c"),
}


def coats(look):
    airman_paints()
    paints(
        **{k: (v, "metal" if k == "nose" else "solid") for k, v in look.items()},
        white=("#e4e0d2", "solid"),
        ink=("#171614", "solid"),
        dark=("#181614", "solid"),
        black=("#222324", "metal"),
        steel=("#5d6062", "metal"),
        iron=("#4b3b30", "metal"),
        brass=("#a98444", "metal"),
        wire=("#6f716f", "metal"),
        spruce=("#7a6242", "walnut"),
        rubber=("#2b2927", "solid"),
        cover=("#a99a76", "solid"),
        thread=("#26221c", "solid"),
        prop=("#66452a", "walnut"),
    )


def hoop(z, y, w, h, k=1.0, sides=20):
    return [(math.copysign(abs(math.cos(t)) ** k, math.cos(t)) * w, y + math.copysign(abs(math.sin(t)) ** k, math.sin(t)) * h, z) for t in [2 * math.pi * i / sides for i in range(sides)]]


def between(rows, z):
    for a, b in zip(rows, rows[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(p + (q - p) * t for p, q in zip(a[1:], b[1:]))
    return rows[-1][1:]


def side_cross(rows, z, r, m=("white", "ink"), k=1.0):
    """The straight-sided cross on both sides of the body, bent round it."""
    each = []
    for i, (paint, a, b) in enumerate(((m[0], 1.0, 0.32), (m[1], 0.92, 0.2))):
        for w, h in ((a, b), (b, a)):
            verts, n = [], 4
            for u in range(n + 1):
                for v in range(n + 1):
                    at, dy = z + (u / n * 2 - 1) * r * w, (v / n * 2 - 1) * r * h
                    y, wide, high = between(rows, at)[:3]
                    e = max(-0.98, min(0.98, dy / high))
                    s = abs(e) ** (1 / k)
                    verts.append(((math.sqrt(max(0, 1 - s * s)) ** k) * wide + 0.006 + 0.005 * i, y + dy, at))
            each.append(facing(name(mesh_object("side cross", verts, [(p * (n + 1) + q, p * (n + 1) + q + 1, (p + 1) * (n + 1) + q + 1, (p + 1) * (n + 1) + q) for p in range(n) for q in range(n)], paint), "side cross"), (1, 0, 0)))
    return side(each)


def guns(y, z0, z1, x=0.12, far=False):
    """Two Spandaus before his face: slotted jackets, square breeches and the belts' chutes."""
    each = [tube("jacket", (x, y, z0), (x, y, z1 - 0.42), 0.042, "black", 5 if far else 8), box("breech", (x - 0.035, y - 0.07, z1 - 0.44), (x + 0.035, y + 0.06, z1), "black", 0 if far else 0.01)]
    if not far:
        each += [tube("muzzle", (x, y, z0 - 0.07), (x, y, z0), 0.026, "steel", 8, 0.034), box("chute", (x + 0.03, y - 0.1, z1 - 0.34), (x + 0.11, y + 0.01, z1 - 0.22), "steel", 0.006), tube("crank", (x + 0.035, y, z1 - 0.1), (x + 0.075, y + 0.03, z1 - 0.04), 0.012, "steel", 5)]
        # The slots of the jacket show dark along the top.
        v = [(x + dx, y + 0.0435, z0 + 0.06 + i * 0.09 + dz) for i in range(7) for dx, dz in ((-0.011, 0), (0.011, 0), (0.011, 0.05), (-0.011, 0.05))]
        each.append(facing(name(mesh_object("slot", v, [tuple(range(i * 4, i * 4 + 4)) for i in range(7)], "dark"), "slot"), (0, 1, 0)))
    return side(each)


def pit(skin, y, z, w, d, far=False):
    """The hole he sits in, cut out of the body, with a leather roll round it."""
    ring = [(math.cos(a) * w, math.sin(a) * d + z) for a in [2 * math.pi * i / 14 for i in range(14)]]
    cut(skin, name(loft("cutter", [[(x, h, q) for x, q in ring] for h in (y - 0.45, y + 0.6)], "dark"), "cutter"))
    return []


def roll(top, z, w, d):
    pts = [(math.cos(a) * w, 0, math.sin(a) * d + z) for a in [2 * math.pi * i / 14 + 0.2 for i in range(14)]]
    pts = [(x, top(x, q) + 0.006, q) for x, _, q in pts]
    return name(rod("coaming", pts + pts[:1], 0.026, "coat", sides=6, resolution=2), "coaming")


def cabin(top, y, z):
    """What shows past his shoulders: a board with two dials."""
    out = [box("dash", (-0.22, y - 0.22, z - 0.34), (0.22, y - 0.02, z - 0.31), "spruce")]
    for x in (-0.11, 0.1):
        out += [turned("dial rim", [(z - 0.31, 0.06), (z - 0.295, 0.056)], "brass", at=(x, y - 0.11, 0), sides=10), turned("dial", [(z - 0.3, 0.045), (z - 0.292, 0.045)], "ink", at=(x, y - 0.11, 0), sides=10)]
    return out


def gear(far, three):
    """Wheels, their legs, and on the triplane the little wing round the axle."""
    legs = [bar("leg", (0.33, -0.4, -1.6), (0.7, -1.25, -1.72), 0.05, 0.026, "steel"), bar("leg", (0.33, -0.42, -0.75), (0.7, -1.25, -1.66), 0.05, 0.026, "steel")]
    if not far:
        legs += [wire((0.34, -0.42, -1.6), (-0.68, -1.22, -1.7))]
    tyres = wheel(0.79, -1.25, -1.7, 1, 0.33, 9 if far else 18)
    out = side(legs + tyres)
    if three:
        out += Wing(-0.68, 0.68, -1.27, -1.98, 0.56, tip=0.1, rib=0.34, fine=not far, thick=1.5).make("top", "under")
    else:
        out.append(tube("axle", (-0.74, -1.25, -1.7), (0.74, -1.25, -1.7), 0.034, "steel", 6))
    return out


SHARK = [(-3.02, 0, 0.3, 0.32), (-2.6, 0, 0.42, 0.455), (-2.1, 0, 0.445, 0.51), (-1.6, 0, 0.45, 0.54), (-1.0, 0, 0.445, 0.555), (-0.4, 0, 0.43, 0.555), (0.2, 0.01, 0.4, 0.52), (0.8, 0.04, 0.35, 0.46), (1.5, 0.06, 0.285, 0.39), (2.2, 0.08, 0.22, 0.32), (2.8, 0.1, 0.16, 0.26), (3.4, 0.12, 0.1, 0.2), (3.88, 0.14, 0.03, 0.12)]


def albatros(far=False):
    out, sides = [], 12 if far else 20
    rows = SHARK if not far else [SHARK[i] for i in (0, 1, 3, 5, 7, 9, 12)]
    skin = name(loft("skin", [hoop(z, y, w, h, 1, sides) for z, y, w, h in rows], "body"), "skin")
    top = lambda x, z, lift=0.0: between(SHARK, z)[0] + between(SHARK, z)[2] * math.sqrt(max(0.0, 1 - (x / between(SHARK, z)[1]) ** 2)) + lift
    out += pit(skin, 0.5, 0.05, 0.25, 0.36)
    out.append(skin)
    out.append(turned("spinner", [(-3.24, 0.02), (-3.21, 0.1), (-3.14, 0.19), (-3.07, 0.265), (-3.03, 0.302)], "nose", sides=sides))
    if far:
        out.append(name(loft("nose", [hoop(z, y, w + 0.006, h + 0.006, 1, sides) for z, y, w, h in SHARK[:2]], "nose"), "nose"))
    else:
        out.append(name(loft("nose", [hoop(z, y, w + 0.006, h + 0.006, 1, sides) for z, y, w, h in ((-3.02, 0, 0.3, 0.32), (-2.82, 0, 0.365, 0.395), (-2.6, 0, 0.42, 0.455), (-2.5, 0, 0.425, 0.465))], "nose"), "nose"))
    # Everything behind him: a band of his own colour, painted round.
    out.append(name(loft("band", [hoop(z, y, w + 0.005, h + 0.005, 1, sides) for z, y, w, h in [(q, *between(SHARK, q)) for q in (2.32, 2.62)]], "band"), "band"))
    # Six cylinders stand out in the wind, their pipe down the right side.
    out.append(box("engine", (-0.1, 0.4, -2.55), (0.1, 0.62, -1.15), "iron", 0 if far else 0.02))
    if not far:
        for i in range(6):
            z = -2.46 + i * 0.235
            out.append(turned("cylinder", [(0.5, 0.082), (0.68, 0.082), (0.7, 0.06), (0.73, 0.05)], "steel", at=(0, 0, z), axis="y", sides=9))
            out.append(tube("port", (0.06, 0.64, z), (0.17, 0.6, z), 0.026, "iron", 6))
            out += [tube("spring", (-0.03, 0.72, z - 0.03), (-0.03, 0.8, z - 0.03), 0.012, "brass", 5), tube("rocker", (-0.06, 0.79, z), (0.05, 0.79, z), 0.011, "steel", 4)]
        out.append(tube("camshaft", (0, 0.765, -2.52), (0, 0.765, -1.2), 0.022, "black", 7))
        out.append(tube("intake", (-0.13, 0.58, -2.4), (-0.13, 0.58, -1.3), 0.03, "brass", 7))
        # The ply lies in sheets, each let to the next along a dark line, pinned all round.
        for z in (-1.75, -0.95, 0.75, 1.4, 2.05, 3.0):
            y, w, h = between(SHARK, z)
            v = [p for q in (-0.007, 0.007) for p in hoop(z + q, y, w + 0.004, h + 0.004, 1, sides)]
            out.append(name(mesh_object("seam", v, [(i, (i + 1) % sides, (i + 1) % sides + sides, i + sides) for i in range(sides)], "thread"), "seam"))
        # Air for the engine goes out through slits in her cheeks.
        slits = []
        for i in range(6):
            z = -2.38 + i * 0.1
            q, t = z, z + 0.035
            rows_ = [[(math.cos(a) * (between(SHARK, k)[1] + 0.005), math.sin(a) * (between(SHARK, k)[2] + 0.005), k) for a in [math.radians(-16 + 11 * j) for j in range(4)]] for k in (q, t)]
            slits.append(facing(name(mesh_object("slit", rows_[0] + rows_[1], [(j, j + 1, j + 5, j + 4) for j in range(3)], "dark"), "slit"), (1, 0, 0)))
        out += side(slits)
    out.append(tube("exhaust", (0.18, 0.6, -2.5), (0.22, 0.56, -1.05), 0.05, "iron", 6 if far else 9))
    out += guns(0.6, -1.15, -0.32, 0.13, far)
    # Wings, raked at their ends, with the radiator let into the upper one.
    fine = dict(fine=not far, wired=True, closed=not far)
    upper = Wing(-4.5, 4.5, 1.0, -1.9, 1.5, rise=0.01, tip=1.15, rib=0.75 if far else 0.45, aileron=(2.5, 4.05), **fine)
    lower = Wing(-4.35, 4.35, -0.62, -1.55, 0.95, rise=0.03, tip=0.75, rib=0.87 if far else 0.45, **fine)
    out += upper.make("top", "under") + lower.make("top", "under")
    for s in (-1, 1):
        out += upper.cross(s * 3.35, 0.47, "white", "ink", True, True) + lower.cross(s * 3.35, 0.36, "white", "ink", False, True)
    if not far:
        out.append(box("radiator", (0.18, 0.995, -1.58), (0.78, 1.142, -1.2), "steel", 0.012))
        out.append(tube("radiator pipe", (0.25, 0.7, -1.5), (0.3, 1.0, -1.4), 0.02, "brass", 6))
    each = []
    foot = (3.3, -0.47, -1.17)
    for z in (-1.62, -0.8):
        each += [bar("strut", foot, (3.3, 1.06, z), 0.055, 0.03, "spruce", 4 if far else 6)] if far else strut(foot, (3.3, 1.06, z), 0.055, 0.028)
    for z, head in ((-1.72, -1.66), (-0.8, -0.86)):
        each.append(bar("strut", (0.36, 0.36, z), (0.52, 1.03, head), 0.045, 0.022, "steel", 4 if far else 6))
    if not far:
        each += [wire((0.42, -0.5, -1.2), (3.3, 1.02, -1.6)), wire((0.42, -0.5, -1.15), (3.3, 1.02, -0.82)), wire((0.52, 1.0, -1.6), foot), wire((3.28, -0.4, -1.3), (3.3, 0.98, -0.85)), wire((3.0, -0.5, -0.75), (2.9, 1.0, -0.7))]
    out += side(each)
    # A tail like a fish's: the fins are part of the body, above and below.
    out += Wing(-1.6, 1.6, 0.16, 2.72, 1.35, tip=1.25, rib=0.6 if far else 0.4, fine=not far, wired=True, closed=not far).make("top", "under")
    bend = 1 if far else 3
    fin = smooth([(2.35, 0.3), (2.7, 0.55), (3.05, 0.78), (3.36, 0.88), (3.5, 0.89)], bend) + [(3.5, 0.14), (3.0, 0.2)]
    out.append(flat("fin", fin, 0.017, "tail"))
    out.append(flat("keel", [(2.75, -0.1), (3.45, -0.02), (3.62, -0.3), (3.35, -0.36), (3.05, -0.28)], 0.026, "body"))
    rudder = [(3.52, 0.0), *smooth([(3.52, 0.9), (3.72, 0.94), (3.98, 0.86), (4.18, 0.62), (4.25, 0.35), (4.16, 0.12), (3.98, 0.0)], bend)]
    out.append(flat("rudder", rudder, 0.016, "tail"))
    out += tail_cross(3.62, 0.5, 0.25)
    out.append(tube("skid", (0, -0.28, 3.4), (0, -0.52, 3.85), 0.028, "spruce", 5))
    out += side_cross(SHARK, 1.75, 0.27)
    if not far:
        out += side([wire((0.05, 0.86, 3.45), (0.75, 0.24, 3.45))])
        out += [roll(top, 0.05, 0.255, 0.37), name(loft("headrest", [hoop(0.42, 0.55, 0.13, 0.17, 1, 10), hoop(0.65, 0.53, 0.12, 0.14, 1, 10), hoop(1.35, 0.4, 0.03, 0.04, 1, 10)], "body"), "headrest")] + cabin(top, 0.56, 0.05)
        out += [name(mesh_object("screen", [(-0.15, 0.56, -0.36), (0.15, 0.56, -0.36), (0.11, 0.72, -0.27), (-0.11, 0.72, -0.27)], [(0, 1, 2, 3)], "lens"), "screen")]
    return out + gear(far, False) + airman((0, 0.8, 0.0), far=far)


def tail_cross(z, y, r):
    out = []
    for m, a, b, half in (("white", 1, 0.32, 0.02), ("ink", 0.9, 0.19, 0.024)):
        arms = [(b, a), (b, b), (a, b), (a, -b), (b, -b), (b, -a), (-b, -a), (-b, -b), (-a, -b), (-a, b), (-b, b), (-b, a)]
        out.append(flat("tail cross", [(z + r * w, y + r * h) for w, h in arms], half, m))
    return out


def smooth(pts, each=3):
    """A line drawn through its points with no corners in it."""
    out = [pts[0]]
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(1, each + 1):
            t = k / each
            out.append(tuple(0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - u) * t * t + (3 * q - p - 3 * r + u) * t**3) for p, q, r, u in zip(a, b, c, d)))
    return out


SLAB = [(-2.12, 0, 0.45, 0.45), (-1.8, 0, 0.42, 0.45), (-1.0, 0, 0.4, 0.46), (-0.3, 0, 0.375, 0.455), (0.5, 0.025, 0.315, 0.4), (1.2, 0.06, 0.25, 0.33), (2.1, 0.09, 0.15, 0.245), (2.9, 0.12, 0.045, 0.16)]


def triplane(far=False):
    out, sides = [], 12 if far else 20
    rows = SLAB if not far else [SLAB[i] for i in (0, 1, 3, 5, 7)]
    square = lambda z: 1.0 if z < -2 else 0.62
    skin = name(loft("skin", [hoop(z, y, w, h, square(z), sides) for z, y, w, h in rows], "body"), "skin")
    top = lambda x, z, lift=0.0: between(SLAB, z)[0] + between(SLAB, z)[2] * max(0.0, 1 - abs(x / between(SLAB, z)[1]) ** (2 / 0.62)) ** 0.31 + lift
    out += pit(skin, 0.42, -0.3, 0.235, 0.33)
    out.append(skin)
    # The cowl: a drum with a flat face, two round holes to breathe by and the bottom open.
    out.append(ringed("cowl", [(-2.12, 0.455), (-2.66, 0.475), (-2.76, 0.44), (-2.77, 0.3), (-2.74, 0.3), (-2.72, 0.42), (-2.64, 0.45), (-2.12, 0.43)], "nose", axis="z", sides=sides))
    out.append(turned("engine back", [(-2.3, 0.44), (-2.28, 0.44)], "dark", sides=sides))
    n = 9
    for i in range(n):
        a = 2 * math.pi * i / n + 0.17
        c, s = math.cos(a), math.sin(a)
        out.append(tube("cylinder", (c * 0.1, s * 0.1, -2.55), (c * 0.41, s * 0.41, -2.55), 0.055, "steel", 5 if far else 8, 0.07))
        if not far:
            out.append(tube("rod", (c * 0.13 - s * 0.05, s * 0.13 + c * 0.05, -2.64), (c * 0.4 - s * 0.05, s * 0.4 + c * 0.05, -2.62), 0.009, "brass", 4))
    out.append(turned("hub", [(-2.86, 0.05), (-2.84, 0.1), (-2.7, 0.12), (-2.45, 0.14)], "steel", sides=8 if far else 12))
    # The upper half of its face is plate, but for two eyes.
    if not far:
        v, f = [], []
        for i in range(13):
            a = math.pi * i / 12
            v += [(math.cos(a) * r, math.sin(a) * r + 0.0, -2.762) for r in (0.13, 0.33)]
        f = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(12)]
        out.append(facing(name(mesh_object("face", v, f, "nose"), "face"), (0, 0, -1)))
        for s in (-1, 1):
            out.append(turned("eye", [(-2.768, 0.085), (-2.764, 0.085)], "dark", at=(s * 0.17, 0.155, 0), sides=14))
        out.append(rivets("rivet", [(math.cos(a) * 0.38, math.sin(a) * 0.38, -2.772) for a in [2 * math.pi * i / 18 for i in range(18)]], (0, 0, -1), "steel", 0.011, 0.007, 5))
    out += guns(0.56, -1.75, -0.72, 0.13, far)
    # Three thick wings that need no wires, one plank of a strut through all of them.
    fine = dict(fine=not far, wired=True, closed=not far, tip=0.32, thick=1.75)
    stack = [Wing(-h, h, y, z, 1.0, rib=0.6 if far else 0.36, aileron=(2.2, 3.3) if i == 0 else None, **fine) for i, (y, z, h) in enumerate(((1.12, -2.3, 3.6), (0.32, -2.0, 3.2), (-0.48, -1.75, 2.9)))]
    for w in stack:
        out += w.make("top", "under")
    for s in (-1, 1):
        out += stack[0].cross(s * 2.75, 0.37, "white", "ink", True, True) + stack[2].cross(s * 2.25, 0.37, "white", "ink", False, True)
    plank = [(-1.95, 1.2), (-1.72, 1.2), (-1.3, -0.42), (-1.5, -0.42)]
    each = [flat("plank", plank, 0.018, "body")]
    each[0].data.transform(__import__("mathutils").Matrix.Translation((2.5, 0, 0)))
    for z, head in ((-1.82, -1.98), (-1.05, -1.62)):
        each.append(bar("strut", (0.36, 0.38, z), (0.5, 1.16, head), 0.04, 0.02, "steel", 4 if far else 6))
    if not far:
        each += [wire((0.36, 0.4, -1.8), (-0.5, 1.12, -1.97))]
    out += side(each)
    # An arrowhead of a tail, and the comma of a rudder.
    v = [(-1.35, 0.18, 3.02), (-1.3, 0.18, 2.72), (-0.12, 0.18, 1.95), (0.12, 0.18, 1.95), (1.3, 0.18, 2.72), (1.35, 0.18, 3.02)]
    out.append(name(mesh_object("tailplane", [(x, y + d, z) for d in (0.022, -0.022) for x, y, z in v], [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], "top"), "tailplane"))
    out += side([flat("elevator", [(3.05, 0.0), (3.4, 0.0), (3.4, 0.03), (3.05, 0.045)], 0.55, "top")])
    for o in out[-2:]:
        s = 1 if "right" in o.name else -1
        o.data.transform(__import__("mathutils").Matrix.Translation((s * 0.72, 0, 0.165)))
    comma = [(-0.22, 0.12), (-0.18, 0.42), (-0.04, 0.63), (0.16, 0.72), (0.4, 0.66), (0.57, 0.44), (0.6, 0.12), (0.46, -0.14), (0.16, -0.24), (0.0, -0.1)]
    out.append(flat("rudder", [(2.98 + z, 0.22 + y) for z, y in smooth(comma + comma[:1], 1 if far else 3)[:-1]], 0.016, "tail"))
    out += tail_cross(3.2, 0.5, 0.21)
    out.append(tube("skid", (0, 0.0, 2.6), (0, -0.4, 3.05), 0.026, "spruce", 5))
    out += side_cross(SLAB, 1.15, 0.26, k=0.62)
    if not far:
        out += side([tube("handle", (0.25, 0.02, 2.0), (0.2, 0.05, 2.2), 0.012, "steel", 5), box("step", (0.28, -0.36, -0.1), (0.38, -0.33, 0.05), "steel"), tube("skid under the tip", (2.55, -0.48, -1.4), (2.55, -0.66, -1.15), 0.014, "spruce", 5)])
        out += [roll(top, -0.3, 0.24, 0.335)] + cabin(top, 0.44, -0.28)
    return out + gear(far, True) + airman((0, 0.8, -0.28), far=far)


def make(kind):
    coats(LOOKS[kind])
    shape = triplane if kind in ("triplane", "brother") else albatros
    return {"body": shape(), "far": shape(True)}


def finish(ob):
    lay(ob, mud_height=0, reach=0.45, deep=0.6, wear=0.2)
    untextured(ob)
