"""The Model T light patrol car: the desert patrols' open Ford, with a Lewis
gun on a post in the back. Same size, seats, wheels and gun as the battle's
rules have it (src/car-rules.ts), and as hands and boarding expect it."""
import math
import random

from kit import bevel, block, cross, loft, mirror_x, plate, rod, turn, turned
from vehicle import finish as lay, paints, ringed, sweep

AXLE, TRACK, R = 1.27, 0.71, 0.4  # set from the rules by build()
BACK = 1.75
GUN_F, GUN_S = -1.0, 0.0


def rules():
    """Reads the numbers this model must keep to from src/car-rules.ts."""
    import os
    import re

    text = open(os.path.join(os.path.dirname(__file__), "..", "src", "car-rules.ts")).read()
    car = text[text.index("export const sidecarRules") :]
    get = lambda k: float(re.search(rf"\b{k}: (-?[\d.]+)", car).group(1))
    pivot = re.search(r"gunPivot = \{ f: (-?[\d.]+), s: (-?[\d.]+)", text)
    return get("wheelbase") / 2, get("track"), get("back"), float(pivot[1]), float(pivot[2])


def colours():
    paints(
        paint=("#626647", "metal"),
        worn=("#6a6e4d", "metal"),
        black=("#3d352c", "metal"),
        brass=("#bb9148", "metal"),
        steel=("#45463f", "metal"),
        gunmetal=("#30312e", "metal"),
        pitch=("#171512", "solid"),
        leather=("#6b4229", "leather"),
        timber=("#8b6a43", "walnut"),
        canvas=("#8a8062", "webbing"),
        rubber=("#37332e", "leather"),
        lens=("#efe6c4", "solid"),
        tin=("#535942", "metal"),
        rust=("#4e3c2f", "metal"),
        white=("#d3ccb6", "solid"),
        tail=("#8c1e14", "solid"),
    )


def name(ob, n):
    ob.name = n
    return ob


def box(n, lo, hi, m, edge=0.0):
    b = name(block(n, lo, hi, m), n)
    return bevel(b, edge, 1) if edge else b


def both(p):
    q = mirror_x(p)
    p.name, q.name = p.name.split(".")[0] + " right", p.name.split(".")[0] + " left"
    return [p, q]


def arc(zc, a, b, r, steps):
    return [(zc - math.cos(t) * r, R + math.sin(t) * r) for t in (a + (b - a) * i / steps for i in range(steps + 1))]


def section(pts, z):
    return [(x, y, z) for x, y in pts]


def chassis():
    out = []
    out += both(box("frame rail", (0.37, 0.52, -1.55), (0.43, 0.63, BACK - 0.05), "black"))
    for z in (-1.45, -0.55, 0.6, 1.6):
        out.append(box("cross member", (-0.4, 0.54, z - 0.03), (0.4, 0.6, z + 0.03), "black"))
    out.append(turned("prop shaft", [(-0.35, 0.05), (AXLE, 0.04)], "black", at=(0, 0.42, 0), sides=6))
    out.append(turned("differential", [(-0.62, 0.035), (-0.16, 0.06), (-0.1, 0.13), (0, 0.155), (0.1, 0.13), (0.16, 0.06), (0.62, 0.035)], "black", at=(0, R, AXLE), axis="x", sides=10))
    out.append(name(rod("front axle", [(-0.62, 0.42, -AXLE), (-0.4, 0.38, -AXLE), (0.4, 0.38, -AXLE), (0.62, 0.42, -AXLE)], 0.03, "black", sides=6, resolution=2), "front axle"))
    for z in (-AXLE, AXLE):
        # Ford's one spring across each axle.
        for k in range(3):
            w = 0.58 - k * 0.15
            out.append(name(rod("spring", [(-w, 0.47 + k * 0.035, z), (-w * 0.5, 0.57 + k * 0.03, z), (0, 0.6 + k * 0.026, z), (w * 0.5, 0.57 + k * 0.03, z), (w, 0.47 + k * 0.035, z)], 0, "steel", strap=(0.012, 0.025), resolution=2), "spring"))
    out.append(box("engine", (-0.2, 0.36, -1.35), (0.2, 0.72, -0.55), "gunmetal", 0.03))
    out.append(name(rod("tail pipe", [(0.2, 0.62, -0.9), (0.3, 0.42, -0.6), (0.3, 0.38, 0), (0.3, 0.37, 0.6), (0.3, 0.36, BACK + 0.08)], 0.024, "rust", sides=6, resolution=2), "tail pipe"))
    out.append(turned("silencer", [(0.05, 0.05), (0.08, 0.085), (0.7, 0.085), (0.74, 0.05)], "rust", at=(0.3, 0.38, 0), sides=10))
    return out


def front():
    out = []
    shell = [(-0.31, 0.6), (0.31, 0.6), (0.32, 1.1), (0.28, 1.18), (0.16, 1.235), (0, 1.25), (-0.16, 1.235), (-0.28, 1.18), (-0.32, 1.1)]
    out.append(bevel(name(cross("radiator", shell, -1.53, -1.4, "brass"), "radiator"), 0.014, 1))
    core = [(x * 0.8, 0.655 + (y - 0.6) * 0.83) for x, y in shell]
    out.append(name(cross("core", core, -1.537, -1.52, "pitch"), "core"))
    for x in (-0.16, -0.08, 0, 0.08, 0.16):
        out.append(box("core bar", (x - 0.006, 0.67, -1.543), (x + 0.006, 1.13, -1.53), "brass"))
    out.append(turned("filler", [(1.24, 0.035), (1.29, 0.035), (1.295, 0.055), (1.32, 0.055), (1.34, 0.03)], "brass", at=(0, 0, -1.465), axis="y", sides=10))
    out.append(name(rod("crank", [(0, 0.5, -1.45), (0, 0.5, -1.66), (0, 0.37, -1.67), (0.1, 0.37, -1.67)], 0.018, "steel", sides=5, resolution=2), "crank"))
    hood = [(-0.3, 0.68), (-0.305, 1.05), (-0.26, 1.125), (-0.13, 1.17), (0, 1.185), (0.13, 1.17), (0.26, 1.125), (0.305, 1.05), (0.3, 0.68)]
    out.append(name(loft("bonnet", [section(hood, -1.4), section(hood, -0.66)], "paint"), "bonnet"))
    out.append(box("hinge", (-0.012, 1.18, -1.4), (0.012, 1.196, -0.66), "black"))
    for s in (-1, 1):
        # Louvres: six bold slats, each with its slot behind it.
        for i in range(6):
            z = -1.31 + i * 0.095
            out.append(box("slot", (s * 0.304 - 0.004, 0.8, z), (s * 0.304 + 0.004, 0.97, z + 0.045), "pitch"))
            sl = plate("louvre", [(z - 0.03, 0.79), (z + 0.022, 0.79), (z + 0.022, 0.98), (z - 0.03, 0.98)], min(s * 0.302, s * 0.316), max(s * 0.302, s * 0.316), "worn")
            out.append(turn(sl, s * 14, "y", (s * 0.302, 0, z - 0.03)))
        out.append(box("catch", (s * 0.305 - 0.012, 0.7, -1.1), (s * 0.305 + 0.012, 0.76, -1.03), "steel"))
        # Head lamps: brass drums on forks.
        lx, ly = s * 0.47, 0.99
        out.append(turned("lamp", [(-1.35, 0.03), (-1.38, 0.085), (-1.47, 0.115), (-1.49, 0.132), (-1.525, 0.132)], "brass", at=(lx, ly, 0), sides=14))
        out.append(turned("lens", [(-1.52, 0.115), (-1.535, 0.09), (-1.545, 0.04)], "lens", at=(lx, ly, 0), sides=12))
        out.append(name(rod("lamp fork", [(s * 0.4, 0.6, -1.42), (s * 0.44, 0.78, -1.43), (lx, 0.88, -1.43)], 0.016, "black", sides=5, resolution=2), "lamp fork"))
    return out


def tub():
    out = []
    hood = [(-0.3, 0.6), (-0.305, 1.05), (-0.26, 1.125), (-0.13, 1.17), (0, 1.185), (0.13, 1.17), (0.26, 1.125), (0.305, 1.05), (0.3, 0.6)]
    body = [(-0.62, 0.6), (-0.625, 1.02), (-0.56, 1.1), (-0.3, 1.16), (0, 1.175), (0.3, 1.16), (0.56, 1.1), (0.625, 1.02), (0.62, 0.6)]
    mid = [((a[0] * 0.45 + b[0] * 0.55), (a[1] * 0.4 + b[1] * 0.6)) for a, b in zip(hood, body)]
    out.append(name(loft("cowl", [section(hood, -0.66), section(mid, -0.55), section(body, -0.42), section(body, -0.37)], "paint"), "cowl"))
    board = [(x * 0.95, 0.62 + (y - 0.6) * 0.96) for x, y in body]
    out.append(name(cross("dash", board, -0.375, -0.362, "timber"), "dash"))
    for x in (-0.06, 0.12):
        out.append(turned("dial", [(-0.365, 0.045), (-0.345, 0.045), (-0.34, 0.035)], "brass", at=(x, 1.02, 0), sides=10))
    for s in (-1, 1):
        # Side, swept up to the seat back.
        side = [(-0.38, 0.6), (0.51, 0.6), (0.51, 1.27), (0.42, 1.25), (0.3, 1.12), (0.18, 1.02), (-0.38, 1.02)]
        out.append(name(plate("side", side, min(s * 0.6, s * 0.635), max(s * 0.6, s * 0.635), "paint"), "side"))
        out.append(name(rod("side roll", [(s * 0.618, 1.04, -0.4), (s * 0.618, 1.03, 0.14), (s * 0.618, 1.13, 0.32), (s * 0.618, 1.27, 0.46)], 0.028, "leather", sides=6, resolution=3), "side roll"))
        out.append(box("door seam", (s * 0.637 - 0.004, 0.66, -0.29), (s * 0.637 + 0.004, 0.98, -0.272), "pitch"))
        out.append(box("door seam", (s * 0.637 - 0.004, 0.66, 0.1), (s * 0.637 + 0.004, 0.98, 0.118), "pitch"))
        out.append(box("handle", (s * 0.65 - 0.012, 0.91, 0.02), (s * 0.65 + 0.012, 0.935, 0.09), "brass"))
    out.append(bevel(name(block("seat back", (-0.62, 0.6, 0.47), (0.62, 1.26, 0.52), "paint"), "seat back"), 0.015, 1))
    out.append(box("floor", (-0.6, 0.585, -0.4), (0.6, 0.615, 0.5), "timber"))
    out.append(turn(box("toe board", (-0.58, 0.6, -0.4), (0.58, 0.625, -0.18), "timber"), 40, "x", (0, 0.61, -0.2)))
    for x in (-0.47, -0.37, -0.27):
        out.append(turn(box("pedal", (x - 0.03, 0.76, -0.33), (x + 0.03, 0.78, -0.24), "black"), 45, "x", (0, 0.77, -0.29)))
    out.append(name(rod("hand brake", [(-0.54, 0.62, 0.02), (-0.54, 1.03, -0.12)], 0.016, "black", sides=5), "hand brake"))
    out.append(name(rod("column", [(-0.36, 0.62, -0.62), (-0.36, 1.16, -0.3)], 0.022, "black", sides=6), "column"))
    # The seat: fat leather pleats.
    rolls = 7
    for i in range(rolls):
        x = -0.6 + 1.2 * (i + 0.5) / rolls
        w = 0.6 / rolls
        sec = [(-w, -0.04), (-w * 0.75, 0.035), (0, 0.06), (w * 0.75, 0.035), (w, -0.04)]
        out.append(name(loft("cushion", [[(x + a, 0.69 + b * k, z) for a, b in sec] for z, k in ((-0.12, 0.1), (-0.09, 0.8), (0.38, 1))], "leather"), "cushion"))
        out.append(name(loft("back rest", [[(x + a, y, 0.43 - b * k + (y - 0.7) * 0.06) for a, b in sec] for y, k in ((0.68, 1), (1.2, 1), (1.27, 0.2))], "leather"), "back rest"))
    out.append(box("seat box", (-0.6, 0.6, -0.1), (0.6, 0.67, 0.42), "leather"))
    out.append(name(rod("seat roll", [(-0.62, 1.27, 0.485), (0.62, 1.27, 0.485)], 0.045, "leather", sides=8), "seat roll"))
    return out


def guards():
    out = []
    crown = [(-0.135, -0.055), (-0.12, 0.0), (-0.05, 0.026), (0.05, 0.026), (0.12, 0.0), (0.135, -0.055), (0.115, -0.02), (0.04, 0.01), (-0.04, 0.01), (-0.115, -0.02)]
    fore = arc(-AXLE, 0.3, 2.55, 0.5, 9) + [(-0.7, 0.57), (-0.58, 0.515)]
    aft = [(0.7, 0.515), (AXLE - 0.52, 0.56)] + arc(AXLE, 0.5, 2.85, 0.5, 9)
    x = TRACK + 0.02
    for path in (fore, aft):
        out += both(name(sweep("mudguard", path, crown, x, "black"), "mudguard"))
    out += both(box("running board", (0.6, 0.485, -0.62), (0.87, 0.515, 0.74), "black", 0.008))
    for k in range(4):
        out += both(box("tread", (0.645 + k * 0.052, 0.514, -0.56), (0.669 + k * 0.052, 0.524, 0.68), "rubber"))
    out += both(box("apron", (0.6, 0.5, -0.62), (0.615, 0.61, 0.74), "black"))
    # A tool box on the left board, a petrol tin on the right.
    out.append(box("tool box", (-0.85, 0.52, -0.5), (-0.64, 0.7, -0.08), "worn", 0.012))
    out.append(box("tool box lid", (-0.86, 0.7, -0.51), (-0.635, 0.722, -0.07), "black"))
    out += tin(0.75, 0.515, -0.34)
    out.append(box("tin strap", (0.67, 0.66, -0.47), (0.83, 0.69, -0.21), "leather"))
    out.append(turned("horn", [(-0.44, 0.03), (-0.47, 0.05), (-0.52, 0.02), (-0.84, 0.02), (-0.94, 0.035), (-1.02, 0.075)], "brass", at=(-0.7, 1.0, 0), sides=10))
    for s in (-1, 1):
        out.append(box("side lamp", (s * 0.68 - 0.045, 1.03, -0.6), (s * 0.68 + 0.045, 1.16, -0.51), "black", 0.008) if s > 0 else box("side lamp", (-0.72, 1.06, -0.52), (-0.64, 1.18, -0.44), "black", 0.008))
        zz = -0.605 if s > 0 else -0.525
        y = 1.095 if s > 0 else 1.12
        out.append(box("side lens", (s * 0.68 - 0.03, y - 0.035, zz), (s * 0.68 + 0.03, y + 0.035, zz + 0.01), "lens"))
    return out


def tin(x, y, z):
    """A two-gallon petrol tin standing at (x, y, z)."""
    return [
        box("tin", (x - 0.07, y, z - 0.12), (x + 0.07, y + 0.3, z + 0.12), "tin", 0.014),
        turned("tin cap", [(y + 0.3, 0.025), (y + 0.335, 0.025), (y + 0.34, 0.015)], "brass", at=(x, 0, z - 0.07), axis="y", sides=8),
        name(rod("tin handle", [(x, y + 0.3, z - 0.02), (x, y + 0.35, z), (x, y + 0.35, z + 0.07), (x, y + 0.3, z + 0.09)], 0.011, "black", sides=4, resolution=2), "tin handle"),
    ]


def bed():
    out = []
    f, b = 0.53, BACK - 0.02
    for i in range(5):
        x = -0.65 + i * 0.26
        out.append(box("plank", (x + 0.004, 0.675, f), (x + 0.256, 0.725, b), "timber"))
    for s in (-1, 1):
        for y, h in ((0.79, 0.12), (0.955, 0.1)):
            out.append(box("rail", (min(s * 0.63, s * 0.665), y, f), (max(s * 0.63, s * 0.665), y + h, b), "timber", 0.006))
        for z in (0.58, (f + b) / 2, b - 0.05):
            out.append(box("stake", (min(s * 0.665, s * 0.705), 0.67, z - 0.03), (max(s * 0.665, s * 0.705), 1.09, z + 0.03), "timber"))
    for y in (0.735, 0.85, 0.965):
        out.append(box("tailboard", (-0.65, y, b), (0.65, y + 0.105, b + 0.035), "timber", 0.005))
    for x in (-0.42, 0.42):
        out.append(box("tail iron", (x - 0.03, 0.72, b + 0.033), (x + 0.03, 1.08, b + 0.045), "black"))
    # The spare tyre.
    z = b + 0.1
    out.append(ringed("spare", [(-0.045, 0.335), (-0.035, 0.38), (0, 0.4), (0.035, 0.38), (0.045, 0.335), (0.03, 0.315), (-0.03, 0.315)], "rubber", at=(0, 0.98, z), axis="z", sides=20))
    out.append(box("spare bar", (-0.03, 0.62, z - 0.04), (0.03, 1.34, z - 0.015), "black"))
    out.append(box("tail lamp", (-0.62, 0.9, b + 0.03), (-0.53, 1.0, b + 0.1), "black", 0.008))
    out.append(box("tail glass", (-0.6, 0.925, b + 0.098), (-0.55, 0.975, b + 0.108), "tail"))
    # Stores: an ammunition box, spare pans, tins and a rolled sheet.
    out.append(box("ammunition", (0.27, 0.725, 0.57), (0.57, 0.93, 0.85), "timber", 0.01))
    out.append(box("ammunition lid", (0.26, 0.93, 0.56), (0.58, 0.955, 0.86), "worn"))
    for i in range(3):
        out.append(turned("spare pan", [(0.73 + i * 0.07, 0.135), (0.775 + i * 0.07, 0.14), (0.79 + i * 0.07, 0.05)], "gunmetal", at=(-0.42, 0, 0.72), axis="y", sides=12))
    for x in (-0.5, 0.5):
        out += tin(x, 0.725, b - 0.18)
    out.append(name(rod("sheet", [(-0.36, 0.82, b - 0.13), (-0.2, 0.81, b - 0.13), (0.2, 0.815, b - 0.13), (0.36, 0.82, b - 0.12)], 0.09, "canvas", sides=8, resolution=2), "sheet"))
    for x in (-0.2, 0.2):
        out.append(ringed("sheet strap", [(-0.018, 0.094), (0.018, 0.094), (0.018, 0.102), (-0.018, 0.102)], "leather", at=(x, 0.813, b - 0.13), axis="x", sides=8))
    # A shovel along the left side.
    out.append(name(rod("shovel", [(-0.725, 0.9, 0.62), (-0.725, 0.9, 1.3)], 0.02, "timber", sides=6), "shovel"))
    out.append(name(plate("blade", [(1.28, 0.86), (1.34, 0.8), (1.52, 0.8), (1.58, 0.9), (1.52, 1.0), (1.34, 1.0), (1.28, 0.94)], -0.735, -0.718, "steel"), "blade"))
    # The gun's post: its foot and four stays. The post itself is the game's, since it stretches.
    px, pz = GUN_S, -GUN_F
    out.append(box("post foot", (px - 0.18, 0.725, pz - 0.18), (px + 0.18, 0.76, pz + 0.18), "steel", 0.01))
    for dx in (-1, 1):
        for dz in (-1, 1):
            out.append(name(rod("stay", [(px + dx * 0.16, 0.75, pz + dz * 0.16), (px + dx * 0.04, 1.2, pz + dz * 0.04)], 0.018, "steel", sides=5), "stay"))
    out.append(turned("collar", [(1.15, 0.055), (1.16, 0.075), (1.25, 0.075), (1.26, 0.055)], "steel", at=(px, 0, pz), axis="y", sides=10))
    return out


def wheel():
    """The right-hand wheel, its hub at the origin and its cap towards +x."""
    out = [
        ringed("tyre", [(-0.032, 0.32), (-0.043, 0.35), (-0.034, 0.385), (0, R), (0.034, 0.385), (0.043, 0.35), (0.032, 0.32)], "rubber", sides=24),
        ringed("felloe", [(-0.034, 0.268), (-0.038, 0.325), (0.038, 0.325), (0.034, 0.268)], "timber", sides=24),
        turned("hub", [(-0.07, 0.045), (-0.05, 0.085), (0.045, 0.085), (0.06, 0.05), (0.1, 0.045), (0.115, 0.025)], "brass", axis="x", sides=10),
    ]
    for i in range(12):
        a = 2 * math.pi * i / 12 + 0.13
        c, s = math.cos(a), math.sin(a)
        ring = lambda r, w, d: [(-d, c * r - s * w, s * r + c * w), (-d, c * r + s * w, s * r - c * w), (d, c * r + s * w, s * r - c * w), (d, c * r - s * w, s * r + c * w)]
        out.append(name(loft("spoke", [ring(0.07, 0.024, 0.024), ring(0.28, 0.016, 0.018)], "timber"), "spoke"))
    return out


def steering():
    """Axle along y, a rim of 19 cm: the driver's hands close on it."""
    out = [ringed("rim", [(-0.014, 0.19), (0, 0.176), (0.014, 0.19), (0, 0.204)], "timber", axis="y", sides=20)]
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        out.append(name(rod("arm", [(c * 0.02, -0.01, s * 0.02), (c * 0.18, 0, s * 0.18)], 0.01, "black", sides=4), "arm"))
    out.append(turned("boss", [(-0.03, 0.034), (0.01, 0.03), (0.018, 0.015)], "black", axis="y", sides=8))
    return out


def gun():
    """The Lewis on its pivot: casing, receiver and the spade grips the gunner holds."""
    out = [
        turned("casing", [(-0.12, 0.05), (-0.13, 0.066), (-0.68, 0.066), (-0.74, 0.054), (-0.82, 0.03), (-0.9, 0.024), (-0.905, 0.012)], "gunmetal", sides=14),
        box("receiver", (-0.038, -0.05, -0.13), (0.038, 0.05, 0.3), "gunmetal", 0.01),
        box("receiver top", (-0.026, 0.048, -0.06), (0.026, 0.066, 0.27), "steel", 0.006),
        box("pan post", (-0.014, 0.05, 0.006), (0.014, 0.1, 0.034), "steel"),
        box("back sight", (-0.018, 0.06, 0.235), (0.018, 0.1, 0.25), "gunmetal"),
        box("fore sight", (-0.006, 0.06, -0.67), (0.006, 0.1, -0.65), "gunmetal"),
        box("lug", (-0.032, -0.09, -0.07), (0.032, -0.045, 0.03), "steel"),
        box("bar", (-0.11, -0.043, 0.36), (0.11, -0.017, 0.385), "steel"),
    ]
    for z in (-0.17, -0.42, -0.65):
        out.append(ringed("band", [(z, 0.065), (z - 0.024, 0.065), (z - 0.024, 0.073), (z, 0.073)], "steel", axis="z", sides=14))
    for s in (-1, 1):
        out.append(box("arm", (s * 0.05 - 0.009, -0.03, 0.28), (s * 0.05 + 0.009, -0.01, 0.37), "steel"))
        out.append(turned("grip", [(-0.105, 0.015), (-0.1, 0.021), (-0.03, 0.018), (0.035, 0.021), (0.042, 0.015)], "timber", at=(s * 0.09, 0, 0.42), axis="y", sides=8))
        out.append(box("grip arm", (s * 0.09 - 0.01, -0.04, 0.375), (s * 0.09 + 0.01, -0.02, 0.42), "steel"))
    return out


def pan():
    out = [turned("pan", [(0, 0.12), (0.004, 0.14), (0.014, 0.147), (0.042, 0.142), (0.05, 0.06), (0.056, 0.035), (0.072, 0.03)], "gunmetal", axis="y", sides=18)]
    for i in range(10):
        a = 2 * math.pi * i / 10
        c, s = math.cos(a), math.sin(a)
        rib = lambda r, y, w: [(c * r - s * w, y, s * r + c * w), (c * r + s * w, y, s * r - c * w)]
        a0, a1, b0, b1 = *rib(0.062, 0.05, 0.007), *rib(0.138, 0.043, 0.009)
        up = lambda p: (p[0], p[1] + 0.008, p[2])
        out.append(name(loft("rib", [[a0, a1, up(a1), up(a0)], [b0, b1, up(b1), up(b0)]], "steel"), "rib"))
    return out


def handle():
    return [box("stem", (-0.004, -0.008, -0.008), (0.04, 0.008, 0.008), "steel"), box("knob", (0.034, -0.014, -0.014), (0.056, 0.014, 0.014), "steel", 0.004)]


# Drawn as one, but each side has its own paint: src/render/blender-car.ts dyes the second.
TOGETHER = ("body", "painted")


def build():
    global AXLE, TRACK, BACK, GUN_F, GUN_S
    AXLE, TRACK, BACK, GUN_F, GUN_S = rules()
    random.seed(2)
    colours()
    body = chassis() + front() + tub() + guards() + bed()
    painted = [o for o in body if o.data.materials[0].name in ("paint", "worn")]
    return {"body": [o for o in body if o not in painted], "painted": painted, "wheel": wheel(), "steering": steering(), "gun": gun(), "pan": pan(), "handle": handle()}


def finish(ob):
    if ob.name in TOGETHER:
        lay(ob, mud="#6b5236", mud_height=0.85, reach=0.35)
    elif ob.name == "wheel":
        lay(ob, mud="#6b5236", mud_height=0, reach=0.12, deep=0.5, round_=(0.18, 0.42))
    else:
        lay(ob, mud_height=0, reach=0.08, deep=0.5)
