"""Anzac Cove past the edge of the field: the Sphinx, the rock the men on the beach
steered by, and the small craft: steam pinnaces, the lighters they tow, and
pulling cutters. src/heat-and-sea.ts sails them. Bows toward +z, the water at y 0."""
import math

from far_kit import Far, finish, rough  # noqa: F401


def hull(f, long, beam, keel, side, bow=0.35, stern=0.72, role="paint", inside="wood", rake=0.5, sheer=0.35, floor=None, rail="trim"):
    """An open or a decked hull: a rounded side drawn in to the stem, its rail, and a floor (or deck) at `floor`."""
    n = 9
    rings, half = [], []
    for k in range(n):
        t = k / (n - 1)
        z = -long / 2 + long * t
        w = beam / 2 * (stern + (1 - stern) * min(1, t / 0.35)) if t < 0.35 else beam / 2 * (1 - max(0, (t - 1 + bow) / bow) ** 1.9)
        y = side + sheer * (2 * t - 0.9) ** 2 * (1 if t > 0.45 else 0.4)
        w = max(w, 0.05)
        half.append((z, w, y))
        rings.append([(0, keel, z), (w * 0.72, keel * 0.7, z), (w * 0.96, 0.02, z + rake * 0.4 * (t > 0.99)), (w, y, z + rake * (t > 0.99))])
    m = 4
    for s in (-1, 1):
        v = [(s * x, y, z) for r in rings for x, y, z in r]
        faces, shades = [], []
        for k in range(n - 1):
            for j in range(m - 1):
                a = k * m + j
                q = (a, a + 1, a + m + 1, a + m)
                faces.append(q[::-1] if s > 0 else q)
                shades.append((0.6, 0.75, 1.0)[j])
        f.emit(role, v, faces, shades)
        # Inside, and the rail along the top.
        v = [(s * (w - 0.06), y, z) for z, w, y in half] + [(s * (w - 0.1) * 0.9, floor, z) for z, w, y in half]
        faces = [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)]
        f.emit(inside, v, [q[::-1] if s < 0 else q for q in faces], [0.72] * (n - 1))
        for k in range(n - 1):
            (z0, w0, y0), (z1, w1, y1) = half[k], half[k + 1]
            f.beam(rail, (s * w0, y0 + 0.03, z0), (s * w1, y1 + 0.03, z1 + rake * (k == n - 2)), 0.13, 0.09, ends=False)
    z, w, y = half[0]
    f.flat(role, [(-w, y, z), (-w * 0.96, 0.02, z), (-w * 0.72, keel * 0.7, z), (0, keel, z), (w * 0.72, keel * 0.7, z), (w * 0.96, 0.02, z), (w, y, z)], 0.86)
    v = [(-(w - 0.1) * 0.9, floor, z) for z, w, y in half] + [((w - 0.1) * 0.9, floor, z) for z, w, y in half]
    f.emit(inside, v, [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)], [0.95] * (n - 1))
    return half


def pinnace():
    """A battleship's 50-foot steam pinnace, a third shorter: cabin aft, boiler and funnel amidships, a gun forward."""
    f = Far(141)
    hull(f, 9.6, 2.2, -0.6, 0.85, floor=0.7, inside="heart")
    f.box("trim", (0, 0.7, 0.55), (1.5, 0.75, 3.0))
    f.box("wood", (0, 1.45, 0.55), (1.7, 0.08, 3.2), bottom=True)
    f.lathe("metal", [(0, 0.27), (0.12, 0.23), (1.5, 0.23), (1.52, 0.29), (1.66, 0.29)], 9, (0, 1.5, 0.9))
    f.lathe("brass", [(0, 0.15), (0.4, 0.15), (0.55, 0.26)], 7, (0.42, 1.5, 0.0))
    f.box("trim", (0, 0.7, -2.6), (1.55, 0.95, 1.9))
    for s in (-1, 1):
        for z in (-3.1, -2.5, -1.9):
            f.box("dark", (s * 0.78, 1.1, z), (0.05, 0.34, 0.4))
        for z in (-0.4, 0.5, 1.4):
            f.box("dark", (s * 0.76, 1.0, z), (0.04, 0.28, 0.28))
    f.box("wood", (0, 1.65, -2.6), (1.75, 0.08, 2.1), bottom=True)
    f.box("cloth", (0, 2.35, -1.05), (1.7, 0.06, 1.3), bottom=True)
    for x in (-0.75, 0.75):
        for z in (-1.6, -0.5):
            f.beam("metal", (x, 0.8, z), (x, 2.36, z), 0.05)
    f.lathe("metal", [(0, 0.2), (0.55, 0.12)], 7, (0, 0.75, 3.1))
    f.beam("metal", (0, 1.38, 2.7), (0, 1.5, 4.1), 0.12)
    f.box("paint", (0, 1.2, 3.25), (0.75, 0.55, 0.06), tip=-0.15)
    f.beam("wood", (0, 1.5, 2.0), (0, 4.0, 2.0), 0.09)
    f.beam("wood", (0, 0.9, -4.7), (0, 2.4, -5.1), 0.05)
    f.flat("cloth", [(0, 1.75, -4.96), (0.02, 1.65, -5.9), (0.02, 2.25, -6.0), (0, 2.35, -5.1)])
    f.flat("cloth", [(0, 2.35, -5.1), (0.02, 2.25, -6.0), (0.02, 1.65, -5.9), (0, 1.75, -4.96)], 0.9)
    man(f, 0.0, 0.75, -0.9)
    man(f, 0.3, 0.75, 3.9, 0.8)
    return f.parts


def man(f, x, y, z, tall=1.0):
    """Somebody aboard: shoulders, arms at his work, and a cap. Nobody is ever nearer than the beach."""
    f.box("coal", (x, y, z), (0.34, 0.8 * tall, 0.24))
    f.box("paint", (x, y + 0.75 * tall, z), (0.46, 0.62 * tall, 0.27))
    for s in (-1, 1):
        f.beam("paint", (x + s * 0.27, y + 1.3 * tall, z), (x + s * 0.22, y + 0.95 * tall, z + 0.3), 0.13)
    f.box("heart", (x, y + 1.37 * tall, z), (0.19, 0.24, 0.21), top=1)
    f.lathe("trim", [(0, 0.13), (0.08, 0.16), (0.11, 0.1)], 7, (x, y + 1.58 * tall, z))


def lighter():
    """A flat, bluff-bowed lighter under tow, with stores and mules' fodder in her."""
    f = Far(142)
    hull(f, 10.4, 3.6, -0.55, 0.95, bow=0.26, stern=0.86, role="wood", inside="heart", floor=0.15, rake=0.25, sheer=0.25)
    for z in (-4.2, 3.4):
        f.box("wood", (0, 0.9, z), (2.7 if z < 0 else 1.9, 0.12, 1.1), bottom=True, shade=1.2)
        for x in (-0.7, 0.7):
            f.lathe("metal", [(0, 0.12), (0.35, 0.12), (0.36, 0.18), (0.42, 0.18)], 7, (x, 1.02, z))
    r = f.r
    for i in range(3):
        for j in range(4):
            z, x = -2.7 + j * 1.35, -0.84 + i * 0.84
            for k in range(1 + (i == 1) + (r.random() > 0.55)):
                kind = r.random()
                y = 0.15 + k * 0.6
                if kind < 0.55:
                    f.box("heart", (x, y, z), (0.78, 0.56, 1.1), yaw=0.12 * (r.random() - 0.5), shade=0.75 + 0.25 * r.random())
                elif kind < 0.8:
                    f.box("cloth", (x, y, z), (0.76, 0.5, 1.15), yaw=0.1 * (r.random() - 0.5), shade=0.9)
                else:
                    f.lathe("wood", [(0, 0.3), (0.3, 0.36), (0.6, 0.3)], 8, (x, y, z), shade=1.2)
    f.beam("wood", (-1.2, 0.98, -5.0), (-1.7, 1.25, -7.4), 0.12)
    man(f, -1.05, 0.98, -4.4)
    man(f, 0.8, 1.0, 3.5)
    return f.parts


def cutter():
    """A pulling boat lying off, her oars tossed in along the thwarts."""
    f = Far(143)
    hull(f, 6.4, 1.7, -0.4, 0.55, bow=0.42, stern=0.6, role="trim", inside="wood", floor=0.08, rake=0.35, rail="wood")
    for z in (-1.9, -0.8, 0.3, 1.4):
        f.box("heart", (0, 0.38, z), (1.2, 0.06, 0.3), bottom=True)
    f.box("heart", (0, 0.36, -2.7), (0.8, 0.06, 0.8), bottom=True)
    for k, x in enumerate((-0.5, -0.36, 0.34, 0.5)):
        f.beam("heart", (x, 0.5, -2.2 + 0.2 * k), (x * 0.8, 0.52, 2.0 + 0.1 * k), 0.07, shade=1.1)
        f.box("heart", (x, 0.48, -2.5 + 0.2 * k), (0.16, 0.05, 0.7), bottom=True, shade=1.1)
    f.box("trim", (0, 0.1, -3.3), (0.06, 0.75, 0.35))
    return f.parts


def sphinx():
    """A knife edge of pale clay, rain-cut into flutes, over a fan of its own scree. Its long way is x, the sea at -x."""
    f = Far(144)
    sides, levels = 56, 13
    marks = ((-14, 7), (-10.5, 11), (-8, 10), (-5.4, 17.5), (-3.6, 15.4), (-1.2, 21), (1.2, 24.5), (2.8, 23), (4.2, 17), (6.5, 16), (8, 11.5), (11, 9.5), (15, 5))

    def ridge(x):
        for (a, p), (b, q) in zip(marks, marks[1:]):
            if x <= b:
                return p + (q - p) * max(0, (x - a) / (b - a))
        return marks[-1][1]

    v, faces, s, pale = [], [], [], []
    for k in range(levels):
        t = k / (levels - 1)
        flare = max(0, 1 - t / 0.3)
        for j in range(sides):
            a = 6.2832 * j / sides
            c, d = math.cos(a), math.sin(a)
            # Flutes: deepest half way up the cliff, gone in the scree.
            cut = max(0, rough(j * 0.52, t * 1.6, 3)) * 0.5 + 0.22 * (j % 3 == 0)
            cut *= min(1, max(0, (t - 0.14) * 4)) * (1.15 - t * 0.6)
            ledge = 0.07 * (k % 3 == 1) * (t > 0.3)
            long = 11.2 + 3 * flare - 1.4 * t
            deep = (4.7 + 3.2 * flare) * (1 - 0.86 * max(0, t - 0.25) / 0.75) + 0.25
            x = c * long * (1 - 0.12 * cut + ledge * 0.4)
            z = d * deep * (1 - 0.42 * cut + ledge) + 0.9 * rough(x * 0.3, t * 2, 8) * t
            h = ridge(x)
            y = h * (0.42 * t / 0.3 if t < 0.3 else 0.42 + 0.58 * (t - 0.3) / 0.7) + (0.5 * rough(j * 0.9, k, 4) if 0 < k < levels - 1 else 0)
            v.append((x, y - 7 * (k == 0), z))
            pale.append(1 - 0.55 * cut)
    for k in range(levels - 1):
        for j in range(sides):
            n = (j + 1) % sides
            a, b = k * sides + j, k * sides + n
            faces.append((a, a + sides, b + sides, b))
            band = (1.0, 0.9, 1.06, 0.95)[k % 4] if k > 3 else 0.84 + 0.03 * k
            s.append(band * (pale[a] + pale[b] + pale[a + sides] + pale[b + sides]) / 4)
    cut = (len(faces) // (levels - 1)) * 3
    f.emit("earth", v, faces[:cut], s[:cut])
    f.emit("trim", v, faces[cut:], s[cut:])
    # The two sides of the top edge meet along the ridge.
    top = (levels - 1) * sides
    half = sides // 2
    f.emit("trim", v, [(top + j, top + (sides - j) % sides, top + (sides - j - 1) % sides, top + j + 1) for j in range(half)], [1.05] * half)
    return f.parts


def build():
    return {"pinnace": pinnace(), "lighter": lighter(), "cutter": cutter(), "sphinx": sphinx()}
