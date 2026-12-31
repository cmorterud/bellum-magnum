"""The three field guns: the British 18-pounder, the German 7.7 cm FK 96 n.A.
and the French 75 of 1897, from drawings of the real ones. What the battle needs
(axle, trunnion, trail, shield, the layer's port and his sight) is read from
src/field-gun-geometry.ts and src/field-gun-stats.ts. Three groups, as the game
moves them: the carriage, the cradle about the trunnion, and what recoils."""
import math
import os
import re

from kit import block, cross, cut, loft, plate, rod, turn, turned
from vehicle import box, finish as lay, name, paints, ringed, rivets

SRC = os.path.join(os.path.dirname(__file__), "..", "src")
BORE = 1.04


class Shape:
    """One gun's numbers, as the game has them."""

    def __init__(self, model):
        text = open(os.path.join(SRC, "field-gun-geometry.ts")).read()
        text = text[text.index(f"  {model}: {{\n    wheelRadius") :]
        text = text[: text.index("\n  },")]
        get = lambda k: float(re.search(rf"\b{k}: ([\d.]+)", text)[1])
        self.model = model
        self.r, self.half, self.trail = get("wheelRadius"), get("track") / 2, get("trailLength")
        self.spokes = int(get("spokes"))
        self.top = get("shieldTop")
        length, size = re.search(r"length: ([\d.]+), size: ([\d.]+)", text).groups()
        self.breech = float(length), float(size)
        stats = open(os.path.join(SRC, "field-gun-stats.ts")).read()
        num = lambda k: float(re.search(rf"\b{k}: ([\d.]+)", stats)[1])
        muzzle = -num("barrelLength")
        profile = text[text.index("barrel: [") : text.index("breech")]
        self.barrel = [(eval(z.replace("muzzle", str(muzzle))), float(r)) for z, r in re.findall(r"\[([^\[\],]+), ([\d.]+)\]", profile)]
        self.forward, self.wide, self.low = (float(v) for v in re.search(r"shield: \{ forward: ([\d.]+), halfWidth: ([\d.]+), bottom: ([\d.]+)", stats).groups())


# Greener than red would be dyed blue by the comic look, as the German and the French gun should be.
COLOURS = {
    # Body, its lighter trim, the wheels' wood.
    "qf18": ("#625f45", "#736e50", "#6b5a3c"),
    "fk96": ("#667355", "#748060", "#625a45"),
    "m1897": ("#64706f", "#75807d", "#5f6660"),
}


def colours(model):
    body, trim, wood = COLOURS[model]
    paints(
        body=(body, "metal"),
        trim=(trim, "metal"),
        spoke=(wood, "walnut"),
        iron=("#43433e", "metal"),
        steel=("#6b6c66", "metal"),
        black=("#161613", "solid"),
        leather=("#6b4229", "leather"),
        wicker=("#8f7a4e", "webbing"),
        brass=("#b3873f", "metal"),
        shell=("#7b7a63", "metal"),
        rope=("#8d7f5c", "webbing"),
    )


def bar(n, a, b, w, h, m):
    """A beam from a to b, w wide and h deep."""
    t = name(rod(n, [a, tuple((p + q) / 2 for p, q in zip(a, b)), b], 0, m, strap=(w / 2, h / 2), resolution=1), n)
    return t


def wheel(s, side):
    """Dished spokes, a felloe in the wood and an iron tyre, the hub bound in iron."""
    r, at = s.r, (side * s.half, s.r, 0)
    out = [
        ringed("tyre", [(-0.042, r - 0.02), (-0.042, r), (0.042, r), (0.042, r - 0.02)], "iron", at=at, sides=28),
        ringed("felloe", [(-0.036, r - 0.1), (-0.04, r - 0.018), (0.04, r - 0.018), (0.036, r - 0.1)], "spoke", at=at, sides=28),
        turned("hub", [(side * a, b) for a, b in ((-0.13, 0.07), (-0.1, 0.095), (0.05, 0.1), (0.07, 0.07), (0.15, 0.06), (0.165, 0.03))], "body", at=at, axis="x", sides=12),
        ringed("hub band", [(side * 0.052, 0.09), (side * 0.052, 0.13), (side * 0.075, 0.125), (side * 0.075, 0.07)], "iron", at=at, sides=12),
    ]
    for i in range(s.spokes):
        a = 2 * math.pi * i / s.spokes + 0.1
        c, q = math.cos(a), math.sin(a)
        ring = lambda d, w, t, x: [(at[0] + x + u * t, at[1] + c * d - v * q * w, at[2] + q * d + v * c * w) for u, v in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
        out.append(name(loft("spoke", [ring(0.08, 0.03, 0.028, -side * 0.025), ring(r - 0.08, 0.019, 0.02, 0)], "spoke"), "spoke"))
    return out


def shield(s):
    """Two hands' breadth of steel a side, its top edge folded back; the layer's port is cut in its left half."""
    z, t, w, low, top = -s.forward, 0.016, s.wide, s.low, s.top
    if s.model == "qf18":
        o = [(-w, low), (w, low), (w, top - 0.1), (w - 0.1, top), (-w + 0.1, top), (-w, top - 0.1)]
    elif s.model == "fk96":
        o = [(-w, low), (w, low), (w, top + 0.1), (w - 0.42, top + 0.1), (w - 0.5, top), (-w + 0.06, top), (-w, top - 0.06)]
    else:
        o = [(-w, low), (w, low), (w, top - 0.3), (w - 0.09, top - 0.1), (w - 0.27, top), (-w + 0.27, top), (-w + 0.09, top - 0.1), (-w, top - 0.3)]
    sheet = name(cross("shield", o, z - t / 2, z + t / 2, "body"), "shield")
    for lo, hi in (((-0.66, BORE - 0.14), (-0.15, BORE + 0.3)), ((-0.13, BORE - 0.22), (0.13, BORE + 0.32))):
        cut(sheet, block("cutter", (*lo, z - 0.1), (*hi, z + 0.1), "body"))
    out = [sheet]
    # The edge rolled back, and angles riveted down each side and across.
    fold = [p for p in o if p[1] > low + 0.1]
    for a, b in zip(fold, fold[1:]):
        out.append(name(loft("fold", [[(x, y, z), (x, y, z + 0.075), (x, y - 0.016, z + 0.075), (x, y - 0.016, z)] for x, y in (a, b)], "trim"), "fold"))
    for x in (-w + 0.035, w - 0.035):
        out.append(box("angle", (x - 0.03, low, z + t / 2), (x + 0.03, min(top - 0.12, 1.4), z + 0.035), "trim"))
        out.append(rivets("rivets", [(x, low + 0.1 + k * 0.24, z - t / 2) for k in range(5)], (0, 0, -1), "iron", r=0.024, high=0.012))
    for y in (low + 0.05, 0.8):
        out.append(box("cross strap", (0.16 if y > 0.7 else -w + 0.08, y - 0.03, z - 0.022), (w - 0.08, y + 0.03, z - 0.006), "trim"))
    # A lid over the port, propped open.
    lid = box("port lid", (-0.66, BORE + 0.3, z - 0.02), (-0.15, BORE + 0.32, z - 0.17), "trim")
    out.append(lid)
    # Below: the 75's apron hinged from the shield's foot; a narrow strip on the others.
    if s.model == "m1897":
        out.append(name(loft("apron", [[(-w + 0.05, y, q), (w - 0.05, y, q), (w - 0.05, y, q + t), (-w + 0.05, y, q + t)] for y, q in ((low + 0.02, z - 0.02), (0.12, z - 0.09))], "body"), "apron"))
    else:
        out.append(box("apron", (-w + 0.15, low - 0.14, z - 0.014), (w - 0.15, low + 0.02, z), "body"))
    for q in (-1, 1):
        out.append(bar("stay", (q * (w - 0.07), low + 0.1, z + 0.02), (q * 0.36, s.r - 0.02, 0.1), 0.035, 0.035, "iron"))
    return out


def shells(x, z, angle, s):
    """A wicker carrier of rounds, or the box beside it."""
    out = [box("carrier", (-0.17, 0.0, -0.26), (0.17, 0.2, 0.26), "wicker", 0.015)]
    for i in range(2):
        for j in range(3):
            p = (-0.08 + i * 0.16, 0, -0.16 + j * 0.16)
            out.append(turned("round", [(0.18, 0.052), (0.25, 0.052), (0.33, 0.03), (0.36, 0.01)], "brass" if (i + j) % 3 == 0 else "shell", at=p, axis="y", sides=7))
    for o in out:
        turn(o, angle, "y", (0, 0, 0))
        for v in o.data.vertices:
            v.co.x += x
            v.co.y -= z
    return [name(o, o.name.split(".")[0]) for o in out]


def carriage(s):
    out = wheel(s, -1) + wheel(s, 1) + shield(s)
    r = s.r
    out.append(turned("axle", [(-s.half, 0.045), (s.half, 0.045)], "iron", at=(0, r, 0), axis="x", sides=8))
    out.append(box("axle tree", (-s.half + 0.12, r - 0.075, -0.05), (s.half - 0.12, r + 0.035, 0.09), "body", 0.012))
    # Cheeks up to the trunnions.
    for q in (-1, 1):
        cheek = [(-0.13, r - 0.12), (0.42, r - 0.12), (0.3, r + 0.1), (0.1, BORE + 0.02), (-0.1, BORE + 0.02)]
        out.append(name(plate("cheek", cheek, q * 0.17 - 0.022, q * 0.17 + 0.022, "body"), "cheek"))
        out.append(turned("trunnion cap", [(q * 0.185, 0.07), (q * 0.215, 0.065), (q * 0.225, 0.03)], "trim", at=(0, BORE, 0), axis="x", sides=10))
    # The trail, down to its spade.
    L = s.trail
    if s.model == "qf18":
        path = [(0, r - 0.04, 0.05), (0, r - 0.09, 0.6), (0, r * 0.5, 1.8), (0, 0.15, L - 0.12)]
        out.append(name(rod("trail", path, 0.085, "body", sides=8, resolution=3, radii=[1.15, 1.1, 0.95, 0.8]), "trail"))
        for z, y in ((0.75, r - 0.13), (1.9, r * 0.47)):
            out.append(ringed("trail band", [(z - 0.03, 0.09), (z - 0.03, 0.105), (z + 0.03, 0.105), (z + 0.03, 0.09)], "iron", at=(0, y, 0), axis="z", sides=8))
    else:
        for q in (-1, 1):
            tall = lambda x0, x1, y, h, z: [(x0, y - h, z), (x1, y - h, z), (x1, y + h, z), (x0, y + h, z)]
            out.append(name(loft("trail", [tall(q * 0.2 - 0.025, q * 0.2 + 0.025, r - 0.05, 0.12, 0.05), tall(q * 0.19 - 0.025, q * 0.19 + 0.025, r - 0.16, 0.13, 0.7), tall(q * 0.11 - 0.025, q * 0.11 + 0.025, 0.17, 0.085, L - 0.1)], "body"), "trail"))
        for f in (0.28, 0.5, 0.75):
            y, z, w = r - 0.05 - f * (r - 0.22), 0.05 + f * (L - 0.15), 0.2 - f * 0.08
            out.append(box("trail tie", (-w, y - 0.02, z - 0.06), (w, y + 0.03, z + 0.06), "trim"))
        # The box between the cheeks that held the layer's tools.
        out.append(box("trail box", (-0.16, r - 0.24, 0.8), (0.16, r - 0.02, 1.2), "trim", 0.012))
    spade = [(L - 0.02, 0.3), (L + 0.03, 0.31), (L + 0.12, -0.1), (L + 0.08, -0.11)]
    out.append(name(plate("spade", spade, -0.2, 0.2, "iron"), "spade"))
    for q in (-1, 1):
        out.append(name(plate("spade web", [(L - 0.22, 0.2), (L, 0.27), (L + 0.06, 0.02)], q * 0.09 - 0.012, q * 0.09 + 0.012, "iron"), "spade web"))
    out.append(ringed("trail eye", [(-0.02, 0.045), (-0.02, 0.08), (0.02, 0.08), (0.02, 0.045)], "iron", at=(0, 0.3, L + 0.02), axis="y", sides=10))
    out.append(turned("handspike", [(-0.34, 0.02), (-0.3, 0.026), (0.3, 0.026), (0.34, 0.02)], "spoke", at=(0, 0.33, L - 0.16), axis="x", sides=6))
    # Seats for the layer and the loader, each on its arm from the axle.
    for q in (-1, 1):
        out.append(name(rod("seat arm", [(q * 0.42, r, 0.06), (q * 0.46, r - 0.06, 0.24), (q * 0.48, r - 0.09, 0.46)], 0.02, "iron", sides=5, resolution=2), "seat arm"))
        seat = [(-0.12, 0.34), (0.12, 0.34), (0.14, 0.44), (0.1, 0.58), (-0.1, 0.58), (-0.14, 0.44)]
        out.append(name(loft("seat", [[(q * 0.48 + x, y, z) for x, z in seat] for y in (r - 0.07, r - 0.035)], "leather"), "seat"))
    if s.model == "m1897":
        # Shoes dropped under the wheels before it fired: the gun stood on them and never moved.
        for q in (-1, 1):
            shoe = [(-0.52, 0.0), (-0.12, -0.01), (-0.12, 0.05), (-0.3, 0.09), (-0.52, 0.22)]
            out.append(name(plate("brake shoe", shoe, q * s.half - 0.06, q * s.half + 0.06, "iron"), "brake shoe"))
            out.append(bar("brake arm", (q * (s.half - 0.09), 0.16, -0.46), (q * (s.half - 0.12), r - 0.02, 0.04), 0.03, 0.03, "iron"))
    else:
        # Drag ropes coiled on the axle tree.
        for q in (-1, 1):
            out.append(ringed("rope", [(q * 0.02, 0.09), (q * 0.02, 0.14), (q * 0.07, 0.14), (q * 0.07, 0.09)], "rope", at=(q * (s.half - 0.18), r - 0.04, 0.17), axis="x", sides=10))
    out += shells(0.85, 1.35, 17, s) + shells(-0.95, 1.6, -11, s)
    return out


def cradle(s):
    """About the trunnion: the trough, its recoil gear, the elevating arc and the layer's sight."""
    above = s.model == "qf18"
    back, front = 0.4, -1.15 if above else -1.35
    out = [box("trough", (-0.095, -0.15, front), (0.095, -0.05, back), "body", 0.012)]
    if above:
        # The 18-pounder's spring case, bound with rope as its crews did.
        case = [(front - 0.12, 0.05), (front - 0.08, 0.08), (front, 0.088), (back - 0.05, 0.088), (back, 0.06)]
        out.append(turned("spring case", case, "trim", at=(0, 0.18, 0), sides=12))
        for z in (front + 0.12, -0.35, back - 0.15):
            out.append(ringed("case band", [(z - 0.03, 0.086), (z - 0.03, 0.1), (z + 0.03, 0.1), (z + 0.03, 0.086)], "iron", at=(0, 0.18, 0), axis="z", sides=12))
        out.append(ringed("case rope", [(-0.98, 0.086), (-0.98, 0.104), (-0.62, 0.104), (-0.62, 0.086)], "rope", at=(0, 0.18, 0), axis="z", sides=12))
    else:
        size = 0.115 if s.model == "m1897" else 0.085
        y = -0.13 - size
        out.append(turned("recoil cylinder", [(front - 0.07, size * 0.6), (front - 0.03, size), (back - 0.05, size), (back, size * 0.8)], "trim", at=(0, y, 0), sides=12))
        for z in (front + 0.1, -0.5, back - 0.12):
            out.append(ringed("case band", [(z - 0.025, size - 0.002), (z - 0.025, size + 0.014), (z + 0.025, size + 0.014), (z + 0.025, size - 0.002)], "iron", at=(0, y, 0), axis="z", sides=12))
        if s.model == "m1897":
            # The rollers its long barrel ran back on.
            for q in (-1, 1):
                out.append(turned("roller", [(q * 0.09, 0.035), (q * 0.13, 0.03)], "iron", at=(0, 0.0, front + 0.06), axis="x", sides=8))
    arc = [(0.12 + math.cos(a) * r_ - 0.1, -0.1 + math.sin(a) * r_) for r_, order in ((0.3, 1), (0.25, -1)) for a in [math.radians(d) for d in (-80, -55, -30, -5)][::order]]
    out.append(name(plate("arc", arc, -0.14, -0.115, "iron"), "arc"))
    # The handwheel he elevates with.
    out.append(ringed("handwheel", [(-0.012, 0.072), (-0.012, 0.094), (0.012, 0.094), (0.012, 0.072)], "steel", at=(-0.25, -0.16, 0.36), sides=14))
    for i in range(2):
        a = i * math.pi / 2 + 0.4
        out.append(bar("handwheel arm", (-0.25, -0.16 - math.sin(a) * 0.08, 0.36 - math.cos(a) * 0.08), (-0.25, -0.16 + math.sin(a) * 0.08, 0.36 + math.cos(a) * 0.08), 0.014, 0.014, "steel"))
    out.append(turned("shaft", [(-0.25, 0.014), (-0.12, 0.014)], "iron", at=(0, -0.16, 0.36), axis="x", sides=5))
    # Rear notch and foresight on their arms, just under his line of sight.
    x = -0.4
    for z, y in ((0.02, -0.05), (-0.36, -0.07)):
        out.append(box("sight arm", (x - 0.01, y - 0.01, z - 0.01), (-0.09, y + 0.01, z + 0.01), "iron"))
    for q in (-1, 1):
        out.append(box("notch", (x + q * 0.014 - 0.005, -0.045, 0.014), (x + q * 0.014 + 0.005, 0.025, 0.026), "steel"))
    out.append(box("fore post", (x - 0.003, -0.07, -0.363), (x + 0.003, 0.03, -0.357), "steel"))
    return out


def slide(s):
    """What recoils: the barrel, stepped at its hoops, and the breech ring its door hangs on."""
    b = s.barrel
    mouth, end = b[0], b[-1]
    # The bore shows black.
    out = [turned("barrel", [(end[0], end[1]), *[(z, r) for z, r in b[::-1][1:]], (mouth[0], mouth[1] * 0.62), (mouth[0] + 0.12, mouth[1] * 0.6)], "body", sides=16)]
    out.append(turned("bore", [(mouth[0] + 0.1, mouth[1] * 0.61), (mouth[0] + 0.11, 0.01)], "black", sides=12))
    for z in (b[-3][0], b[3][0]):
        r = 0.012 + [q for a, q in b if a >= z][0]
        out.append(ringed("hoop", [(z - 0.04, r - 0.02), (z - 0.04, r + 0.004), (z + 0.04, r + 0.004), (z + 0.04, r - 0.02)], "trim", axis="z", sides=16))
    length, size = s.breech
    z0 = end[0] - 0.02
    ring = box("breech", (-size / 2, -size / 2, z0), (size / 2, size / 2, z0 + length), "steel", 0.02)
    out.append(ring)
    out.append(box("breech arm", (size / 2 - 0.01, -0.03, z0 + length * 0.4), (size / 2 + 0.07, 0.03, z0 + length * 0.6), "iron", 0.008))
    return out


def make(model):
    s = Shape(model)
    colours(model)
    return {"carriage": carriage(s), "cradle": cradle(s), "slide": slide(s)}


def finish(ob):
    if ob.name == "carriage":
        lay(ob, mud="#5f4c34", mud_height=0.55, reach=0.35, deep=0.45)
    else:
        lay(ob, mud_height=0, reach=0.3, deep=0.5)
