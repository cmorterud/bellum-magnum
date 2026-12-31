"""How the garrison of Fort Vaux lives: bunks, cots, tables, the barricade, lanterns, and what hangs on the walls or
lies about: coats, helmets, haversacks, water bottles, rifles in their rack, sacks, boxes of cartridges, and the
timber that shores up a gallery.

Everything that hangs has its back to the wall at z 0 and looks along +z. Furniture stands on y 0 about its own
middle, along x. src/garrison-models.ts puts them where the map and src/fort-life.ts have them.
"""
import math
import random

from kit import loft, rod, turned
from pieces import beam, boards, bolts, exported, pipe, put, shades, split
from vehicle import box, finish as lay, name, paints, ringed

MANY_PIECES = True


def colours():
    paints(
        # "oxide" is what the game may dye: a coat's blue, a sack's cloth.
        oxide_wool=("#8fa3b3", "webbing"),
        wool_dark=("#6d7f8d", "webbing"),
        lining=("#3c4347", "webbing"),
        canvas=("#a3966a", "webbing"),
        canvas_dark=("#857a58", "webbing"),
        oxide_sack=("#a5946e", "webbing"),
        rope=("#8d7c57", "webbing"),
        sheet=("#c2bba6", "webbing"),
        blanket=("#8a8467", "webbing"),
        stripe=("#8d3b2f", "webbing"),
        straw=("#a08a52", "webbing"),
        blood=("#6d2a20", "webbing"),
        leather=("#6b4e36", "leather"),
        leather_dark=("#40312a", "leather"),
        steel=("#7f8482", "metal"),
        iron=("#4c4b48", "metal"),
        black=("#262624", "metal"),
        gun=("#45494b", "metal"),
        brass=("#ab8a45", "metal"),
        helmet=("#8296a4", "metal"),
        badge=("#b9c4c6", "metal"),
        walnut=("#855732", "walnut"),
        deal=("#a88450", "walnut"),
        deal_dark=("#7d5e3a", "walnut"),
        prop=("#7f6444", "walnut"),
        end=("#a88a5c", "walnut"),
        gap=("#17130f", "solid"),
        bread=("#a87a45", "solid"),
        crust=("#6d4522", "solid"),
        bottle=("#22301f", "solid"),
        label=("#b9ad8a", "solid"),
        wine=("#3a1a1c", "solid"),
        candle=("#ddd2b0", "solid"),
        paper=("#c6bc9c", "solid"),
        ink=("#5c5445", "solid"),
        enamel=("#8f9aa0", "metal"),
        glass=("#ffffff", "solid"),
    )


def upright(n, profile, m, at=(0, 0, 0), sides=12):
    return turned(n, profile, m, at=at, axis="y", sides=sides)


def folds(n, sections, m, k=14, deep=0.0, rng=None, waves=5, phase=0.0):
    """Cloth that hangs: rings across it from top to bottom, (y, x, z, half width, half depth). `deep` is how far
    its folds go in, more of it the lower it hangs."""
    rings = []
    y0, y1 = sections[0][0], sections[-1][0]
    for y, x, z, w, d in sections:
        low = (y0 - y) / (y0 - y1)
        ring = []
        for i in range(k):
            a = 2 * math.pi * i / k
            c, s = math.cos(a), math.sin(a)
            fold = 1 - deep * low * (0.5 + 0.5 * math.cos(a * waves + phase))
            px = x + math.copysign(abs(c) ** 0.75, c) * w * (0.55 + 0.45 * fold)
            pz = z + math.copysign(abs(s) ** 0.75, s) * d * fold
            ring.append((px, y, max(0.012, pz)))
        rings.append(ring)
    return name(loft(n, rings, m), n)


# ---- On the walls ------------------------------------------------------------


def rail():
    """A board for five pegs, 1.9 m long, its middle on y 0."""
    out = [box("rail board", (-0.95, -0.045, 0), (0.95, 0.045, 0.03), "deal", 0.008)]
    for i in range(5):
        x = -0.76 + 0.38 * i
        out.append(pipe("peg", (x, -0.01, 0.02), (x, 0.03, 0.12), 0.013, "deal_dark", 6))
    out.append(bolts([(x, 0.0, 0.03) for x in (-0.9, -0.38, 0.38, 0.9)], (0, 0, 1), 0.016))
    return out


def coat(seed):
    """A greatcoat by its collar loop, the peg at y 0: it hangs 1.05 m down, front to the room, or its back."""
    rng = random.Random(seed)
    long = 1.02 + 0.06 * seed
    lean = 0.02 * (1 if seed else -1)
    body = [(-0.02, 0, 0.075, 0.09, 0.04), (-0.085, 0, 0.08, 0.19, 0.055), (-0.17, 0, 0.085, 0.2, 0.065), (-0.46, lean, 0.085, 0.16, 0.066), (-0.75, lean * 1.5, 0.09, 0.19, 0.078), (-long, lean * 2, 0.095, 0.225, 0.088)]
    out = [folds("coat", body, "oxide_wool", 12, 0.42, waves=4, phase=seed * 1.3)]
    # A collar, turned down.
    out.append(folds("collar", [(0.03, 0, 0.075, 0.07, 0.035), (-0.055, 0, 0.082, 0.12, 0.054)], "wool_dark", 8))
    for s in (-1, 1):
        # Sleeves, straight down from the shoulders, a little forward.
        arm = [(-0.075, s * 0.135, 0.085, 0.04, 0.045), (-0.17, s * 0.175, 0.1, 0.055, 0.056), (-0.4, s * (0.195 + rng.uniform(-0.01, 0.015)), 0.115, 0.05, 0.05), (-0.66, s * 0.19, 0.125, 0.054, 0.052)]
        out.append(folds("sleeve", arm, "oxide_wool", 6))
        out.append(folds("cuff", [(-0.58, s * 0.192, 0.125, 0.057, 0.055), (-0.69, s * 0.189, 0.126, 0.06, 0.057)], "wool_dark", 6))
    if seed == 0:
        # The front: its edge, two rows of buttons, a belt left on, the skirts buttoned back.
        out.append(beam("coat edge", (0.035, -0.1, 0.146), (0.05, -0.95, 0.176), 0.012, 0.012, "wool_dark", (0, 0, 1)))
        for y in (-0.15, -0.26, -0.37):
            for x in (-0.055, 0.075):
                out.append(box("button", (x - 0.012, y - 0.012, 0.14), (x + 0.012, y + 0.012, 0.158), "brass"))
        out.append(folds("belt", [(-0.445, lean, 0.086, 0.172, 0.076), (-0.49, lean, 0.086, 0.17, 0.075)], "leather", 12))
        out.append(box("buckle", (-0.025 + lean, -0.495, 0.15), (0.03 + lean, -0.44, 0.17), "brass"))
    else:
        # The back: its half belt and the long pleat.
        out.append(box("half belt", (-0.11 + lean, -0.47, 0.13), (0.11 + lean, -0.42, 0.162), "wool_dark", 0.006))
        for x in (-0.085, 0.085):
            out.append(box("button", (x + lean - 0.012, -0.457, 0.155), (x + lean + 0.012, -0.433, 0.17), "brass"))
        out.append(beam("pleat", (lean, -0.5, 0.15), (lean * 2, -long + 0.01, 0.18), 0.014, 0.012, "lining", (0, 0, 1)))
    return out


def helmet():
    """An Adrian on the peg, its crown to the room and its comb upright. The peg is at y 0, z 0.1."""
    out = [upright("helmet", [(-0.01, 0.12), (0.05, 0.12), (0.1, 0.095), (0.136, 0.02)], "helmet", sides=11)]
    out.append(name(loft("brim", [[(math.cos(a) * r, y - (0.012 if abs(math.sin(a)) > 0.7 and r > 0.13 else 0), math.sin(a) * r * 1.12) for a in [2 * math.pi * k / 11 for k in range(11)]] for r, y in ((0.118, 0.004), (0.15, -0.012), (0.112, -0.012))], "helmet"), "brim"))
    pts = [(0.0, 0.128 * math.sin(a) + 0.02, -0.118 * math.cos(a)) for a in [0.55 + k * (math.pi - 1.1) / 3 for k in range(4)]]
    for a, b in zip(pts, pts[1:]):
        out.append(beam("comb", a, b, 0.022, 0.03, "helmet", (0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)))
    out.append(box("badge", (-0.022, 0.03, 0.108), (0.022, 0.08, 0.126), "badge"))
    for p in out:
        # Hung by its strap, tilted down and out.
        put(p, (0, 0.0, 0))
        from mathutils import Matrix
        p.data.transform(Matrix.Translation((0, -0.14, 0.02)) @ Matrix.Rotation(0.5, 4, "X"))
    out.append(name(rod("strap", [(-0.1, -0.0, 0.14), (-0.04, 0.05, 0.1), (0.04, 0.05, 0.1), (0.1, 0.0, 0.14)], 0.006, "leather", sides=4, resolution=2), "strap"))
    return out


def haversack():
    """A canvas bag on its strap, the peg at y 0."""
    out = [folds("bag", [(-0.29, 0, 0.055, 0.125, 0.04), (-0.32, 0, 0.062, 0.14, 0.05), (-0.45, 0, 0.068, 0.15, 0.062), (-0.53, 0, 0.062, 0.14, 0.055), (-0.55, 0, 0.055, 0.12, 0.04)], "canvas", 10, 0.12, waves=4)]
    out.append(folds("flap", [(-0.283, 0, 0.056, 0.128, 0.046), (-0.31, 0, 0.066, 0.146, 0.058), (-0.42, 0, 0.074, 0.153, 0.066)], "canvas_dark", 8))
    for x in (-0.07, 0.07):
        out.append(box("tab", (x - 0.012, -0.46, 0.128), (x + 0.012, -0.38, 0.148), "leather"))
    for s in (-1, 1):
        out.append(beam("strap", (s * 0.012, 0.012, 0.075), (s * 0.115, -0.31, 0.055), 0.03, 0.006, "canvas_dark", (0, 0, 1)))
    return out


def bidon():
    """The two-litre water bottle with its two spouts, in horizon blue cloth."""
    out = [folds("bottle cloth", [(-0.3, 0, 0.055, 0.05, 0.03), (-0.33, 0, 0.058, 0.092, 0.044), (-0.42, 0, 0.06, 0.105, 0.05), (-0.51, 0, 0.058, 0.09, 0.044), (-0.535, 0, 0.055, 0.055, 0.03)], "wool_dark", 9)]
    for x, h, r in ((-0.05, 0.05, 0.02), (0.045, 0.045, 0.012)):
        out.append(upright("spout", [(-0.33, r), (-0.28 + h, r)], "end", at=(x, 0, 0.055), sides=6))
    for s in (-1, 1):
        out.append(beam("strap", (s * 0.012, 0.012, 0.07), (s * 0.1, -0.4, 0.06), 0.022, 0.006, "leather", (0, 0, 1)))
    out.append(folds("bottle band", [(-0.405, 0, 0.06, 0.109, 0.054), (-0.43, 0, 0.06, 0.109, 0.054)], "leather", 9))
    return out


def rack():
    """What seven rifles stand in: 1.5 m, two notched rails and a trough, on uprights against the wall."""
    out = []
    for x in (-0.72, 0.72):
        out.append(box("rack post", (x - 0.035, 0, 0.0), (x + 0.035, 1.24, 0.06), "deal_dark", 0.006))
        out.append(box("rack foot", (x - 0.03, 0.0, 0.05), (x + 0.03, 0.07, 0.36), "deal_dark", 0.006))
        for y in (0.4, 1.12):
            out.append(box("rack arm", (x - 0.025, y - 0.03, 0.05), (x + 0.025, y + 0.02, 0.17), "deal_dark"))
    out.append(box("trough", (-0.76, 0.02, 0.09), (0.76, 0.06, 0.34), "deal", 0.006))
    out.append(box("trough lip", (-0.76, 0.02, 0.33), (0.76, 0.12, 0.355), "deal", 0.006))
    for y in (0.42, 1.14):
        out.append(box("rack rail", (-0.76, y - 0.035, 0.06), (0.76, y + 0.035, 0.1), "deal", 0.006))
        for i in range(8):
            x = -0.7225 + 0.205 * i
            out.append(box("rack tooth", (x - 0.055, y - 0.03, 0.1), (x + 0.055, y + 0.03, 0.155), "deal"))
    return out


def rifle():
    """A Lebel, butt in the trough and muzzle up, its bolt to the right: 1.3 m, for a rack in the dark."""
    def section(y, z, w, d, k=6):
        return [(math.cos(a) * w, y, z + math.sin(a) * d) for a in [2 * math.pi * (i + 0.5) / k for i in range(k)]]

    z = 0.155
    stock = [section(0.0, z + 0.075, 0.021, 0.062), section(0.2, z + 0.05, 0.022, 0.045), section(0.3, z + 0.028, 0.019, 0.026), section(0.42, z + 0.012, 0.024, 0.034), section(0.58, z + 0.008, 0.023, 0.032), section(1.02, z + 0.002, 0.016, 0.02)]
    out = [name(loft("stock", stock, "walnut"), "stock")]
    out.append(turned("barrel", [(0.5, 0.014), (1.295, 0.009)], "gun", at=(0, 0, z - 0.012), axis="y", sides=6))
    out.append(box("receiver", (-0.02, 0.36, z - 0.032), (0.02, 0.56, z + 0.03), "gun"))
    out.append(pipe("bolt", (0, 0.42, z - 0.022), (0.062, 0.42, z - 0.012), 0.007, "steel", 5))
    out.append(turned("bolt knob", [(0.055, 0.009), (0.066, 0.015), (0.08, 0.006)], "steel", at=(0, 0.42, z - 0.012), axis="x", sides=5))
    out.append(name(rod("guard", [(0, 0.33, z + 0.04), (0, 0.35, z + 0.075), (0, 0.43, z + 0.075), (0, 0.46, z + 0.042)], 0.005, "gun", sides=3, resolution=2), "guard"))
    for y, w in ((0.0, 0.027), (0.74, 0.024), (1.005, 0.021)):
        out.append(box("band", (-w, y - 0.004, z - 0.03 if y else z + 0.01), (w, y + 0.02, z + 0.03 if y else z + 0.138), "gun"))
    out.append(box("foresight", (-0.004, 1.25, z - 0.038), (0.004, 1.275, z - 0.018), "gun"))
    out.append(beam("sling", (0.0, 0.17, z + 0.1), (0.0, 0.73, z + 0.036), 0.028, 0.005, "leather", (0, 0, 1)))
    return out


# ---- On the floor ------------------------------------------------------------


def sack(seed):
    """A sack of flour or bread lying on its side, 0.64 m long, tied at one end."""
    rng = random.Random(40 + seed)
    rings = []
    k = 12
    for i, (x, w, h) in enumerate(((-0.31, 0.1, 0.05), (-0.29, 0.17, 0.09), (-0.2, 0.205, 0.128), (0.0, 0.215, 0.138), (0.18, 0.2, 0.125), (0.25, 0.13, 0.085), (0.275, 0.05, 0.045), (0.33, 0.09, 0.06))):
        dent = rng.uniform(-0.012, 0.012)
        ring = []
        for j in range(k):
            a = 2 * math.pi * j / k
            c, s = math.cos(a), math.sin(a)
            y = h + s * h * (1 if s > 0 else 0.98) + dent * s
            crease = 1 + 0.05 * math.sin(a * 3 + i * 1.7 + seed)
            ring.append((x, max(0.0, y), math.copysign(abs(c) ** 0.8, c) * w * crease))
        rings.append(ring)
    out = [name(loft("sack", rings, "oxide_sack"), "sack")]
    out.append(turned("sack tie", [(0.262, 0.05), (0.268, 0.056), (0.284, 0.056), (0.29, 0.05)], "rope", at=(0, 0.045, 0), axis="x", sides=8))
    return out


def cartridges():
    """A box of cartridges, 0.54 by 0.27 by 0.34 m, roped at both ends."""
    x, h, z = 0.27, 0.265, 0.17
    out = [box("case", (-x + 0.012, 0.004, -z + 0.012), (x - 0.012, h - 0.012, z - 0.012), "gap")]
    for s in (-1, 1):
        out.append(boards("case side", (-x, 0.004, s * (z - 0.006)), (0, 1, 0), (1, 0, 0), (0, 0, s), 2, (h - 0.03) / 2, 2 * x, "deal", gap=0.006, deep=0.012))
        out.append(box("case end", (min(s * x, s * (x - 0.02)), 0.004, -z), (max(s * x, s * (x - 0.02)), h - 0.026, z), "deal"))
        out.append(box("case cleat", (min(s * x, s * (x + 0.018)), 0.15, -0.12), (max(s * x, s * (x + 0.018)), 0.19, 0.12), "deal_dark", 0.004))
        out.append(name(rod("case rope", [(s * (x + 0.014), 0.16, -0.08), (s * (x + 0.03), 0.09, 0), (s * (x + 0.014), 0.16, 0.08)], 0.008, "rope", sides=4, resolution=3), "case rope"))
    out.append(box("case lid", (-x - 0.004, h - 0.026, -z - 0.004), (x + 0.004, h, z + 0.004), "deal", 0.005))
    for q in (-0.17, 0.17):
        for s in (-1, 1):
            out.append(box("case band", (q - 0.014, 0.004, min(s * z, s * (z + 0.005))), (q + 0.014, h, max(s * z, s * (z + 0.005))), "iron"))
        out.append(box("case band", (q - 0.014, h - 0.002, -z - 0.005), (q + 0.014, h + 0.004, z + 0.005), "iron"))
    # What it holds, in black on the side.
    for y, w in ((0.17, 0.1), (0.13, 0.13), (0.09, 0.07)):
        out.append(box("stencil", (-w, y - 0.009, z - 0.002), (w, y + 0.009, z + 0.0015), "ink"))
    return out


# ---- Furniture ---------------------------------------------------------------


def bunk():
    """A soldier's plank bed, 2 by 1.1 m and 0.85 m high with what lies on it: a straw mattress in a box of boards,
    kit stowed in the lockers under it."""
    rng = random.Random(3)
    x, z = 1.0, 0.55
    out = [box("bunk body", (-x + 0.05, 0.06, -z + 0.05), (x - 0.05, 0.6, z - 0.05), "gap")]
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box("bunk post", (min(sx * x, sx * (x - 0.09)), 0, min(sz * z, sz * (z - 0.09))), (max(sx * x, sx * (x - 0.09)), 0.84 if sx < 0 else 0.7, max(sz * z, sz * (z - 0.09))), "deal_dark", 0.008))
        top = 0.81 if sx < 0 else 0.66
        out.append(boards("bunk end", (sx * (x - 0.025), 0.1, -z + 0.09), (0, 1, 0), (0, 0, 1), (sx, 0, 0), 4 if sx < 0 else 3, (top - 0.1) / (4 if sx < 0 else 3), 2 * z - 0.18, "deal", rng, gap=0.01, deep=0.03, ends=False))
        if sx < 0:
            out.append(boards("bunk head", (sx * (x - 0.06), 0.6, -z + 0.09), (0, 1, 0), (0, 0, 1), (-sx, 0, 0), 1, 0.2, 2 * z - 0.18, "deal", gap=0.01, deep=0.02))
            out.append(box("head cap", (-x, 0.8, -z + 0.07), (-x + 0.075, 0.835, z - 0.07), "deal_dark", 0.008))
    for s in (-1, 1):
        # The long side: a deep rail over two locker doors.
        out.append(box("bunk rail", (-x + 0.08, 0.44, min(s * (z - 0.045), s * (z - 0.008))), (x - 0.08, 0.66, max(s * (z - 0.045), s * (z - 0.008))), "deal", 0.01))
        out.append(box("bunk sill", (-x + 0.08, 0.05, min(s * (z - 0.05), s * (z - 0.015))), (x - 0.08, 0.12, max(s * (z - 0.05), s * (z - 0.015))), "deal_dark", 0.006))
        out.append(box("bunk stile", (-0.045, 0.1, min(s * (z - 0.05), s * (z - 0.015))), (0.045, 0.45, max(s * (z - 0.05), s * (z - 0.015))), "deal_dark", 0.006))
        for q in (-0.47, 0.47):
            out.append(boards("locker", (q - 0.42, 0.125, s * (z - 0.035)), (1, 0, 0), (0, 1, 0), (0, 0, s), 5, 0.84 / 5, 0.31, "deal", rng, gap=0.009, deep=0.02))
            out.append(box("locker batten", (q - 0.38, 0.35, min(s * (z - 0.037), s * (z - 0.018))), (q + 0.38, 0.4, max(s * (z - 0.037), s * (z - 0.018))), "deal_dark"))
            out.append(box("locker pull", (q - 0.05, 0.27, min(s * (z - 0.034), s * (z - 0.012))), (q + 0.05, 0.295, max(s * (z - 0.034), s * (z - 0.012))), "leather"))
    # Mattress: ticking stuffed with straw, bulging over the rail.
    rings = []
    for i, (px, w, h) in enumerate(((-0.9, 0.4, 0.05), (-0.88, 0.46, 0.09), (-0.5, 0.475, 0.115), (0.0, 0.47, 0.095), (0.5, 0.475, 0.11), (0.9, 0.46, 0.085), (0.92, 0.4, 0.05))):
        rings.append([(px, 0.6 + max(0.0, h * math.sin(a) if a <= math.pi else 0) + (0.006 * math.sin(i * 2 + a * 4) if 0 < a < math.pi else 0), math.copysign(abs(math.cos(a)) ** 0.45, math.cos(a)) * w) for a in [math.pi * k / 8 for k in range(9)]])
    out.append(name(loft("mattress", rings, "sheet"), "mattress"))
    for _ in range(12):
        s = rng.choice((-1, 1))
        a = rng.uniform(-0.85, 0.85)
        out.append(beam("loose straw", (a, 0.655, s * 0.47), (a + rng.uniform(-0.1, 0.1), rng.uniform(0.58, 0.64), s * 0.565), 0.008, 0.004, "straw", (0, 1, 0)))
    return out


def blanket(n="blanket", at=0.12, wide=0.55, m="blanket"):
    """Thrown over a bunk, hanging a little down both sides."""
    rings = []
    for i, px in enumerate((-wide, -wide * 0.55, 0, wide * 0.5, wide)):
        wav = 0.012 * math.sin(i * 2.1)
        top = 0.735 + wav
        over = [(-0.566, 0.5 + 0.03 * math.sin(i * 1.9)), (-0.565, 0.64), (-0.5, 0.7), (-0.25, top), (0.0, top + 0.008), (0.25, top), (0.5, 0.7), (0.565, 0.64), (0.566, 0.52 + 0.035 * math.cos(i * 2.3))]
        ring = [(at + px + 0.02 * math.sin(k + i), y, z) for k, (z, y) in enumerate(over)]
        ring += [(at + px + 0.02 * math.sin(8 - k + i), y - 0.018 if abs(z) < 0.55 else y, z * 0.97) for k, (z, y) in enumerate(reversed(over))]
        rings.append(ring)
    out = [name(loft(n, rings, m), n)]
    return out


def bedding(seed):
    """What a man has left on his bunk: a rolled coat for a pillow, his blanket, his boots by it, a mess tin."""
    out = blanket(at=0.2 if seed else 0.32, wide=0.6 if seed else 0.46)
    s = 1 if seed else -1
    # The roll.
    rings = []
    for k, (z, r) in enumerate(((-0.4, 0.05), (-0.39, 0.085), (-0.2, 0.1), (0.05, 0.095), (0.25, 0.1), (0.39, 0.085), (0.4, 0.05))):
        rings.append([(-0.68 + math.cos(a) * r * 1.15 + 0.012 * math.sin(k * 2), 0.715 + r * 0.72 + math.sin(a) * r * 0.8, z) for a in [2 * math.pi * j / 10 for j in range(10)]])
    out.append(name(loft("roll", rings, "oxide_wool"), "roll"))
    for z in (-0.18, 0.2):
        out.append(ringed("roll strap", [(z - 0.014, 0.1), (z - 0.014, 0.108), (z + 0.014, 0.108), (z + 0.014, 0.1)], "leather", at=(-0.68, 0.787, 0), axis="z", sides=9))
    if seed:
        out.append(upright("mess tin", [(0.735, 0.07), (0.83, 0.075), (0.832, 0.066), (0.76, 0.06)], "steel", at=(0.76, 0, s * 0.2), sides=10))
    return out


def boots():
    """A pair of ankle boots side by side, toes to the room."""
    out = []
    for s in (-1, 1):
        x = s * 0.062
        def foot(z, w, y0, y1):
            return [(x - w, y0, z), (x - w * 0.95, y0 + (y1 - y0) * 0.6, z), (x - w * 0.5, y1, z), (x + w * 0.5, y1, z), (x + w * 0.95, y0 + (y1 - y0) * 0.6, z), (x + w, y0, z)]
        out.append(name(loft("boot", [foot(-0.12, 0.03, 0.012, 0.1), foot(-0.1, 0.038, 0.012, 0.13), foot(0.0, 0.038, 0.012, 0.12), foot(0.07, 0.046, 0.012, 0.075), foot(0.13, 0.044, 0.012, 0.06), foot(0.165, 0.025, 0.014, 0.04)], "leather_dark"), "boot"))
        out.append(upright("boot leg", [(0.09, 0.044), (0.2, 0.047), (0.21, 0.049), (0.205, 0.038), (0.12, 0.035)], "leather_dark", at=(x, 0, -0.065), sides=8))
        out.append(box("sole", (x - 0.043, 0, -0.125), (x + 0.043, 0.016, 0.15), "gap"))
    return out


def cot():
    """A bed of the dressing station, 2 by 1.1 m: an iron frame, a mattress under a sheet that hangs to the floor on
    both sides, a folded blanket at its foot."""
    x, z = 0.97, 0.5
    out = []
    for s, top in ((-1, 0.84), (1, 0.66)):
        for q in (-1, 1):
            out.append(pipe("cot leg", (s * x, 0, q * z), (s * x, top - 0.05, q * z), 0.02, "enamel", 7))
            out.append(upright("cot knob", [(top - 0.06, 0.02), (top - 0.045, 0.03), (top - 0.015, 0.03), (top, 0.012)], "brass", at=(s * x, 0, q * z), sides=7))
        for y in (top - 0.08, 0.5, 0.2):
            out.append(pipe("cot bar", (s * x, y, -z), (s * x, y, z), 0.014, "enamel", 6))
        for k in range(5):
            q = -0.36 + 0.18 * k
            out.append(pipe("cot rod", (s * x, 0.2, q), (s * x, top - 0.08, q), 0.008, "enamel", 5))
    # The bed itself and the sheet over it, in long folds down its sides.
    rings = []
    for i in range(11):
        px = -0.92 + 0.184 * i
        lap = 0.012 * math.sin(i * 1.9)
        hem = 0.13 + 0.025 * math.sin(i * 1.3)
        half = [(0.0, 0.7), (0.3, 0.7 - abs(lap)), (0.47, 0.67), (0.51, 0.6), (0.515 + lap, 0.4), (0.525 + lap * 1.8, hem)]
        rings.append([(px, y, -q) for q, y in reversed(half)] + [(px, y, q) for q, y in half[1:]])
    out.append(name(loft("sheet", rings, "sheet"), "sheet"))
    rings = []
    for px, h in ((-0.9, 0.03), (-0.87, 0.07), (-0.72, 0.085), (-0.58, 0.06), (-0.54, 0.02)):
        rings.append([(px, 0.69 + h * math.sin(a) ** 0.8 if 0 < a < math.pi - 1e-6 else 0.69, math.copysign(abs(math.cos(a)) ** 0.5, math.cos(a)) * 0.36) for a in [math.pi * k / 8 for k in range(9)]])
    out.append(name(loft("pillow", rings, "sheet"), "pillow"))
    for k in range(3):
        out.append(box("folded blanket", (0.42 + 0.01 * k, 0.695 + 0.034 * k, -0.42 + 0.01 * k), (0.84 - 0.012 * k, 0.727 + 0.034 * k, 0.42 - 0.015 * k), "blanket", 0.012))
    out.append(box("blanket stripe", (0.6, 0.796, -0.396), (0.64, 0.8, 0.392), "stripe"))
    out.append(name(loft("stain", [[(-0.1 + math.cos(a) * r, y, 0.12 + math.sin(a) * r * (0.7 + 0.25 * math.sin(a * 3))) for a in [2 * math.pi * k / 11 for k in range(11)]] for r, y in ((0.13, 0.6965), (0.12, 0.7055))], "blood"), "stain"))
    return out


def table():
    """A long table of planks, 2.4 by 1 m and 1 m high, a shelf of boxes under it."""
    rng = random.Random(8)
    x, h, z = 1.2, 1.0, 0.5
    out = [boards("table top", (-x, h, -z), (0, 0, 1), (1, 0, 0), (0, 1, 0), 5, 2 * z / 5, 2 * x, "deal", rng, gap=0.008, deep=0.02)]
    out.append(box("table edge", (-x, h - 0.06, -z), (x, h - 0.016, z), "deal", 0.008))
    for s in (-1, 1):
        out.append(box("table batten", (min(s * (x - 0.16), s * (x - 0.32)), h - 0.1, -z + 0.03), (max(s * (x - 0.16), s * (x - 0.32)), h - 0.06, z - 0.03), "deal_dark", 0.006))
        for q in (-1, 1):
            out.append(box("table leg", (min(s * (x - 0.18), s * (x - 0.3)), 0, min(q * (z - 0.06), q * (z - 0.18))), (max(s * (x - 0.18), s * (x - 0.3)), h - 0.08, max(q * (z - 0.06), q * (z - 0.18))), "deal_dark", 0.012))
            # Long rails under the top.
        out.append(box("table end rail", (min(s * (x - 0.2), s * (x - 0.28)), 0.2, -z + 0.1), (max(s * (x - 0.2), s * (x - 0.28)), 0.27, z - 0.1), "deal_dark", 0.006))
    for q in (-1, 1):
        out.append(box("table apron", (-x + 0.24, h - 0.24, min(q * (z - 0.09), q * (z - 0.125))), (x - 0.24, h - 0.06, max(q * (z - 0.09), q * (z - 0.125))), "deal", 0.008))
    out.append(boards("table shelf", (-x + 0.2, 0.29, -z + 0.1), (0, 0, 1), (1, 0, 0), (0, 1, 0), 4, (2 * z - 0.2) / 4, 2 * x - 0.4, "deal_dark", rng, gap=0.01, deep=0.02))
    out.append(box("shelf edge", (-x + 0.2, 0.255, -z + 0.1), (x - 0.2, 0.275, z - 0.1), "deal_dark"))
    # Boxes and a sack stowed on the shelf: it is cover, and looks it.
    for a, b, top, m in ((-0.88, -0.36, 0.66, "deal"), (-0.32, 0.24, 0.72, "deal_dark"), (0.62, 0.9, 0.6, "deal")):
        q = rng.uniform(0.31, 0.36)
        out.append(box("stowed", (a, 0.29, -q), (b, top, q), m, 0.01))
        out.append(box("stowed lid", (a - 0.008, top, -q - 0.008), (b + 0.008, top + 0.018, q + 0.008), m))
        for s in (-1, 1):
            for v in (0.3, 0.7):
                w = a + (b - a) * v
                out.append(box("stowed batten", (w - 0.025, 0.29, min(s * q, s * (q + 0.012))), (w + 0.025, top, max(s * q, s * (q + 0.012))), "deal_dark"))
    rings = []
    for y, w, d in ((0.29, 0.12, 0.2), (0.34, 0.165, 0.29), (0.5, 0.16, 0.3), (0.62, 0.12, 0.24), (0.68, 0.05, 0.08), (0.74, 0.07, 0.1)):
        rings.append([(0.43 + math.cos(a) * w * (1 + 0.05 * math.sin(3 * a + y * 9)), y, math.sin(a) * d) for a in [2 * math.pi * k / 10 for k in range(10)]])
    out.append(name(loft("stowed sack", rings, "canvas"), "stowed sack"))
    return out


def meal():
    """What a squad has left on a table: bread, wine, mugs, a candle in a bottle, a map and letters. Its foot is the
    table's top."""
    out = []
    # A round loaf, cut, and a slice by it.
    out.append(upright("loaf", [(0.0, 0.12), (0.02, 0.15), (0.06, 0.15), (0.1, 0.11), (0.118, 0.03)], "bread", at=(0.28, 0, 0.13), sides=11))
    for a in (0.5, 1.5):
        c, s = math.cos(a), math.sin(a)
        out.append(beam("loaf cut", (0.28 - c * 0.09, 0.106, 0.13 - s * 0.09), (0.28 + c * 0.09, 0.106, 0.13 + s * 0.09), 0.014, 0.018, "crust", (0, 1, 0)))
    out.append(put(box("slice", (-0.06, 0, -0.045), (0.06, 0.018, 0.045), "bread", 0.008), (0.52, 0, 0.24), 0.6))
    for x, z, m in ((0.72, -0.2, "bottle"), (0.86, 0.1, "wine")):
        out.append(upright("bottle", [(0, 0.038), (0.16, 0.039), (0.2, 0.026), (0.225, 0.014), (0.275, 0.0135), (0.28, 0.017), (0.29, 0.015)], m, at=(x, 0, z), sides=9))
        out.append(upright("label", [(0.055, 0.0395), (0.12, 0.0398)], "label", at=(x, 0, z), sides=9))
    for x, z in ((0.04, -0.25), (0.5, -0.05), (-0.55, 0.05)):
        out.append(upright("mug", [(0, 0.038), (0.085, 0.041), (0.087, 0.036), (0.025, 0.033)], "enamel", at=(x, 0, z), sides=9))
        out.append(name(rod("mug ear", [(x + 0.038, 0.07, z), (x + 0.068, 0.065, z), (x + 0.066, 0.025, z), (x + 0.037, 0.02, z)], 0.005, "enamel", sides=4, resolution=2), "mug ear"))
    # A candle in an empty bottle, the wax run down it.
    out.append(upright("bottle", [(0, 0.036), (0.13, 0.037), (0.17, 0.024), (0.2, 0.014), (0.215, 0.015)], "bottle", at=(-0.76, 0, 0.26), sides=8))
    out.append(upright("candle", [(0.17, 0.026), (0.2, 0.021), (0.22, 0.013), (0.29, 0.012), (0.294, 0.004)], "candle", at=(-0.76, 0, 0.26), sides=7))
    # A plan of the fort, its corners held, and letters.
    out.append(put(box("plan", (-0.21, 0.001, -0.15), (0.21, 0.004, 0.15), "paper"), (-0.72, 0, -0.18), 0.25))
    for a, b in (((-0.14, -0.06), (0.14, -0.06)), ((-0.14, 0.05), (0.12, 0.07)), ((-0.05, -0.1), (-0.05, 0.1)), ((0.08, -0.06), (0.1, 0.06))):
        out.append(put(beam("plan line", (a[0], 0.005, a[1]), (b[0], 0.005, b[1]), 0.012, 0.002, "ink", (0, 1, 0)), (-0.72, 0, -0.18), 0.25))
    for x, z, yaw in ((-0.24, 0.3, 0.4), (-0.18, 0.27, 1.0), (-0.36, -0.3, -0.3)):
        out.append(put(box("letter", (-0.055, 0.001, -0.08), (0.055, 0.005, 0.08), "paper"), (x, 0.002 * (yaw > 0.6), z), yaw))
    out.append(put(box("knife", (-0.09, 0.002, -0.009), (0.06, 0.007, 0.009), "steel"), (0.5, 0, 0.12), 0.9))
    out.append(put(box("knife grip", (0.05, 0.001, -0.012), (0.15, 0.018, 0.012), "walnut", 0.004), (0.5, 0, 0.12), 0.9))
    return out


def barricade():
    """Rough planks and railway timber thrown across a room: 2.8 m long, 1.02 m high, 0.48 m deep."""
    rng = random.Random(12)
    out = [box("barricade core", (-1.28, 0.02, -0.1), (1.28, 0.93, 0.1), "gap")]
    for s in (-1, 1):
        y = 0.03
        for i, high in enumerate((0.25, 0.23, 0.26, 0.22)):
            a, b = -1.38 + rng.uniform(0, 0.12), 1.38 - rng.uniform(0, 0.12)
            lean = rng.uniform(-0.018, 0.018)
            face = s * 0.135
            out.append(name(loft("barricade plank", [[(x, y + t * high + (lean if x > 0 else -lean) * 0.8, face + s * d) for t, d in ((0.02, -0.03), (0.05, 0.028), (0.95, 0.028), (0.98, -0.03))] for x in (a, a + 0.01, b)], "deal" if i % 2 else "deal_dark"), "barricade plank"))
            y += high - 0.005
        for q in (-0.86, 0.02 * s, 0.86):
            out.append(box("barricade upright", (q - 0.075, 0, min(s * 0.155, s * 0.235)), (q + 0.075, 1.0, max(s * 0.155, s * 0.235)), "prop", 0.012))
            out.append(bolts([(q + e, y, s * 0.235) for y in (0.14, 0.4, 0.62, 0.86) for e in (-0.03, 0.03)], (0, 0, s), 0.014))
    out.append(box("barricade top", (-1.33, 0.955, -0.16), (1.31, 1.015, 0.17), "deal", 0.012))
    return out


# ---- Overhead ----------------------------------------------------------------


def lantern():
    """The iron of a lantern, its hook at y 0, its glass from y -0.57 to -0.27."""
    out = [upright("lantern base", [(-0.64, 0.07), (-0.635, 0.092), (-0.6, 0.098), (-0.575, 0.092), (-0.565, 0.075)], "iron", sides=10)]
    out.append(upright("lantern roof", [(-0.275, 0.085), (-0.27, 0.112), (-0.255, 0.112), (-0.2, 0.06), (-0.185, 0.045), (-0.15, 0.045), (-0.14, 0.055), (-0.125, 0.05), (-0.11, 0.015)], "iron", sides=10))
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a) * 0.088, math.sin(a) * 0.088
        out.append(pipe("lantern bar", (c, -0.6, s), (c, -0.26, s), 0.007, "iron", 5))
    for y in (-0.49, -0.35):
        out.append(ringed("lantern ring", [(y - 0.006, 0.087), (y, 0.094), (y + 0.006, 0.087)], "iron", axis="y", sides=10))
    out.append(name(rod("lantern bail", [(-0.1, -0.245, 0), (-0.09, -0.1, 0), (-0.02, -0.03, 0), (0.02, -0.03, 0), (0.09, -0.1, 0), (0.1, -0.245, 0)], 0.006, "iron", sides=4, resolution=2), "lantern bail"))
    out.append(ringed("lantern hook", [(-0.006, 0.024), (0, 0.03), (0.006, 0.024), (0, 0.018)], "iron", at=(0, -0.015, 0), axis="z", sides=8))
    return out


def chain():
    """What it hangs by, a metre up from y 0: the game stretches it."""
    return [pipe("chain", (0, 0, 0), (0, 1, 0), 0.011, "iron", 6)]


def glass():
    return [upright("glass", [(-0.565, 0.05), (-0.54, 0.066), (-0.42, 0.074), (-0.31, 0.064), (-0.275, 0.05)], "glass", sides=10)]


def shore():
    """A pit prop against a gallery's wall, 2.66 m: a trunk with its bark off, on a foot, wedged under the cap."""
    rng = random.Random(21)
    rings = []
    for y, r in ((0.05, 0.092), (0.9, 0.086), (1.8, 0.083), (2.56, 0.078)):
        rings.append([(math.cos(a) * r * (1 + 0.04 * math.sin(a * 3 + y)) + 0.004 * math.sin(y * 2), y, 0.1 + math.sin(a) * r) for a in [2 * math.pi * k / 8 for k in range(8)]])
    out = [name(loft("shore", rings, "prop"), "shore")]
    out.append(box("shore foot", (-0.17, 0, 0.005), (0.17, 0.055, 0.215), "deal_dark"))
    for s in (-1, 1):
        out.append(name(loft("wedge", [[(s * 0.02, 2.56, 0.03), (s * 0.02, 2.6, 0.03), (s * 0.02, 2.6, 0.17), (s * 0.02, 2.56, 0.17)], [(s * 0.17, 2.56, 0.03), (s * 0.17, 2.64, 0.03), (s * 0.17, 2.64, 0.17), (s * 0.17, 2.56, 0.17)]], "end"), "wedge"))
    for y in (0.7, 1.75):
        a = rng.uniform(0.6, 2.5)
        out.append(turned("knot", [(0.0, 0.03), (0.012, 0.018)], "deal_dark", at=(0, 0, 0), axis="z", sides=5))
        put(out[-1], (math.cos(a) * 0.082, y, 0.1 + math.sin(a) * 0.082), math.pi / 2 - a)
    for s in (-1, 1):
        # An iron dog holds it to the cap.
        out.append(beam("dog", (s * 0.075, 2.36, 0.115), (s * 0.075, 2.72, 0.115), 0.018, 0.018, "iron", (1, 0, 0)))
    return out


def cap():
    """The beam over two props, a metre of it along z: the game stretches it."""
    return [box("cap", (-0.1, 0, -0.5), (0.1, 0.2, 0.5), "prop", 0.018)]


def water_pipe():
    """1.5 m of water pipe and telephone wire, 0.06 off the wall."""
    out = [pipe("water pipe", (-0.75, 0.035, 0.06), (0.75, 0.035, 0.06), 0.033, "iron", 6)]
    out.append(turned("pipe joint", [(0.46, 0.046), (0.54, 0.046)], "steel", at=(0, 0.035, 0.06), axis="x", sides=6))
    out.append(box("pipe clip", (-0.53, -0.005, 0), (-0.49, 0.09, 0.1), "iron"))
    out.append(pipe("telephone wire", (-0.75, -0.12, 0.02), (0.75, -0.12, 0.02), 0.007, "leather_dark", 4))
    out.append(upright("insulator", [(-0.14, 0.018), (-0.1, 0.014)], "label", at=(-0.74, 0, 0.022), sides=5))
    return out


# "Fine" here is what the game leaves out beyond some twenty metres (src/engine/render/far-shapes.ts):
# nothing under the fort's concrete casts a shadow.
SEEN_FROM_AFAR = {
    "rail board", "coat", "sleeve", "collar", "helmet", "brim", "bag", "flap", "bottle cloth", "rack post", "rack rail", "trough lip", "stock", "barrel",
    "sack", "case", "case side", "case end", "case lid",
    "bunk body", "bunk post", "bunk end", "bunk head", "head cap", "bunk rail", "bunk sill", "bunk stile", "locker", "mattress", "blanket", "roll",
    "cot leg", "cot bar", "sheet", "pillow", "folded blanket",
    "table top", "table edge", "table leg", "table apron", "table shelf", "shelf edge", "stowed", "stowed sack",
    "loaf", "bottle", "barricade core", "barricade plank", "barricade upright", "barricade top",
    "lantern base", "lantern roof", "lantern bar", "chain", "glass", "shore", "cap", "water pipe",
}


def build():
    colours()
    return split({
        "rail": rail(),
        "coat_a": coat(0),
        "coat_b": coat(1),
        "helmet": helmet(),
        "haversack": haversack(),
        "bidon": bidon(),
        "rack": rack(),
        "rifle": rifle(),
        "sack_a": sack(0),
        "sack_b": sack(1),
        "cartridges": cartridges(),
        "bunk": bunk(),
        "bedding_a": bedding(0),
        "bedding_b": bedding(1),
        "boots": boots(),
        "cot": cot(),
        "table": table(),
        "meal": meal(),
        "barricade": barricade(),
        "lantern": lantern(),
        "chain": chain(),
        "glass": glass(),
        "shore": shore(),
        "cap": cap(),
        "pipe": water_pipe(),
    }, SEEN_FROM_AFAR)


def finish(ob):
    # Damp and soot from the floor up.
    lay(ob, mud="#3d3528", mud_height=0.35, reach=0.2, deep=0.5, wear=0.3)
    # As in railway.py: the game lays its grain by where a face lies.
    for p in ob.data.uv_layers[0].data:
        p.uv = (0, 0)
