"""What a soldier throws, and the round a crew loads: the bombs of each army,
the smoke canister, the rifle grenade, the bundled charge and a field gun's
shell. Real measures. A bomb stands about the point it tumbles round, its fuse
end up; the shell lies along z, its nose down -z, about the middle of its case."""
import math

from gun_parts import curve
from kit import *
from kit import bpy, mesh_object

TAU = 2 * math.pi
VIEWS = {
    "action": ((-0.22, 0.12, 0.22), (0, 0, 0), 44),
    "right": ((0.30, 0.05, 0.02), (0, 0, 0), 44),
}
# Colours that src/render/blender-join.ts knows: laid on the corners, so a bomb is one draw, and a second for its wood.
PAINTS = ("olive", "field grey", "iron", "tin", "cord", "green")


def cast(name, material, radius, tall, round_, down, bulge=2.0, neck=0.42, foot=0.5, round_ball=False):
    """Cast iron cut into squares by deep grooves, each square a little pillow. `radius` and `tall` are half its width and height."""
    us, vs = [], []
    for i in range(round_):
        us += [(i / round_, 1), ((i + 0.17) / round_, 0), ((i + 0.83) / round_, 0)]
    for j in range(down):
        vs += [(j / down, 1), ((j + 0.17) / down, 0), ((j + 0.83) / down, 0)]
    vs.append((1, 1))
    verts, faces, n = [], [], len(us)
    for v, across in vs:
        # From the shoulder down to the foot: an egg cut flat at both ends.
        y = tall * (1 - 2 * v)
        end = neck if y > 0 else foot
        r = radius * (1 - (1 - end) * abs(1 - 2 * v) ** (bulge + 0.6))
        if round_ball:
            r = radius * max(0.3, math.sqrt(max(0, 1 - (y / radius) ** 2)))
        for u, along in us:
            cut_ = 0.0034 if (along or (across and 0 < v < 1)) else 0
            a = TAU * u
            verts.append(((r - cut_) * math.cos(a), y, (r - cut_) * math.sin(a)))
    for j in range(len(vs) - 1):
        for i in range(n):
            faces.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    faces.append(tuple(range(n)))
    faces.append(tuple((len(vs) - 1) * n + i for i in range(n)))
    return mesh_object(name, verts, faces, material)


def ring(name, at, r, wire, material, sides=12, axis="z"):
    """A loop of wire: the pin's ring."""
    verts, faces, k = [], [], 5
    for i in range(sides):
        a = TAU * i / sides
        for j in range(k):
            b = TAU * j / k
            q = r + wire * math.cos(b)
            x, y, z = q * math.cos(a), q * math.sin(a), wire * math.sin(b)
            p = {"z": (x, y, z), "x": (z, y, x), "y": (x, z, y)}[axis]
            verts.append(tuple(p[m] + at[m] for m in range(3)))
    for i in range(sides):
        for j in range(k):
            faces.append((i * k + j, i * k + (j + 1) % k, (i + 1) % sides * k + (j + 1) % k, (i + 1) % sides * k + j))
    return mesh_object(name, verts, faces, material)


def lever(points, half, thick=0.0011, material="edge"):
    """The sprung strip that the hand holds down: (out, up) points, from the hinge over the top and down the side."""
    pts = curve(points, 3)
    verts, faces = [], []
    for i, (x, y) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy)
        nx, ny = -dy / d * thick, dx / d * thick
        w = half * (1 if i > 2 else 0.8)
        verts += [(x + nx, y + ny, -w), (x + nx, y + ny, w), (x - nx, y - ny, w), (x - nx, y - ny, -w)]
    for i in range(len(pts) - 1):
        for j in range(4):
            faces.append((i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j))
    n = len(pts) * 4
    faces += [(0, 1, 2, 3), (n - 4, n - 3, n - 2, n - 1)]
    return mesh_object("lever", verts, faces, material)


def egg():
    """The Mills bomb, No. 5: the striker's lever over its shoulder, the ring on its pin, the plug in its foot."""
    out = [cast("body", "olive", 0.0310, 0.0420, 8, 5)]
    out.append(turned("foot", [(-0.0480, 0.0125), (-0.0465, 0.0150), (-0.0410, 0.0155)], "edge", axis="y", sides=14))
    out.append(cross("slot", [(-0.0125, -0.0484), (0.0125, -0.0484), (0.0125, -0.0476), (-0.0125, -0.0476)], -0.0014, 0.0014, "dark"))
    out.append(turned("shoulder", [(0.0400, 0.0150), (0.0440, 0.0130), (0.0530, 0.0095), (0.0590, 0.0090), (0.0605, 0.0070)], "olive", axis="y", sides=12))
    # The two ears that the lever hinges between.
    for z in (-1, 1):
        out.append(block("ear", (0.0020, 0.0420, z * 0.0085 - 0.0018), (0.0140, 0.0580, z * 0.0085 + 0.0018), "olive"))
    out.append(turned("filler", [(0.0250, 0.0060), (0.0325, 0.0060), (0.0332, 0.0045)], "edge", at=(0, 0.0170, 0), axis="x", sides=9))
    out.append(lever([(-0.0060, 0.0600), (0.0040, 0.0632), (0.0160, 0.0600), (0.0265, 0.0440), (0.0345, 0.0200), (0.0362, -0.0040), (0.0335, -0.0270)], 0.0068))
    out.append(turned("pin", [(-0.0160, 0.0013), (0.0170, 0.0013)], "edge", at=(0.0080, 0.0530, 0), sides=6))
    out.append(ring("pin ring", (0.0080, 0.0420, -0.0185), 0.0112, 0.0011, "edge", axis="x"))
    return out


def pineapple():
    """The French F1: longer ribs, and a brass igniter with its own lever."""
    out = [cast("body", "iron", 0.0290, 0.0400, 8, 4, bulge=2.6, neck=0.46, foot=0.46)]
    out.append(turned("igniter", [(0.0370, 0.0135), (0.0430, 0.0135), (0.0440, 0.0105), (0.0590, 0.0100), (0.0600, 0.0118), (0.0650, 0.0118), (0.0665, 0.0095)], "brass", axis="y", sides=14))
    out.append(lever([(-0.0100, 0.0660), (0.0060, 0.0690), (0.0180, 0.0600), (0.0290, 0.0360), (0.0330, 0.0060), (0.0318, -0.0200)], 0.0062))
    out.append(ring("pin ring", (-0.0130, 0.0480, 0), 0.0100, 0.0010, "edge", axis="z"))
    return out


def stick_head(x=0.0, z=0.0, low=0.055, high=0.165, sides=18):
    return turned(
        "can",
        [(low, 0.0200), (low + 0.0015, 0.0335), (low + 0.0040, 0.0358), (low + 0.0070, 0.0345), (high - 0.0070, 0.0345), (high - 0.0040, 0.0360), (high - 0.0010, 0.0345), (high - 0.0022, 0.0290), (high - 0.0010, 0.0060)],
        "field grey",
        at=(x, 0, z),
        axis="y",
        sides=sides,
    )


def handle(low, high, sides=14):
    k = high - low
    return turned("handle", [(low + k * t, r) for t, r in ((0, 0.0165), (0.02, 0.0185), (0.08, 0.0182), (0.2, 0.0155), (0.55, 0.0132), (0.85, 0.0142), (0.97, 0.0165), (1, 0.0165))], "walnut", axis="y", sides=sides)


def stick():
    """The Stielhandgranate: a pressed can with rolled rims on a turned beech handle, a screw cap over its cord, a hook for the belt."""
    out = [stick_head(), handle(-0.168, 0.050)]
    out.append(turned("socket", [(0.0360, 0.0168), (0.0375, 0.0185), (0.0500, 0.0190), (0.0555, 0.0225)], "field grey", axis="y", sides=16))
    out.append(turned("cap", [(-0.1880, 0.0140), (-0.1865, 0.0170), (-0.1690, 0.0185), (-0.1665, 0.0192), (-0.1645, 0.0185)], "edge", axis="y", sides=16))
    out.append(rod("belt hook", [(0, 0.1500, 0.0350), (0, 0.1420, 0.0440), (0, 0.1000, 0.0450), (0, 0.0720, 0.0420), (0, 0.0680, 0.0470)], 0, "edge", strap=(0.0065, 0.0010), resolution=2))
    return out


def tin():
    """The jam-tin bomb of Anzac: soldered rims, wire twisted round it both ways, a fuse through the lid."""
    out = [turned("tin", [(-0.0560, 0.0370), (-0.0565, 0.0405), (-0.0535, 0.0415), (-0.0515, 0.0395), (0.0515, 0.0395), (0.0535, 0.0415), (0.0565, 0.0405), (0.0560, 0.0370), (0.0540, 0.0360), (0.0545, 0.0060)], "tin", axis="y", sides=20)]
    for y in (-0.0240, 0.0060, 0.0290):
        out.append(ring("wire", (0, y, 0), 0.0402, 0.0016, "dark", sides=18, axis="y"))
    for a in (0.6, 0.6 + math.pi / 2):
        c, s = math.cos(a), math.sin(a)
        loop = [(q * c, y, q * s) for q, y in ((-0.0420, -0.0400), (-0.0425, 0.0560), (-0.0300, 0.0590), (0.0300, 0.0590), (0.0425, 0.0560), (0.0420, -0.0400))]
        out.append(rod("wire", loop, 0.0015, "dark", sides=4, resolution=2))
    out.append(turned("plug", [(0.0540, 0.0090), (0.0600, 0.0080), (0.0605, 0.0050)], "dark", at=(0.0120, 0, 0), axis="y", sides=8))
    out.append(rod("fuse", [(0.0120, 0.0560, 0), (0.0120, 0.0800, 0), (0.0170, 0.1000, 0.0030), (0.0290, 0.1120, 0.0050)], 0.0036, "cord", sides=6, resolution=3))
    return out


def cricket_ball():
    """The Ottoman bomb: a cast ball, scored round and down, a brass neck and a cord."""
    out = [cast("ball", "iron", 0.0450, 0.0430, 8, 5, round_ball=True)]
    out.append(turned("neck", [(0.0400, 0.0140), (0.0460, 0.0140), (0.0475, 0.0110), (0.0580, 0.0105), (0.0590, 0.0080)], "brass", axis="y", sides=12))
    out.append(rod("fuse", [(0, 0.0560, 0), (0, 0.0700, 0), (0.0040, 0.0820, 0.0020), (0.0130, 0.0900, 0.0040)], 0.0036, "cord", sides=6, resolution=3))
    return out


def canister():
    """The smoke canister: beads pressed in its sides, a painted band, holes in its lid, a striker under a tab."""
    r = 0.0340
    side = [(-0.0700, r - 0.0030), (-0.0705, r + 0.0006), (-0.0680, r + 0.0016), (-0.0655, r)]
    for y in (-0.0360, 0.0360):
        side += [(y - 0.0040, r), (y, r - 0.0022), (y + 0.0040, r)]
    side += [(0.0600, r), (0.0625, r + 0.0016), (0.0650, r + 0.0006), (0.0645, r - 0.0030), (0.0630, r - 0.0040), (0.0632, 0.0060)]
    out = [turned("can", side, "tin", axis="y", sides=20)]
    out.append(turned("band", [(-0.0140, r + 0.0002), (-0.0135, r + 0.0008), (0.0135, r + 0.0008), (0.0140, r + 0.0002)], "green", axis="y", sides=20))
    for i in range(6):
        a = TAU * i / 6
        out.append(turned("vent", [(0.0630, 0.0042), (0.0637, 0.0040)], "dark", at=(0.0215 * math.cos(a), 0, 0.0215 * math.sin(a)), axis="y", sides=6))
    out.append(turned("striker", [(0.0620, 0.0110), (0.0690, 0.0105), (0.0700, 0.0085), (0.0780, 0.0080), (0.0790, 0.0060)], "edge", axis="y", sides=12))
    out.append(lever([(-0.0060, 0.0795), (0.0060, 0.0800), (0.0200, 0.0740), (0.0360, 0.0560), (0.0385, 0.0240)], 0.0055))
    out.append(ring("pin ring", (0, 0.0720, -0.0170), 0.0090, 0.0010, "edge", axis="x"))
    return out


def rifle():
    """A Mills bomb on its gas check, as the cup throws it."""
    out = [cast("body", "iron", 0.0305, 0.0410, 8, 5)]
    out.append(turned("gas check", [(-0.0620, 0.0300), (-0.0625, 0.0318), (-0.0590, 0.0325), (-0.0570, 0.0310), (-0.0565, 0.0120), (-0.0410, 0.0120)], "edge", axis="y", sides=20))
    out.append(turned("top", [(0.0390, 0.0140), (0.0430, 0.0130), (0.0540, 0.0095), (0.0600, 0.0080), (0.0610, 0.0060)], "edge", axis="y", sides=12))
    return out


def charge():
    """Six heads wired round a stick grenade, for a tank."""
    out = [stick_head(0, 0, -0.050, 0.062, 14)]
    for i in range(6):
        a = TAU * i / 6
        out.append(stick_head(0.0720 * math.cos(a), 0.0720 * math.sin(a), -0.050, 0.055 + 0.003 * math.sin(i * 2.6), 12))
    # Wire drawn tight round the outside: straight from head to head.
    for y in (-0.0240, 0.0280):
        for turn_ in (-0.0030, 0.0030):
            pts = []
            for i in range(6):
                for d in (-0.42, 0, 0.42):
                    a = TAU * i / 6
                    pts.append((0.0720 * math.cos(a) + 0.0370 * math.cos(a + d), y + turn_ + 0.002 * math.sin(a * 2), 0.0720 * math.sin(a) + 0.0370 * math.sin(a + d)))
            verts, faces, k = [], [], 4
            for i, (x, h, z) in enumerate(pts):
                m = math.hypot(x, z)
                for b in range(k):
                    q = TAU * b / k
                    verts.append((x + x / m * 0.0018 * math.cos(q), h + 0.0018 * math.sin(q), z + z / m * 0.0018 * math.cos(q)))
            n = len(pts)
            for i in range(n):
                for b in range(k):
                    faces.append((i * k + b, i * k + (b + 1) % k, (i + 1) % n * k + (b + 1) % k, (i + 1) % n * k + b))
            out.append(mesh_object("binding", verts, faces, "dark"))
    out.append(handle(-0.205, -0.050))
    out.append(turned("cap", [(-0.2230, 0.0140), (-0.2215, 0.0170), (-0.2060, 0.0185), (-0.2030, 0.0190), (-0.2010, 0.0182)], "edge", axis="y", sides=14))
    return out


def shell_case():
    """The brass case of a field gun's round: drawn in a little at the mouth, its rim and primer at the back."""
    return [
        turned("case", [(-0.1500, 0.0400), (-0.1490, 0.0412), (-0.1380, 0.0420), (0.1420, 0.0450), (0.1428, 0.0502), (0.1500, 0.0502), (0.1505, 0.0480), (0.1490, 0.0460), (0.1490, 0.0130)], "brass", sides=28),
        turned("primer", [(0.1480, 0.0128), (0.1500, 0.0126), (0.1494, 0.0060)], "edge", sides=12),
    ]


def shell_nose():
    """The shell in it: a copper driving band, a grey body, a brass fuse with its setting ring."""
    return [
        turned("driving band", [(-0.1460, 0.0400), (-0.1560, 0.0412), (-0.1575, 0.0400)], "brass", sides=24),
        turned("shell", [(-0.1480, 0.0385), (-0.1600, 0.0392), (-0.1610, 0.0396), (-0.2100, 0.0396), (-0.2350, 0.0370), (-0.2560, 0.0320), (-0.2720, 0.0265)], "field grey", sides=24),
        turned("shell stripe", [(-0.1930, 0.0397), (-0.1935, 0.0401), (-0.2035, 0.0401), (-0.2040, 0.0397)], "cord", sides=24),
        turned("fuse", [(-0.2715, 0.0268), (-0.2725, 0.0285), (-0.2800, 0.0280), (-0.2805, 0.0262), (-0.2830, 0.0262), (-0.2835, 0.0272), (-0.2890, 0.0262), (-0.3020, 0.0170), (-0.3090, 0.0100), (-0.3120, 0.0040)], "brass", sides=20),
    ]


def build():
    for name in PAINTS:
        bpy.data.materials.new(name)
    return {
        "egg": egg(),
        "pineapple": pineapple(),
        "stick": stick(),
        "tin": tin(),
        "ball": cricket_ball(),
        "canister": canister(),
        "rifle": rifle(),
        "charge": charge(),
        "case": shell_case(),
        "nose": shell_nose(),
    }
