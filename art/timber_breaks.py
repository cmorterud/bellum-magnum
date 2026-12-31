"""What is left of a timber bay of a house once it is broken, in the same ways
as the brick ones (wall_breaks.py; the names here start with `wood-`): upright
boards snapped off at odd heights, and the rail they were nailed to. A barn
shows the boards. Inside a house they stood under plaster, which `face` and
`inside` then are, and which comes away further back than they do."""
import random

from mathutils import Vector, noise

import breaks
from breaks import HALF, SHAPES, Mesh, Sill, ends, facing, finish, hole_of, plan  # noqa: F401 (build.py runs finish)

THICK = plan["timber"] / 2
BOARD = plan["bay"] / 16


def stands(hole, x, lo=0.0, step=0.02):
    """The runs of a board, upright at x, that the hole leaves: from where to where, and which ends broke.
    What broke at both ends has fallen."""
    runs, start = [], None
    count = round(hole.height / step)
    for i in range(count + 1):
        y = hole.height * i / count
        # Something always stays to close the hole.
        rim = (not hole.under and y < 0.05) or (not hole.over and y > hole.height - 0.05)
        held = rim or hole.out(x, y) > lo
        if held and start is None:
            start = y
        if start is not None and (not held or i == count):
            foot, head = start > 0.001, not held
            if y - start > 0.03 and not (foot and head):
                runs.append((start, y, foot, head))
            start = None
    return runs


def splintered(m, material, x0, x1, y0, y1, z, foot, head, rand, deep, both):
    """A board from y0 to y1, its broken ends in splinters. `both`: seen from behind too."""
    count = 4 if deep else 2
    across = [x0 + (x1 - x0) * i / count for i in range(count + 1)]

    def end(y, broken, up):
        if not broken:
            return [y] * (count + 1)
        if not deep:
            return [y + rand.uniform(-0.02, 0.02) for _ in range(count + 1)]
        # It tore along the grain: one long splinter somewhere, and the rest at a slant.
        lean, tip = rand.uniform(-0.05, 0.05), rand.randrange(count + 1)
        long = lambda i: rand.uniform(0.06, 0.17) if i == tip else rand.uniform(-0.03, 0.03)
        return [y + up * (long(i) + lean * (i / count - 0.5) * 2) for i in range(count + 1)]

    low, high = end(y0, foot, -1), end(y1, head, 1)
    if foot:
        low = [max(0.0, v) for v in low]
    for i in range(count):
        a, b = across[i], across[i + 1]
        if min(high[i] - low[i], high[i + 1] - low[i + 1]) <= 0.01:
            continue
        uv = lambda p: ((p[0] + HALF) * 0.625, p[1] * 0.625)
        for side in (-1, 1) if both else (1 if z > 0 else -1,):
            zz = z + side * deep / 2
            quad = facing([(a, low[i], zz), (b, low[i + 1], zz), (b, high[i + 1], zz), (a, high[i], zz)], Vector((0, 0, side)))
            m.face(quad, material, [uv(p) for p in quad])
        if deep:
            for broken, line, up in ((foot, low, -1), (head, high, 1)):
                if broken:
                    quad = [(a, line[i], z - deep / 2), (b, line[i + 1], z - deep / 2), (b, line[i + 1], z + deep / 2), (a, line[i], z + deep / 2)]
                    m.face(facing(quad, Vector((0, up, 0))), material, [(p[0] * 0.625, p[2] * 0.625) for p in quad])
    if deep:
        for x, i, way in ((x0, 0, -1), (x1, count, 1)):
            quad = [(x, low[i], z - deep / 2), (x, low[i], z + deep / 2), (x, high[i], z + deep / 2), (x, high[i], z - deep / 2)]
            m.face(facing(quad, Vector((way, 0, 0))), material, [(p[2] * 0.625, p[1] * 0.625) for p in quad])


def rail(m, y, ends, rand):
    """The rail across the boards at that height, snapped a hand's breadth past the last of them. `ends`: where, and which way."""
    z0, z1, tall = 0.012, THICK - 0.012, 0.09
    for a, way in ends:
        root, tip = a - way * 0.03, a + way * rand.uniform(0.07, 0.17)
        back = tip - way * rand.uniform(0.04, 0.09)
        shape = [(root, y - tall / 2), (back, y - tall / 2), (tip, y + rand.uniform(-0.03, 0.03)), (back + way * 0.02, y + tall / 2), (root, y + tall / 2)]
        for z, out in ((z0, -1), (z1, 1)):
            pts = [(*p, z) for p in shape]
            m.face(facing(pts, Vector((0, 0, out))), "core", [(p[1] * 0.625, p[0] * 0.625) for p in pts])
        middle = Vector((sum(p[0] for p in shape) / 5, y, 0))
        for p, q in zip(shape[:-1], shape[1:]):
            quad = [(*p, z0), (*q, z0), (*q, z1), (*p, z1)]
            m.face(facing(quad, Vector(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0)) - middle), "core", [(c[2] * 0.625, c[0] * 0.625) for c in quad])


def fallen(m, rand, x0, x1, foot, count):
    """Pieces of board where they came to rest."""
    for _ in range(count):
        x, z, long, turn = rand.uniform(x0, x1), rand.uniform(-0.05, 0.05), rand.uniform(0.16, 0.34), rand.uniform(-0.35, 0.35)
        a, c = Vector((long / 2, 0, turn * long / 2)), Vector((-turn * 0.05, 0, 0.05))
        base = Vector((x, foot(x) + 0.004, z))
        top = [base + Vector((0, 0.022, 0)) + p for p in (a + c, a - c * 0.2, -a - c, -a + c * 0.6)]
        low = [Vector((p.x, base.y, p.z)) for p in top]
        m.face(facing([tuple(p) for p in top], Vector((0, 1, 0))), "core", [(p.z * 0.625, p.x * 0.625) for p in top])
        for i in range(4):
            j = (i + 1) % 4
            quad = [tuple(p) for p in (low[i], low[j], top[j], top[i])]
            m.face(facing(quad, (top[i] + top[j]) / 2 - base), "core", [(p[1] * 0.625, p[0] * 0.625) for p in quad])


def panel(name):
    hole, m, rand = hole_of(name), Mesh(), random.Random("wood" + name)
    count = round(hole.half * 2 / BOARD)
    wide = hole.half * 2 / count
    height, up = 0.78, []
    for i in range(count):
        x0, x1 = -hole.half + i * wide, -hole.half + (i + 1) * wide
        x = (x0 + x1) / 2
        # Every board broke where it was weakest.
        luck = 0.09 * noise.noise(Vector((i * 7.7, 1.3, hole.seed)))
        ragged = rand.uniform(-0.05, 0.06)
        runs = stands(hole, x, luck + ragged)
        up.append(any(y0 < height - 0.05 and y1 > height + 0.05 for y0, y1, *_ in runs))
        for y0, y1, foot, head in runs:
            if foot or head or i in (0, count - 1) or hole.out(x - wide, (y0 + y1) / 2) < 0.1 or hole.out(x + wide, (y0 + y1) / 2) < 0.1:
                splintered(m, "core", x0 + 0.004, x1 - 0.004, y0, y1, rand.uniform(-0.008, 0.008), foot, head, rand, THICK * 2 - 0.05, True)
        for material, z, back in (("face", -THICK, 0.05), ("inside", THICK, 0.08)):
            for y0, y1, foot, head in stands(hole, x, luck + ragged + back + rand.uniform(-0.02, 0.02)):
                splintered(m, material, x0, x1, y0, y1, z, foot, head, rand, 0, False)
    if name.startswith("mid"):
        broken = [(-hole.half + (i + 1) * wide, 1 if up[i] else -1) for i in range(count - 1) if up[i] != up[i + 1]]
        rail(m, height, broken, rand)
    ends(m, hole, THICK)
    if isinstance(hole, Sill):
        fallen(m, rand, -0.4, 0.4, lambda x: max(0.0, hole.at(x)), 3)
    elif name == "pier":
        fallen(m, rand, 0.05, 0.2, lambda x: 0.0, 2)
    elif name.startswith("low"):
        fallen(m, rand, hole.u - hole.a * 0.8, hole.u + hole.a * 0.8, lambda x: 0.0, 5)
    return m


def build():
    return breaks.build(
        ["wood-" + s for s in SHAPES],
        lambda name: panel(name[5:]),
        {"face": (0.36, 0.28, 0.17, 1), "inside": (0.4, 0.38, 0.3, 1), "core": (0.3, 0.19, 0.09, 1)},
    )
