"""What a soldier wears on his head and hangs about him: helmets, hats, pouches,
bags, bottles and each class's own piece. src/soldier-kit-models.ts puts them on.

Two sorts. One fills the box of the shape made in code that it takes the place
of (`box`), so it goes wherever that one went. The other is made where it is
worn, in the man's own chest or hip space, in layers of one colour each, and
says in its file where it lies.

The comic look flattens fine detail, so each is its outline first: a visor
stepped up from the skirt, a brim pinned to the crown, lids that stand proud."""
import math

import bpy
import numpy as np
from mathutils import Vector

from glbfile import Glb
from kit import to_blender
from kit_shapes import TAU, Shape, bag, block, bump, ease, lathe, rows_of, slab, tree_of, tube, turn

FRONT, RIGHT, BACK, LEFT = 1.5 * math.pi, 0.0, 0.5 * math.pi, math.pi


def off(a, b):
    """How far heading `a` is from `b`, 0 to pi."""
    return abs((a - b + math.pi) % TAU - math.pi)


def dome(w, d, top, base, steps, square=2.0):
    """Rings of half an egg, from the crown to its foot."""
    out = []
    for i in range(steps + 1):
        t = i / steps * math.pi / 2
        out.append((w * math.sin(t) ** (2 / square), d * math.sin(t) ** (2 / square), base + (top - base) * math.cos(t) ** (2 / square)))
    return out


def lined(rings, cols, dark, top=False):
    """Rings from the crown down and back up inside, closed in there: without that, whoever looks up under the brim sees the sky through it."""
    s = lathe(rings, cols, dark=dark)
    if top:
        s.cap(0, cols, True)
    s.cap((len(rings(0.0)) - 1) * cols, cols, False, 0.4)
    return s


# --- Steel helmets, in the box of the shell made in code -------------------


def stahlhelm(near):
    """M1916: a deep dome, a visor that juts level in front, and from the temples
    back a skirt a step lower, flared over the ears and neck. A lug on each temple."""
    cols, steps = (26, 5) if near else (12, 3)
    crown = dome(0.163, 0.186, 0.968, 0.832, steps, 2.25)

    def rings(a):
        ahead = 1 - ease(0.72, 1.06, off(a, FRONT))
        behind = 1 - ease(0.5, 1.7, off(a, BACK))
        foot = 0.782 * ahead + (1 - ahead) * (0.752 - 0.026 * behind)
        out = 0.05 * ahead * (0.55 + 0.45 * math.cos(off(a, FRONT) * 1.4)) + (1 - ahead) * (0.021 + 0.03 * behind)
        wall = [(0.165 + out * k, 0.188 + out * k, 0.832 + (foot - 0.832) * h) for h, k in ((0.45, 0.1), (0.8, 0.5), (1, 1))]
        w, d, y = wall[-1]
        return [*crown, *wall, (w - 0.007, d - 0.007, y - 0.004), (0.15, 0.172, 0.8), (0.105, 0.12, 0.84)]

    n = steps + 4
    s = lined(rings, cols, lambda r: 0.45 if r >= n else 1.0)
    if near:
        for side in (-1, 1):
            s.add(tube([(0, 0, 0), (side * 0.03, 0, 0)], [0.017, 0.013], 7), at=(side * 0.152, 0.842, -0.062))
    return s


def painted(near):
    """The patches of a stahlhelm painted in 1918: broad ragged fields lying on the steel."""

    def on(a, t):
        """The dome at heading `a`, `t` from its crown (0) down to its foot (1) and on down the wall."""
        k = min(t, 1) * math.pi / 2
        out = 0.005 + 0.02 * max(0, t - 1)
        w, d = (r * math.sin(k) ** (2 / 2.25) + out for r in (0.163, 0.186))
        return Vector((w * math.cos(a), 0.832 + 0.136 * max(0, math.cos(k)) ** (2 / 2.25) + out * math.cos(k) - 0.08 * max(0, t - 1), d * math.sin(a)))

    spokes = 9 if near else 6
    fields = {"helmet paint patch": ((0.55, 0.72, 0.4), (3.0, 0.62, 0.42), (4.75, 0.8, 0.3)), "helmet paint patch rust": ((1.7, 0.85, 0.36), (5.85, 0.78, 0.34), (3.95, 0.86, 0.24), (1.2, 0.12, 0.26))}
    out = {}
    for name, spots in fields.items():
        s = Shape()
        for i, (a, t, size) in enumerate(spots if near else spots[:3]):
            # A flat map of the dome round this place, so that a field by the crown keeps its shape.
            x, z = t * math.cos(a), t * math.sin(a)

            def at(c, r):
                turned = TAU * c / spokes
                reach = size * (1 + 0.24 * math.sin(2 * turned + i * 2.3) + 0.14 * math.sin(5 * turned + i)) * r
                px, pz = x + reach * math.cos(turned), z + reach * 0.8 * math.sin(turned)
                return on(math.atan2(pz, px), min(1.12, math.hypot(px, pz)))

            first = s.grid(lambda c, r: at(c, (r + 1) / 2), spokes, 1)
            s.cap(first, spokes, True)
        out[name] = s
    return out


def brodie(near):
    """Mk I: a flat-topped bowl, a sharp crease, and a wide brim that dips at the sides and is rolled at its edge."""
    cols, steps = (24, 5) if near else (12, 3)
    bowl = dome(0.146, 0.156, 0.88, 0.764, steps, 2.25)

    def rings(a):
        dip = 0.014 * math.cos(2 * a)
        brim = [(0.158, 0.17, 0.754), (0.2, 0.216, 0.74 - 0.4 * dip), (0.232, 0.248, 0.722 - dip)]
        w, d, y = brim[-1]
        edge = [(w + 0.004, d + 0.004, y - 0.009), (w - 0.008, d - 0.008, y - 0.012)] if near else [(w - 0.005, d - 0.005, y - 0.012)]
        return [*bowl, *brim, *edge, (0.15, 0.162, 0.738), (0.105, 0.115, 0.79)]

    last = steps + 3 + (2 if near else 1)
    s = lined(rings, cols, lambda r: 0.45 if r >= last - 1 else 0.86 if r == steps else 1.0)
    if near:
        s.add(lathe(lambda a: [(0, 0, 0.01), (0.012, 0.012, 0.006), (0.015, 0.015, -0.004)], 7), at=(0, 0.877, -0.0))
    return s


def adrian(near):
    """M1915: a round skull, a bead where it meets a narrow brim, a peak over the eyes and a longer one down the neck; the bomb badge in front."""
    cols, steps = (24, 5) if near else (12, 3)
    skull = dome(0.147, 0.168, 0.938, 0.79, steps, 2.1)

    def rings(a):
        ahead, behind = (max(0, math.cos(off(a, way))) ** 1.6 for way in (FRONT, BACK))
        reach = 0.02 + 0.034 * ahead + 0.044 * behind
        drop = 0.008 + 0.024 * ahead + 0.05 * behind
        bead = [(0.153, 0.174, 0.779), (0.149, 0.17, 0.77)] if near else [(0.15, 0.171, 0.774)]
        rim = [(0.149 + reach * k, 0.17 + reach * k, 0.768 - drop * k**1.5) for k in ((0.5, 1) if near else (1,))]
        w, d, y = rim[-1]
        return [*skull, *bead, *rim, (w - 0.007, d - 0.007, y - 0.007), (0.14, 0.158, 0.757), (0.1, 0.112, 0.8)]

    last = steps + (5 if near else 3)
    s = lined(rings, cols, lambda r: 0.45 if r >= last else 1.0)
    if near:
        # A bursting bomb: a ball, its flame drawn to a point.
        flame = [(-0.013, -0.02), (0.013, -0.02), (0.022, -0.004), (0.017, 0.014), (0.004, 0.042), (-0.017, 0.014), (-0.022, -0.004)]
        s.add(slab(flame, 0.014, back=False), at=(0, 0.818, -0.167), rot=(14, 180, 0))
    return s


def adrian_crest(near):
    """The comb: a pressed ridge from brow to nape, highest over the crown."""
    n = 10 if near else 6
    s = Shape()
    rows = []
    for i in range(n + 1):
        t = (i / n - 0.5) * 2.5
        proud = 0.008 + 0.024 * ease(1.25, 0.75, abs(t))
        for_y, for_z = math.cos(t), math.sin(t)
        foot, top = 0.996, 1.0
        y, z = 0.79 + 0.148 * for_y, 0.169 * for_z
        rows.append([(-0.016, y * foot + 0.79 * (1 - foot), z * foot), (-0.006, y + proud * for_y, z + proud * for_z * top), (0.006, y + proud * for_y, z + proud * for_z * top), (0.016, y * foot + 0.79 * (1 - foot), z * foot)])
    s.grid(lambda c, r: rows[r][3 - c], 3, n, around=False)
    return s


# --- Hats -----------------------------------------------------------------


def hat(crown, brim, cols, pinned=False, inner=(0.115, 0.125, 0.775)):
    """One skin: the crown's rings, the brim's top out to its edge and back under it."""

    def rings(a):
        top = crown(a)
        out = brim(a)
        # Where the brim is folded up, its underside is the outside.
        fold = 1 - ease(0.5, 1.25, off(a, LEFT)) if pinned else 0
        under = [(w - 0.004 + 0.014 * fold, d - 0.004 + 0.012 * fold, y - 0.009 * (1 - fold)) for w, d, y in out[::-1]]
        return [*top, *out, *under, inner]

    n = len(crown(0.0)) + len(brim(0.0))
    return lined(rings, cols, lambda r: 0.62 if r >= n else 1.0, top=True)


def band(w, d, y0, y1, cols, out=0.006, wave=0.0):
    """A cloth band round a hat."""
    return lathe(lambda a: [(w - 0.004, d - 0.004, y1 + wave * math.sin(2 * a)), (w + out, d + out, y1 - 0.004 + wave * math.sin(2 * a)), (w + out + 0.002, d + out + 0.002, y0 + 0.004), (w, d, y0)], cols)


def slouch(near):
    """The Australian's felt hat: a crown dented lengthwise and pinched in front, and the brim's left side pinned up against it."""
    cols = 24 if near else 12

    def crown(a):
        c, s = math.cos(a), math.sin(a)
        pinch = 1 - 0.13 * bump(off(a, FRONT) - 0.62, 0.34)
        # The top dips along the middle from front to back.
        rim = 0.912 + 0.012 * abs(c) + 0.008 * max(0, -s)
        return [(0.012, 0.09, 0.882), (0.06, 0.112, 0.89), (0.104 * pinch, 0.13 * pinch, rim), (0.132 * pinch, 0.148 * pinch, rim - 0.02), (0.147, 0.158, 0.83), (0.151, 0.163, 0.768)]

    def brim(a):
        up = 1 - ease(0.5, 1.25, off(a, LEFT))
        out = []
        for k in (0.25, 0.62, 1) if near else (0.4, 1):
            w, d, y = 0.151 + 0.112 * k, 0.163 + 0.125 * k, 0.762 - 0.014 * k * k + 0.02 * k * max(0, math.cos(2 * a)) * (1 - up)
            # Folded up: it stands close to the crown instead of reaching out.
            w = w * (1 - up) + (0.158 + 0.026 * math.sin(k * 2.2)) * up
            d = d * (1 - up) + (0.17 + 0.07 * k) * up
            y = y * (1 - up) + (0.765 + 0.122 * k) * up
            out.append((w, d, y))
        return out

    s = hat(crown, brim, cols, True)
    badge = Shape()
    if near:
        # The rising sun: a fan of rays.
        rays = [(0.03, -0.012)]
        for i in range(9):
            a = math.pi * i / 8
            r = 0.034 if i % 2 == 0 else 0.024
            rays.append((r * math.cos(a), r * math.sin(a)))
        rays.append((-0.03, -0.012))
        badge.add(slab(rays, 0.008, back=False), at=(-0.202, 0.836, 0), rot=(0, -90, 0))
    return {"hat crown": s, "hat puggaree": band(0.151, 0.162, 0.768, 0.806, cols), **({"hat badge": badge} if near else {})}


def squeezer(near):
    """The New Zealander's: four dents run up the crown to a peak, over a flat wide brim."""
    cols = 24 if near else 12

    def crown(a):
        out = []
        for k in (0, 0.18, 0.42, 0.7, 1) if near else (0, 0.4, 1):
            r = 0.014 + 0.136 * k**0.72
            dent = 1 - 0.22 * bump(k - 0.36, 0.22) * (0.5 + 0.5 * math.cos(4 * a))
            out.append((r * dent, (r + 0.01) * dent, 0.968 - 0.2 * k))
        return out

    def brim(a):
        return [(0.15 + 0.125 * k, 0.16 + 0.125 * k, 0.762 - 0.012 * k + 0.012 * k * math.cos(2 * a)) for k in ((0.5, 1) if near else (1,))]

    return {
        "hat crown": hat(crown, brim, cols),
        "hat puggaree": band(0.149, 0.159, 0.768, 0.808, cols),
        **({"hat flash": band(0.153, 0.163, 0.782, 0.794, cols)} if near else {}),
    }


def kabalak(near):
    """Cloth wound round a frame: bands that cross in front and lap one over the other, a tail of it hanging behind."""
    cols = 24 if near else 12

    def rings(a):
        out = []
        n = 7 if near else 4
        for i in range(n + 1):
            k = i / n
            t = 0.12 + (math.pi / 2 - 0.12) * k
            w, d, y = 0.148 * math.sin(t) ** 0.8, 0.158 * math.sin(t) ** 0.8, 0.752 + 0.188 * math.cos(t) ** 0.85
            out.append((w, d, y))
        return [*out, (0.15, 0.162, 0.742), (0.11, 0.12, 0.77)]

    s = lined(rings, cols, lambda r: 0.55 if r > 7 else 1.0, top=True)
    wraps = Shape()
    for i, (y, lean, wide) in enumerate(((0.772, 1, 0.024), (0.806, -1, 0.023), (0.84, 1, 0.021), (0.872, -1, 0.018)) if near else ((0.786, 1, 0.03), (0.846, -1, 0.026))):
        t = math.acos(min(1, ((y - 0.752) / 0.188) ** (1 / 0.85)))
        w, d = 0.148 * math.sin(t) ** 0.8, 0.158 * math.sin(t) ** 0.8

        def ring(a, w=w, d=d, y=y, lean=lean, wide=wide):
            # Crossing over the brow, so the bands make a V there.
            rise = lean * 0.016 * math.cos(a) + 0.012 * bump(off(a, FRONT), 0.5)
            shrink = 0.35 * rise
            return [(w - 0.034 - shrink, d - 0.034 - shrink, y + wide + rise), (w + 0.009 - shrink, d + 0.009 - shrink, y + wide * 0.62 + rise), (w + 0.013, d + 0.013, y - wide * 0.6 + rise), (w, d, y - wide + rise)]

        wraps.add(lathe(ring, cols, dark=lambda r: 1.0 if r < 2 else 0.7))
    if near:
        wraps.add(slab([(-0.035, -0.05), (0.032, -0.066), (0.026, 0.02), (-0.026, 0.02)], 0.01), at=(0.01, 0.762, 0.166), rot=(14, 0, 0))
    return {"kabalak": s, "kabalak wrap": wraps}


def service_cap(near):
    """1914: a stiff crown wider than its band, standing up in front and sagging behind; a leather peak and a strap over it."""
    cols = 24 if near else 12

    def rings(a):
        ahead = 0.5 + 0.5 * math.cos(off(a, FRONT))
        y = 0.846 + 0.034 * ahead
        return [(0.06, 0.07, y + 0.004), (0.135, 0.15, y + 0.002), (0.16, 0.176, y - 0.01), (0.158, 0.174, y - 0.024), (0.141, 0.152, 0.79), (0.139, 0.15, 0.758), (0.11, 0.12, 0.775)]

    crown = lined(rings, cols, lambda r: 0.55 if r == 5 else 1.0, top=True)
    peak = Shape()
    n = 10 if near else 6
    rows = []
    for i in range(n + 1):
        a = FRONT + (i / n - 0.5) * 2.0
        out = 0.062 * math.cos((i / n - 0.5) * math.pi) ** 0.7
        c, s = math.cos(a), math.sin(a)
        rows.append([(0.14 * c, 0.778, 0.151 * s), ((0.142 + out * 0.6) * c, 0.77, (0.153 + out * 0.6) * s), ((0.142 + out) * c, 0.752, (0.153 + out) * s), ((0.139 + out) * c, 0.745, (0.15 + out) * s), (0.136 * c, 0.764, 0.147 * s)])
    peak.grid(lambda c, r: rows[c][r], n, 4, around=False)
    out = {"cap crown": crown, "cap band": band(0.141, 0.152, 0.76, 0.794, cols, 0.004), "cap peak": peak}
    if near:
        # Its strap, buttoned at both ends over the peak.
        peak.add(tube([((0.148) * math.cos(a), 0.77 + 0.006 * math.cos(2 * (a - FRONT)), 0.16 * math.sin(a)) for a in (FRONT + (i / 8 - 0.5) * 2.5 for i in range(9))], 0.007, 4, flat=0.7))
        shield = [(-0.018, -0.02), (0.018, -0.02), (0.022, 0.006), (0.012, 0.016), (0, 0.026), (-0.012, 0.016), (-0.022, 0.006)]
        out["cap badge"] = Shape().add(slab(shield, 0.01, back=False), at=(0, 0.808, -0.163), rot=(8, 180, 0))
    return out


def pickelhaube(near):
    """1914, under its cloth cover: a tall leather dome, a peak before and one behind, a spike on its foot."""
    cols, steps = (24, 5) if near else (12, 3)
    skull = dome(0.148, 0.172, 0.944, 0.782, steps, 2.2)

    def rings(a):
        ahead, behind = (max(0, math.cos(off(a, way))) ** 1.3 for way in (FRONT, BACK))
        reach, drop = 0.006 + 0.052 * ahead + 0.046 * behind, 0.01 + 0.03 * ahead + 0.038 * behind
        w, d, y = 0.15 + reach, 0.174 + reach, 0.762 - drop
        return [*skull, (0.151, 0.175, 0.764), (0.15 + reach * 0.55, 0.174 + reach * 0.55, 0.762 - drop * 0.4), (w, d, y), (w - 0.006, d - 0.006, y - 0.007), (0.144, 0.166, 0.75), (0.105, 0.12, 0.79)]

    s = lined(rings, cols, lambda r: 0.45 if r >= steps + 4 else 1.0)
    spike = lathe(lambda a: [(0.004, 0.004, 0.1), (0.011, 0.011, 0.05), (0.015, 0.015, 0.026), (0.03, 0.03, 0.02), (0.04, 0.04, 0.0), (0.042, 0.042, -0.012)], 8 if near else 5)
    s.add(spike, at=(0, 0.944, -0.002))
    out = {"pickelhaube": s}
    if near:
        number = Shape()
        for x, tall in ((-0.014, 0.044), (0.014, 0.044)):
            number.add(slab([(x - 0.007, -tall / 2), (x + 0.007, -tall / 2), (x + 0.007, tall / 2), (x - 0.007, tall / 2)], 0.008, back=False), at=(0, 0.832, -0.171), rot=(-12, 180, 0))
        out["pickelhaube regiment number"] = number
    return out


def hood(near):
    """A sniper's sacking hood: pulled forward over the brow, its peak fallen back, lying in torn folds on the shoulders; strips of rag sewn on."""
    cols, rows = (18, 10) if near else (10, 6)
    wide = ((0, 0.03), (0.08, 0.085), (0.2, 0.135), (0.36, 0.165), (0.52, 0.168), (0.66, 0.158), (0.8, 0.185), (1, 0.235))

    def through(k):
        for (a, p), (b, q) in zip(wide, wide[1:]):
            if k <= b:
                return p + (q - p) * ease(a, b, k)
        return wide[-1][1]

    def at(c, r, out=0.0):
        k = r / rows
        # Shut over the brow, open below it.
        gap = 0.72 * ease(0.2, 0.4, k) * (1 - 0.35 * ease(0.62, 0.9, k))
        a = FRONT + gap + (TAU - 2 * gap) * c / cols
        w = through(k) + out
        w *= 1 + 0.05 * math.sin(a * 5 + k * 6) * ease(0.3, 0.7, k)
        y = 0.965 - 0.55 * k + (0.03 * math.sin(c * 2.7) if r == rows else 0)
        # The peak has fallen back; the edge round the face stands forward.
        z = 0.02 + 0.13 * (1 - ease(0, 0.26, k)) - 0.03 * bump(off(a, FRONT) - gap, 0.35) * ease(0.15, 0.4, k)
        return Vector((w * math.cos(a), y, w * 1.02 * math.sin(a) + z))

    s = Shape()
    s.face([at(c, 0) for c in range(cols)][::-1])
    s.grid(at, cols, rows, around=False)
    # Its inside, seen round the face.
    s.grid(lambda c, r: at(cols - c, r, -0.008), cols, rows, around=False, dark=lambda r: 0.5)
    strips = Shape()
    if near:
        for i in range(15):
            c, r = 1.2 + (i * 5.3) % (cols - 2.4), 1.6 + (i * 2.17) % (rows - 3.4)
            a, b = at(c, r, 0.004), at(c + 0.5 * math.sin(i * 3.1), min(rows, r + 2.3), 0.02)
            side = (b - a).cross(Vector((a.x, 0, a.z - 0.02))).normalized() * (0.014 + 0.004 * (i % 3))
            low = b + Vector((0, 0, 0)) + (Vector((a.x, 0, a.z)).normalized() * 0.012)
            q = [a - side, a + side, low + side * 0.8 + Vector((0, 0.012, 0)), low - side * 0.8]
            strips.face(q)
            strips.face(q[::-1], 0.6)
    return {"sniper sacking hood": s, **({"sniper sacking hood strip": strips} if near else {})}


# --- Pouches, bags and bottles --------------------------------------------


def lidded(w, h, d, near, *, lid=0.42, point=0.0, stud=True, tight=0.94):
    """A pouch against the man's front (-z out): its body, a lid that stands proud of it, and the stud that shuts it."""
    if not near:
        return block(w, h, d, open_back=True)
    s = Shape()
    body = block(w * tight, h * 0.98, d * 0.92, min(w, d) * 0.12, open_back=True)
    s.add(body, at=(0, -h * 0.01, d * 0.03))
    # Over the top and down the front.
    x, z0, z1 = w / 2, -d / 2, d / 2
    top, low = h / 2, h / 2 - h * lid
    front = [(-x, top - 0.004, z0), (-x, low, z0), (0, low - h * point, z0 - 0.002), (x, low, z0), (x, top - 0.004, z0)]
    s.face(front[::-1])
    s.face([(-x, top, z0 + 0.008), (x, top, z0 + 0.008), (x, top - 0.004, z0), (-x, top - 0.004, z0)])
    s.face([(-x, top, z1), (x, top, z1), (x, top, z0 + 0.008), (-x, top, z0 + 0.008)])
    for sx in (-1, 1):
        side = [(sx * x, top - 0.004, z0), (sx * x, top, z0 + 0.008), (sx * x, top, z1), (sx * x, top - h * 0.16, z1), (sx * x, low, z0)]
        s.face(side if sx > 0 else side[::-1])
    # Under its edge, in its own shadow.
    under = [(-x, low, z0), (-x * tight, low + 0.002, z0 * 0.86), (0, low - h * point + 0.002, z0 * 0.86), (x * tight, low + 0.002, z0 * 0.86), (x, low, z0), (0, low - h * point, z0 - 0.002)]
    s.face([under[0], under[1], under[2], under[5]], 0.5)
    s.face([under[5], under[2], under[3], under[4]], 0.5)
    if stud:
        r = min(0.008, w * 0.12)
        s.add(tube([(0, 0, 0), (0, 0, -0.007)], [r, r * 0.7], 5), at=(0, low - h * point + h * 0.1, z0 - 0.001))
    return s


def front_of(x, lift, rx=0.29, rz=0.175):
    """Where the chest's front lies, and how it is turned there: `front` in src/soldier-kit.ts."""
    u = min(0.97, abs(x) / rx)
    surface = rz * math.sqrt(1 - u * u)
    return -(surface + lift), -math.degrees(math.atan2(x / (rx * rx), surface / (rz * rz)))


def on_front(s, piece, x, y, d, lift=0.03):
    z, yaw = front_of(x, lift + d / 2)
    return s.add(piece, at=(x, y, z), rot=(0, yaw, 0))


def web_pouches(near):
    """1908 web equipment: five pockets a side in two tiers."""
    s = Shape()
    for side in (-1, 1):
        for x in (0.063, 0.131, 0.199):
            on_front(s, lidded(0.064, 0.112, 0.07, near, lid=0.4, point=0.12), side * x, 0.12, 0.07)
        for x in (0.095, 0.166):
            on_front(s, lidded(0.067, 0.102, 0.062, near, lid=0.4, point=0.12), side * x, 0.236, 0.062)
    return {"ammunition pouch": s}


def belt_pouches(near):
    """M1909: three stiff leather boxes a side on one backing, each lid strapped down to a stud underneath."""
    s = Shape()
    for side in (-1, 1):
        for x in (0.083, 0.15, 0.217):
            on_front(s, lidded(0.064, 0.105, 0.08, near, lid=0.62, point=0.04), side * x, 0.075, 0.08)
            if near:
                on_front(s, Shape().add(block(0.016, 0.05, 0.006, open_back=True)), side * x, 0.052, 0.006, 0.107)
    return {"ammunition pouch": s}


def lebel_pouches(near):
    """The French cartridge pouch, one a side: wide, with a lid cut round that covers most of it."""
    s = Shape()
    for side in (-1, 1):
        on_front(s, lidded(0.124, 0.12, 0.085, near, lid=0.55, point=0.16), side * 0.14, 0.075, 0.085)
    return {"ammunition pouch": s}


def side_bag(near):
    """A haversack at the hip, flat to the body; +x and -x are its faces. In a box of one."""
    if not near:
        return bag([(0.5, 0.4, 0.46, 0), (0.1, 0.5, 0.5, 0), (-0.4, 0.5, 0.49, 0), (-0.5, 0.36, 0.42, 0)], 6, 4)
    s = bag([(0.5, 0.3, 0.45, 0), (0.42, 0.4, 0.48, 0), (0.05, 0.42, 0.48, 0.0), (-0.3, 0.47, 0.49, 0), (-0.44, 0.42, 0.47, 0), (-0.5, 0.28, 0.4, 0)], 12, 6)
    for x in (-1, 1):
        # A flap to halfway down, its corners cut, and two straps that hold it.
        z = [(-0.5, 0.44), (0.5, 0.44), (0.5, -0.02), (0.34, -0.12), (-0.34, -0.12), (-0.5, -0.02)]
        s.add(slab(z[::-1], 0.05), at=(x * 0.44, 0.02, 0), rot=(0, x * 90, 0))
        for k in (-0.24, 0.24):
            s.add(block(0.08, 0.34, 0.05), at=(x * 0.475, -0.1, k), rot=(0, 90, 0))
    return s


def sack(near):
    """The bomber's bag at the hip, heavy at the bottom, its flap hanging over the front. In a box of one."""
    if not near:
        return bag([(0.5, 0.42, 0.34, 0.02), (0.0, 0.48, 0.44, 0), (-0.36, 0.5, 0.5, 0), (-0.5, 0.4, 0.38, 0)], 6, 4)
    s = bag([(0.5, 0.36, 0.26, 0.04), (0.42, 0.45, 0.36, 0.03), (0.08, 0.46, 0.4, 0.01), (-0.26, 0.5, 0.47, 0), (-0.42, 0.47, 0.44, 0), (-0.5, 0.34, 0.3, 0)], 12, 5)
    flap = [(-0.5, 0.18), (0.5, 0.18), (0.49, -0.18), (0.3, -0.3), (-0.3, -0.3), (-0.49, -0.18)]
    s.add(slab(flap[::-1], 0.08, back=False), at=(0, 0.27, -0.4), rot=(5, 180, 0))
    s.add(block(0.09, 0.3, 0.05), at=(0, 0.03, -0.45), rot=(5, 0, 0))
    return s


def bomb_sack(near):
    """The storm trooper's sack: gathered at a drawn mouth, bulging with what is in it. In a box of one."""
    cols = 12 if near else 6

    def rings(a):
        lumps = 1 + 0.07 * math.sin(3 * a + 1) if near else 1
        pleat = 1 + 0.1 * math.sin(6 * a) if near else 1
        if not near:
            return [(0.2, 0.2, 0.5), (0.3, 0.32, 0.3), (0.5, 0.5, -0.2), (0.3, 0.3, -0.5)]
        return [(0.24 * pleat, 0.24 * pleat, 0.5), (0.17, 0.17, 0.38), (0.32 * pleat, 0.33 * pleat, 0.27), (0.44 * lumps, 0.44 * lumps, 0.02), (0.49 * lumps, 0.49 * lumps, -0.24), (0.42, 0.42, -0.42), (0.2, 0.2, -0.5)]

    s = lathe(rings, cols, close=True)
    if near:
        s.add(tube([(0.2 * math.cos(TAU * i / 8), 0.375, 0.2 * math.sin(TAU * i / 8)) for i in range(8)], 0.03, 4, closed=True))
    return s


def bottle(near):
    """The enamel bottle in its felt: kidney-shaped to the hip, a cork in its neck, carried in a cradle of web. In a box of one."""
    cols = 10 if near else 6
    s = bag([(0.34, 0.2, 0.2, 0), (0.28, 0.4, 0.4, 0), (0.06, 0.49, 0.5, 0), (-0.34, 0.47, 0.48, 0), (-0.5, 0.33, 0.34, 0)] if near else [(0.36, 0.3, 0.3, 0), (0, 0.5, 0.5, 0), (-0.5, 0.36, 0.36, 0)], cols, 2.4)
    if near:
        s.add(tube([(0, 0.3, 0), (0, 0.42, 0), (0, 0.5, 0)], [0.16, 0.14, 0.17], 6))
        s.add(lathe(lambda a: [(0.49, 0.5, 0.02), (0.535, 0.545, 0.0), (0.535, 0.545, -0.12), (0.49, 0.5, -0.14)], cols, dark=lambda r: 0.8))
        for x in (-1, 1):
            s.add(block(0.05, 0.86, 0.2), at=(x * 0.49, 0.06, 0))
    return s


def flask(near):
    """The German felt flask with its cup strapped over the neck. In a box of one."""
    if not near:
        return bag([(0.5, 0.26, 0.2, 0), (0.2, 0.5, 0.48, 0), (-0.5, 0.38, 0.4, 0)], 6, 3)
    s = bag([(0.26, 0.3, 0.26, 0), (0.16, 0.44, 0.42, 0), (-0.1, 0.5, 0.5, 0), (-0.36, 0.46, 0.46, 0), (-0.5, 0.32, 0.34, 0)], 10, 2.6)
    s.add(bag([(0.5, 0.26, 0.22, 0), (0.46, 0.32, 0.27, 0), (0.22, 0.36, 0.32, 0)], 10, 2.4))
    s.add(block(1.06, 0.98, 0.14, 0.02), at=(0, 0.0, 0), size=(1, 1, 1))
    return s


def bidon(near):
    """The French two-litre bottle: round, flat to the hip, a wide neck and a spout. Lies in a box of one, its faces up and down (y)."""
    n = 14 if near else 8
    s = lathe(lambda a: [(0.3, 0.3, 0.5), (0.42, 0.42, 0.4), (0.48, 0.48, 0.0), (0.42, 0.42, -0.4), (0.3, 0.3, -0.5)] if near else [(0.36, 0.36, 0.5), (0.5, 0.5, 0), (0.36, 0.36, -0.5)], n, close=True)
    if near:
        # Up is +x once it is hung on its side.
        s.add(tube([(0.42, 0, 0.12), (0.56, 0, 0.16), (0.6, 0, 0.165)], [0.09, 0.08, 0.1], 6))
        s.add(tube([(0.42, 0, -0.14), (0.57, 0, -0.2)], [0.05, 0.03], 5))
        s.add(lathe(lambda a: [(0.47, 0.47, 0.17), (0.505, 0.505, 0.14), (0.505, 0.505, -0.14), (0.47, 0.47, -0.17)], n, dark=lambda r: 0.72))
    return s


def canister(near):
    """The gas mask's tin: fluted from end to end, a ribbed lid on a hinge. In a box of one, lid and all."""
    cols = 18 if near else 7

    def rings(a, k=[0]):
        c = round(a / TAU * cols)
        f = 1 - 0.09 * (c % 2) if near else 1
        if not near:
            return [(0.4, 0.4, 0.5), (0.5, 0.5, 0.4), (0.46, 0.46, -0.5)]
        return [(0.3, 0.3, 0.5), (0.47, 0.47, 0.48), (0.5, 0.5, 0.44), (0.5, 0.5, 0.33), (0.44, 0.44, 0.32), (0.47 * f, 0.47 * f, 0.29), (0.47 * f, 0.47 * f, -0.42), (0.42, 0.42, -0.5)]

    s = lathe(rings, cols, close=True)
    if near:
        s.add(block(0.14, 0.3, 0.1), at=(0, 0.33, -0.5))
    return s


def scabbard(near):
    """The bayonet in its scabbard: a leather frog, the grip and guard above it, a steel tip. In a box of one, long in y."""
    if not near:
        return block(0.8, 1.0, 0.8)
    s = Shape()
    s.add(bag([(0.12, 0.44, 0.42, 0), (-0.42, 0.34, 0.36, 0), (-0.5, 0.2, 0.2, 0)], 6, 3))
    # Frog, guard, grip, pommel.
    s.add(block(1.1, 0.13, 1.2, 0.2), at=(0, 0.1, 0))
    s.add(block(0.5, 0.025, 2.6, 0.1), at=(0, 0.2, -0.2))
    s.add(bag([(0.5, 0.3, 0.5, -0.12), (0.46, 0.38, 0.62, -0.12), (0.42, 0.34, 0.42, 0), (0.21, 0.34, 0.42, 0)], 6, 3))
    return s


def helve(near):
    """The entrenching tool's handle: ash, thicker at the grip, a steel ferrule at its end. In a box of one, long in y."""
    if not near:
        return tube([(0, -0.5, 0), (0, 0.5, 0)], 0.46, 4)
    return tube([(0, -0.5, 0), (0, -0.44, 0), (0, -0.4, 0), (0, -0.1, 0), (0, 0.3, 0), (0, 0.44, 0), (0, 0.5, 0)], [0.4, 0.52, 0.4, 0.4, 0.44, 0.5, 0.36], 7)


def pouch(near):
    """Any small leather case with a lid. In a box of one."""
    return lidded(1, 1, 1, near, lid=0.45, point=0.1, stud=near)


def tube_case(near):
    """The telescope's leather tube, capped at both ends. In a box of one, long in y."""
    if not near:
        return tube([(0, -0.5, 0), (0, 0.5, 0)], 0.48, 5)
    s = tube([(0, -0.5, 0), (0, -0.47, 0), (0, -0.4, 0), (0, -0.39, 0), (0, 0.22, 0), (0, 0.23, 0), (0, 0.46, 0), (0, 0.5, 0)], [0.4, 0.5, 0.5, 0.43, 0.43, 0.5, 0.5, 0.38], 9)
    s.add(block(0.24, 0.3, 0.14), at=(0, 0.18, -0.5))
    return s


# --- What each class carries ----------------------------------------------


def roll(near):
    """A coat rolled up tight: its edge laps along it, the ends show the turns, straps bite into it. In a box of one, long in y."""
    if not near:
        return tube([(0, -0.5, 0), (0, 0.5, 0)], 0.48, 6)
    cols, keys = 12, (0.5, 0.485, 0.44, 0.3, 0.26, 0.22, 0.04, -0.22, -0.26, -0.3, -0.44, -0.485, -0.5)

    def rings(a):
        out = []
        for y in keys:
            tied = 0.1 * (bump(y - 0.26, 0.025) + bump(y + 0.26, 0.025))
            r = 0.49 - tied - (0.12 if abs(y) > 0.49 else 0.03 if abs(y) > 0.47 else 0)
            # The spiral's edge stands up along one side.
            r *= 1 - 0.13 * (a / TAU) + 0.02 * math.sin(a * 3 + y * 9)
            out.append((r, r, y))
        return [(0.12, 0.12, 0.46), *out, (0.12, 0.12, -0.46)]

    return lathe(rings, cols, close=True, dark=lambda r: 0.6 if r in (0, len(keys)) else 1.0)


def rounds(start, end, bow, near):
    """A belt of cartridges from one point to another, bowed out over the body."""
    a, b = Vector(start), Vector(end)
    way = (b - a).normalized()
    out = Vector((0, 0, math.copysign(1, a.z + b.z)))
    across = way.cross(out).normalized()
    count = 13 if near else 5

    def at(k):
        return a + (b - a) * k + out * (bow * math.sin(math.pi * k))

    web, brass = Shape(), Shape()
    n = 8 if near else 3
    edge = [[at(i / n) + across * w - out * t for w, t in ((-0.03, 0.006), (-0.03, -0.004), (0.03, -0.004), (0.03, 0.006))] for i in range(n + 1)]
    web.grid(lambda c, r: edge[r][c], 3, n, around=False)
    # Whichever way the strip was laid, its face is outward.
    f = web.faces[1]
    if (web.verts[f[1]] - web.verts[f[0]]).cross(web.verts[f[2]] - web.verts[f[1]]).dot(out) < 0:
        web.faces = [g[::-1] for g in web.faces]
    for i in range(count):
        c = at((i + 0.7) / (count + 0.4)) + out * 0.013
        if near:
            brass.add(tube([c - across * 0.046, c + across * 0.018, c + across * 0.027, c + across * 0.058], [0.0135, 0.0125, 0.008, 0.002], 4))
        else:
            brass.add(tube([c - across * 0.046, c + across * 0.05], [0.026, 0.016], 3))
    return web, brass


def gun_belt(near):
    """The gunner's mark: a belt of brass over one shoulder, front and back."""
    web, brass = Shape(), Shape()
    for ends in (((0.17, 0.515, -0.125), (-0.215, 0.05, -0.19), 0.04), ((0.15, 0.52, 0.17), (-0.22, 0.03, 0.2), 0.03)):
        w, b = rounds(*ends, near)
        web.add(w)
        brass.add(b)
    return {"ammunition belt": web, "ammunition belt cartridge": brass}


def drum(near):
    """The Lewis gun's pan of rounds on his back: ribs run out from the middle over the noses of the bullets. In a box of one, flat (y)."""
    cols = 20 if near else 9

    def rings(a):
        if not near:
            return [(0.44, 0.44, 0.34), (0.5, 0.5, 0), (0.44, 0.44, -0.5)]
        rib = 0.09 * (round(a / TAU * cols) % 2)
        return [(0.16, 0.16, 0.36), (0.24, 0.24, 0.36), (0.4, 0.4, 0.38 + rib), (0.47, 0.47, 0.26 + rib), (0.485 + rib * 0.12, 0.485 + rib * 0.12, -0.3), (0.44, 0.44, -0.5)]

    return lathe(rings, cols, close=True)


def hub(near):
    """The brass boss in the middle of the pan. In a box of one, flat (y)."""
    return lathe(lambda a: [(0.2, 0.2, 0.5), (0.26, 0.26, 0.1), (0.42, 0.42, 0.0), (0.5, 0.5, -0.5)] if near else [(0.4, 0.4, 0.4), (0.5, 0.5, -0.5)], 11 if near else 6, close=True)


def web_strap(near):
    """A flat web strap with a buckle, its face front and back. In a box of one, long in y."""
    if not near:
        return block(1, 1, 0.3)
    s = block(0.92, 1, 0.22)
    s.add(block(1.2, 0.09, 0.42, 0.1), at=(0, 0.16, 0))
    s.add(block(1.0, 0.03, 0.34), at=(0, 0.08, 0))
    return s


def ammo_box(near):
    """A steel box for belts: pressed ribs, a lid with a catch and a handle folded on it. In a box of one, lid and all."""
    if not near:
        return block(1, 1, 1)
    s = Shape()
    s.add(block(0.92, 0.84, 0.95, 0.04), at=(0, -0.08, 0))
    s.add(block(1, 0.14, 1, 0.05), at=(0, 0.4, 0))
    for y in (-0.28, 0.08):
        s.add(block(0.99, 0.07, 1.0, 0.04), at=(0, y, 0))
    s.add(block(0.16, 0.22, 0.05), at=(0, 0.26, -0.5))
    s.add(tube([(0, 0.46, -0.22), (0, 0.54, -0.18), (0, 0.54, 0.18), (0, 0.46, 0.22)], 0.05, 4))
    return s


def stretcher(near):
    """Two ash poles with shaped grips, the canvas rolled between them and strapped, upright behind his right shoulder."""
    foot, head = Vector((0.205, -0.12, 0.31)), Vector((0.245, 0.92, 0.33))
    poles, canvas, straps = Shape(), Shape(), Shape()
    for x in (-0.042, 0.042):
        a, b = foot + Vector((x, 0, 0)), head + Vector((x, 0, 0))
        if near:
            poles.add(tube([a.lerp(b, k) for k in (0, 0.012, 0.1, 0.12, 0.88, 0.9, 0.988, 1)], [0.012, 0.019, 0.018, 0.024, 0.024, 0.018, 0.019, 0.012], 6))
        else:
            poles.add(tube([a, b], 0.023, 4))
    keys = (0.1, 0.115, 0.2, 0.23, 0.26, 0.45, 0.6, 0.63, 0.66, 0.79, 0.805) if near else (0.1, 0.8)
    points, radii = [], []
    for k in keys:
        points.append(foot.lerp(head, k) + Vector((0, 0, 0.036)))
        radii.append(0.064 - 0.013 * (bump(k - 0.23, 0.02) + bump(k - 0.63, 0.02)) - (0.014 if k in (keys[0], keys[-1]) else 0))
    canvas.add(tube(points, radii, 9 if near else 5, flat=0.86))
    if near:
        for k in (0.23, 0.63):
            c = foot.lerp(head, k) + Vector((0, 0, 0.018))
            straps.add(tube([c + Vector((0.074 * math.cos(TAU * i / 10), 0.003 * math.sin(TAU * i / 10), 0.062 * math.sin(TAU * i / 10))) for i in range(10)], 0.011, 4, closed=True))
    return {"stretcher pole": poles, "stretcher canvas": canvas, **({"stretcher strap": straps} if near else {})}


def spade(near):
    """The sapper's spade, blade up over his shoulder: a dished blade with a rolled tread, straps down an ash shaft, a crutch handle."""
    lean = turn((0, 0, -10))
    foot = Vector((0.1, -0.05, 0.335))

    def on(x, y, z=0.0):
        return foot + lean @ Vector((x, y, z))

    steel, wood = Shape(), Shape()
    if near:
        # From the tread up to the point, dished to the back.
        rows = [(0.5, 0.098), (0.53, 0.104), (0.64, 0.1), (0.72, 0.082), (0.768, 0.046), (0.784, 0.012)]
        for face, z in ((1, 0.007), (-1, -0.007)):
            steel.grid(lambda c, r, face=face, z=z: on((c / 4 - 0.5) * 2 * rows[r][1] * face, rows[r][0], z + 0.022 * ((c / 4 - 0.5) * 2) ** 2), 4, len(rows) - 1, around=False)
        for x in (-1, 1):
            steel.add(tube([on(x * 0.02, 0.5), on(x * 0.1, 0.503, 0.014)], 0.012, 5))
        steel.add(tube([on(0, 0.3, 0), on(0, 0.5, 0), on(0, 0.6, 0.006), on(0, 0.67, 0.006)], [0.027, 0.029, 0.02, 0.006], 7, caps=False))
        wood.add(tube([on(0, 0.0), on(0, 0.5)], 0.0225, 7))
        wood.add(tube([on(-0.06, -0.01), on(-0.05, -0.005), on(0.05, -0.005), on(0.06, -0.01)], [0.014, 0.019, 0.019, 0.014], 6))
    else:
        blade = [on(x, y) for x, y in ((-0.1, 0.5), (0.1, 0.5), (0.1, 0.66), (0.0, 0.784), (-0.1, 0.66))]
        steel.face([p + Vector((0, 0, 0.004)) for p in blade])
        steel.face([p - Vector((0, 0, 0.004)) for p in blade[::-1]])
        steel.add(tube([on(0, 0.3), on(0, 0.52)], 0.027, 4))
        wood.add(tube([on(0, -0.01), on(0, 0.4)], 0.023, 4))
    return {"entrenching spade blade": steel, "entrenching tool helve": wood}


def wire_coil(near):
    """Barbed wire as it leaves the works: many turns in a ring, tied in four places, barbs standing out. In a box of one, facing front."""
    if not near:
        return tube([(0.38 * math.cos(TAU * i / 10), 0.38 * math.sin(TAU * i / 10), 0) for i in range(10)], 0.12, 4, closed=True, flat=3.6)
    s = Shape()
    # Four turns side by side, none quite true.
    for k, (r, z) in enumerate(((0.43, -0.22), (0.35, -0.3), (0.44, 0.24), (0.33, 0.2), (0.39, 0.02))):
        pts = []
        for i in range(13):
            a = TAU * i / 13
            w = r + 0.022 * math.sin(3 * a + k * 1.7)
            pts.append((w * math.cos(a), w * math.sin(a), z + 0.09 * math.sin(2 * a + k * 2.1)))
        s.add(tube(pts, 0.036, 4, closed=True, flat=2.2))
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        s.add(block(0.2, 0.05, 0.86), at=(0.39 * math.cos(a), 0.39 * math.sin(a), 0), rot=(0, 0, math.degrees(a)))
    for i in range(11):
        a = TAU * i / 11
        p, q = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        c = p * (0.45 + 0.01 * (i % 3)) + Vector((0, 0, 0.3 * math.sin(i * 2.4)))
        t = [c - q * 0.03, c + q * 0.03 + p * 0.01, c + p * 0.075 + q * (0.03 if i % 2 else -0.03)]
        s.face(t)
        s.face(t[::-1])
    return s


def satchel(near):
    """The spy's leather satchel: square, a deep flap, two buckled straps. In a box of one."""
    if not near:
        return block(1, 1, 1)
    s = Shape()
    s.add(block(0.86, 0.96, 0.96, 0.08), at=(0, -0.02, 0))
    for x in (-1, 1):
        s.add(block(0.12, 0.66, 1.0, 0.03), at=(x * 0.44, 0.17, 0))
        for z in (-0.26, 0.26):
            s.add(block(0.08, 0.5, 0.1), at=(x * 0.5, -0.06, z))
    s.add(block(0.9, 0.06, 1.0), at=(0, 0.48, 0))
    return s


# --- The list -------------------------------------------------------------

# In the box of the shape made in code: where that box is, for those not already made in a box of one.
BOXES = {
    "stahlhelm": (stahlhelm, (0, 0.83, 0), (0.41, 0.28, 0.47)),
    "brodie": (brodie, (0, 0.79, -0.008), (0.47, 0.19, 0.5)),
    "adrian": (adrian, (0, 0.803, 0), (0.41, 0.28, 0.47)),
    "adrianCrest": (adrian_crest, (0, 0.781, 0), (0.036, 0.37, 0.386)),
    **{
        f.__name__: (f, (0, 0, 0), (1, 1, 1))
        for f in (side_bag, sack, bomb_sack, bottle, flask, bidon, canister, scabbard, helve, pouch, tube_case, roll, drum, hub, web_strap, ammo_box, wire_coil, satchel)
    },
}
# Where it is worn.
WORN = (painted, slouch, squeezer, kabalak, service_cap, pickelhaube, hood, web_pouches, belt_pouches, lebel_pouches, gun_belt, stretcher, spade)
# Edges sharper than this stay sharp.
ANGLE = 48


def build():
    out = {}
    for name, (make, at, size) in BOXES.items():
        for detail in ("near", "far"):
            shape = make(detail == "near")
            out[f"{name}-{detail}"] = ([shape], shape, (Vector(at), Vector(size)), 0.05 * max(shape.box()[1]) / 0.3, None)
    for make in WORN:
        boxes = {layer: shape.box() for layer, shape in make(True).items()}
        for detail in ("near", "far"):
            layers = make(detail == "near")
            for layer, shape in layers.items():
                # The far one goes in the near one's box: the game has one place for both.
                middle, size = boxes[layer]
                out[f"{make.__name__}/{layer}-{detail}"] = (list(layers.values()), shape, (middle, size), 0.05, {"at": [round(v, 5) for v in middle], "size": [round(v, 5) for v in size]})
    for name, (_, shape, *_) in out.items():
        me = bpy.data.meshes.new(name)
        me.from_pydata([to_blender(v) for v in shape.verts], [], [f for f in shape.faces if len(set(f)) > 2])
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))
    return out


def write(groups, path):
    file, total = Glb("kit"), {"near": 0, "far": 0}
    for name, (together, shape, box, reach, extras) in groups.items():
        rows, tris = rows_of(shape, tree_of(together), box, ANGLE, reach)
        total[name.rsplit("-", 1)[1]] += len(tris)
        file.mesh(
            name,
            {
                "POSITION": rows[:, :3].astype(np.float32),
                "NORMAL": rows[:, 3:6].astype(np.float32),
                "TEXCOORD_0": np.clip(rows[:, 6:8], 0, 1).astype(np.float32),
                "COLOR_0": np.rint(np.repeat(np.clip(rows[:, 8:9], 0, 1), 4, 1) * 255).astype(np.uint8),
            },
            tris.reshape(-1),
            extras,
        )
        print(f"{name:48}{len(tris):5} triangles {len(rows):5} corners", flush=True)
    print(total)
    file.save(path)
