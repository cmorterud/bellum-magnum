"""What the guns share: screws, guards, sights, bolts and the rounds they fire.
Sizes are the real ones at about 1.08 times life, as the game's guns are."""
import math

from kit import *  # noqa: F403
from kit import Matrix, to_blender

SCALE = 1.08


def screw(at, side, r=0.0042, material="edge"):
    profile = [(-0.003, r), (0.0004, r), (0.0011, r * 0.72)] if side > 0 else [(-0.0011, r * 0.72), (-0.0004, r), (0.003, r)]
    s = turned("screw", profile, material, at=at, axis="x", sides=14)
    slot = block("slot", (at[0] - 0.003 if side < 0 else at[0] + 0.0003, at[1] - 0.0006, at[2] - r), (at[0] - 0.0003 if side < 0 else at[0] + 0.003, at[1] + 0.0006, at[2] + r), "dark")
    turn(slot, 25 + 40 * (at[2] % 1), "x", at)
    return cut(s, slot)


def curve(points, steps=3):
    """The same (z, y) points with a smooth line through them; the ends stay put."""
    out = []
    for i in range(len(points) - 1):
        a, b, c, d = points[max(0, i - 1)], points[i], points[i + 1], points[min(len(points) - 1, i + 2)]
        for s in range(steps):
            t = s / steps
            out.append(tuple(0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - v) * t * t + (3 * q - p - 3 * r + v) * t**3) for p, q, r, v in zip(a, b, c, d)))
    return out + [points[-1]]


def scaled(parts, k, about):
    """The same pieces, `k` times the size, about a point."""
    c = to_blender(about)
    for p in parts:
        p.data.transform(Matrix.Translation(c) @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation(-c))
    return parts


def moved(parts, by):
    for p in parts:
        p.data.transform(Matrix.Translation(to_blender(by)))
    return parts


def v_notch(z, half=0.0098, deep=0.0085, line=0.1125, gap=0.0026, v=0.0042, thick=0.0035):
    """The rear sight's shoulders, level with the sight line, a V between them."""
    pts = [(-half, line - deep), (half, line - deep), (half, line), (gap, line), (0, line - v), (-gap, line), (-half, line)]
    return cross("rear notch", pts, z - thick, z + thick, "dark")


def leaf_sight(z0, y, line=0.1125, length=0.098, half=0.0078, bed=0.0128):
    """A tangent sight: a bed on the barrel, the leaf raised on its slide, the notch at its near end."""
    b = plate("sight bed", [(z0, y - 0.016), (z0 + 0.002, y), (z0 + 0.024, y + 0.002), (z0 + length - 0.014, y + 0.002), (z0 + length - 0.010, y - 0.016)], -bed, bed, "steel")
    bevel(b, 0.0010, 1, 40)
    leaf = plate("sight leaf", [(z0 + 0.008, y + 0.001), (z0 + 0.008, y + 0.005), (z0 + length - 0.010, line - 0.0042), (z0 + length, line - 0.0042), (z0 + length, line - 0.0085), (z0 + length - 0.010, line - 0.0085)], -half, half, "steel")
    bevel(leaf, 0.0006, 1, 40)
    mid = (y + 0.005 + line) / 2
    slide = block("sight slide", (-half - 0.0047, y + 0.002, z0 + length * 0.43), (half + 0.0047, mid + 0.0025, z0 + length * 0.55), "steel")
    bevel(slide, 0.0010, 1, 40)
    return [b, leaf, slide, v_notch(z0 + length - 0.005, half + 0.002, line=line)]


def front_sight(z, bore, line=0.1125, r=0.0110):
    """A barleycorn on its ramp, on a band round the barrel."""
    base = plate("front sight base", [(z - 0.012, bore + r - 0.004), (z - 0.009, bore + r + 0.005), (z + 0.010, bore + r + 0.005), (z + 0.026, bore + r - 0.004)], -0.0058, 0.0058, "steel")
    bevel(base, 0.0010, 1, 40)
    ring = turned("front sight band", [(z - 0.012, r - 0.0008), (z - 0.011, r), (z + 0.022, r), (z + 0.023, r - 0.0008)], "steel", at=(0, bore, 0), sides=20)
    return [base, ring, cross("front sight", [(-0.0034, bore + r + 0.003), (0.0034, bore + r + 0.003), (0.0009, line), (-0.0009, line)], z - 0.005, z + 0.006, "dark")]


def straight_handle(bore, z, out, material="edge", r=0.0056, knob=0.0116):
    """A bolt handle that stands straight out, and its ball."""
    h = turned("bolt handle", [(0.010, r * 1.15), (0.026, r), (out - 0.016, r * 0.88), (out - 0.008, r)], material, at=(0, bore, z), axis="x", sides=14)
    return [h, ball("bolt knob", (out, bore, z), knob, material)]


def butt_plate(z, w, top, bottom, material="steel", n=2.8):
    p = loft("buttplate", [oval(a, b, top - t, bottom + t, n, sides=26) for a, b, t in ((z, w, 0), (z + 0.0065, w, 0), (z + 0.010, w - 0.002, 0.003))], material)
    return bevel(p, 0.001, 1, 40)


def ball(name, at, r, material="steel", axis="x", sides=16, steps=8):
    return turned(name, [(-r * math.cos(a), r * math.sin(a) + 0.0002) for a in [math.pi * i / steps for i in range(steps + 1)]], material, at=at, axis=axis, sides=sides)


def guard(y, front, rear, drop, width=0.0052, thick=0.0014, name="trigger guard"):
    """The strap round the trigger, from `front` to `rear`, `drop` deep."""
    d = rear - front
    return rod(
        name,
        [(0, y + 0.001, front - 0.012), (0, y - 0.001, front), (0, y - drop * 0.55, front + d * 0.04), (0, y - drop * 0.96, front + d * 0.18), (0, y - drop, front + d * 0.48), (0, y - drop * 0.92, front + d * 0.78), (0, y - drop * 0.5, front + d * 0.95), (0, y - 0.003, rear + 0.004), (0, y + 0.002, rear + 0.016)],
        0,
        "steel",
        strap=(width, thick),
        resolution=4,
    )


def trigger(y, z, drop=0.032, width=0.0032):
    return rod("trigger", [(0, y + 0.004, z), (0, y - drop * 0.35, z + 0.002), (0, y - drop * 0.75, z - 0.001), (0, y - drop, z - 0.008)], 0, "edge", strap=(width, 0.0016), resolution=4)


def swivel(y, z, width=0.021, drop=0.024, r=0.0018):
    """A sling loop hanging from a lug at (y, z)."""
    lug = block("swivel lug", (-0.0055, y - 0.004, z - 0.006), (0.0055, y + 0.009, z + 0.006), "steel")
    bevel(lug, 0.0015, 1, 40)
    w = width
    pts = [(-0.004, y), (-w * 0.9, y), (-w, y - drop * 0.25), (-w, y - drop * 0.8), (-w * 0.8, y - drop), (w * 0.8, y - drop), (w, y - drop * 0.8), (w, y - drop * 0.25), (w * 0.9, y), (0.004, y)]
    return [lug, rod("sling swivel", [(a, b, z) for a, b in pts], r, "steel", sides=6, resolution=2)]


def band(name, z0, z1, w, top, bottom, n=2.4, proud=0.0012, material="steel", sides=28):
    """A band hugging the wood, a little proud of it."""
    b = loft(name, [oval(z, w + proud, top + proud, bottom - proud, n, sides=sides) for z in (z0, z1)], material)
    return bevel(b, 0.0009, 1, 40)


def ribbed(z0, z1, count, low, high):
    """Turned grooves between two places on a lathe profile."""
    out, step = [], (z1 - z0) / count
    for i in range(count):
        z = z0 + i * step
        out += [(z, high), (z + step * 0.45, high), (z + step * 0.6, low), (z + step * 0.95, low)]
    return out


# Along the round from its base, and the radius there, in millimetres.
ROUNDS = {
    "303": ([(0, 6.3), (0.2, 6.8), (1.5, 6.8), (1.7, 5.85), (45, 5.1), (49, 4.35), (56, 4.3), (56.2, 3.95)], [(56, 3.95), (62, 3.9), (68, 3.3), (74, 1.9), (78, 0.4)]),
    "792": ([(0, 5.5), (0.3, 5.95), (1.3, 5.95), (1.5, 5.2), (2.9, 5.2), (3.6, 5.95), (46, 5.45), (49.5, 4.55), (57, 4.5), (57.2, 4.1)], [(57, 4.1), (61, 4.05), (68, 3.3), (75, 1.8), (80.5, 0.3)]),
    "8r": ([(0, 7.4), (0.3, 8.0), (1.7, 8.0), (2, 6.9), (15, 6.7), (31, 5.8), (36, 4.6), (50, 4.4), (50.2, 4.1)], [(50, 4.1), (57, 4.05), (65, 3.2), (71, 1.8), (75, 0.4)]),
    "13": ([(0, 10.8), (0.5, 11.5), (2.2, 11.5), (2.6, 10.6), (62, 9.8), (73, 7.4), (91, 7.2), (91.3, 6.7)], [(91, 6.7), (101, 6.5), (115, 5.0), (126, 2.7), (133, 0.5)]),
    "455": ([(0, 6.4), (0.2, 6.75), (1.1, 6.75), (1.3, 6.1), (19, 6.05), (19.3, 5.8)], [(19, 5.8), (24, 5.4), (29, 3.9), (32, 1.6), (32.6, 0.3)]),
    "763": ([(0, 4.7), (0.2, 4.97), (1.1, 4.97), (1.3, 4.3), (2.4, 4.3), (3, 4.97), (18.5, 4.8), (21, 4.2), (25, 4.2), (25.2, 3.9)], [(25, 3.9), (29, 3.6), (33, 2.2), (34.8, 0.4)]),
    "9": ([(0, 4.7), (0.2, 4.98), (1.1, 4.98), (1.3, 4.4), (2.2, 4.4), (2.8, 4.98), (19, 4.9), (19.2, 4.5)], [(19, 4.5), (23, 4.2), (27, 2.7), (29.6, 0.4)]),
    "12": ([(0, 10.8), (0.4, 11.2), (1.7, 11.2), (2, 10.3), (17, 10.3), (17.4, 10.1), (62, 10.1), (64.5, 9.4), (65, 8.2)], None),
}


def cartridge(kind, at=(0, 0, 0), axis="y", way=1, sides=12, scale=SCALE):
    """A round standing on `at`, its nose along the axis (`way` -1: against it)."""
    case, bullet = ROUNDS[kind]
    k = scale / 1000

    def lathe(name, profile, material):
        p = [(way * a * k, r * k) for a, r in profile]
        return turned(name, p, material, at=at, axis=axis, sides=sides)

    # A dimple for the primer, where the bases show.
    out = [lathe("case", [(0.5, 2.4), (0.02, 2.7)] + case, "brass")]
    if bullet:
        out.append(lathe("bullet", bullet, "edge"))
    return out


def clip(kind, pitch, count=5, material="edge", depth=0.0062, z=0.0082):
    """Rounds side by side along x, noses up, and the sheet-metal clip that
    holds their rims: what the hand brings, in the frame the game hangs it in."""
    half = pitch * count / 2 + 0.001
    lip = depth * 0.72
    outline = [(-z, lip), (-z, -0.0022), (z, -0.0022), (z, lip), (z - 0.0026, lip), (z - 0.0026, lip - 0.0012), (z - 0.0012, lip - 0.0012), (z - 0.0012, -0.0010), (-z + 0.0012, -0.0010), (-z + 0.0012, lip - 0.0012), (-z + 0.0026, lip - 0.0012), (-z + 0.0026, lip)]
    holder = plate("clip", outline, -half, half, material)
    # Pressed windows in its back, which light it and show the bases.
    for i in range(count - 1):
        x = (i - (count - 2) / 2) * pitch
        cut(holder, block("window", (x - 0.0028, -0.01, -0.0040), (x + 0.0028, 0.0005, 0.0040), material))
    # The tabs at its ends that stop the rounds sliding out.
    ends = [block("clip tab", (s * half - 0.0006, -0.0022, -0.004), (s * half + 0.0006, 0.0035, 0.004), material) for s in (-1, 1)]
    rounds = []
    for i in range(count):
        rounds += cartridge(kind, ((i - (count - 1) / 2) * pitch, 0, 0.0006 * (-1) ** i))
    return {"clip": [holder, *ends], "rounds": rounds}
