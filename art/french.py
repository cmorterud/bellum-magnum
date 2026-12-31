"""France's rifles, the Berthier with its deep magazine and the Lebel with its
steel body and a tube of rounds under the barrel. Straight wrists, no pistol
grip, a round grip on the bolt's end. Each has a script of its own."""
import bpy
from gun_parts import *
from kit import *

B = 0.074
SIGHT = 0.1125
KNOB = 0.083
Z = 0.13


def butt():
    s = [
        (0.158, 0.0198, B - 0.006, B - 0.0520, 2.5),
        (0.190, 0.0190, B - 0.014, B - 0.0560, 2.3),
        (0.225, 0.0192, B - 0.024, B - 0.0680, 2.2),
        (0.265, 0.0200, B - 0.031, B - 0.0830, 2.3),
        (0.330, 0.0216, B - 0.036, B - 0.1020, 2.5),
        (0.430, 0.0232, B - 0.043, B - 0.1280, 2.6),
        (0.536, 0.0242, B - 0.051, B - 0.1560, 2.8),
    ]
    stock = loft("butt", smooth_rings(s, 3, sides=22), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [stock, butt_plate(0.5355, 0.0250, B - 0.050, B - 0.158), *swivel(B - 0.128, 0.420)]


def nose(muzzle, tip, band_z, low):
    out = []
    m = muzzle
    b = turned("barrel", [(m, 0.0052), (m + 0.0008, 0.0078), (m + 0.003, 0.0086), (-0.25, 0.0112), (-0.10, 0.0145), (-0.050, 0.0155)], "steel", at=(0, B, 0), sides=22)
    cut(b, turned("bore", [(m - 0.01, 0.0045), (m + 0.022, 0.0045)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    t = tip
    cap = loft("nose cap", [oval(z, w, B + top, B - d, 2.3, sides=28) for z, w, top, d in ((t - 0.012, 0.0140, 0.0138, 0.0225), (t - 0.009, 0.0160, 0.0162, 0.0255), (t + 0.044, 0.0172, 0.0182, 0.0282), (t + 0.046, 0.0166, 0.0176, 0.0276))], "steel")
    bevel(cap, 0.0010, 1, 40)
    out.append(cap)
    # The rod the rifles are stacked by stands off the cap to the right.
    out.append(rod("stacking rod", [(0.0130, B - 0.017, t + 0.012), (0.0165, B - 0.019, t - 0.002), (0.0165, B - 0.019, t - 0.060)], 0.0022, "steel", sides=8, resolution=2))
    # The boss the needle bayonet locks on.
    out.append(turned("bayonet boss", [(t - 0.024, 0.0050), (t - 0.023, 0.0060), (t - 0.008, 0.0060)], "steel", at=(0, B - 0.0170, 0), sides=14))
    w = 0.0180
    out.append(band("barrel band", band_z - 0.008, band_z + 0.008, w, B + 0.0186, B - low, 2.3))
    out += swivel(B - low - 0.006, band_z)
    out += front_sight(m + 0.022, B, r=0.0102)
    return out


def bolt():
    out = []
    body = turned("bolt body", [(-0.012, 0.0085), (-0.0105, 0.0098), (0.004, 0.0098), (0.0045, 0.0106), (0.012, 0.0106), (0.0125, 0.0100), (0.140, 0.0100), (0.1405, 0.0092)], "edge", at=(0, B, 0), sides=24)
    rib = plate("bolt rib", [(0.016, B + 0.007), (0.018, B + 0.0134), (Z - 0.006, B + 0.0134), (Z + 0.006, B + 0.0125), (Z + 0.007, B + 0.007)], -0.0042, 0.0042, "edge")
    bevel(rib, 0.0010, 1, 40)
    turn(rib, -90, "z", (0, B, 0))
    out += [body, rib, *straight_handle(B, Z, KNOB, r=0.0060, knob=0.0122)]
    # The round, knurled grip that cocks it.
    grip = turned("cocking piece", [(0.1415, 0.0080), (0.142, 0.0108), (0.158, 0.0108), (0.1585, 0.0085), (0.166, 0.0080), (0.167, 0.0105), *ribbed(0.168, 0.182, 4, 0.0112, 0.0122), (0.1830, 0.0112), (0.1845, 0.0085)], "steel", at=(0, B, 0), sides=24)
    out.append(grip)
    top = block("cocking rib", (-0.0036, B + 0.006, 0.143), (0.0036, B + 0.0152, 0.160), "steel")
    bevel(top, 0.0012, 1, 40)
    out.append(top)
    return out


def berthier(muzzle, tip, band_z, guard_end):
    whole = [
        (tip, 0.0155, B + 0.0165, B - 0.0265, 2.3),
        (tip * 0.72, 0.0172, B + 0.0182, B - 0.0290, 2.3),
        (tip * 0.45, 0.0196, B + 0.0200, B - 0.0325, 2.4),
        (tip * 0.2, 0.0222, B + 0.0210, B - 0.0390, 2.5),
        (-0.03, 0.0236, B + 0.0210, B - 0.0470, 2.8),
        (0.085, 0.0236, B + 0.0205, B - 0.0520, 3.0),
        (0.168, 0.0200, B + 0.0160, B - 0.0520, 2.6),
    ]
    lower = loft("forend", smooth_rings(whole, 2, sides=28), "walnut")
    seam = B - 0.0015
    cut(lower, block("above", (-0.1, seam, -0.9), (0.1, 0.3, 0.3), "walnut"))
    cut(lower, block("action well", (-0.0160, B - 0.030, -0.052), (0.0160, 0.3, 0.150), "dark"))
    cut(lower, plate("wrist slope", [(0.112, B - 0.0045), (0.138, B - 0.0085), (0.200, B - 0.0180), (0.200, 0.3), (0.112, 0.3)], -0.1, 0.1, "walnut"))
    cut(lower, block("handle notch", (0, B - 0.012, Z - 0.012), (0.1, 0.3, Z + 0.012), "walnut"))
    for side in (-1, 1):
        cut(lower, turned("groove", [(tip * 0.50, 0.0005), (tip * 0.48, 0.0046), (-0.095, 0.0058), (-0.075, 0.0005)], "walnut", at=(side * 0.0240, B - 0.0145, 0), sides=12))
    bevel(lower, 0.0015, 1, 40)
    g = loft("handguard", [oval(z, w, B + top, B - 0.012, 2.2, sides=28) for z, w, top in ((guard_end, 0.0166, 0.0178), (guard_end + 0.02, 0.0172, 0.0184), (-0.235, 0.0196, 0.0202), (-0.212, 0.0196, 0.0202))], "walnut")
    cut(g, block("below", (-0.1, -0.2, -0.9), (0.1, seam + 0.0012, 0.3), "walnut"))
    bevel(g, 0.0014, 1, 40)
    out = [lower, g, *butt(), *nose(muzzle, tip, band_z, 0.0300), *leaf_sight(-0.205, B + 0.0205)]
    # The receiver: a slim tube, open on top, split behind for the handle to pass.
    body = turned("receiver", [(-0.056, 0.0160), (-0.054, 0.0180), (0.000, 0.0184), (0.150, 0.0178), (0.153, 0.0166)], "steel", at=(0, B, 0), sides=32)
    cut(body, turned("raceway", [(-0.012, 0.0114), (0.2, 0.0114)], "dark", at=(0, B, 0), sides=24))
    cut(body, block("top opening", (-0.0125, B + 0.001, 0.000), (0.0125, 0.2, 0.2), "dark"))
    cut(body, block("right wall", (0, B - 0.0030, 0.000), (0.1, 0.2, 0.2), "dark"))
    cut(body, block("left wall", (-0.1, B + 0.0085, 0.000), (0, 0.2, 0.094), "dark"))
    bevel(body, 0.0009, 1, 35)
    out.append(body)
    # Two horns guide the packet down.
    for s in (-1, 1):
        horn = plate("packet guide", [(0.094, B - 0.002), (0.094, B + 0.0175), (0.099, B + 0.0205), (0.108, B + 0.0185), (0.114, B - 0.002)], s * 0.0118, s * 0.0172, "steel")
        bevel(horn, 0.0012, 1, 40)
        out.append(horn)
    out.append(block("follower", (-0.0100, B - 0.030, 0.004), (0.0100, B - 0.0215, 0.092), "edge"))
    tang = loft("tang", [oval(z, w, top, B - 0.030, 2.6, sides=20) for z, w, top in ((0.140, 0.0140, B - 0.0110), (0.160, 0.0115, B - 0.0120), (0.205, 0.0080, B - 0.0185), (0.212, 0.0050, B - 0.0215))], "steel")
    bevel(tang, 0.0008, 1, 40)
    out.append(tang)
    # The deep box that gave it five rounds in place of three, one piece with the guard.
    y = B - 0.0515
    box = plate("magazine", [(-0.006, y + 0.006), (-0.004, y - 0.0320), (0.006, y - 0.0420), (0.030, y - 0.0440), (0.080, y - 0.0330), (0.094, y - 0.0200), (0.098, y + 0.006)], -0.0128, 0.0128, "steel")
    bevel(box, 0.0030, 2, 40)
    lid = plate("magazine lid", [(0.004, y - 0.0425), (0.031, y - 0.0452), (0.081, y - 0.0342), (0.081, y - 0.0320), (0.031, y - 0.0425), (0.004, y - 0.0405)], -0.0105, 0.0105, "edge")
    bevel(lid, 0.0006, 1, 40)
    out += [box, lid]
    out += [guard(y + 0.001, 0.108, 0.198, 0.038), trigger(y + 0.006, 0.150, 0.033)]
    for z in (0.110, -0.030):
        for s in (-1, 1):
            out.append(screw((s * 0.0234, B - 0.024, z), s, 0.0042))
    packet = clip("8r", 0.0136, material="steel", depth=0.030, z=0.0098)
    # A packet: the sheet wraps the rounds halfway up, and goes in with them.
    return {"body": out, "bolt": bolt(), **packet}


def lebel():
    tip, muzzle = -0.665, -0.80
    fore = [
        (tip, 0.0155, B + 0.0165, B - 0.0265, 2.3),
        (tip * 0.72, 0.0180, B + 0.0182, B - 0.0320, 2.4),
        (tip * 0.45, 0.0205, B + 0.0200, B - 0.0370, 2.5),
        (tip * 0.2, 0.0222, B + 0.0210, B - 0.0410, 2.7),
        (-0.052, 0.0222, B + 0.0210, B - 0.0430, 2.9),
    ]
    lower = loft("forend", smooth_rings(fore, 2, sides=28), "walnut")
    cut(lower, block("above", (-0.1, B - 0.0015, -0.9), (0.1, 0.3, 0.3), "walnut"))
    for side in (-1, 1):
        cut(lower, turned("groove", [(-0.36, 0.0005), (-0.345, 0.0046), (-0.110, 0.0058), (-0.090, 0.0005)], "walnut", at=(side * 0.0238, B - 0.0145, 0), sides=12))
    bevel(lower, 0.0015, 1, 40)
    out = [lower, *butt(), *nose(muzzle, tip, -0.42, 0.0350), *leaf_sight(-0.205, B + 0.0185)]
    # All steel from the fore-end to the wrist: flat sides, rounded over the bolt.
    side = [(-0.054, B + 0.004), (-0.054, B - 0.0420), (0.110, B - 0.0500), (0.160, B - 0.0520), (0.166, B - 0.0450), (0.166, B - 0.0070), (0.150, B - 0.0010), (0.120, B + 0.004)]
    body = plate("receiver box", side, -0.0190, 0.0190, "steel")
    bevel(body, 0.0024, 2, 40)
    top = turned("receiver", [(-0.056, 0.0168), (-0.054, 0.0186), (0.000, 0.0188), (0.150, 0.0184), (0.153, 0.0170)], "steel", at=(0, B, 0), sides=32)
    for ob in (body, top):
        cut(ob, turned("raceway", [(-0.012, 0.0116), (0.2, 0.0116)], "dark", at=(0, B, 0), sides=24))
        cut(ob, block("top opening", (-0.0128, B - 0.004, 0.000), (0.0128, 0.2, 0.2), "dark"))
        cut(ob, block("right wall", (0, B + 0.0005, 0.000), (0.1, 0.2, 0.2), "dark"))
        cut(ob, block("left wall", (-0.1, B + 0.0095, 0.000), (0, 0.2, 0.094), "dark"))
        cut(ob, block("handle notch", (0, B - 0.009, Z - 0.011), (0.1, 0.2, Z + 0.011), "dark"))
    # The trough that lifts each round from the tube to the barrel.
    cut(body, block("trough", (-0.0098, B - 0.022, -0.006), (0.0098, 0.2, 0.094), "dark"))
    bevel(top, 0.0008, 1, 35)
    out += [body, top]
    lift = block("lifter", (-0.0090, B - 0.0235, -0.004), (0.0090, B - 0.0190, 0.090), "edge")
    cut(lift, turned("lifter bed", [(-0.02, 0.0072), (0.1, 0.0072)], "edge", at=(0, B - 0.0145, 0), sides=14))
    out.append(lift)
    # The cut-off on the right, and the body's screws.
    lever = plate("cut-off", [(0.082, B - 0.030), (0.080, B - 0.024), (0.108, B - 0.0225), (0.116, B - 0.026), (0.108, B - 0.030)], 0.0186, 0.0222, "edge")
    bevel(lever, 0.0010, 1, 40)
    out.append(lever)
    for z, y in ((-0.036, B - 0.030), (0.040, B - 0.038), (0.140, B - 0.034)):
        for s in (-1, 1):
            out.append(screw((s * 0.0190, y, z), s, 0.0046))
    y = B - 0.0505
    out += [guard(y, 0.102, 0.192, 0.038), trigger(y + 0.006, 0.148, 0.033)]
    return {"body": out, "bolt": bolt(), "loader": cartridge("8r", (0, 0, 0.0375), axis="z", way=-1)}
