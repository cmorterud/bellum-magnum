"""The Tankgewehr M1918: a Mauser action grown by a third, a barrel over a
metre long, a pistol grip and a bipod. One round at a time, by hand."""
import mauser
from gun_parts import *
from kit import *

B = mauser.B
K = 1.26
VIEWS = {
    "action": ((-0.30, 0.36, 0.34), (0, 0.05, 0.06), 42),
    "right": ((0.44, 0.22, 0.40), (0, 0.03, 0.06), 46),
    "nose": ((-0.40, 0.30, -0.95), (0, 0.02, -0.55), 50),
}


def furniture():
    whole = [
        (-0.385, 0.0205, B + 0.0205, B - 0.0330, 2.3),
        (-0.250, 0.0245, B + 0.0240, B - 0.0400, 2.4),
        (-0.110, 0.0290, B + 0.0265, B - 0.0550, 2.6),
        (0.020, 0.0305, B + 0.0265, B - 0.0660, 2.9),
        (0.120, 0.0300, B + 0.0255, B - 0.0700, 3.0),
        (0.215, 0.0240, B + 0.0160, B - 0.0660, 2.6),
    ]
    lower = loft("forend", smooth_rings(whole, 2, sides=28), "walnut")
    cut(lower, block("above", (-0.1, B - 0.0015, -0.9), (0.1, 0.3, 0.3), "walnut"))
    cut(lower, block("action well", (-0.0210, B - 0.038, -0.066), (0.0210, 0.3, 0.190), "dark"))
    cut(lower, plate("wrist slope", [(0.150, B - 0.0060), (0.176, B - 0.0110), (0.240, B - 0.0230), (0.240, 0.3), (0.150, 0.3)], -0.1, 0.1, "walnut"))
    cut(lower, block("right lip", (0, B - 0.0115, 0.0), (0.1, 0.3, 0.124), "walnut"))
    cut(lower, block("handle notch", (0, B - 0.015, 0.152), (0.1, 0.3, 0.186), "walnut"))
    bevel(lower, 0.0018, 1, 40)
    s = [
        (0.205, 0.0235, B - 0.012, B - 0.0660, 2.5),
        (0.240, 0.0222, B - 0.024, B - 0.0720, 2.3),
        (0.290, 0.0225, B - 0.033, B - 0.0880, 2.4),
        (0.380, 0.0245, B - 0.038, B - 0.1130, 2.6),
        (0.525, 0.0265, B - 0.046, B - 0.1530, 2.8),
    ]
    stock = loft("butt", smooth_rings(s, 3, sides=22), "walnut")
    bevel(stock, 0.002, 1, 40)
    # The grip is a piece of its own under the wrist.
    grip = plate("pistol grip", curve([(0.196, B - 0.060), (0.190, B - 0.085), (0.196, B - 0.120), (0.204, B - 0.168)]) + curve([(0.246, B - 0.168), (0.243, B - 0.130), (0.236, B - 0.095), (0.246, B - 0.064)]), -0.0195, 0.0195, "walnut")
    bevel(grip, 0.0090, 3, 40)
    return [lower, stock, grip, butt_plate(0.5245, 0.0275, B - 0.044, B - 0.155)]


def barrel():
    m = -1.16
    b = turned("barrel", [(m, 0.0080), (m + 0.001, 0.0122), (m + 0.004, 0.0132), (-0.62, 0.0150), (-0.40, 0.0172), (-0.19, 0.0200), (-0.066, 0.0225)], "steel", at=(0, B, 0), sides=26)
    cut(b, turned("bore", [(m - 0.01, 0.0072), (m + 0.03, 0.0072)], "dark", at=(0, B, 0), sides=16))
    out = [b, *front_sight(m + 0.045, B, r=0.0152)]
    out += leaf_sight(-0.215, B + 0.0245, half=0.0088, bed=0.0140)
    out.append(band("nose band", -0.392, -0.366, 0.0208, B + 0.0208, B - 0.0335, 2.3))
    # The bipod's collar and its legs, swung forward out of the way.
    out.append(turned("bipod collar", [(-0.4320, 0.0190), (-0.4310, 0.0208), (-0.4040, 0.0208), (-0.4030, 0.0190)], "steel", at=(0, B, 0), sides=26))
    head = block("bipod head", (-0.0150, B - 0.0370, -0.4270), (0.0150, B - 0.0170, -0.4080), "steel")
    bevel(head, 0.0025, 1, 40)
    out.append(head)
    for s in (-1, 1):
        out.append(rod("bipod leg", [(s * 0.012, B - 0.030, -0.417), (s * 0.026, B - 0.040, -0.440), (s * 0.040, B - 0.046, -0.560), (s * 0.052, B - 0.050, -0.700)], 0.0058, "steel", sides=8, resolution=2))
        foot = plate("bipod foot", [(-0.704, B - 0.066), (-0.704, B - 0.034), (-0.698, B - 0.034), (-0.698, B - 0.066)], s * 0.052 - 0.012, s * 0.052 + 0.012, "steel")
        bevel(foot, 0.0014, 1, 40)
        out.append(foot)
    return out


def build():
    k = mauser.KINDS["gewehr98"]
    about = (0, B, 0)
    y = B - 0.0700
    under = [guard(y, 0.128, 0.194, 0.042, 0.0068, 0.0018), trigger(y + 0.006, 0.164, 0.036, 0.0042)]
    plate_ = plate("trigger plate", [(0.030, y - 0.0020), (0.210, y + 0.0010), (0.210, y + 0.006), (0.030, y + 0.004)], -0.0130, 0.0130, "steel")
    bevel(plate_, 0.0012, 1, 40)
    return {
        "body": furniture() + barrel() + scaled(mauser.action(), K, about) + under + [plate_],
        "bolt": scaled(mauser.bolt(k), K, about),
        "rounds": cartridge("13", (0, 0, 0), sides=16),
    }
