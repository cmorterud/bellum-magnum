"""The aeroplanes that pass over a battlefield, from drawings of the real ones:
one builder, a table of what sets each apart. Mostly seen from below and far
off, so all goes into the outline: how the wings stand to each other, the nose,
the shape of the tail. The middle of the length is the origin, as the game has
it (src/sky-plane-shape.ts); it draws the propeller itself."""
import math

from aeroplane import Wing, bar, flat, tube, untextured, wheel, wire
from kit import cut, loft, rod, turned
from vehicle import box, clip, finish as lay, name, paints, ringed, side

# z from the nose; half width, half height, middle; squareness (1 is round).
SLAB = [(0.9, 0.44, 0.48, 0, 0.6), (2.4, 0.45, 0.5, 0.0, 0.5), (3.9, 0.36, 0.42, 0.04, 0.5), (5.6, 0.18, 0.26, 0.1, 0.5), (7.05, 0.04, 0.15, 0.14, 0.6)]
SHARK = [(0.02, 0.3, 0.32, 0, 1), (0.5, 0.42, 0.46, 0, 1), (1.5, 0.46, 0.55, 0, 0.95), (2.7, 0.43, 0.55, 0, 0.95), (4.0, 0.33, 0.43, 0.05, 1), (5.4, 0.17, 0.28, 0.12, 1), (6.5, 0.04, 0.16, 0.16, 1)]
THIN = [(0.55, 0.45, 0.46, 0, 0.75), (1.7, 0.42, 0.47, 0, 0.5), (3.2, 0.3, 0.36, 0.04, 0.5), (4.9, 0.15, 0.22, 0.08, 0.5), (6.3, 0.03, 0.1, 0.1, 0.6)]
# A rudder with no fin before it, round as a comma, and two of the finned kind: (z, y) from its hinge.
COMMA = [(-0.22, 0.12), (-0.1, 0.48), (0.12, 0.66), (0.38, 0.62), (0.56, 0.38), (0.58, 0.06), (0.42, -0.2), (0.1, -0.3), (0, -0.1)]
TALL = [(0, -0.25), (0.4, -0.25), (0.6, -0.02), (0.6, 0.45), (0.45, 0.8), (0.2, 0.92), (0, 0.85)]
ROUND = [(0, -0.2), (0.35, -0.24), (0.55, 0.0), (0.56, 0.36), (0.38, 0.66), (0.12, 0.74), (0, 0.7)]

KINDS = {
    # The British two-seaters: the R.E.8 with its long upper wing and tall chimneys...
    "re8": dict(long=7.2, cloth="#5f5b3d", under="#c4b891", metal="#77766b", body=SLAB, nose="scoop", crew=(2.5, 3.75), marks="roundel",
        upper=(12.6, 1.75, 1.05, 1.15), lower=(9.4, 1.75, -0.5, 1.45), bays=(1.95, 3.9), tail=(1.9, 1.15), fin=0.55, rudder=TALL),
    # ... the B.E.2c, all linen, with equal wings...
    "be2c": dict(long=7.2, cloth="#cdc3a0", under="#d6cca8", metal="#8d8b80", body=SLAB, nose="pipes", crew=(2.3, 3.75), marks="roundel",
        upper=(11.6, 1.65, 1.1, 1.0), lower=(11.2, 1.65, -0.55, 1.4), bays=(2.2, 4.5), tail=(2.1, 1.25), fin=0.5, rudder=ROUND, skid=True),
    # ... and the Avro 504, with a turning engine and one long skid between its wheels.
    "avro504": dict(long=7.2, cloth="#d2c8a6", under="#d8ceac", metal="#9a9588", body=SLAB, nose="rotary", crew=(2.5, 3.75), marks="roundel",
        upper=(11.4, 1.6, 1.15, 1.05), lower=(11.2, 1.6, -0.6, 1.45), bays=(2.2, 4.5), tail=(1.9, 1.15), fin=0, rudder=COMMA, skid=True),
    "halberstadt": dict(long=7.2, cloth="#6f6a52", under="#a59a78", metal="#8b877a", body=SLAB, nose="spinner", crew=(2.45, 3.45), marks="cross",
        upper=(10.8, 1.65, 0.98, 1.1), lower=(10.2, 1.35, -0.5, 1.5), bays=(3.1,), tail=(1.8, 1.05), fin=0.75, rudder=ROUND),
    # The shark: a round body of ply, and struts in a V to a narrow lower wing.
    "albatros": dict(long=6.6, cloth="#6e5d4c", under="#a2926f", metal="#7b7a74", ply="#a37a43", body=SHARK, nose="spinner", crew=(2.75,), marks="cross",
        upper=(9.0, 1.5, 0.98, 0.95), lower=(8.7, 1.0, -0.62, 1.35), bays=(3.2,), vee=True, tail=(1.6, 1.25), fin=0.95, rudder=ROUND),
    "nieuport": dict(long=6.6, cloth="#c9c3a9", under="#d2ccb0", metal="#a4a39c", body=THIN, nose="rotary", crew=(2.55,), marks="cocarde",
        upper=(8.2, 1.35, 1.12, 0.85), lower=(7.4, 0.75, -0.5, 1.35), bays=(2.6,), vee=True, tail=(1.45, 0.95), fin=0, rudder=COMMA, gun=True),
    "eindecker": dict(long=6.6, cloth="#c4b896", under="#d0c5a2", metal="#8c8a83", body=THIN, nose="rotary", crew=(2.65,), marks="cross",
        mono=(9.5, 1.85, 0.12, 0.95), tail=(1.55, 0.95), fin=0, rudder=COMMA, gun=True),
}


def hoop(z, w, h, y, k, sides=14):
    a = [2 * math.pi * i / sides for i in range(sides)]
    return [(math.copysign(abs(math.cos(t)) ** k, math.cos(t)) * w, y + math.copysign(abs(math.sin(t)) ** k, math.sin(t)) * h, z) for t in a]


def make(kind):
    k = KINDS[kind]
    nose = -k["long"] / 2
    paints(
        cloth=(k["cloth"], "solid"),
        pale=(k["under"], "solid"),
        body=(k.get("ply", k["cloth"]), "solid"),
        cowl=(k["metal"], "metal"),
        blue=("#25346b", "solid"),
        white=("#ece9df", "solid"),
        red=("#b3261e", "solid"),
        black=("#1b1a18", "solid"),
        dark=("#1d1c1a", "solid"),
        steel=("#55585a", "metal"),
        iron=("#4b3b30", "metal"),
        wire=("#7c7e7c", "metal"),
        spruce=("#7a6242", "walnut"),
        leather=("#4a2f1c", "leather"),
        rubber=("#2a2826", "solid"),
        cover=("#a99a76", "solid"),
    )
    british = k["marks"] == "roundel"
    rings = tuple(zip(("blue", "white", "red") if british else ("red", "white", "blue"), (1, 0.68, 0.36)))
    out = []

    # ---- Body
    at = [(nose + z, w, h, y, q) for z, w, h, y, q in k["body"]]
    skin = name(loft("body", [hoop(*a) for a in at], "body"), "body")
    out.append(skin)

    def deck(z):
        for a, b in zip(at, at[1:]):
            if a[0] <= z <= b[0]:
                t = (z - a[0]) / (b[0] - a[0])
                return tuple(p + (q - p) * t for p, q in zip(a[1:4], b[1:4]))
        return at[-1][1:4]

    for z in k["crew"]:
        w, h, y = deck(nose + z)
        well = turned("cutter", [(y + h - 0.2, w * 0.62), (y + h + 0.4, w * 0.62)], "dark", at=(0, 0, nose + z), axis="y", sides=10)
        cut(skin, well)
        # A round edge of leather, and the man's head and shoulders.
        out.append(ringed("coaming", [(-0.02, w * 0.6), (-0.02, w * 0.74), (0.03, w * 0.74), (0.03, w * 0.6)], "leather", at=(0, y + h - 0.01, nose + z), axis="y", sides=10))
        out.append(turned("head", [(0, 0.05), (0.03, 0.12), (0.13, 0.145), (0.23, 0.11), (0.28, 0.02)], "leather", at=(0, y + h + 0.06, nose + z), axis="y", sides=8))
        out.append(turned("shoulders", [(-0.2, 0.26), (-0.02, 0.23), (0.06, 0.09)], "dark", at=(0, y + h + 0.03, nose + z), axis="y", sides=8))
    first = k["body"][0]
    if k["nose"] == "rotary":
        # A cowl like a horseshoe round the turning cylinders, which show below.
        z = nose + first[0]
        r = 0.5
        out.append(ringed("cowl", [(nose + 0.02, r * 0.7), (nose - 0.02, r * 0.86), (nose + 0.1, r), (z + 0.06, r), (z + 0.06, r - 0.03), (nose + 0.12, r - 0.04)], "cowl", axis="z", sides=20))
        out.append(turned("engine back", [(z - 0.12, 0.44), (z - 0.1, 0.44)], "dark", sides=12))
        for i in range(7):
            a = 2 * math.pi * i / 7 + 0.2
            out.append(tube("cylinder", (math.cos(a) * 0.1, math.sin(a) * 0.1, nose + 0.22), (math.cos(a) * 0.42, math.sin(a) * 0.42, nose + 0.22), 0.07, "steel", 6))
        out.append(turned("hub", [(nose - 0.12, 0.05), (nose - 0.08, 0.1), (nose + 0.3, 0.12)], "steel", sides=8))
    elif k["nose"] == "spinner":
        z = nose + first[0]
        if first[0] > 0.1:
            out.append(name(loft("cowl", [hoop(nose + 0.05, 0.3, 0.32, 0, 1), hoop(nose + 0.35, 0.4, 0.43, 0, 0.8), hoop(z + 0.03, first[1] + 0.01, first[2] + 0.01, 0, first[4])], "cowl"), "cowl"))
        out.append(turned("spinner", [(nose - 0.3, 0.02), (nose - 0.26, 0.12), (nose - 0.12, 0.23), (nose + 0.05, 0.29)], "cowl", sides=12))
        # The top of the engine stands out in the wind, with its pipe along the side.
        out.append(box("engine", (-0.11, 0.38, nose + 0.55), (0.11, 0.68, nose + 1.6), "iron", 0.02))
        out.append(tube("exhaust", (0.2, 0.58, nose + 0.6), (0.24, 0.6, nose + 1.75), 0.055, "iron", 6))
    else:
        z = nose + first[0]
        out.append(name(loft("cowl", [hoop(nose, 0.38, 0.4, 0, 0.7), hoop(nose + 0.12, 0.43, 0.46, 0, 0.6), hoop(z + 0.03, first[1] + 0.012, first[2] + 0.012, 0, first[4])], "cowl"), "cowl"))
        if k["nose"] == "scoop":
            # Air for the engine comes in at a big scoop on top; two chimneys carry its smoke over the wing.
            out.append(name(loft("scoop", [[(x * 0.24, y, nose + 0.35) for x, y in ((-1, 0.36), (1, 0.36), (1, 0.76), (-1, 0.76))], [(x * 0.2, y, nose + 1.35) for x, y in ((-1, 0.36), (1, 0.36), (1, 0.5), (-1, 0.5))]], "cowl"), "scoop"))
            out.append(box("scoop mouth", (-0.2, 0.46, nose + 0.335), (0.2, 0.72, nose + 0.36), "dark"))
            out += side([tube("chimney", (0.3, 0.42, nose + 1.05), (0.34, 1.35, nose + 1.3), 0.05, "iron", 6)])
        else:
            out += side([tube("exhaust", (0.42, 0.3, nose + 0.45), (0.44, 0.34, nose + 1.6), 0.05, "iron", 6)])
            for i in range(4):
                out += side([tube("cylinder", (0.12, 0.35, nose + 0.4 + i * 0.22), (0.24, 0.66, nose + 0.4 + i * 0.22), 0.07, "steel", 6)])
    if k.get("gun"):
        high = 1.42 if "upper" in k else 0.62
        out.append(tube("gun", (0, high, nose + 0.35), (0, high, nose + 1.5), 0.045, "black", 6))
        if "upper" in k:
            out += [tube("gun post", (0, k["upper"][2] + 0.08, nose + 1.15), (0, high, nose + 1.15), 0.025, "steel", 4), turned("drum", [(high + 0.03, 0.12), (high + 0.09, 0.12)], "black", at=(0, 0, nose + 1.25), axis="y", sides=10)]

    # ---- Wings
    def mark(w, x, r, over):
        return w.cross(x, r, "white", "black", over) if k["marks"] == "cross" else w.disc(x, r, rings, over, 16)

    german = k["marks"] == "cross"
    if "mono" in k:
        span, chord, y, z = k["mono"]
        half = span / 2
        out += Wing(-half, half, y, nose + z, chord, tip=0.35, wired=True, fine=False).make("cloth", "pale")
        w = Wing(-half, half, y, nose + z, chord, tip=0.35, wired=True, fine=False)
        for s in (-1, 1):
            out += mark(w, s * half * 0.72, 0.6, True) + mark(w, s * half * 0.72, 0.6, False)
        # The post above him, and one below, that the wires go to.
        top, low = (0, 1.15, nose + 1.7), (0, -0.95, nose + 1.6)
        out += side([bar("pylon", (0.2, 0.42, nose + 1.4), top, 0.03, 0.02, "steel"), bar("pylon", (0.2, 0.42, nose + 2.05), top, 0.03, 0.02, "steel")])
        out += side([wire(top, (x, y + 0.1, nose + z + d)) for x in (1.9, 3.6) for d in (0.25, 1.2)] + [wire(low, (x, y - 0.02, nose + z + d)) for x in (1.9, 3.6) for d in (0.25, 1.2)])
    else:
        (us, uc, uy, uz), (ls, lc, ly, lz) = k["upper"], k["lower"]
        uh, lh, rise = us / 2, ls / 2, 0.02
        tip = 1.3 if german and k.get("vee") else 0.6
        up = Wing(-uh, uh, uy, nose + uz, uc, rise=0.01, tip=tip, aileron=(uh * 0.55, uh - 0.6), wired=german, fine=False)
        low = Wing(-lh, lh, ly, nose + lz, lc, rise=rise, tip=min(tip, 0.7), wired=german, fine=False)
        out += up.make("cloth", "pale") + low.make("cloth", "pale")
        for s in (-1, 1):
            out += mark(up, s * uh * 0.76, uc * 0.38, True) + mark(low, s * lh * 0.74, lc * 0.4, False)
        each = []
        for i, x in enumerate(k["bays"]):
            u, d = uy + x * 0.01 + 0.02, ly + x * rise + 0.05
            fore, aft = nose + uz + uc * 0.13, nose + uz + uc * 0.68
            lf, la = nose + lz + lc * 0.16, nose + lz + lc * 0.7
            if k.get("vee"):
                foot = (x - 0.1, d, nose + lz + lc * 0.4)
                each += [bar("strut", foot, (x, u, fore), 0.05, 0.028, "spruce"), bar("strut", foot, (x, u, aft), 0.05, 0.028, "spruce")]
                lf = la = foot[2]
            else:
                each += [bar("strut", (x, d, lf), (x, u, fore), 0.05, 0.026, "spruce"), bar("strut", (x, d, la), (x, u, aft), 0.05, 0.026, "spruce")]
            inner = k["bays"][i - 1] if i else 0.42
            each += [wire((inner, ly + 0.06, lf), (x, u, fore)), wire((inner, uy, fore), (x, d, lf))]
        for z in (0.13, 0.68):
            each.append(bar("strut", (0.36, 0.36, nose + uz + uc * z + 0.12), (0.52, uy + 0.02, nose + uz + uc * z), 0.045, 0.022, "spruce"))
        out += side(each)

    # ---- Tail
    half, chord = k["tail"]
    end = nose + k["body"][-1][0]
    out += Wing(-half, half, 0.16, end - chord + 0.35, chord, tip=half * 0.75, wired=german, fine=False).make("cloth", "pale")
    hinge, base = end - 0.05, 0.2
    if k["fin"]:
        out.append(flat("fin", [(hinge - k["fin"] - 0.25, base), (hinge, base), (hinge, base + k["rudder"][-1][1]), (hinge - k["fin"] * 0.45, base + k["rudder"][-1][1] * 0.75)], 0.02, "body"))
    shape = [(hinge + z, base + y) for z, y in k["rudder"]]
    lo, hi = min(p[0] for p in shape), max(p[0] for p in shape)
    if german:
        out.append(flat("rudder", shape, 0.025, "white"))
        mid = (hinge + 0.28, base + 0.26)
        for m, a, b in (("black", 0.21, 0.05), ("black", 0.05, 0.21)):
            out.append(flat("tail cross", [(mid[0] - a, mid[1] - b), (mid[0] + a, mid[1] - b), (mid[0] + a, mid[1] + b), (mid[0] - a, mid[1] + b)], 0.032, m))
    else:
        for i, m in enumerate(("blue", "white", "red")):
            out.append(flat("rudder", clip(shape, 0, lo + (hi - lo) * i / 3, lo + (hi - lo) * (i + 1) / 3), 0.025, m))
    out.append(tube("tail skid", (0, 0.05, end - 0.3), (0, -0.32, end + 0.05), 0.028, "spruce", 4))
    # Its marks on the side of the body.
    if british or german:
        z = nose + k["body"][-2][0] - 0.75
        w, h, y = deck(z)
        for i, (m, q) in enumerate(rings if british else (("white", 1), ("black", 0.62))):
            d = turned("side mark", [(0, 0.24 * q), (0.012 + i * 0.006, 0.24 * q)], m, at=(w - 0.008, y, z), axis="x", sides=14 if british else 4)
            out += side([d])

    # ---- Wheels
    legs = [bar("leg", (0.36, -0.4, nose + 1.15), (0.7, -1.15, nose + 1.45), 0.045, 0.024, "spruce"), bar("leg", (0.36, -0.42, nose + 2.0), (0.7, -1.15, nose + 1.5), 0.045, 0.024, "spruce")]
    out += side(legs + wheel(0.78, -1.15, nose + 1.47, 1, 0.33))
    out.append(tube("axle", (-0.74, -1.15, nose + 1.47), (0.74, -1.15, nose + 1.47), 0.03, "steel", 5))
    if k.get("skid"):
        out += [name(rod("skid", [(0, -0.75, nose + 0.05), (0, -1.12, nose + 0.4), (0, -1.12, nose + 2.0)], 0.035, "spruce", sides=5, resolution=2), "skid"), tube("skid post", (0, -0.45, nose + 1.2), (0, -1.1, nose + 0.8), 0.025, "spruce", 4), tube("skid post", (0, -0.45, nose + 1.7), (0, -1.1, nose + 1.8), 0.025, "spruce", 4)]
    return {"aeroplane": out}


def finish(ob):
    lay(ob, mud_height=0, reach=0.5, deep=0.62, wear=0.1)
    untextured(ob)
