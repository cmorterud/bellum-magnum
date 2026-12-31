"""What is left of a brick bay of a house once it is broken: the ways made
ahead that src/wall-presets.ts chooses from (its plan comes in out/wall_breaks.json).

One panel a shape, 2.5 m long, along x with its middle at 0, its foot at y 0
and the street at -z. `low` is the panel on the ground, `mid` either of the two
above it; then what is open under and over it, `c` closed and `o` open; `ww` is
wide open both ways. `pier` is what stands beside a window or a door, and `sill`
the wall under a window. A hole that runs on into the next panel has the same width
there. Each comes twice: `far-` before its name is the same hole with a tenth of
the triangles, for a wall across the field. Materials: `face` the street side and `inside` the room side, which the
game paints like the rest of the house, and `core` the broken brick."""
import math
import random

from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

import breaks
from breaks import HALF, MATERIALS, SHAPES, Mesh, Sill, ends, facing, finish, hole_of, plan

THICK = plan["thick"] / 2
BRICK = plan["bay"] / 11
# The game's brick tile: 7 bricks across, 20 courses up, every other course half a brick along.
TILE = (7, 20)


def sheet(m, hole, material, z, grow, rough, seed, deep, lines=None):
    """Plaster or dressed brick, come away in a ragged line round the hole, and its broken rim."""
    made, closed = hole.edge(grow, rough, seed)
    lines = lines or made
    h, out = hole.height, -1 if z < 0 else 1
    points, edges = [], []

    def run(line, loop):
        k = len(points)
        points.extend(Vector(p) for p in line)
        edges.extend((k + i, k + i + 1) for i in range(len(line) - 1))
        if loop:
            edges.append((k + len(line) - 1, k))

    for line in lines:
        run(line, closed)
    # A few places along the outside, for the weather to show on.
    w = hole.half
    run([(-w, 0), (0, 0), (w, 0), (w, h / 2), (w, h), (0, h), (-w, h), (-w, h / 2)], True)
    verts, _, faces, *_ = delaunay_2d_cdt(points, edges, [], 0, 1e-5)
    rim = [Vector(p) for line in lines for p in line]

    for f in faces:
        c = sum((verts[i] for i in f), Vector((0, 0))) / len(f)
        if not hole.solid(c, lines) or c.y < 0 or c.y > h or abs(c.x) > hole.half:
            continue
        ring = [(verts[i].x, verts[i].y, z) for i in f]
        # Counter-clockwise from the front is toward +z.
        m.face(ring if out > 0 else ring[::-1], material)
    for line in lines if deep else ():
        for a, b in zip(line, line[1:] + ([line[0]] if closed else [])):
            if (a[1] <= 1e-6 and b[1] <= 1e-6) or (a[1] >= h - 1e-6 and b[1] >= h - 1e-6):
                continue
            m.face(facing([(*a, z), (*b, z), (*b, z - out * deep), (*a, z - out * deep)], hole.into(*a)), material)


def brick(m, lo, hi, rand, turn=0.0, tip=0.0, jag=0.0, side=1):
    """One brick, painted from one brick of the game's tile. `jag`: broken off short at the end toward the hole."""
    c = [(a + b) / 2 for a, b in zip(lo, hi)]
    corner = {}
    for i in range(8):
        p = [hi[k] if i >> k & 1 else lo[k] for k in range(3)]
        if jag and (p[0] > c[0]) == (side > 0):
            p[0] -= side * jag * rand.random()
        corner[i] = p
    spin = Matrix.Rotation(turn, 4, "Y") @ Matrix.Rotation(tip, 4, "Z")
    at = Vector(c)
    pts = {i: at + spin @ (Vector(p) - at) for i, p in corner.items()}
    # Never out through the plaster.
    for q in pts.values():
        q.z = max(-THICK + 0.004, min(THICK - 0.004, q.z))
    row, col = rand.randrange(TILE[1]), rand.randrange(TILE[0])
    shift = 0.5 if row % 2 else 0

    def uv(s, t, whole=True):
        # The ends and beds keep clear of the mortar round the brick.
        if not whole:
            s, t = 0.15 + s * 0.45, 0.2 + t * 0.6
        return ((col - shift + s + 1) / TILE[0], (row + t) / TILE[1])

    for face, whole in (((0, 2, 3, 1), 1), ((4, 5, 7, 6), 1), ((0, 4, 6, 2), 0), ((1, 3, 7, 5), 0), ((2, 6, 7, 3), 0), ((0, 1, 5, 4), 0)):
        square = [(0, 0), (0, 1), (1, 1), (1, 0)] if face[1] - face[0] == 2 else [(0, 0), (1, 0), (1, 1), (0, 1)]
        m.face([pts[i] for i in face], "core", [uv(*s, whole) for s in square])


def seen(m):
    """Leaves out every face that nobody could see, or only through a chink."""
    tree = BVHTree.FromPolygons(m.verts, m.faces)
    rand = random.Random(5)
    ways = []
    while len(ways) < 40:
        v = Vector((rand.uniform(-1, 1), rand.uniform(-1, 1), rand.uniform(-1, 1)))
        if 0.1 < v.length < 1:
            ways.append(v.normalized())
    kept = Mesh()
    for f, mat, uvs in zip(m.faces, m.mats, m.uvs):
        p = [Vector(m.verts[i]) for i in f]
        n = (p[1] - p[0]).cross(p[2] - p[1])
        if n.length < 1e-9:
            continue
        n.normalize()
        c = sum(p, Vector()) / len(p)
        spots = [c] + [c.lerp(q, 0.8) for q in p]
        free = sum(tree.ray_cast(s + n * 0.002, w if w.dot(n) > 0 else -w, 1.2)[0] is None for s in spots for w in ways)
        if free > (0.05 * len(spots) * len(ways) if MATERIALS[mat] == "core" else 0):
            kept.face(p, MATERIALS[mat], uvs)
    return kept


def panel(name):
    hole, rand = hole_of(name), random.Random(name)
    m, h = Mesh(), hole.height
    seed = SHAPES.index(name) * 3.7
    sheet(m, hole, "face", -THICK, 0.075, 0.075, seed, 0.022)
    sheet(m, hole, "inside", THICK, 0.15, 0.11, seed + 20, 0.022)
    courses = round(h / 0.0795)
    rise = h / courses
    # Three leaves. The blast went in: the hole is wider on the room side.
    for leaf, (z0, z1, wider, length) in enumerate(
        ((-THICK + 0.012, -0.11, 0.0, BRICK), (-0.11, 0.11, 0.015, BRICK * 0.75), (0.11, THICK - 0.012, 0.055, BRICK))
    ):
        count, half = round(hole.half * 2 / length), hole.half
        for row in range(courses):
            y0, y1 = row * rise, (row + 1) * rise
            off = (row + leaf) % 2 * length / 2
            for i in range(-1, count + 1):
                x0, x1 = max(-half, -half + i * length + off), min(half, -half + (i + 1) * length + off)
                if x1 - x0 < 0.03:
                    continue
                x, y = (x0 + x1) / 2, (y0 + y1) / 2
                d = hole.out(x, y) - wider + 0.05 * noise.noise(Vector((x * 4, y * 4, seed + leaf)))
                # Something always stays to close the hole.
                if (row == 0 and not hole.under) or (row == courses - 1 and not hole.over):
                    d = max(d, 0.04)
                if d < 0.0 or d > (0.2, 0.24, 0.3)[leaf]:
                    continue
                gap, last = 0.0035, d < 0.075
                if last and 0 < row < courses - 1 and rand.random() < 0.12:
                    continue
                push = (rand.random() - 0.5) * (0.02 if last else 0.006)
                brick(
                    m,
                    (x0 + gap, y0 + gap * 0.7, z0 + push),
                    (x1 - gap, y1 - gap * 0.7, z1 + push),
                    rand,
                    turn=(rand.random() - 0.5) * (0.22 if last else 0.02),
                    tip=(rand.random() - 0.5) * (0.09 if last else 0.0),
                    jag=0.07 if last and rand.random() < 0.6 else 0.0,
                    side=1 if hole.into(x, y).x > 0 else -1,
                )
    # Mortar behind the bricks, so that nothing shows through the joints.
    lines, closed = hole.edge(min(0.17, 0.1 if isinstance(hole, Sill) else 1), 0.0, 0)
    for line in lines:
        for a, b in zip(line, line[1:] + ([line[0]] if closed else [])):
            quad = [(*a, -THICK + 0.02), (*b, -THICK + 0.02), (*b, THICK - 0.02), (*a, THICK - 0.02)]
            m.face(facing(quad, hole.into(*a)), "core")
    ends(m, hole, THICK)
    if isinstance(hole, Sill):
        lying(m, rand, -0.45, 0.45, lambda x: max(0.0, round(hole.at(x) / rise - 0.5) * rise), 6)
    elif name == "pier":
        lying(m, rand, 0, 0.25, lambda x: 0.0, 4)
    elif not hole.under:
        # On the courses left along the foot of the hole.
        def foot(x):
            row = int(hole.v / rise)
            while row > 1 and hole.out(x, (row - 0.5) * rise) < 0.03:
                row -= 1
            return row * rise

        lying(m, rand, hole.u - hole.a * 0.6, hole.u + hole.a * 0.6, foot, 6)
    elif name.startswith("low"):
        for s in (-1, 1):
            foot = hole.u + s * hole.a
            lying(m, rand, min(foot, foot - s * 0.28), max(foot, foot - s * 0.28), lambda x: 0.0, 5)
    return seen(m)


def far_panel(name):
    """The same hole seen from across the field: two sheets, and the broken brick as one band folded round its edge."""
    hole, m = hole_of(name), Mesh()
    seed = SHAPES.index(name) * 3.7
    line = lambda grow, rough, more=0: hole.edge(grow, rough, seed + more, 0.3, True)[0]
    closed = not (hole.under or hole.over)
    face, inside = line(0.085, 0.05), line(0.16, 0.06, 20)
    sheet(m, hole, "face", -THICK, 0, 0, 0, 0, face)
    sheet(m, hole, "inside", THICK, 0, 0, 0, 0, inside)
    # Where the brick breaks off, on the street side and on the wider room side.
    folds = [(face, -THICK), (line(0.015, 0.03, 5), -THICK + 0.02), (line(0.05, 0.03, 9), THICK - 0.02), (inside, THICK)]
    for (one, z0), (two, z1) in zip(folds, folds[1:]):
        for p, q in zip(one, two):
            pairs = list(zip(p, q))
            for (a, c), (b, d) in zip(pairs, pairs[1:] + (pairs[:1] if closed else [])):
                quad = [(*a, z0), (*b, z0), (*d, z1), (*c, z1)]
                n = (Vector(quad[2]) - Vector(quad[0])).cross(Vector(quad[3]) - Vector(quad[1]))
                if n.length < 1e-7:
                    continue
                into = hole.into(*a) + Vector((0, 0, z0 + z1))
                flat = abs(n.y) > abs(n.x)
                uv = lambda v: ((v[2] + (v[0] if flat else 0)) * 0.625 + 4, (v[1] + (v[2] if flat else 0)) * 0.625 + 4)
                quad = facing(quad, into)
                m.face(quad, "core", [uv(v) for v in quad])
    ends(m, hole, THICK)
    return m


def lying(m, rand, x0, x1, foot, count):
    """Loose brick where it came to rest."""
    for i in range(count):
        half = rand.random() < 0.45
        size = (0.11 if half else 0.215, 0.066, 0.102)
        x, z = rand.uniform(x0, x1), rand.uniform(-0.13, 0.15)
        y = min(foot(x - 0.05), foot(x + 0.05))
        brick(
            m,
            (x - size[0] / 2, y, z - size[2] / 2),
            (x + size[0] / 2, y + size[1], z + size[2] / 2),
            rand,
            turn=rand.uniform(0, math.pi),
            tip=rand.uniform(-0.25, 0.25),
            jag=0.04 if half else 0,
        )


def build():
    return breaks.build(
        [far + s for s in SHAPES for far in ("", "far-")],
        lambda name: far_panel(name[4:]) if name.startswith("far-") else panel(name),
        {"face": (0.42, 0.36, 0.26, 1), "inside": (0.3, 0.34, 0.27, 1), "core": (0.2, 0.09, 0.055, 1)},
    )
