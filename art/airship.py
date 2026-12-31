"""What stands in and hangs on the Zeppelin: tanks, chests, valves, ventilators, engines, propellers, radiators,
bombs, lamps, the wheel and what steers her, and the lengths that her rails, stairs and girders are put together from.

Every piece stands on y 0, along x, about its own middle. src/airship-models.ts puts them where the map has them,
inside the boxes the rules know."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from kit import cross, loft, mesh_object, plate, rod, to_blender, turned
from pieces import beam, boards, bolts, exported, faced, pipe, put, shades, split
from vehicle import box, finish as lay, name, paints, ringed, rivets

MANY_PIECES = True


def colours():
    paints(
        alu=("#a3a59c", "metal"),
        alu_dark=("#7c7f78", "metal"),
        alu_pale=("#b6b7ad", "metal"),
        iron=("#3b3d3a", "metal"),
        black=("#262624", "metal"),
        steel=("#6e6f69", "metal"),
        brass=("#b8934a", "metal"),
        copper=("#94603c", "metal"),
        tip=("#8d774a", "metal"),
        rust=("#53392a", "metal"),
        red=("#93372a", "metal"),
        oak=("#7a5836", "walnut"),
        ash=("#96713f", "walnut"),
        dark_wood=("#553a24", "walnut"),
        chest=("#6f5135", "walnut"),
        face=("#d6cfb8", "solid"),
        gap=("#191816", "solid"),
        canvas=("#a99870", "webbing"),
        bomb=("#454b44", "metal"),
        band=("#a48b47", "metal"),
        rope=("#9d8b63", "webbing"),
        leather=("#4a382b", "leather"),
        glass=("#141a1e", "solid"),
        bulb=("#ffffff", "solid"),
    )


def upright(n, profile, m, at=(0, 0, 0), sides=16):
    return turned(n, profile, m, at=at, axis="y", sides=sides)


def dial(at, r, out="z", m="brass"):
    """A gauge looking +z (or -x): a rim, a white face and its needle."""
    x, y, z = at
    parts = [turned("dial", [(0, r * 1.18), (0.03, r * 1.18), (0.04, r)], m, at=(x, y, z), axis="z", sides=12), turned("dial face", [(0.036, r), (0.0405, r)], "face", at=(x, y, z), axis="z", sides=12)]
    parts.append(beam("needle", (x - r * 0.15, y - r * 0.2, z + 0.044), (x + r * 0.45, y + r * 0.62, z + 0.044), r * 0.13, 0.004, "gap", (0, 0, 1)))
    if out == "-x":
        for p in parts:
            p.data.transform(Matrix.Translation(to_blender(at)) @ Matrix.Rotation(math.pi / -2, 4, "Z") @ Matrix.Translation(-to_blender(at)))
    return parts


# ---- In the keel -------------------------------------------------------------


def tank():
    """A fuel drum of sheet aluminium, 1.6 m across and 2.2 m high."""
    r, h = 0.74, 2.2
    out = [upright("drum", [(0.1, r - 0.05), (0.13, r - 0.01), (0.16, r), (0.7, r), (0.72, r + 0.022), (0.78, r + 0.022), (0.8, r), (1.38, r), (1.4, r + 0.022), (1.46, r + 0.022), (1.48, r), (1.86, r), (1.93, r - 0.05), (2.0, r - 0.22), (2.04, 0.2), (2.05, 0.02)], "alu", sides=22)]
    out.append(upright("cradle", [(0, r + 0.02), (0.11, r + 0.02), (0.12, r - 0.04)], "dark_wood", sides=22))
    # The seams' rivets, the lap where the sheet meets itself.
    for y in (0.62, 0.86, 1.3, 1.54):
        out.append(rivets("drum rivets", [(math.cos(2 * math.pi * k / 28) * r, y, math.sin(2 * math.pi * k / 28) * r) for k in range(28)], (0, 1, 0), "alu_dark", r=0.018, high=0.018))
    for a in (0.6, 0.6 + math.pi):
        c, s = math.cos(a), math.sin(a)
        out.append(put(box("lap", (r - 0.012, 0.16, -0.05), (r + 0.012, 1.86, 0.05), "alu_dark"), yaw=a))
        # Two straps hold it to the wall and the floor.
    for y in (0.36, 1.68):
        out.append(ringed("strap", [(y, r + 0.002), (y, r + 0.014), (y + 0.06, r + 0.014), (y + 0.06, r + 0.002)], "iron", axis="y", sides=22))
        for a in (0, math.pi):
            out.append(put(box("strap lug", (r, y - 0.015, -0.05), (r + 0.06, y + 0.075, 0.05), "iron", 0.008), yaw=a))
    # Filler, gauge glass and the pipe up to the line along the keel.
    out.append(upright("filler", [(2.0, 0.12), (2.09, 0.12), (2.1, 0.15), (2.15, 0.15), (2.16, 0.04), (2.19, 0.03)], "brass", at=(0.3, 0, 0.1), sides=10))
    out.append(name(rod("feed", [(-0.3, 2.0, 0), (-0.3, 2.14, 0), (-0.42, 2.17, 0), (-0.42, 2.42, 0)], 0.028, "copper", sides=6, resolution=3), "feed"))
    for yaw in (0.35, 0.35 + math.pi):
        g = [box("gauge back", (-0.05, 0.42, r - 0.01), (0.05, 1.3, r + 0.02), "alu_dark"), pipe("gauge glass", (0, 0.47, r + 0.045), (0, 1.25, r + 0.045), 0.018, "face")]
        for y in (0.42, 1.24):
            g.append(box("gauge cock", (-0.03, y, r), (0.03, y + 0.07, r + 0.07), "brass"))
        out += [put(p, yaw=yaw) for p in g]
    # The cock at its foot.
    for yaw in (0.8, 0.8 + math.pi):
        out += [put(p, yaw=yaw) for p in (turned("tap", [(r - 0.02, 0.05), (r + 0.03, 0.05), (r + 0.035, 0.03), (r + 0.09, 0.03)], "brass", at=(0, 0.26, 0), axis="z", sides=8), box("tap lever", (-0.07, 0.25, r + 0.05), (0.07, 0.275, r + 0.07), "red"))]
    return out


def chest():
    """An iron-bound chest, 1.5 m long, 1 m deep and 1.05 m high, on runners."""
    rng = random.Random(5)
    x, h, z = 0.75, 1.05, 0.5
    lid = 0.76
    out = [box("chest body", (-x + 0.03, 0.05, -z + 0.03), (x - 0.03, h - 0.03, z - 0.03), "gap")]
    for s in (-1, 1):
        out.append(boards("chest side", (-x + 0.02, 0.07, s * (z - 0.012)), (0, 1, 0), (1, 0, 0), (0, 0, s), 4, (lid - 0.09) / 4, 2 * x - 0.04, "chest", rng, gap=0.012, deep=0.02))
        out.append(boards("lid side", (-x + 0.02, lid + 0.01, s * (z - 0.012)), (0, 1, 0), (1, 0, 0), (0, 0, s), 1, h - lid - 0.03, 2 * x - 0.04, "chest", rng, gap=0.012, deep=0.02))
        out.append(boards("chest end", (s * (x - 0.012), 0.07, -z + 0.02), (0, 1, 0), (0, 0, 1), (s, 0, 0), 4, (lid - 0.09) / 4, 2 * z - 0.04, "chest", rng, gap=0.012, deep=0.02))
        out.append(boards("lid end", (s * (x - 0.012), lid + 0.01, -z + 0.02), (0, 1, 0), (0, 0, 1), (s, 0, 0), 1, h - lid - 0.03, 2 * z - 0.04, "chest", rng, gap=0.012, deep=0.02))
        out.append(box("runner", (-x + 0.05, 0, s * (z - 0.14) - 0.05), (x - 0.05, 0.07, s * (z - 0.14) + 0.05), "dark_wood", 0.01))
        # Rope handles.
        out.append(name(rod("handle", [(s * (x - 0.0), 0.58, -0.17), (s * (x + 0.05), 0.55, -0.15), (s * (x + 0.06), 0.45, 0), (s * (x + 0.05), 0.55, 0.15), (s * (x - 0.0), 0.58, 0.17)], 0.018, "rope", sides=5, resolution=3), "handle"))
        for q in (-0.18, 0.18):
            out.append(box("cleat", (min(s * (x - 0.01), s * (x + 0.03)), 0.54, q - 0.035), (max(s * (x - 0.01), s * (x + 0.03)), 0.64, q + 0.035), "iron"))
    out.append(boards("lid", (-x + 0.02, h - 0.012, -z + 0.02), (0, 0, 1), (1, 0, 0), (0, 1, 0), 4, (2 * z - 0.04) / 4, 2 * x - 0.04, "chest", rng, gap=0.012, deep=0.02))
    # Bands right round it, corner irons, hinges and hasp.
    for q in (-0.46, 0.46):
        for s in (-1, 1):
            out.append(box("band", (q - 0.045, 0.05, min(s * (z - 0.02), s * (z + 0.012))), (q + 0.045, h, max(s * (z - 0.02), s * (z + 0.012))), "iron"))
            out.append(bolts([(q, y, s * (z + 0.012)) for y in (0.14, 0.4, 0.66, 0.86, 0.98)], (0, 0, s), 0.02))
        out.append(box("band", (q - 0.045, h - 0.02, -z - 0.012), (q + 0.045, h + 0.008, z + 0.012), "iron"))
    for sx in (-1, 1):
        for sz in (-1, 1):
            for y0, y1 in ((0.05, 0.26), (h - 0.2, h + 0.005)):
                a, b = sx * (x - 0.13), sx * (x + 0.01)
                c, d = sz * (z - 0.13), sz * (z + 0.01)
                out.append(box("corner iron", (min(a, b), y0, min(sz * (z - 0.01), d)), (max(a, b), y1, max(sz * (z - 0.01), d)), "iron"))
                out.append(box("corner iron", (min(sx * (x - 0.01), b), y0, min(c, d)), (max(sx * (x - 0.01), b), y1, max(c, d)), "iron"))
    for s in (-1, 1):
        out.append(box("lid edge", (-x, lid - 0.02, min(s * (z - 0.02), s * (z + 0.006))), (x, lid + 0.02, max(s * (z - 0.02), s * (z + 0.006))), "iron"))
        out.append(box("hasp", (-0.045, lid - 0.16, min(s * z, s * (z + 0.03))), (0.045, lid + 0.1, max(s * z, s * (z + 0.03))), "steel", 0.008))
    return out


# ---- On the gallery and the top walk -----------------------------------------


def valve():
    """The gas valves' housing, 1 m long, 0.9 m deep and 1.9 m high: its trunk, wheel and gauges."""
    x, z, h = 0.5, 0.45, 1.9
    out = [box("valve foot", (-x, 0, -z), (x, 0.12, z), "iron", 0.015), box("valve case", (-x + 0.04, 0.1, -z + 0.04), (x - 0.04, 1.32, z - 0.04), "alu", 0.03)]
    out.append(box("valve collar", (-x, 1.3, -z), (x, 1.38, z), "alu_dark", 0.012))
    # From the case the trunk narrows to the pipe that goes to the cells.
    out.append(name(loft("trunk", [[(math.copysign(1, math.cos(a)) * w * min(1, abs(math.cos(a)) ** (1 - q) * 1.05), y, math.copysign(1, math.sin(a)) * d * min(1, abs(math.sin(a)) ** (1 - q) * 1.05)) for a in [2 * math.pi * (k + 0.5) / 16 for k in range(16)]] for y, w, d, q in ((1.38, x - 0.06, z - 0.06, 0.85), (1.52, 0.36, 0.34, 0.4), (1.66, 0.27, 0.27, 0.0), (h - 0.1, 0.27, 0.27, 0.0))], "alu_dark"), "trunk"))
    out.append(upright("trunk flange", [(h - 0.12, 0.28), (h - 0.12, 0.34), (h - 0.04, 0.34), (h - 0.03, 0.27), (h, 0.25)], "alu", sides=14))
    for s in (-1, 1):
        f = s * (z - 0.04)
        side = lambda p: put(p, yaw=0 if s > 0 else math.pi)
        # Seams, louvres, the wheel and two gauges.
        for q in (-0.4, 0.4):
            out.append(side(box("rib", (q - 0.03, 0.12, z - 0.05), (q + 0.03, 1.3, z - 0.015), "alu_dark", 0.008)))
        out.append(side(rivets("valve rivets", [(q, 0.2 + 0.11 * k, z - 0.015) for q in (-0.4, 0.4) for k in range(10)], (0, 0, 1), "alu", r=0.016, high=0.012)))
        out.append(side(box("louvre back", (-0.3, 0.2, z - 0.045), (0.3, 0.56, z - 0.03), "gap")))
        for k in range(4):
            y = 0.22 + 0.085 * k
            out.append(side(name(loft("louvre", [[(q, y, z - 0.035), (q, y + 0.015, z + 0.01), (q, y + 0.03, z + 0.01), (q, y + 0.075, z - 0.035)] for q in (-0.3, 0.3)], "alu_dark"), "louvre")))
        out.append(side(turned("spindle", [(z - 0.05, 0.05), (z + 0.0, 0.05), (z + 0.01, 0.025), (z + 0.07, 0.025)], "steel", at=(-0.1, 0.86, 0), sides=8)))
        out.append(side(ringed("valve wheel", [(z + 0.03, 0.17), (z + 0.045, 0.155), (z + 0.06, 0.17), (z + 0.045, 0.19)], "red", at=(-0.1, 0.86, 0), axis="z", sides=14)))
        for a in (0.4, 0.4 + math.pi / 2):
            c, d = math.cos(a) * 0.17, math.sin(a) * 0.17
            out.append(side(beam("wheel arm", (-0.1 - c, 0.86 - d, z + 0.045), (-0.1 + c, 0.86 + d, z + 0.045), 0.03, 0.018, "red", (0, 0, 1))))
        for y in (0.76, 1.03):
            out += [side(p) for p in dial((0.23, y, z - 0.04), 0.085)]
    # Cords run up from their levers at one end.
    for k in range(3):
        q = -0.2 + 0.2 * k
        out.append(beam("lever", (x - 0.03, 0.95, q), (x + 0.02, 1.24, q), 0.035, 0.02, "steel", (0, 0, 1)))
        out.append(turned("knob", [(-0.03, 0.02), (0, 0.035), (0.03, 0.02)], "red", at=(x + 0.02, 1.26, q), axis="y", sides=7))
        out.append(pipe("cord", (x - 0.02, 1.05, q), (0.3, 1.62, q * 0.6), 0.01, "rope", 4))
    return out


def vent():
    """A ventilator on the walk along her back, 1.2 m long, 1 m deep and 1.9 m high: the gas shaft's trunk under its hood."""
    x, z, h = 0.6, 0.5, 1.9
    rng = random.Random(9)
    out = [box("vent foot", (-x + 0.02, 0, -z + 0.02), (x - 0.02, 0.1, z - 0.02), "dark_wood", 0.012), box("vent inside", (-x + 0.09, 0.1, -z + 0.09), (x - 0.09, 1.5, z - 0.09), "gap")]
    # The trunk is boarded in thin ash inside a frame, with doped cloth above.
    for s in (-1, 1):
        out.append(boards("vent side", (-x + 0.08, 0.1, s * (z - 0.075)), (1, 0, 0), (0, 1, 0), (0, 0, s), 8, (2 * x - 0.16) / 8, 0.95, "ash", rng, gap=0.01, deep=0.02))
        out.append(boards("vent end", (s * (x - 0.075), 0.1, -z + 0.08), (0, 0, 1), (0, 1, 0), (s, 0, 0), 6, (2 * z - 0.16) / 6, 0.95, "ash", rng, gap=0.01, deep=0.02))
        for e in (-1, 1):
            out.append(box("vent post", (s * (x - 0.09) - 0.05, 0, e * (z - 0.09) - 0.05), (s * (x - 0.09) + 0.05, 1.56, e * (z - 0.09) + 0.05), "oak", 0.012))
        for y in (0.1, 0.52, 0.98):
            out.append(box("vent rail", (-x + 0.06, y, s * (z - 0.065) - 0.025), (x - 0.06, y + 0.08, s * (z - 0.065) + 0.025), "oak", 0.008))
            out.append(box("vent rail", (s * (x - 0.065) - 0.025, y, -z + 0.06), (s * (x - 0.065) + 0.025, y + 0.08, z - 0.06), "oak", 0.008))
        # Slats that keep the rain and the slipstream out.
        for k in range(5):
            y = 1.08 + 0.085 * k
            for along in (True, False):
                w, d = (x - 0.1, z - 0.02) if along else (z - 0.1, x - 0.02)
                p = name(loft("vent slat", [[(q, y, d - 0.02), (q, y + 0.015, d - 0.035), (q, y + 0.08, d - 0.09), (q, y + 0.065, d - 0.075)][::-1] for q in (-w, w)], "alu"), "vent slat")
                out.append(put(p, yaw=(0 if s > 0 else math.pi) + (0 if along else math.pi / 2)))
    # The hood: sheet aluminium, hipped, turned down round its edge.
    ring = lambda a, b, y: [(-a, y, -b), (a, y, -b), (a, y, b), (-a, y, b)]
    out.append(name(loft("hood", [ring(x, z, 1.49), ring(x, z, 1.56), ring(x - 0.04, z - 0.04, 1.6), ring(0.3, 0.22, h - 0.09), ring(0.26, 0.18, h - 0.06)], "alu"), "hood"))
    out.append(box("hood cap", (-0.2, h - 0.08, -0.13), (0.2, h - 0.02, 0.13), "alu_dark", 0.015))
    for s in (-1, 1):
        for e in (-1, 1):
            out.append(pipe("hip", (s * (x - 0.03), 1.6, e * (z - 0.03)), (s * 0.28, h - 0.08, e * 0.2), 0.018, "alu_dark", 5))
        out.append(rivets("hood rivets", [(-x + 0.1 + 0.125 * k, 1.525, s * z) for k in range(9)], (0, 0, s), "alu_dark", r=0.016, high=0.012))
        # A grab rope down each side.
        out.append(name(rod("grab rope", [(-0.42, 1.45, s * (z - 0.02)), (-0.3, 1.33, s * (z + 0.0)), (0, 1.28, s * (z + 0.0)), (0.3, 1.33, s * (z + 0.0)), (0.42, 1.45, s * (z - 0.02))], 0.014, "rope", sides=5, resolution=3), "grab rope"))
    return out


# ---- Engines -----------------------------------------------------------------


def engine():
    """A six-cylinder Maybach in its fairing: 1.5 m long, its flywheel at x 0.75 and its shaft out at x -0.75, 1.1 m up."""
    out = []
    # The fairing, a boat's shape under the crankcase, drawn in towards the propeller.
    ring = lambda x, w, top, foot: [(x, top - (top - foot) * (1 - math.cos(math.pi * k / 10)) / 2 if 0 else top - (top - foot) * math.sin(math.pi * k / 10) ** 0.75, -w * math.cos(math.pi * k / 10)) for k in range(11)]
    out.append(name(loft("fairing", [ring(-0.75, 0.2, 1.12, 0.92), ring(-0.62, 0.4, 1.02, 0.6), ring(-0.35, 0.6, 0.96, 0.36), ring(0.1, 0.7, 0.94, 0.24), ring(0.62, 0.7, 0.94, 0.24), ring(0.74, 0.66, 0.92, 0.28)], "alu"), "fairing"))
    for x, w, foot in ((-0.35, 0.605, 0.36), (0.12, 0.705, 0.24), (0.58, 0.705, 0.24)):
        pts = [(x, 0.95 - (0.95 - foot + 0.006) * math.sin(math.pi * k / 10) ** 0.75, -w * math.cos(math.pi * k / 10)) for k in range(11)]
        for a, b in zip(pts, pts[1:]):
            out.append(beam("fairing band", a, b, 0.035, 0.012, "alu_dark", (0, (a[1] + b[1]) / 2 - 1.05, (a[2] + b[2]) / 2)))
    # The crankcase stands out of it.
    out.append(box("sill", (-0.55, 0.9, -0.66), (0.74, 0.97, 0.66), "alu_dark", 0.015))
    out.append(name(loft("crankcase", [[(x, 0.95, -0.36), (x, 1.12, -0.33), (x, 1.2, -0.22), (x, 1.2, 0.22), (x, 1.12, 0.33), (x, 0.95, 0.36)] for x in (-0.62, 0.7)], "steel"), "crankcase"))
    for k in range(7):
        x = -0.55 + 0.2 * k
        out.append(box("case rib", (x - 0.018, 0.96, -0.355), (x + 0.018, 1.14, 0.355), "steel"))
    # Six cylinders in their water jackets, the rockers above them, sparking plugs and leads.
    for k in range(6):
        x = -0.5 + 0.22 * k
        out.append(upright("cylinder", [(1.18, 0.115), (1.22, 0.115), (1.23, 0.1), (1.33, 0.1), (1.34, 0.108), (1.37, 0.108), (1.38, 0.1), (1.56, 0.1), (1.6, 0.085), (1.62, 0.03)], "alu", at=(x, 0, 0), sides=12))
        out.append(box("valve box", (x - 0.05, 1.6, -0.12), (x + 0.05, 1.66, 0.12), "steel", 0.01))
        for z in (-0.085, 0.085):
            out.append(upright("valve spring", [(1.65, 0.026), (1.71, 0.026), (1.72, 0.012)], "steel", at=(x, 0, z), sides=6))
        out.append(beam("rocker", (x, 1.725, -0.1), (x, 1.725, 0.1), 0.03, 0.025, "iron", (1, 0, 0)))
        out.append(pipe("push rod", (x + 0.07, 1.16, -0.19), (x + 0.03, 1.72, -0.1), 0.01, "steel", 4))
        # Exhaust stubs on one side, the inlet pipe on the other.
        out.append(name(rod("stub", [(x, 1.5, 0.08), (x, 1.53, 0.22), (x, 1.55, 0.32)], 0.034, "rust", sides=6, resolution=2), "stub"))
        out.append(pipe("inlet stub", (x, 1.44, -0.08), (x, 1.4, -0.24), 0.026, "copper", 6))
    out.append(name(rod("exhaust", [(-0.6, 1.55, 0.32), (0.6, 1.55, 0.32), (0.69, 1.6, 0.32), (0.7, 1.75, 0.32), (0.7, 2.42, 0.32)], 0.058, "rust", sides=8, resolution=3), "exhaust"))
    out.append(ringed("exhaust lip", [(2.36, 0.056), (2.36, 0.072), (2.43, 0.072), (2.43, 0.05)], "rust", at=(0.7, 0, 0.32), axis="y", sides=8))
    out.append(pipe("inlet", (-0.58, 1.4, -0.25), (0.68, 1.4, -0.25), 0.036, "copper", 7))
    for x in (-0.2, 0.46):
        out.append(upright("carburettor", [(1.12, 0.03), (1.13, 0.06), (1.25, 0.06), (1.26, 0.035), (1.38, 0.035)], "brass", at=(x, 0, -0.27), sides=8))
    out.append(pipe("water pipe", (-0.55, 1.655, 0), (0.7, 1.655, 0), 0.022, "copper", 6))
    # Magneto, flywheel and the shaft's boss.
    out.append(turned("magneto", [(-0.09, 0.07), (0.09, 0.07)], "black", at=(0.6, 1.26, -0.18), axis="x", sides=8))
    out.append(turned("flywheel", [(0.7, 0.3), (0.71, 0.33), (0.76, 0.33), (0.77, 0.29), (0.77, 0.06)], "iron", at=(0, 1.05, 0), axis="x", sides=16))
    out.append(turned("shaft", [(-0.88, 0.05), (-0.78, 0.055), (-0.77, 0.12), (-0.7, 0.14), (-0.6, 0.18)], "steel", at=(0, 1.1, 0), axis="x", sides=10))
    # What it hangs in.
    for z in (-0.6, 0.6):
        out.append(beam("bearer", (0.74, 0.86, z), (-0.45, 0.94, z * 0.85), 0.07, 0.05, "iron", (0, 0, 1)))
    return out


def propeller():
    """Four blades of laminated wood about x 0, 3.6 m across, turning about x."""
    out = [turned("boss", [(-0.13, 0.1), (-0.12, 0.17), (0.1, 0.17), (0.11, 0.1), (0.16, 0.08), (0.2, 0.03)], "steel", axis="x", sides=12)]
    out.append(bolts([(-0.12, math.cos(a) * 0.125, math.sin(a) * 0.125) for a in [k * math.pi / 4 for k in range(8)]], (-1, 0, 0), 0.02))
    stations = ((0.08, 0.075, 0.07, 1.1), (0.22, 0.08, 0.062, 1.05), (0.5, 0.115, 0.045, 0.82), (0.9, 0.145, 0.032, 0.58), (1.35, 0.14, 0.022, 0.42), (1.65, 0.11, 0.014, 0.35), (1.78, 0.06, 0.008, 0.33), (1.8, 0.02, 0.006, 0.33))

    def blade(m, lo, hi, thicker, edge):
        rings = []
        for r, half, thick, pitch in stations:
            if not lo <= r <= hi:
                continue
            c, s = math.cos(pitch), math.sin(pitch)
            t = thick / 2 + thicker
            # Rounded in front and drawn out thin behind.
            sect = [(-half, 0), (-half * 0.6, t), (half * 0.1, t * 1.1), (half, 0.002 + thicker), (half * 0.1, -t * 0.7), (-half * 0.6, -t * 0.7)]
            if edge:
                sect = [(-half - 0.006, 0), (-half * 0.72, t), (-half * 0.72, -t * 0.8)]
            rings.append([(q * s + w * c, r, q * c - w * s) for q, w in sect])
        return name(loft("blade", rings, m), "blade")

    one = [blade("oak", 0, 2, 0, False), blade("tip", 1.35, 2, 0.003, True)]
    # The layers it was glued up from show as a paler stripe.
    for k in range(4):
        for p in one:
            q = p.copy()
            q.data = p.data.copy()
            bpy.context.scene.collection.objects.link(q)
            q.data.transform(Matrix.Rotation(math.pi / 2 * k, 4, "X"))
            q.name = p.name
            out.append(q)
    for p in one:
        bpy.data.objects.remove(p)
    return out


def blur():
    """What the turning blades look like: a disc seen from both sides."""
    n = 28
    rim = [(0, 1.8 * math.cos(2 * math.pi * k / n), 1.8 * math.sin(2 * math.pi * k / n)) for k in range(n)]
    return [mesh_object("blur", rim, [tuple(range(n))], "gap")]


def radiator():
    """1.6 m across z, 1.1 m high and 0.15 m thick, looking towards +x."""
    z, h = 0.8, 1.1
    out = [box("radiator core", (-0.045, 0.06, -z + 0.06), (0.045, h - 0.1, z - 0.06), "gap")]
    for lo, hi in (((-0.07, 0, -z), (0.07, 0.08, z)), ((-0.075, h - 0.14, -z), (0.075, h - 0.02, z)), ((-0.07, 0, -z), (0.07, h - 0.05, -z + 0.08)), ((-0.07, 0, z - 0.08), (0.07, h - 0.05, z))):
        out.append(box("radiator frame", lo, hi, "brass", 0.02))
    out.append(upright("cap", [(h - 0.03, 0.06), (h + 0.01, 0.06), (h + 0.02, 0.03)], "brass", sides=8))
    # Shutters in front, tubes behind.
    for k in range(9):
        y = 0.12 + 0.092 * k
        out.append(name(loft("shutter", [[(0.075, y, q), (0.062, y + 0.075, q), (0.05, y + 0.075, q), (0.06, y, q)] for q in (-z + 0.08, z - 0.08)], "alu_dark"), "shutter"))
    for k in range(12):
        q = -z + 0.14 + 0.12 * k
        out.append(box("tube", (-0.065, 0.08, q - 0.022), (-0.04, h - 0.14, q + 0.022), "copper"))
    out.append(box("mullion", (0.06, 0.05, -0.03), (0.085, h - 0.1, 0.03), "brass"))
    return out


def strut():
    """A streamlined strut a metre long, to be stretched: 14 cm fore and aft and 6 cm across."""
    sect = [(0.07, 0), (0.045, 0.026), (0.0, 0.03), (-0.07, 0), (0.0, -0.03), (0.045, -0.026)]
    return [name(loft("strut", [[(x, y, z) for x, z in sect] for y in (0, 1)], "alu_dark"), "strut")]


def shoe():
    """The fitting at a strut's foot."""
    out = [box("shoe", (-0.1, 0, -0.06), (0.1, 0.03, 0.06), "iron", 0.008), name(loft("shoe socket", [[(x * k, y, z * k) for x, z in ((0.085, 0), (0.05, 0.036), (0, 0.042), (-0.085, 0), (0, -0.042), (0.05, -0.036))] for y, k in ((0.02, 1.1), (0.14, 1.0))], "iron"), "shoe socket")]
    return out


# ---- Bombs -------------------------------------------------------------------


def bomb():
    """A drop bomb a metre long about its middle, nose towards -x: a teardrop of welded sheet with its fins set aslant."""
    r = 0.132
    prof = [(-0.5, 0.012), (-0.49, 0.03), (-0.46, 0.055), (-0.4, 0.09), (-0.32, 0.117), (-0.22, r), (-0.12, r), (0.02, 0.122), (0.16, 0.098), (0.3, 0.064), (0.42, 0.032), (0.47, 0.018)]
    out = [turned("bomb", prof, "bomb", axis="x", sides=14)]
    for x, rr in ((-0.18, r), (0.05, 0.118)):
        out.append(ringed("bomb band", [(x, rr - 0.004), (x, rr + 0.006), (x + 0.05, rr + 0.004), (x + 0.05, rr - 0.01)], "band", axis="x", sides=14))
    out.append(turned("fuse", [(-0.545, 0.012), (-0.54, 0.024), (-0.5, 0.026), (-0.48, 0.03)], "brass", axis="x", sides=8))
    for k in range(3):
        a = math.pi * 2 * k / 3
        fin = name(plate("fin", [(-0.22, 0.05), (-0.36, 0.145), (-0.5, 0.145), (-0.5, 0.02), (-0.4, 0.02)], -0.004, 0.004, "bomb"), "fin")
        # Drawn along z: turned so that aft is +x, then round the body.
        fin.data.transform(Matrix.Rotation(a, 4, "X") @ Matrix.Rotation(math.pi / -2, 4, "Z"))
        out.append(fin)
    out.append(ringed("fin ring", [(0.4, 0.138), (0.4, 0.146), (0.49, 0.146), (0.49, 0.138)], "bomb", axis="x", sides=14))
    out.append(ringed("eye", [(-0.01, 0.02), (0, 0.012), (0.01, 0.02), (0, 0.03)], "steel", at=(-0.1, r + 0.02, 0), axis="z", sides=8))
    return out


def rack():
    """The rail that the bombs run along: 8.4 m of it from x -4.2, its foot at y 0 and a bolt to the wall behind at z -0.3."""
    long = 4.2
    out = [box("rack web", (-long, 0.02, -0.012), (long, 0.15, 0.012), "iron")]
    for y in (0.0, 0.14):
        out.append(box("rack flange", (-long, y, -0.07), (long, y + 0.022, 0.07), "iron"))
    for k in range(5):
        x = -3.4 + 1.7 * k
        out.append(box("rack bracket", (x - 0.04, 0.14, -0.34), (x + 0.04, 0.2, 0.05), "steel", 0.008))
        out.append(beam("rack stay", (x, 0.18, 0.02), (x, 0.55, -0.33), 0.05, 0.02, "steel", (1, 0, 0)))
    return out


def hook():
    """What a bomb hangs by: a trolley on the rail at y 0 and jaws down to y -0.3."""
    out = [box("trolley", (-0.12, -0.05, -0.05), (0.12, 0.005, 0.05), "steel", 0.008)]
    for x in (-0.08, 0.08):
        for z in (-0.045, 0.045):
            out.append(turned("trolley wheel", [(z - 0.012, 0.035), (z + 0.012, 0.035)], "iron", at=(x, 0.055, 0), axis="z", sides=8))
    for z in (-0.026, 0.026):
        out.append(name(cross("jaw", [(-0.04, -0.04), (0.04, -0.04), (0.03, -0.2), (0.06, -0.27), (0.0, -0.3), (-0.06, -0.27), (-0.03, -0.2)], z - 0.008, z + 0.008, "iron"), "jaw"))
    out.append(beam("release", (0, -0.12, 0.04), (0.2, -0.2, 0.05), 0.03, 0.015, "red", (0, 0, 1)))
    return out


# ---- Steering her ------------------------------------------------------------


def wheel():
    """The steering wheel about its hub, turning about x: a rim of laminated wood, eight spokes through it."""
    r = 0.42
    out = [ringed("rim", [(-0.028, r - 0.02), (-0.02, r - 0.035), (0.02, r - 0.035), (0.028, r - 0.02), (0.028, r + 0.02), (0.02, r + 0.03), (-0.02, r + 0.03), (-0.028, r + 0.02)], "oak", axis="x", sides=24)]
    out.append(ringed("rim brass", [(-0.033, r - 0.008), (-0.033, r + 0.008), (0.033, r + 0.008), (0.033, r - 0.008)], "brass", axis="x", sides=24))
    out.append(turned("hub", [(-0.07, 0.04), (-0.06, 0.075), (0.05, 0.085), (0.06, 0.05)], "brass", axis="x", sides=12))
    for k in range(8):
        a = 2 * math.pi * k / 8
        spoke = turned("spoke", [(0.06, 0.018), (0.2, 0.024), (0.3, 0.018), (0.39, 0.02), (0.45, 0.016), (0.48, 0.024), (0.53, 0.024), (0.55, 0.01)], "oak", axis="y", sides=6)
        spoke.data.transform(Matrix.Rotation(a, 4, "X"))
        out.append(spoke)
    return out


def helm():
    """The wheel's stand: its hub 1.05 m up at x 0, the chain case down to the floor before it, towards +x."""
    out = [name(loft("stand", [[(x0, y, -w), (x1, y, -w), (x1, y, w), (x0, y, w)] for y, x0, x1, w in ((0, 0.09, 0.32, 0.12), (0.06, 0.1, 0.3, 0.1), (0.7, 0.11, 0.24, 0.06), (1.12, 0.11, 0.23, 0.06))], "alu"), "stand")]
    out.append(turned("shaft", [(0.08, 0.03), (0.25, 0.03), (0.26, 0.06), (0.29, 0.05)], "brass", at=(0, 1.05, 0), axis="x", sides=8))
    out.append(box("stand foot", (0.08, 0, -0.16), (0.36, 0.035, 0.16), "iron", 0.008))
    # The compass in its bowl, on top.
    out.append(upright("binnacle", [(1.1, 0.05), (1.16, 0.05), (1.2, 0.1), (1.27, 0.11), (1.28, 0.095)], "brass", at=(0.2, 0, 0), sides=12))
    out.append(upright("compass", [(1.276, 0.095), (1.282, 0.09)], "face", at=(0.2, 0, 0), sides=12))
    return out


def panel():
    """The instrument board, 2.4 m across z and 0.5 m high, looking towards -x from x 0."""
    out = [box("board", (0.0, 0, -1.2), (0.05, 0.5, 1.2), "dark_wood", 0.012)]
    for z in (-1.12, 1.12):
        out.append(box("board batten", (-0.015, 0.02, z - 0.03), (0.01, 0.48, z + 0.03), "oak"))
    for z, y, r in ((-0.86, 0.3, 0.12), (-0.52, 0.3, 0.09), (-0.52, 0.09, 0.05), (-0.26, 0.28, 0.09), (0.3, 0.28, 0.09), (0.58, 0.3, 0.12), (0.9, 0.31, 0.08), (0.9, 0.12, 0.05)):
        out += dial((-0.002, y, z), r, "-x")
    # Two telegraphs to the engines, a clinometer and a row of cocks.
    for z in (-0.02, 0.1):
        out.append(box("telegraph", (-0.07, 0.1, z - 0.04), (0.0, 0.44, z + 0.04), "brass", 0.012))
        out.append(beam("telegraph lever", (-0.07, 0.28, z), (-0.17, 0.4, z), 0.022, 0.016, "steel", (0, 0, 1)))
        out.append(turned("telegraph knob", [(-0.025, 0.015), (0, 0.028), (0.025, 0.015)], "red", at=(-0.18, 0.41, z), axis="y", sides=7))
    for k in range(5):
        z = -0.98 + 0.11 * k
        out.append(turned("cock", [(-0.05, 0.02), (-0.045, 0.028), (-0.02, 0.012), (0, 0.012)], "brass", at=(0, 0.07, z - 0.02), axis="x", sides=6))
    for z in (0.35, 0.47, 0.59):
        out.append(box("switch", (-0.03, 0.05, z - 0.02), (0.0, 0.12, z + 0.02), "black", 0.005))
    return out


def wireless():
    """The wireless cabinet, 0.9 m along x, 1.7 m along z and 1.9 m high, its set towards -z and +x."""
    x, z, h = 0.45, 0.85, 1.9
    rng = random.Random(13)
    out = [box("cabinet", (-x + 0.02, 0, -z + 0.02), (x - 0.02, h - 0.03, z - 0.02), "dark_wood", 0.012), box("cabinet top", (-x, h - 0.05, -z), (x, h, z), "oak", 0.012), box("cabinet foot", (-x, 0, -z), (x, 0.09, z), "oak", 0.012)]
    for a in (-1, 1):
        for b in (-1, 1):
            out.append(box("cabinet post", (a * (x - 0.035) - 0.035, 0.05, b * (z - 0.035) - 0.035), (a * (x - 0.035) + 0.035, h - 0.04, b * (z - 0.035) + 0.035), "oak", 0.008))
    # Panelled ends and doors below; the set above, looking along the ship both ways.
    for s in (-1, 1):
        turn = lambda p: put(p, yaw=math.pi / 2 * s)
        # In its own axes: 1.7 m across x', looking +z'.
        out.append(turn(box("shelf", (-z + 0.05, 0.78, x - 0.04), (z - 0.05, 0.83, x + 0.0), "oak")))
        for q in (-0.4, 0.4):
            out.append(turn(box("door", (q - 0.35, 0.14, x - 0.03), (q + 0.35, 0.74, x - 0.008), "oak", 0.01)))
            out.append(turn(box("door panel", (q - 0.26, 0.23, x - 0.012), (q + 0.26, 0.65, x - 0.002), "dark_wood", 0.006)))
            out.append(turn(turned("door knob", [(x - 0.01, 0.012), (x + 0.015, 0.012), (x + 0.02, 0.025), (x + 0.035, 0.02)], "brass", at=(q - math.copysign(0.3, q), 0.46, 0), sides=7)))
        out.append(turn(box("set", (-0.74, 0.9, x - 0.03), (0.74, 1.74, x - 0.006), "black", 0.008)))
        for px, py, r in ((-0.52, 1.5, 0.13), (-0.16, 1.55, 0.09), (0.12, 1.55, 0.09)):
            out += [turn(p) for p in dial((px, py, x - 0.01), r)]
        for px in (-0.55, -0.25, 0.05):
            out.append(turn(turned("tuning", [(x - 0.01, 0.075), (x + 0.012, 0.075), (x + 0.016, 0.03), (x + 0.04, 0.03)], "brass", at=(px, 1.14, 0), sides=12)))
        # A coil on the board, and terminals.
        coil = [(0.42 + 0.26 * k / 14, 1.42 + (0.12 if k % 2 else -0.12), x + 0.002) for k in range(15)]
        for a, b in zip(coil, coil[1:]):
            out.append(turn(beam("coil", a, b, 0.02, 0.012, "copper", (0, 0, 1))))
        for k in range(6):
            out.append(turn(box("terminal", (0.36 + 0.07 * k, 1.05, x - 0.01), (0.39 + 0.07 * k, 1.1, x + 0.014), "brass")))
        # The ends of the cabinet are panelled.
        side = lambda p: put(p, yaw=0 if s > 0 else math.pi)
        out.append(side(box("end panel", (-x + 0.12, 0.16, z - 0.025), (x - 0.12, 0.86, z - 0.012), "oak", 0.008)))
        out.append(side(box("end panel", (-x + 0.12, 0.98, z - 0.025), (x - 0.12, 1.76, z - 0.012), "oak", 0.008)))
    return out


# ---- Lengths -----------------------------------------------------------------


def tube():
    """A metre of handrail along x about y 0, to be stretched."""
    return [pipe("tube", (-0.5, 0, 0), (0.5, 0, 0), 0.034, "iron", 6)]


def wire():
    return [pipe("wire", (-0.5, 0, 0), (0.5, 0, 0), 0.012, "steel", 3)]


def post():
    """A rail's post: its foot on the deck, its ball about the rail 1.03 m up."""
    out = [upright("post", [(0.02, 0.026), (1.0, 0.02)], "iron", sides=5)]
    out.append(upright("post foot", [(0.0, 0.07), (0.05, 0.025)], "iron", sides=5))
    out.append(upright("post ball", [(0.965, 0.02), (1.03, 0.058), (1.09, 0.015)], "steel", sides=6))
    return out


def string():
    """A metre of the channel that carries a stair's treads, along x, its upper edge at y 0, open towards -z."""
    out = [box("channel", (-0.5, -0.2, -0.008), (0.5, 0, 0.008), "alu_dark"), box("channel lip", (-0.5, -0.016, -0.05), (0.5, 0, 0), "alu_dark"), box("channel lip", (-0.5, -0.2, -0.05), (0.5, -0.184, 0), "alu_dark")]
    return out


def girder():
    """60 cm of stamped girder along x about its middle, 15 cm square: an angle at each corner and lacing in crosses.
    There are hundreds of metres of it, so it is sheets, seen from outside and through the crosses from within."""
    s, a, h = 0.075, 0.032, 0.3
    verts, faces, thin, lace = [], [], [], []

    def quad(into, *pts):
        k = len(verts if into is faces else thin)
        (verts if into is faces else thin).extend(pts)
        into.append(tuple(range(k, k + 4)))

    turned_ = lambda k, x, y, z: [(x, y, z), (x, z, -y), (x, -y, -z), (x, -z, y)][k]
    for k in range(4):
        for lo, hi in ((-s, -s + a), (s - a, s)):
            quad(faces, *(turned_(k, x, y, s) for x, y in ((-h, lo), (h, lo), (h, hi), (-h, hi))))
        for lean in (-1, 1):
            w, d = 0.013, s - 0.004 - 0.003 * (lean > 0)
            e = s - a / 2
            strip = [(-h, -lean * e - w), (h, lean * e - w), (h, lean * e + w), (-h, -lean * e + w)]
            quad(lace, *(turned_(k, x, y, d) for x, y in strip))
            quad(lace, *(turned_(k, x, y, d - 0.003) for x, y in strip[::-1]))
    # A sheet has no outside of its own: the angles and the front of the crosses look out, their backs in.
    out = []
    for n, v, f, m, way in (("angle", verts, faces, "alu", 1), ("lace", thin, lace[::2], "alu_dark", 1), ("lace", thin, lace[1::2], "alu_dark", -1)):
        ob = mesh_object(n, v, f, m)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        axes = [Vector((0, 0, 1)), Vector((0, 0, -1)), Vector((0, 1, 0)), Vector((0, -1, 0))]
        bmesh.ops.reverse_faces(bm, faces=[q for q in bm.faces if q.normal.dot(max(axes, key=lambda x: q.calc_center_median().dot(x) + (0.5 if abs(q.normal.dot(x)) > 0.9 else 0))) * way < 0])
        bmesh.ops.delete(bm, geom=[q for q in bm.verts if not q.link_faces], context="VERTS")
        bm.to_mesh(ob.data)
        bm.free()
        out.append(ob)
    return out


def lamp():
    """A lamp under the ceiling: its plate at y 0.1, its cage down to y -0.13 about the glass."""
    out = [upright("lamp plate", [(0.06, 0.12), (0.075, 0.13), (0.1, 0.13), (0.1, 0.02)], "iron", sides=10)]
    out.append(ringed("lamp ring", [(-0.03, 0.115), (-0.022, 0.122), (-0.014, 0.115), (-0.022, 0.108)], "iron", axis="y", sides=10))
    for k in range(4):
        a = math.pi / 2 * k + 0.4
        c, s = math.cos(a), math.sin(a)
        out.append(name(rod("cage", [(c * 0.115, 0.07, s * 0.115), (c * 0.117, -0.02, s * 0.117), (c * 0.08, -0.105, s * 0.08), (0, -0.13, 0)], 0.007, "iron", sides=4, resolution=2), "cage"))
    return out


def bulb():
    return [upright("bulb", [(0.07, 0.05), (0.03, 0.085), (-0.03, 0.09), (-0.08, 0.06), (-0.1, 0.02)], "bulb", sides=10)]


# What casts a shadow, where the sun reaches it.
CASTS = {"drum", "chest body", "valve case", "trunk", "vent inside", "vent post", "hood", "fairing", "crankcase", "exhaust", "blade", "radiator core", "radiator frame", "strut", "tube", "post", "channel", "cabinet", "stand"}


def build():
    colours()
    return split({
        "tank": tank(),
        "chest": chest(),
        "valve": valve(),
        "vent": vent(),
        "engine": engine(),
        "propeller": propeller(),
        "blur": blur(),
        "radiator": radiator(),
        "strut": strut(),
        "shoe": shoe(),
        "bomb": bomb(),
        "rack": rack(),
        "hook": hook(),
        "wheel": wheel(),
        "helm": helm(),
        "panel": panel(),
        "wireless": wireless(),
        "tube": tube(),
        "wire": wire(),
        "post": post(),
        "string": string(),
        "girder": girder(),
        "lamp": lamp(),
        "bulb": bulb(),
    }, CASTS)


def finish(ob):
    lay(ob, mud_height=0, reach=0.25, deep=0.6, wear=0.3)
    # As in railway.py: the game lays its grain by where a face lies.
    for p in ob.data.uv_layers[0].data:
        p.uv = (0, 0)
