"""What the aeroplanes share: wings of doped cloth over ribs, bodies, struts,
wires and the marks painted on them. They are drawn in plain vertex colours
(src/render/plane-paint.ts), so all of the cloth's look is colour laid here."""
import math

from kit import loft, mesh_object, plate, turned
from vehicle import name, ringed

# How high the cloth stands over and under the line of the wing, along its depth.
STATIONS = [0, 0.06, 0.2, 0.42, 0.7, 1]
OVER = [0.012, 0.062, 0.092, 0.086, 0.052, 0.006]
UNDER = [-0.012, -0.022, -0.012, 0.002, 0.004, -0.004]


def between(xs, ys, x):
    for (a, p), (b, q) in zip(zip(xs, ys), zip(xs[1:], ys[1:])):
        if x <= b:
            return p + (q - p) * max(0, x - a) / (b - a)
    return ys[-1]


def tinted(ob, tints):
    """Lighter or darker at each corner; `finish` in vehicle.py reads it."""
    a = ob.data.attributes.new("tint", "FLOAT", "POINT")
    a.data.foreach_set("value", tints)
    return ob


class Wing:
    """From x0 to x1; y at the middle, z its front edge, chord its depth, rise metres up for each out."""

    def __init__(self, x0, x1, y, z, chord, rise=0.0, tip=0.9, rib=0.6, aileron=None, wired=False, fine=True, thick=1, closed=False):
        self.__dict__.update(x0=x0, x1=x1, y=y, z=z, chord=chord, rise=rise, tip=tip, rib=rib, aileron=aileron, wired=wired, fine=fine, thick=thick, closed=closed)

    def at(self, x, f, over=True, lift=0.0, sag=0.0):
        far = max(abs(self.x0), abs(self.x1)) - abs(x)
        t = min(1, max(0, (far + 0.006) / self.tip))
        e = math.sqrt(1 - (1 - t) ** 2)
        back = 1 - sag * 0.045 if self.wired and f == 1 else f
        deep = self.chord * (0.4 + 0.6 * e)
        h = between(STATIONS, OVER if over else UNDER, f) * deep * self.thick * (0.12 + 0.88 * e if self.closed else 1)
        dip = sag * 0.016 * math.sin(math.pi * min(1, f * 1.05)) * deep
        h += (lift - dip) if over else (dip - lift)
        return (x, self.y + abs(x) * self.rise + h, self.z + (0.42 + (back - 0.42) * (0.22 + 0.78 * e)) * self.chord)

    def columns(self):
        """Across the span: where, how light, how far the cloth hangs."""
        n = max(2, round((self.x1 - self.x0) / self.rib))
        bay, out = (self.x1 - self.x0) / n, []
        for i in range(n + 1):
            x = self.x0 + bay * i
            if self.fine:
                out += [(x - 0.034, 0.62, 0.1)] * (i > 0) + [(x - 0.022, 1.2, 0)] * (i > 0)
                out += [(x + 0.022, 1.2, 0)] * (i < n) + [(x + 0.034, 0.62, 0.1), (x + bay / 2, 0.92, 1)] * (i < n)
            else:
                out += [(x, 1.12, 0)] + [(x + bay / 2, 0.86, 0.8)] * (i < n)
        # The rounding of the tips wants more than the ribs give.
        for s, end in ((1, self.x0), (-1, self.x1)):
            if abs(end) > 0.5:
                out += [(end + s * self.tip * k, 1.0, 0.3) for k in (0.02, 0.12, 0.3)]
        return sorted(set(out))

    def rows(self, over):
        """Along the depth: where the corners of the cloth lie."""
        if over:
            return [0, 0.05, 0.16, 0.36, 0.7, 0.715, 0.735, 1] if self.aileron else [0, 0.05, 0.16, 0.36, 0.68, 1]
        return [0, 0.05, 0.36, 0.7, 0.715, 0.735, 1] if self.aileron else [0, 0.05, 0.45, 1]

    def make(self, top, under):
        cols, sheets = self.columns(), []
        for over, m in ((True, top), (False, under)):
            fs = self.rows(over)
            verts, tints, faces = [], [], []
            for x, tone, sag in cols:
                hinged = self.aileron and self.aileron[0] < abs(x) < self.aileron[1]
                for f in fs:
                    verts.append(self.at(x, f, over, 0, sag))
                    k = tone * (1.16 if f < 0.06 else 0.84 if f == 1 else 1)
                    if not over:
                        # From below the light comes through the cloth, and the ribs stand dark against it.
                        k = 0.8 if tone > 1.1 else 0.72 if tone < 0.7 else 1.03
                    if f == 0.715:
                        k = 0.3 if hinged else tone
                    tints.append(k)
            n = len(fs)
            for i in range(len(cols) - 1):
                for j in range(n - 1):
                    a = i * n + j
                    q = (a, a + 1, a + n + 1, a + n)
                    faces.append(q if over else q[::-1])
            sheets.append(tinted(sheet("wing", verts, faces, m, over), tints))
        if self.closed:
            # Round the front edge and along the back one, where somebody close by would look inside.
            for f, way in ((0, -1), (1, 1)):
                verts = [self.at(x, f, over, 0, sag) for x, _, sag in cols for over in (True, False)]
                faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(cols) - 1)]
                sheets.append(tinted(sheet("edge", verts, faces, top, True, (0, 0, way)), [t for _, t, _ in cols for _ in (0, 1)]))
        return sheets

    def disc(self, x, r, colours, over, sides=20):
        """Rings painted on the cloth: (colour, share of r) from the outside in."""
        z = self.z + self.chord * 0.45
        out = []
        for i, (m, k) in enumerate(colours):
            inner = colours[i + 1][1] if i + 1 < len(colours) else 0
            verts, faces = [], []
            radii = [k, inner] if inner else [k]
            for q in radii:
                for s in range(sides):
                    a = 2 * math.pi * s / sides
                    verts.append(self.on(x + math.cos(a) * r * q, z + math.sin(a) * r * q, over))
            if inner:
                faces = [(s, (s + 1) % sides, (s + 1) % sides + sides, s + sides) for s in range(sides)]
            else:
                verts.append(self.on(x, z, over))
                faces = [(s, (s + 1) % sides, sides) for s in range(sides)]
            out.append(sheet("mark", verts, faces, m, over))
        return out

    def cross(self, x, r, pale, dark, over, close=False):
        """The straight-sided cross of 1918 on its white border."""
        z, out = self.z + self.chord * 0.45, []
        for m, a, b, lift in ((pale, 1, 0.3, 0.008), (dark, 0.93, 0.19, 0.014)):
            for w, h in ((a, b), (b, a)):
                if close:
                    out.append(self.laid(x, z, r * w, r * h, over, lift, m))
                    continue
                g = [i / 4 * 2 - 1 for i in range(5)]
                verts = [self.on(x + u * r * w, z + v * r * h, over, lift) for u in g for v in g]
                faces = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(4) for j in range(4)]
                out.append(sheet("mark", verts, faces, m, over))
        return out

    def laid(self, x, z, w, h, over, lift, m):
        """Paint on every fold of the cloth: cut wherever the cloth under it is."""
        cols, fs = self.columns(), self.rows(over)
        hang = lambda q: between([c[0] for c in cols], [c[2] for c in cols], q)
        xs = sorted({x - w, x + w, *(c[0] for c in cols if x - w + 0.004 < c[0] < x + w - 0.004)})
        verts, faces = [], []
        deep = lambda q, k: self.at(q, k, over)[2]
        ks = None
        for q in xs:
            # Its ends are straight in depth, whatever the cloth does.
            ends = []
            for want in (z - h, z + h):
                lo, hi = 0.0, 1.0
                for _ in range(24):
                    f = (lo + hi) / 2
                    lo, hi = (f, hi) if deep(q, f) < want else (lo, f)
                ends.append(lo)
            if ks is None:
                ks = [f for f in fs if ends[0] + 0.01 < f < ends[1] - 0.01]
            for f in [ends[0], *ks, ends[1]]:
                # Between two rows of the cloth it runs straight, as the cloth does.
                a = max([g for g in fs if g <= f + 1e-6])
                b = min([g for g in fs if g >= f - 1e-6])
                p, r = self.at(q, a, over, 0, hang(q)), self.at(q, b, over, 0, hang(q))
                k = (f - a) / (b - a) if b > a else 0
                verts.append((q, p[1] + (r[1] - p[1]) * k + (lift if over else -lift), p[2] + (r[2] - p[2]) * k))
        n = len(ks) + 2
        faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(xs) - 1) for j in range(n - 1)]
        return sheet("mark", verts, faces, m, over)

    def on(self, x, z, over, lift=0.009):
        """A place on the cloth, found from above."""
        lo, hi = 0.0, 1.0
        for _ in range(20):
            f = (lo + hi) / 2
            lo, hi = (f, hi) if self.at(x, f, over)[2] < z else (lo, f)
        p = self.at(x, (lo + hi) / 2, over, lift)
        return (p[0], p[1], z)


def sheet(n, verts, faces, m, up, way=(0, 1, 0)):
    """An open sheet: every face turned up, or down; or `way`, in the game's own axes."""
    return facing(name(mesh_object(n, verts, faces, m), n), way if up else tuple(-q for q in way))


def facing(ob, way=(0, 0, 1)):
    """An open piece with every face turned one way, by the game's own axes."""
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.x * way[0] - f.normal.y * way[2] + f.normal.z * way[1] < 0])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def bar(n, a, b, wide, thick, m, sides=6):
    """A strut faired to the wind: its section an oval, `wide` along the machine and `thick` across it."""
    rings = []
    for p in (a, b):
        rings.append([(p[0] + math.sin(2 * math.pi * i / sides) * thick, p[1], p[2] + math.cos(2 * math.pi * i / sides) * wide) for i in range(sides)])
    return name(loft(n, rings, m), n)


def tube(n, a, b, r, m, sides=6, r2=None):
    from mathutils import Vector

    a, b = Vector(a), Vector(b)
    w = (b - a).normalized()
    u = w.orthogonal().normalized()
    v = w.cross(u)
    ring = lambda p, q: [tuple(p + (u * math.cos(2 * math.pi * i / sides) + v * math.sin(2 * math.pi * i / sides)) * q) for i in range(sides)]
    return name(loft(n, [ring(a, r), ring(b, r if r2 is None else r2)], m), n)


def wire(a, b):
    return tube("wire", a, b, 0.009, "wire", 3)


def between3(a, b, k):
    return tuple(p + (q - p) * k for p, q in zip(a, b))


def strut(a, b, wide=0.055, thick=0.024):
    """Spruce, with a steel shoe at each end."""
    return [
        bar("strut", a, b, wide, thick, "spruce"),
        bar("shoe", a, between3(a, b, 0.05), wide * 1.2, thick * 1.5, "steel"),
        bar("shoe", between3(a, b, 0.95), b, wide * 1.2, thick * 1.5, "steel"),
    ]


def wheel(x, y, z, side, r=0.34, sides=18):
    """A tyre and the cloth cone laced over its spokes."""
    return [
        ringed("tyre", [(-0.045, r - 0.07), (-0.055, r - 0.02), (0, r), (0.055, r - 0.02), (0.045, r - 0.07)], "rubber", at=(x, y, z), sides=sides),
        turned("wheel cover", [(side * a, b) for a, b in ((-0.035, r - 0.06), (0.04, r - 0.06), (0.1, 0.05), (0.13, 0.03))], "cover", at=(x, y, z), axis="x", sides=sides),
    ]


def flat(n, outline, half, m):
    """A fin or rudder: a (z, y) outline as thick as twice `half`."""
    return name(plate(n, outline, -half, half, m), n)


def propeller(r, at=(0, 0, 0), tips="brass"):
    """Two blades of glued planks, twisted toward the hub, sheathed at their tips."""
    out = []
    for s in (-1, 1):
        def cut(k):
            w = 0.055 + 0.075 * math.sin(math.pi * min(1, k * 0.86 + 0.06))
            w *= math.sqrt(max(0.05, 1 - ((k - 0.88) / 0.12) ** 2)) if k > 0.88 else 1
            a, t = 0.85 - k * 0.6, 0.034 - k * 0.02
            x = s * (0.08 + (r - 0.08) * k)
            return [(at[0] + x, at[1] + (u * math.cos(a) + v * math.sin(a)) * s, at[2] - u * math.sin(a) + v * math.cos(a)) for u, v in ((w, 0), (w * 0.3, -t), (-w * 0.5, -t * 0.8), (-w, 0), (0, t * 0.5))]

        out.append(name(loft("blade", [cut(k) for k in (0, 0.12, 0.3, 0.5, 0.7, 0.86)], "prop"), "blade"))
        out.append(name(loft("blade tip", [cut(k) for k in (0.86, 0.93, 0.98, 1)], tips), "blade tip"))
    out.append(turned("hub", [(-0.12, 0.05), (-0.1, 0.11), (0.08, 0.13), (0.1, 0.1)], "steel", at=at, sides=10))
    return out


def torn(w, top, under, gone, rng, spruce="spruce"):
    """A wing whose cloth is gone between some places along it (a, b), its ribs and spars bare there."""
    import bmesh

    sheets = w.make(top, under)
    n = max(2, round((w.x1 - w.x0) / w.rib))
    ribs = [w.x0 + (w.x1 - w.x0) * i / n for i in range(n + 1)]
    ends = [(min(ribs, key=lambda x: abs(x - a)), min(ribs, key=lambda x: abs(x - b))) for a, b in gone]
    for ob in sheets:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        rags = {}
        lost = []
        for f in bm.faces:
            x, y = f.calc_center_median().x, -f.calc_center_median().y
            for a, b in ends:
                # Rags are left along the edges, longer at some ribs than at others.
                left = rags.setdefault((round((x - w.x0) / w.rib), a), rng.uniform(-0.25, 0.45))
                if a < x < b and (y - w.z) / w.chord > left:
                    lost.append(f)
        bmesh.ops.delete(bm, geom=list(set(lost)), context="FACES")
        bm.to_mesh(ob.data)
        bm.free()
    out = sheets
    for a, b in ends:
        for x in [r for r in ribs if a - 0.01 <= r <= b + 0.01]:
            fs = [0, 0.06, 0.2, 0.42, 0.7, 1]
            shape = [w.at(x, f, False, -0.004) for f in fs] + [w.at(x, f, True, -0.004) for f in fs[::-1]]
            out.append(name(plate("rib", [(p[2], p[1]) for p in shape], x - 0.013, x + 0.013, spruce), "rib"))
        for f in (0.13, 0.71):
            p, q = (between3(w.at(x, f, True), w.at(x, f, False), 0.5) for x in (a, b))
            out.append(tube("spar", p, q, 0.034, spruce, 5))
    return out


def untextured(ob):
    """Nothing is laid over an aeroplane's colours: one place on the sheet for all of it, which packs to nothing."""
    uv = ob.data.uv_layers[0].data
    uv.foreach_set("uv", [0.5] * (2 * len(uv)))


# ---- For machines seen from a seat in them, or from the one beside ------------


def stitches(w, over, thread, patch, reach, rng):
    """What only somebody in her sees of the cloth out to `reach` metres: the cord that ties it to each rib, and
    squares sewn over old holes."""
    n = max(2, round((w.x1 - w.x0) / w.rib))
    bay, out = (w.x1 - w.x0) / n, []
    ribs = [w.x0 + bay * i for i in range(1, n) if abs(w.x0 + bay * i) < reach]
    verts, faces = [], []

    def lay(x0, x1, z0, z1, lift, into):
        v, f = into
        k = len(v)
        v += [w.on(x, z, over, lift) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]
        f.append((k, k + 1, k + 2, k + 3))

    for x in ribs:
        z = w.z + w.chord * 0.1
        while z < w.z + w.chord * 0.95:
            lay(x - 0.014, x + 0.014, z, z + 0.007, 0.004, (verts, faces))
            z += 0.12
    out.append(sheet("stitch", verts, faces, thread, over))
    for grow, lift, m, tone in ((0.007, 0.006, thread, 0), (0, 0.009, patch, 1.16)):
        r = __import__("random").Random(7)
        verts, faces = [], []
        for x in ribs[::3]:
            z, h = w.z + w.chord * r.uniform(0.25, 0.6), r.uniform(0.045, 0.075)
            lay(x + bay / 2 - h - grow, x + bay / 2 + h + grow, z - h - grow, z + h + grow, lift, (verts, faces))
        out.append(tinted(sheet("patch", verts, faces, m, over), [tone] * len(verts)))
    return out


def grained(n, m, place, across, up, seed=0.0, dark=0.75):
    """A board whose grain is in the colour of its corners: `place(u, v)` puts it, the grain runs along u."""
    verts, tints, faces = [], [], []
    for j in range(up + 1):
        for i in range(across + 1):
            u, v = i / across, j / up
            verts.append(place(u, v))
            wave = v * 9 + seed + 0.5 * math.sin(u * 5.1 + seed) + 0.25 * math.sin(u * 13 + v * 4)
            k = math.sin(wave * 6.28) * 0.5 + math.sin(wave * 17.3 + seed) * 0.5
            tints.append(1.02 + k * (1 - dark) * 0.9)
    k = across + 1
    for j in range(up):
        for i in range(across):
            a = j * k + i
            faces.append((a, a + 1, a + k + 1, a + k))
    return tinted(name(mesh_object(n, verts, faces, m), n), tints)


def ball(n, at, r, m, sides=12, rows=8, low=0.0, high=1.0):
    """An egg, `r` half its width, height and depth; or the part of it from `low` to `high`, 0 its foot."""
    rings = []
    for j in range(rows + 1):
        e = math.pi * (low + (high - low) * j / rows)
        q = max(1e-3, math.sin(e))
        rings.append([(at[0] + math.cos(2 * math.pi * i / sides) * r[0] * q, at[1] - math.cos(e) * r[1], at[2] + math.sin(2 * math.pi * i / sides) * r[2] * q) for i in range(sides)])
    return name(loft(n, rings, m), n)


def airman_paints():
    from vehicle import paints

    paints(
        helmet=("#4a2f1c", "leather"),
        skin=("#c39a78", "solid"),
        goggles=("#241c15", "solid"),
        lens=("#8fa3a5", "solid"),
        scarf=("#ddd3b6", "solid"),
        coat=("#4a3322", "leather"),
        fur=("#8a6c49", "solid"),
        glove=("#5a3d26", "leather"),
    )


def airman(at=(0, 0, 0), arms="stick", far=False):
    """Leather coat with a fur collar, helmet, goggles and a silk scarf; his eyes are at `at`, and he looks ahead.
    `arms`: down to the stick, or up to a gun."""
    out = [
        ball("helmet", (0, 0.025, 0.02), (0.108, 0.128, 0.125), "helmet", 8 if far else 14, 5 if far else 9),
        ball("face", (0, -0.03, -0.035), (0.082, 0.1, 0.1), "skin", 6 if far else 12, 4 if far else 8),
    ]
    # Shoulders and chest of the coat, open at the neck.
    def round_(y, w, d, z, n=8 if far else 14):
        return [(math.cos(2 * math.pi * i / n) * w, y, math.sin(2 * math.pi * i / n) * d + z) for i in range(n)]

    out.append(name(loft("coat", [round_(-0.62, 0.2, 0.16, 0.05), round_(-0.45, 0.215, 0.165, 0.04), round_(-0.3, 0.235, 0.15, 0.03), round_(-0.215, 0.2, 0.125, 0.02), round_(-0.17, 0.1, 0.09, 0.015)], "coat"), "coat"))
    if not far:
        out += [
            ringed("goggle strap", [(-0.014, 0.0), (-0.014, 0.012), (0.014, 0.012), (0.014, 0.0)], "goggles", axis="y", sides=16),
            name(rod_("collar", [(-0.1, -0.215, -0.1), (-0.15, -0.165, 0.0), (-0.1, -0.13, 0.11), (0, -0.12, 0.14), (0.1, -0.13, 0.11), (0.15, -0.165, 0.0), (0.1, -0.215, -0.1)], 0.045, "fur"), "collar"),
            name(rod_("scarf", [(-0.07, -0.15, -0.07), (-0.09, -0.14, 0.02), (0, -0.13, 0.09), (0.09, -0.14, 0.02), (0.07, -0.15, -0.07), (0, -0.165, -0.1), (-0.07, -0.15, -0.07)], 0.032, "scarf"), "scarf"),
            tube("scarf end", (0.03, -0.17, -0.11), (0.075, -0.33, -0.15), 0.028, "scarf", 6, 0.04),
        ]
        strap = out[2 + 1]
        for v in strap.data.vertices:
            a = math.atan2(v.co.y, v.co.x)
            r = 1 + (v.co.x**2 + v.co.y**2) ** 0.5
            v.co.x, v.co.y = math.cos(a) * 0.109 * r, math.sin(a) * 0.128 * r - 0.02
            v.co.z += 0.02
        for s in (-1, 1):
            out.append(turned("goggle", [(-0.155, 0.02), (-0.152, 0.036), (-0.115, 0.042)], "goggles", at=(s * 0.041, 0.012, 0), sides=10))
            out.append(turned("lens", [(-0.158, 0.012), (-0.154, 0.027)], "lens", at=(s * 0.041, 0.012, 0), sides=10))
            out.append(ball("ear", (s * 0.103, -0.03, 0.01), (0.018, 0.045, 0.036), "helmet", 6, 4))
    for s in (-1, 1):
        a = (s * 0.215, -0.29, 0.03)
        b, c = ((s * 0.235, -0.52, -0.05), (s * 0.06, -0.62, -0.3)) if arms == "stick" else ((s * 0.27, -0.42, -0.2), (s * 0.075, -0.25, -0.44))
        k = 5 if far else 8
        out += [ball("shoulder", a, (0.075, 0.075, 0.08), "coat", k, 4), tube("upper arm", a, b, 0.064, "coat", k, 0.055)]
        out += [ball("elbow", b, (0.056, 0.056, 0.056), "coat", k, 4), tube("lower arm", b, c, 0.055, "coat", k, 0.04)]
        if not far:
            out += [ball("glove", c, (0.045, 0.045, 0.055), "glove", 8, 5)]
    for o in out:
        from mathutils import Matrix

        o.data.transform(Matrix.Translation((at[0], -at[2], at[1])))
    return out


def rod_(n, points, r, m, sides=6, resolution=3):
    from kit import rod

    return rod(n, points, r, m, sides=sides, resolution=resolution)
