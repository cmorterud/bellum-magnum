"""What a fist holds in a raid: a trench club, its head down -z and the hand at
z 0.2, and a trench knife with the hand at z 0.1."""
from gun_parts import *
from kit import *

VIEWS = {
    "action": ((-0.34, 0.26, 0.34), (0, 0, 0.0), 44),
    "right": ((0.42, 0.12, 0.16), (0, 0, 0.02), 60),
    "nose": ((-0.26, 0.18, -0.50), (0, 0, -0.06), 40),
}


def club():
    wood = turned(
        "club",
        [(-0.2480, 0.0160), (-0.2450, 0.0270), (-0.2350, 0.0345), (-0.2000, 0.0385), (-0.1400, 0.0390), (-0.0900, 0.0350), (-0.0500, 0.0235), (-0.0200, 0.0175), (0.0600, 0.0155), (0.1300, 0.0165), (0.2300, 0.0180), (0.2800, 0.0165), (0.2900, 0.0170), (0.3000, 0.0225), (0.3150, 0.0245), (0.3260, 0.0215), (0.3290, 0.0120)],
        "walnut",
        sides=26,
    )
    out = [wood]
    for z, r in ((-0.0800, 0.0338), (-0.2220, 0.0372)):
        out.append(turned("iron band", [(z - 0.0110, r + 0.0006), (z - 0.0100, r + 0.0034), (z + 0.0100, r + 0.0034), (z + 0.0110, r + 0.0006)], "steel", sides=28))
    for row in range(3):
        z = -0.1120 - row * 0.0380
        r = (0.0370, 0.0392, 0.0390)[row]
        for i in range(7):
            a = (i + (row % 2) / 2) / 7 * 360
            s = turned("hobnail", [(r - 0.0030, 0.0090), (r + 0.0030, 0.0086), (r + 0.0085, 0.0050), (r + 0.0105, 0.0010)], "edge", axis="x", at=(0, 0, z), sides=8)
            out.append(turn(s, a, "z", (0, 0, z)))
    # Cord wound where the fist closes, and a loop for the wrist.
    out.append(turned("cord", [(0.1350, 0.0168), *ribbed(0.1380, 0.2520, 14, 0.0184, 0.0206), (0.2540, 0.0170)], "dark", sides=16))
    loop = [(0.0, -0.0160, 0.2860), (0.0140, -0.0300, 0.2950), (0.0180, -0.0560, 0.3050), (0.0, -0.0760, 0.3100), (-0.0180, -0.0560, 0.3050), (-0.0140, -0.0300, 0.2950), (0.0, -0.0160, 0.2860)]
    out.append(rod("wrist loop", loop, 0.0026, "dark", sides=6, resolution=3))
    return out


def knife():
    rings = []
    for z, top, low, w in ((0.0360, 0.0135, -0.0135, 0.0034), (-0.0600, 0.0135, -0.0135, 0.0034), (-0.1050, 0.0118, -0.0120, 0.0030), (-0.1420, 0.0060, -0.0070, 0.0020), (-0.1580, -0.0004, -0.0016, 0.0003)):
        mid = (top + low) / 2
        rings.append([(-0.0003, top, z), (0.0003, top, z), (w, mid, z), (0.0003, low, z), (-0.0003, low, z), (-w, mid, z)])
    out = [loft("knife blade", rings, "edge")]
    g = plate("knife guard", [(0.0340, -0.0360), (0.0340, 0.0330), (0.0400, 0.0350), (0.0430, 0.0300), (0.0430, -0.0360)], -0.0080, 0.0080, "steel")
    bevel(g, 0.0022, 2, 40)
    out.append(g)
    # The bow over the knuckles.
    out.append(rod("knuckle bow", [(0, -0.0340, 0.0390), (0, -0.0460, 0.0480), (0, -0.0480, 0.0900), (0, -0.0440, 0.1360), (0, -0.0160, 0.1520), (0, 0, 0.1540)], 0, "steel", strap=(0.0075, 0.0018), resolution=4))
    out.append(loft("knife grip", [oval(z, w, h, -h, 2.4, sides=20) for z, w, h in ((0.0430, 0.0110, 0.0140), (0.0600, 0.0130, 0.0165), (0.0980, 0.0140, 0.0180), (0.1350, 0.0128, 0.0160), (0.1500, 0.0112, 0.0142))], "walnut"))
    for z in (0.0700, 0.0980, 0.1260):
        out.append(loft("grip ring", [oval(q, 0.0146, 0.0184, -0.0184, 2.4, sides=20) for q in (z - 0.0014, z + 0.0014)], "walnut"))
    out.append(turned("knife pommel", [(0.1480, 0.0130), (0.1500, 0.0150), (0.1570, 0.0140), (0.1600, 0.0090)], "steel", sides=16))
    return out


def build():
    return {"club": club(), "knife": knife()}
