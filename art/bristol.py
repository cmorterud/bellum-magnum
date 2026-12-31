"""The Bristol F.2B Fighter, the two-seater a gunner rides over the field, from
drawings of the real one. Where the crew sit, and the hinges of what turns, are
those of src/flight/brisfit.ts. Groups: the body with its wings, the rudder and
elevator about their hinges, the propeller about its hub."""
import math

from aeroplane import Wing, bar, flat, propeller, strut, tube, untextured, wheel, wire
from kit import block, cut, loft, turned, use
from vehicle import box, clip, finish as lay, name, paints, ringed, side

TOP, LOW, CHORD, Z1, Z2 = 1.78, -0.92, 1.68, -1.98, -1.5
RISE = 0.03
UPPER = dict(x0=-5.95, x1=5.95, y=TOP, z=Z1, chord=CHORD, rise=RISE, aileron=(3.1, 5.3), rib=0.6)
LOWER = dict(UPPER, y=LOW, z=Z2)


def liveries(top="#5b5943", under="#cdbf98", rings=("#22315f", "#e9e4d6", "#a8261d")):
    paints(
        cloth=(top, "solid"),
        pale=(under, "solid"),
        ring1=(rings[0], "solid"),
        ring2=(rings[1], "solid"),
        ring3=(rings[2], "solid"),
        blue=("#22315f", "solid"),
        white=("#e9e4d6", "solid"),
        red=("#a8261d", "solid"),
        cowl=("#6d6f6e", "metal"),
        radiator=("#2a2c2d", "metal"),
        shutter=("#585b5b", "metal"),
        exhaust=("#5f4336", "metal"),
        black=("#1e1f1f", "metal"),
        steel=("#55585a", "metal"),
        wire=("#7c7e7c", "metal"),
        spruce=("#7a6242", "walnut"),
        inside=("#94805a", "solid"),
        frame=("#80592f", "walnut"),
        prop=("#66452a", "walnut"),
        brass=("#ab8544", "metal"),
        leather=("#4a2f20", "leather"),
        rubber=("#2f2c29", "solid"),
        cover=("#a99a76", "solid"),
        dial=("#141312", "solid"),
        glass=("#a9b6b4", "solid"),
    )


def back(z):
    """How the body tapers: half its width and height, and the middle of it."""
    t = max(0, (z + 1.4) / 5.9)
    return 0.47 * (1 - t) + 0.035 * t, 0.5 * (1 - t) + 0.1 * t, 0.26 * t


HUMP = [(-1.42, 0.14), (-0.9, 0.23), (-0.22, 0.3), (0.0, 0.3), (1.0, 0.22), (2.1, 0.17), (3.3, 0.08), (4.35, 0.0)]


def hump(z):
    for (a, p), (b, q) in zip(HUMP, HUMP[1:]):
        if z <= b:
            return p + (q - p) * (z - a) / (b - a)
    return 0


def section(z, grow=0.0):
    """Flat-sided, its lower edges just rounded, under a round deck."""
    w, h, y = back(z)
    w, h = w + grow, h + grow
    deck = y + h * 0.7
    low = [(-w, deck), (-w, y - h * 0.62), (-w * 0.8, y - h * 0.96), (-w * 0.3, y - h), (w * 0.3, y - h), (w * 0.8, y - h * 0.96), (w, y - h * 0.62), (w, deck)]
    arc = [(math.cos(a) * w, deck + math.sin(a) * hump(z)) for a in [math.pi * i / 8 for i in range(1, 8)]]
    return [(x, q, z) for x, q in low + arc]


def cowling():
    def hoop(z, w, h, k):
        return [(math.copysign(abs(math.cos(a)) ** k, math.cos(a)) * w, math.copysign(abs(math.sin(a)) ** k, math.sin(a)) * h, z) for a in [2 * math.pi * i / 20 for i in range(20)]]

    out = [
        name(loft("shell", [hoop(-3.13, 0.38, 0.42, 0.75), hoop(-3.07, 0.44, 0.48, 0.75), hoop(-2.9, 0.468, 0.505, 0.7)], "shutter"), "shell"),
        name(loft("cowl", [hoop(-2.9, 0.472, 0.51, 0.7), hoop(-2.2, 0.482, 0.515, 0.65), hoop(-1.38, 0.482, 0.515, 0.6)], "cowl"), "cowl"),
        name(loft("radiator", [hoop(-3.137, 0.35, 0.39, 0.75), hoop(-3.12, 0.35, 0.39, 0.75)], "radiator"), "radiator"),
    ]
    for i in range(-2, 3):
        out.append(box("shutter", (i * 0.135 - 0.02, -0.33, -3.165), (i * 0.135 + 0.02, 0.33, -3.137), "shutter"))
    for z in (-2.88, -2.05, -1.4):
        out.append(ringed("cowl strap", [(z - 0.025, 0.96), (z - 0.025, 1.0), (z + 0.025, 1.0), (z + 0.025, 0.96)], "steel", axis="z", sides=20))
        for v in out[-1].data.vertices:
            a = math.atan2(v.co.z, v.co.x)
            c, s = math.cos(a), math.sin(a)
            v.co.x = math.copysign(abs(c) ** 0.65, c) * 0.492
            v.co.z = math.copysign(abs(s) ** 0.65, s) * 0.525
    each = []
    for i in range(5):
        each.append(box("louvre", (0.47, 0.06, -2.72 + i * 0.13), (0.5, 0.3, -2.66 + i * 0.13), "shutter"))
    # The long pipe down the side, and the six stubs into it.
    each.append(tube("exhaust", (0.525, 0.2, -2.55), (0.56, 0.12, 0.35), 0.055, "exhaust", 8))
    each.append(tube("exhaust end", (0.525, 0.2, -2.62), (0.525, 0.2, -2.5), 0.03, "exhaust", 8, 0.056))
    for i in range(6):
        each.append(tube("stub", (0.44, 0.24, -2.42 + i * 0.17), (0.54, 0.19, -2.42 + i * 0.17), 0.034, "exhaust", 6))
    out += side(each)
    # The gun fires through a trough on top.
    out.append(tube("gun", (0, 0.5, -3.2), (0, 0.5, -1.4), 0.026, "black", 8))
    out.append(tube("gun jacket", (0, 0.5, -2.95), (0, 0.5, -1.5), 0.056, "black", 8))
    return out


def body():
    zs = [-1.4, -0.9, -0.22, 0.4, 1.06, 1.6, 2.15, 2.9, 3.6, 4.35]
    skin = name(loft("skin", [section(z) for z in zs], "cloth"), "skin")
    skin.data.materials.append(__import__("bpy").data.materials["inside"])
    use(skin, "SOLIDIFY", thickness=0.024, offset=-1, use_even_offset=True, material_offset=1)
    for z0, z1 in ((-0.1, 0.94), (1.14, 2.1)):
        w, h, y = back((z0 + z1) / 2)
        cut(skin, block("cutter", (-1, y + h * 0.78, z0), (1, 2, z1), "leather"))
    out = [skin]
    # The cloth is stitched along the longerons, and stands over each frame behind the crew.
    for z in (2.35, 2.9, 3.45, 3.95):
        w, h, y = back(z)
        out += side([box("frame line", (w - 0.004, y - h * 0.6, z - 0.018), (w + 0.007, y + h * 0.66, z + 0.018), "cloth")])
    for a, b in ((-0.12, 0.98), (1.1, 2.14)):
        edge = []
        for z0, z1 in zip([a, (a + b) / 2], [(a + b) / 2, b]):
            ends = []
            for z in (z0, z1):
                w, h, y = back(z)
                ends.append((w - 0.012, back((a + b) / 2)[2] + back((a + b) / 2)[1] * 0.79, z))
            edge.append(tube("coaming", *ends, 0.032, "leather", 6))
        out += side(edge)
    # Inside: the frame, varnished, and what the crew sit on.
    for z in (0.35, 0.98, 1.5, 2.0):
        w, h, y = back(z)
        out += side([box("frame", (w - 0.06, y - h * 0.9, z - 0.018), (w - 0.026, y + h * 0.68, z + 0.018), "frame")])
    out += side([tube("longeron", (0.405, 0.12, -0.1), (0.25, 0.26, 2.1), 0.017, "frame", 5), tube("longeron", (0.4, -0.24, -0.1), (0.25, -0.08, 2.1), 0.017, "frame", 5)])
    out.append(box("floor", (-0.24, -0.33, -0.1), (0.24, -0.31, 2.1), "frame"))
    out.append(box("pilot's seat", (-0.2, -0.05, 0.42), (0.2, 0.0, 0.84), "leather", 0.02))
    out.append(box("pilot's back", (-0.2, 0.0, 0.8), (0.2, 0.42, 0.85), "leather", 0.02))
    out.append(box("gunner's seat", (-0.13, 0.08, 1.2), (0.13, 0.12, 1.4), "leather", 0.015))
    out.append(box("dash", (-0.41, 0.2, -0.17), (0.41, 0.52, -0.14), "frame"))
    for x, y, r in ((-0.26, 0.4, 0.075), (-0.085, 0.43, 0.085), (0.1, 0.43, 0.085), (0.27, 0.4, 0.07)):
        out.append(turned("dial rim", [(-0.14, r + 0.012), (-0.128, r + 0.012)], "brass", at=(x, y, 0), sides=12))
        out.append(turned("dial", [(-0.13, r), (-0.125, r)], "dial", at=(x, y, 0), sides=12))
    out.append(tube("stick", (0, -0.31, 0.3), (0, 0.02, 0.24), 0.014, "black", 5))
    out.append(ringed("grip", [(-0.012, 0.035), (-0.012, 0.055), (0.012, 0.055), (0.012, 0.035)], "black", at=(0, 0.06, 0.24), axis="z", sides=8))
    # A small screen, and the ring and bead he aims by.
    out.append(name(loft("screen", [[(-0.19, 0.73, -0.27), (0.19, 0.73, -0.27), (0.19, 0.735, -0.26), (-0.19, 0.735, -0.26)], [(-0.14, 0.9, -0.18), (0.14, 0.9, -0.18), (0.14, 0.905, -0.17), (-0.14, 0.905, -0.17)]], "glass"), "screen"))
    out.append(ringed("ring sight", [(-0.004, 0.068), (-0.004, 0.078), (0.004, 0.078), (0.004, 0.068)], "black", at=(0, 0.96, -1.05), axis="z", sides=12))
    out.append(tube("ring post", (0, 0.68, -1.05), (0, 0.89, -1.05), 0.008, "black", 4))
    out.append(tube("bead", (0, 0.5, -1.9), (0, 0.965, -1.9), 0.008, "black", 4))
    # The gunner's cockpit is built up to take his ring.
    def oval(y, w, d):
        return [(math.cos(a) * w, y, 1.62 + math.sin(a) * d) for a in [2 * math.pi * i / 18 for i in range(18)]]

    wall = [oval(0.3, 0.27, 0.5), oval(0.45, 0.36, 0.5), oval(0.63, 0.44, 0.47), oval(0.63, 0.415, 0.445), oval(0.45, 0.335, 0.475), oval(0.3, 0.245, 0.475)]
    k = 18
    from kit import mesh_object

    faces = [(i * k + j, i * k + (j + 1) % k, ((i + 1) % 6) * k + (j + 1) % k, ((i + 1) % 6) * k + j) for i in range(6) for j in range(k)]
    out.append(name(mesh_object("gunner's wall", [p for r in wall for p in r], faces, "cloth"), "gunner's wall"))
    ring = [oval(0.62, 0.41, 0.44), oval(0.62, 0.465, 0.495), oval(0.665, 0.465, 0.495), oval(0.665, 0.41, 0.44)]
    faces = [(i * k + j, i * k + (j + 1) % k, ((i + 1) % 4) * k + (j + 1) % k, ((i + 1) % 4) * k + j) for i in range(4) for j in range(k)]
    out.append(name(mesh_object("gun ring", [p for r in ring for p in r], faces, "steel"), "gun ring"))
    for z in (1.4, 1.78):
        out += side([turned("drum", [(0.2, 0.09), (0.245, 0.09)], "black", at=(0, 0.2, z), axis="x", sides=10)])
    # Roundels on its sides, each a ring of the taper.
    w, h, y = back(2.75)
    for i, (m, r) in enumerate((("ring1", 0.25), ("ring2", 0.17), ("ring3", 0.09))):
        d = turned("side mark", [(0, r), (0.006 + i * 0.004, r)], m, axis="x", sides=18)
        for v in d.data.vertices:
            # As the side runs in toward the tail.
            v.co.x += w + 0.004 - (-v.co.y) * (0.435 / 5.9)
        from mathutils import Matrix

        d.data.transform(Matrix.Translation((0, -2.75, y)))
        out += side([d])
    return out


MARKS = (("ring1", 1), ("ring2", 0.68), ("ring3", 0.36))


def wings():
    out = []
    up, low = Wing(**UPPER), Wing(**LOWER)
    out += up.make("cloth", "pale") + low.make("cloth", "pale")
    for s in (-1, 1):
        out += up.disc(s * 4.5, 0.62, MARKS, True) + low.disc(s * 4.5, 0.62, MARKS, False)
    return out + side(rigging() + undercarriage()) + tail()


def rigging():
    """What holds the right wings: struts, and the wires that brace them."""
    each = []
    for x in (2.45, 4.75):
        u, d = TOP + x * RISE, LOW + x * RISE + 0.1
        for a, b in ((0.21, 0.22), (1.19, 1.2)):
            each += strut((x, d, Z2 + a), (x, u, Z1 + b))
        each.append(wire((x, d, Z2 + 0.2), (x, u, Z1 + 1.2)))
        inner = 0.45 if x == 2.45 else 2.45
        for dz in (0.21, 1.19):
            each.append(wire((inner, LOW + inner * RISE + 0.1, Z2 + dz), (x, u, Z1 + dz)))
            each.append(wire((x, d, Z2 + dz), (inner, TOP + inner * RISE, Z1 + dz)))
    horn = 3.1 + 2.2 * 0.36
    each.append(wire((horn, LOW + horn * RISE + 0.16, Z2 + 0.77 * CHORD), (horn, TOP + horn * RISE - 0.05, Z1 + 0.77 * CHORD)))
    each += strut((0.42, 0.4, -1.55), (0.62, TOP, Z1 + 0.22), 0.045) + strut((0.4, 0.42, -0.62), (0.62, TOP, Z1 + 1.2), 0.045)
    each += [bar("strut", (0.4, LOW + 0.1, -1.3), (0.37, -0.42, -1.4), 0.045, 0.022, "spruce"), bar("strut", (0.4, LOW + 0.1, -0.35), (0.35, -0.38, -0.3), 0.045, 0.022, "spruce")]
    return each


def undercarriage():
    each = [bar("leg", (0.42, LOW + 0.02, -1.35), (0.72, -1.42, -1.55), 0.055, 0.026, "spruce"), bar("leg", (0.42, LOW + 0.02, -0.65), (0.72, -1.42, -1.45), 0.055, 0.026, "spruce")]
    each += wheel(0.8, -1.42, -1.5, 1)
    return each + [tube("axle", (0, -1.42, -1.5), (0.74, -1.42, -1.5), 0.032, "steel", 6)]


def tail():
    out = Wing(-1.95, 1.95, 0.36, 3.28, 0.78, tip=0.7, rib=0.5).make("cloth", "pale")
    out += side([wire((1.4, 0.4, 3.7), (0.02, 1.02, 4.05)), wire((1.4, 0.35, 3.7), (0.05, 0.05, 4.0))])
    # Fin, and the skid under the tail.
    out.append(flat("fin", [(3.32, 0.4), (4.27, 0.33), (4.27, 1.1), (4.14, 1.12), (3.95, 1.03)], 0.02, "cloth"))
    out += [tube("skid", (0, 0.02, 3.95), (0, -0.38, 4.5), 0.03, "spruce", 5)]
    return out


def rudder():
    """About its hinge: three stripes, blue foremost."""
    shape = [(0, -0.3), (0.45, -0.32), (0.62, -0.2), (0.7, 0.1), (0.68, 0.42), (0.56, 0.72), (0.36, 0.9), (0.12, 0.94), (0, 0.86)]
    return [flat("rudder", clip(shape, 0, a, b), 0.02, m) for m, a, b in (("blue", 0, 0.24), ("white", 0.24, 0.47), ("red", 0.47, 0.71))]


def elevator(closed=False):
    out = []
    for a, b in ((0.12, 1.9), (-1.9, -0.12)):
        out += Wing(a, b, 0, 0.03, 0.52, tip=0.4, rib=0.45, closed=closed).make("cloth", "pale")
    return out


def build():
    liveries()
    return {"body": cowling() + body() + wings(), "rudder": rudder(), "elevator": elevator(), "propeller": propeller(1.45)}


def finish(ob):
    lay(ob, mud_height=0, reach=0.45, deep=0.6, wear=0.2)
    untextured(ob)
