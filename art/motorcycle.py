"""The solo motorcycle beside each side's patrol car: a V-twin of about 1914,
its flat tank under the top tube. Same axles, saddle, grips and steering head as
src/motorcycle-geometry.ts, which the rider's hands and seat expect."""
import math

from mathutils import Matrix

from kit import bevel, loft, rod, to_blender, turn, turned
from vehicle import box, finish as lay, name, paints, ringed, sweep

AXLE, R = 0.7, 0.34
HEAD = (0, 0.86, -0.47)
TOGETHER = ("body", "painted")


def colours():
    paints(
        paint=("#626647", "metal"),
        black=("#3d352c", "metal"),
        brass=("#bb9148", "metal"),
        steel=("#5a5a50", "metal"),
        gunmetal=("#3a3a36", "metal"),
        fin=("#4c4b44", "metal"),
        leather=("#6b4229", "leather"),
        timber=("#8b6a43", "walnut"),
        canvas=("#8a8062", "webbing"),
        rubber=("#37332e", "leather"),
        lens=("#efe6c4", "solid"),
        rust=("#6b4a33", "metal"),
    )


def pipe(n, points, r=0.019, m="black", sides=6, resolution=2):
    return name(rod(n, points, r, m, sides=sides, resolution=resolution), n)


def straight(n, a, b, r=0.019, m="black", sides=6):
    """A tube from one point to another, open where others hide its ends."""
    return name(rod(n, [a, tuple((p + q) / 2 for p, q in zip(a, b)), b], r, m, sides=sides, resolution=1), n)


def guard(n, x, zc, yc, r, a, b, m, steps=9):
    path = [(zc + math.sin(a + (b - a) * k / steps) * r, yc + math.cos(a + (b - a) * k / steps) * r) for k in range(steps + 1)]
    return name(sweep(n, path, [(-0.085, -0.035), (-0.06, 0.0), (0.06, 0.0), (0.085, -0.035), (0.05, -0.012), (-0.05, -0.012)], x, m), n)


def painted():
    """What takes the side's colour: the tank and the rear mudguard."""
    ring = lambda z, w, lo, hi: [(-w, lo, z), (w, lo, z), (w * 1.12, (lo + hi) / 2, z), (w * 0.86, hi, z), (-w * 0.86, hi, z), (-w * 1.12, (lo + hi) / 2, z)]
    tank = loft("tank", [ring(-0.44, 0.04, 0.7, 0.8), ring(-0.38, 0.068, 0.665, 0.822), ring(0.1, 0.072, 0.66, 0.815), ring(0.17, 0.045, 0.68, 0.795)], "paint")
    return [bevel(name(tank, "tank"), 0.01, 1), guard("guard", 0, AXLE, R, R + 0.055, -0.55, 1.85, "paint")]


def body():
    out = []
    # The frame, and the stays to the rear axle.
    out.append(straight("frame", (0, 0.84, -0.46), (0, 0.79, 0.2), 0.02))
    out.append(pipe("frame", [(0, 0.7, -0.43), (0, 0.45, -0.36), (0, 0.17, -0.26), (0, 0.16, -0.1), (0, 0.16, 0.16)], 0.022))
    out.append(straight("frame", (0, 0.8, 0.2), (0, 0.18, 0.14), 0.02))
    for s in (-1, 1):
        out.append(straight("stay", (s * 0.05, 0.66, 0.2), (s * 0.095, R, AXLE), 0.015))
        out.append(straight("stay", (s * 0.05, 0.2, 0.15), (s * 0.095, R, AXLE), 0.015))
        out.append(turned("axle nut", [(s * 0.085, 0.03), (s * 0.13, 0.024)], "steel", at=(0, R, AXLE), axis="x", sides=6))
    # Brass on the tank: a band round it, two caps.
    for z in (-0.3, 0.02):
        out.append(turned("cap", [(0.805, 0.036), (0.845, 0.036), (0.855, 0.02)], "brass", at=(0, 0, z), axis="y", sides=8))
    for s in (-1, 1):
        out.append(box("tank line", (s * 0.079 - 0.004, 0.73, -0.34), (s * 0.079 + 0.004, 0.75, 0.08), "brass"))
    # The engine: a round crankcase, two finned barrels leaning apart.
    out.append(turned("crankcase", [(-0.1, 0.07), (-0.085, 0.14), (0.085, 0.14), (0.1, 0.07)], "steel", at=(0, 0.3, -0.04), axis="x", sides=14))
    out.append(turned("timing case", [(0.09, 0.075), (0.125, 0.07), (0.13, 0.03)], "gunmetal", at=(0, 0.28, -0.1), axis="x", sides=9))
    for lean in (-0.42, 0.42):
        c, s = math.cos(lean), math.sin(lean)
        profile = [(0.09, 0.055)]
        for k in range(4):
            a = 0.12 + k * 0.045
            profile += [(a, 0.055), (a, 0.086), (a + 0.024, 0.086), (a + 0.024, 0.055)]
        profile += [(0.3, 0.06), (0.345, 0.055), (0.355, 0.02)]
        barrel = turned("barrel", profile, "fin", axis="y", sides=10)
        turn(barrel, math.degrees(lean), "x", (0, 0, 0))
        barrel.data.transform(Matrix.Translation(to_blender((0, 0.3, -0.04))))
        out.append(name(barrel, "barrel"))
        y, z = 0.3 + c * 0.27, -0.04 + s * 0.27
        out.append(pipe("exhaust", [(0.05, y, z), (0.13, y, z), (0.14, y - 0.12, z + 0.03), (0.14, 0.2, z + 0.12), (0.14, 0.18, z + 0.3)], 0.022, "rust"))
    out.append(straight("exhaust", (0.14, 0.18, 0.2), (0.15, 0.23, 1.0), 0.024, "rust"))
    silencer = turned("silencer", [(0.32, 0.024), (0.35, 0.052), (0.66, 0.052), (0.69, 0.024)], "gunmetal", at=(0.143, 0.205, 0), axis="z", sides=9)
    out.append(name(silencer, "silencer"))
    out.append(box("magneto", (-0.055, 0.26, -0.3), (0.055, 0.38, -0.17), "gunmetal", 0.012))
    out.append(box("carburettor", (-0.12, 0.42, -0.08), (-0.04, 0.5, 0.0), "brass", 0.012))
    # The belt to the rear wheel, on the left.
    for y0, y1 in ((0.38, R + 0.14), (0.21, R - 0.14)):
        out.append(loft("belt", [[(-0.128, y - 0.008, z), (-0.1, y - 0.008, z), (-0.1, y + 0.008, z), (-0.128, y + 0.008, z)] for y, z in ((y0, 0.0), (y1, AXLE))], "leather"))
    out.append(ringed("pulley", [(-0.13, 0.12), (-0.13, 0.155), (-0.098, 0.155), (-0.098, 0.12)], "gunmetal", at=(0, R, AXLE), sides=14))
    # The rack with the passenger's pad, a roll of kit behind, boxes on both sides.
    for s in (-1, 1):
        out.append(straight("rack", (s * 0.12, 0.775, 0.44), (s * 0.12, 0.775, 1.02), 0.013))
        out.append(straight("rack", (s * 0.12, 0.775, 0.96), (s * 0.1, R, AXLE), 0.013))
        out.append(box("board", (s * 0.2 - 0.07, 0.205, -0.33), (s * 0.2 + 0.07, 0.232, 0.02), "timber"))
        out.append(straight("peg", (s * 0.09, R - 0.03, AXLE - 0.12), (s * 0.23, R - 0.03, AXLE - 0.12), 0.018))
        bag = box("bag", (s * 0.19 - 0.055, 0.5, 0.56), (s * 0.19 + 0.055, 0.75, 0.86), "leather", 0.02)
        out.append(bag)
        out.append(box("bag flap", (s * 0.247 - 0.006, 0.62, 0.57), (s * 0.247 + 0.006, 0.755, 0.85), "canvas"))
    out.append(box("pad", (-0.12, 0.785, 0.5), (0.12, 0.85, 0.84), "leather", 0.022))
    out.append(name(rod("roll", [(-0.2, 0.85, 0.96), (-0.08, 0.85, 0.96), (0.08, 0.85, 0.96), (0.2, 0.85, 0.96)], 0.07, "canvas", sides=8, resolution=1), "roll"))
    for x in (-0.11, 0.11):
        out.append(ringed("strap", [(x - 0.013, 0.069), (x - 0.013, 0.077), (x + 0.013, 0.077), (x + 0.013, 0.069)], "leather", at=(0, 0.85, 0.96), sides=8))
    # The saddle on its springs.
    top = lambda z, w, h: [(-w, 0.79, z), (-w * 0.8, h, z), (0, h - 0.012, z), (w * 0.8, h, z), (w, 0.79, z)]
    out.append(name(loft("saddle", [top(0.0, 0.04, 0.83), top(0.14, 0.075, 0.845), top(0.3, 0.155, 0.86), top(0.4, 0.15, 0.875), top(0.43, 0.1, 0.85)], "leather"), "saddle"))
    for s in (-1, 1):
        out.append(turned("spring", [(0.66, 0.026), (0.69, 0.034), (0.72, 0.024), (0.75, 0.034), (0.79, 0.026)], "steel", at=(s * 0.1, 0, 0.33), axis="y", sides=7))
        out.append(straight("spring arm", (0, 0.66, 0.2), (s * 0.1, 0.67, 0.34), 0.012))
    return out


def bars_painted():
    y, z = R - HEAD[1], -AXLE - HEAD[2]
    return [guard("front guard", 0, z, y, R + 0.05, -0.85, 1.2, "paint", 8)]


def bars():
    """The fork, bars and lamp, about the steering head."""
    y, z = R - HEAD[1], -AXLE - HEAD[2]
    out = [straight("steering tube", (0, -0.17, -0.05), (0, 0.13, 0.03), 0.026)]
    for s in (-1, 1):
        out.append(straight("fork", (s * 0.075, 0.0, -0.01), (s * 0.085, y, z), 0.018))
        out.append(straight("link", (s * 0.075, -0.13, -0.07), (s * 0.085, y + 0.04, z - 0.055), 0.012))
        out.append(turned("axle nut", [(s * 0.07, 0.028), (s * 0.115, 0.022)], "steel", at=(0, y, z), axis="x", sides=6))
        out.append(pipe("bar", [(0, 0.12, 0.02), (s * 0.14, 0.16, 0.0), (s * 0.29, 0.18, 0.02), (s * 0.35, 0.165, 0.12), (s * 0.355, 0.16, 0.24)], 0.015, "brass"))
        out.append(straight("grip", (s * 0.355, 0.161, 0.2), (s * 0.37, 0.159, 0.4), 0.023, "rubber"))
        out.append(straight("lever", (s * 0.33, 0.13, 0.13), (s * 0.35, 0.115, 0.32), 0.008, "steel", 4))
    out.append(box("fork bridge", (-0.095, -0.03, -0.045), (0.095, 0.005, 0.015), "black"))
    out.append(turned("coil", [(-0.15, 0.03), (-0.115, 0.042), (-0.08, 0.03), (-0.045, 0.042), (-0.02, 0.03)], "steel", at=(0, 0, -0.085), axis="y", sides=8))
    out.append(turned("lamp", [(-0.09, 0.03), (-0.12, 0.07), (-0.2, 0.09), (-0.215, 0.085), (-0.205, 0.07)], "brass", at=(0, 0.05, 0), axis="z", sides=12))
    out.append(turned("lens", [(-0.19, 0.07), (-0.207, 0.074)], "lens", at=(0, 0.05, 0), axis="z", sides=12))
    return out


def wheel():
    """About its hub, spinning on x."""
    out = [
        ringed("tyre", [(-0.024, R - 0.066), (-0.036, R - 0.034), (-0.022, R - 0.006), (0.0, R), (0.022, R - 0.006), (0.036, R - 0.034), (0.024, R - 0.066)], "rubber", sides=22),
        ringed("rim", [(-0.024, R - 0.086), (-0.026, R - 0.064), (0.026, R - 0.064), (0.024, R - 0.086)], "steel", sides=22),
        turned("hub", [(-0.055, 0.024), (-0.05, 0.042), (-0.03, 0.024), (0.03, 0.024), (0.05, 0.042), (0.055, 0.024)], "gunmetal", axis="x", sides=8),
    ]
    n = 16
    for k in range(n):
        a = k / n * 2 * math.pi
        h = a + (0.55 if k % 4 < 2 else -0.55)
        x = 0.04 if k % 2 else -0.04
        out.append(straight("spoke", (x, math.cos(h) * 0.03, math.sin(h) * 0.03), (0, math.cos(a) * (R - 0.08), math.sin(a) * (R - 0.08)), 0.0055, "steel", 3))
    return out


def build():
    colours()
    return {"body": body(), "painted": painted(), "bars": bars(), "bars painted": bars_painted(), "wheel": wheel()}


def finish(ob):
    if ob.name == "wheel":
        lay(ob, mud="#6b5236", mud_height=0, reach=0.12, deep=0.5, round_=(0.2, 0.36))
    elif ob.name.startswith("bars"):
        lay(ob, mud="#6b5236", mud_height=0.45, reach=0.25, deep=0.45, at=HEAD)
    else:
        lay(ob, mud="#6b5236", mud_height=0.5, reach=0.25, deep=0.42)
