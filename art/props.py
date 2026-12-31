"""What lies about a battlefield: felled logs, stumps, barrels and broken stone.
src/scenery-props.ts puts them in the boxes the rules know. Crates are nailed
together there from the boards of trench.py.

A log lies along x about its middle, a metre long and a metre thick, to be
stretched to its box; the others stand on y 0 in a box of one metre."""
import math
import random

import bmesh
import bpy
from mathutils import Vector, noise

from sandbags import along_grain, grid


def rough(x, y, seed, size=1.0):
    """Smooth unevenness between -1 and 1."""
    return noise.noise(Vector((x * size + seed * 7.31, y * size - seed * 3.17, seed * 1.93)))


def disc(name, ring, middle, inner=0.62):
    """A sawn face: pale wood with a darker ring and heart, over a ring of points."""
    n = len(ring)
    rows = [[p.copy() for p in [*ring, ring[0]]], [middle + (p - middle) * inner for p in [*ring, ring[0]]], [middle.copy()] * (n + 1)]
    uv = [[(0.5 + 0.3 * k * math.cos(6.283 * i / n), 0.5 + 0.3 * k * math.sin(6.283 * i / n)) for i in range(n + 1)] for k in (1, inner, 0)]
    return grid(name, rows, uv, ((0, 2), tuple(range(0, n + 1, 2))))


def stub():
    """What is left of a branch lopped off: a metre tall and wide, standing."""
    n = 6
    rows = [[Vector((math.cos(6.283185 * k / n) * r, math.sin(6.283185 * k / n) * r, z + (0.12 * math.cos(6.283185 * k / n) if z > 0.5 else 0))) for k in range(n + 1)] for z, r in ((0, 0.62), (0.4, 0.43), (1, 0.38))]
    top = [p.copy() for p in rows[-1][:-1]]
    return [grid("stub", rows, [[(z * 0.4, k / n) for k in range(n + 1)] for z in (0, 0.4, 1)], ((0, 2), (0, 2, 4, 6)))], [disc("stubcut", top, Vector((0, 0, 1.0)), 0.5)]


def log(i, seed):
    sides, along = 10, (-0.5, -0.2, 0.14, 0.5)
    rows = []
    for x in along:
        fat = 0.485 - 0.05 * (x + 0.5) + 0.02 * rough(x, 1, seed, 3)
        mid = Vector((x, 0.09 * rough(x, 3, seed, 1.6), 0.05 * rough(x, 7, seed, 1.6)))
        # Its underside is flattened a little by its own weight in the mud.
        rows.append([mid + Vector((0.01 * rough(k, x, seed, 3) if abs(x) == 0.5 else 0, math.sin(a) * r, math.cos(a) * r)) for k in range(sides) for a in [6.283185 * k / sides] for r in [fat * (1 + 0.12 * rough(k * 1.3, x * 2.5, seed, 1.0))]])
    ends = [[p.copy() for p in rows[0]], [p.copy() for p in rows[-1]]]
    rows = [[*row, row[0].copy()] for row in rows]
    # Rows run along the log: turned so that its bark faces out.
    turned = [[rows[c][r] for c in range(len(rows))] for r in range(sides + 1)]
    uv = [[(x * 1.4 + 0.7, r / sides) for x in along] for r in range(sides + 1)]
    bark = [grid(f"log_{i}", turned, uv, (tuple(range(0, sides + 1, 2)), (0, 3)))]
    cut = [
        disc(f"logcut_{i}", ends[0], sum(ends[0], Vector()) / sides + Vector((-0.004, 0, 0))),
        disc(f"logcut_{i}", list(reversed(ends[1])), sum(ends[1], Vector()) / sides + Vector((0.004, 0, 0))),
    ]
    return bark, cut


def stump(i, seed, torn):
    """Roots running out into the ground, and a sawn top or one a shell tore."""
    sides = 12
    rows, last, roots = [], None, ((0, 3, 5, 9), (1, 4, 8, 10))[i]
    for k, (z, r) in enumerate(((-0.4, 0.46), (0.02, 0.46), (0.24, 0.36), (0.62, 0.3), (1.0, 0.285))):
        row = []
        for s in range(sides):
            a = 6.283185 * s / sides
            root = 1 + (0.36 if s in roots else -0.24) * max(0, 1 - max(z, 0) / 0.42) * (0.8 + 0.4 * rough(s, 2, seed))
            high = z
            if torn and k == 4:
                high = 0.72 + 0.3 * rough(s * 0.8, 5, seed, 2.0) + 0.24 * (s % 2)
            reach = r * root * (1 + 0.11 * rough(s * 1.7, z * 1.5, seed, 1.3))
            row.append(Vector((math.cos(a) * reach, math.sin(a) * reach, high)))
        last = [p.copy() for p in row]
        rows.append([*row, row[0].copy()])
    bark = grid(f"stump_{i}", rows, [[(z * 0.7 + 0.1, 1.5 * s / sides) for s in range(sides + 1)] for z in (0, 0.15, 0.35, 0.7, 1)], ((0, 2, 4), tuple(range(0, sides + 1, 3))))
    middle = sum(last, Vector()) / sides + Vector((0, 0, -0.16 if torn else 0.004))
    return [bark], [disc(f"stumpcut_{i}", last, middle, 0.6)]


def barrel():
    """Staves bent to a belly, three iron bands, and the head set in below the rim."""
    sides = 12
    belly = [(0.0, 0.4), (0.24, 0.475), (0.5, 0.5), (0.76, 0.475), (1.0, 0.4)]

    def ring(z, r):
        return [Vector((math.cos(6.283185 * s / sides) * r, math.sin(6.283185 * s / sides) * r, z)) for s in range(sides + 1)]

    staves = grid("barrel", [ring(z, r) for z, r in belly], [[(z * 0.8, 2.0 * s / sides) for s in range(sides + 1)] for z, _ in belly], ((0, 2, 4), tuple(range(0, sides + 1, 2))))
    rim = grid("barrel", [ring(1.0, 0.4), ring(1.0, 0.365), ring(0.95, 0.36)], [[(k * 0.05, 2.0 * s / sides) for s in range(sides + 1)] for k in range(3)], ((0, 2), tuple(range(0, sides + 1, 4))))
    head = grid("barrelhead", [ring(0.95, 0.36), [Vector((0, 0, 0.95))] * (sides + 1)], [[(0.5 + 0.35 * math.cos(6.283 * s / sides) * k, 0.5 + 0.35 * math.sin(6.283 * s / sides) * k) for s in range(sides + 1)] for k in (1, 0)], ((0, 1), tuple(range(0, sides + 1, 2))))

    def belly_at(z):
        return 0.4 + 0.1 * (1 - (2 * z - 1) ** 2)

    hoops = []
    for z in (0.03, 0.27, 0.88):
        lines = [(z, belly_at(z) + 0.014), (z + 0.06, belly_at(z + 0.06) + 0.014), (z + 0.062, belly_at(z + 0.06) - 0.004)]
        hoops.append(grid("hoops", [ring(a, b) for a, b in lines], [[(0.02 * k, 0.5 * s / sides) for s in range(sides + 1)] for k in range(3)], ((0, 1), tuple(range(0, sides + 1, 2)))))
    return [staves, rim], [head], hoops


def cartwheel():
    """A spoked wooden wheel, its axle along y: a metre across and a metre thick, to be pressed to its measure."""
    sides, turn = 14, 6.283185

    def ring(y, r, n=sides):
        return [Vector((math.cos(-turn * k / n) * r, y, math.sin(-turn * k / n) * r)) for k in range(n + 1)]

    rim = [ring(y, r) for y, r in ((-0.5, 0.4), (-0.5, 0.5), (0.5, 0.5), (0.5, 0.4), (-0.5, 0.4))]
    out = [grid("wheel", rim, [[(v, 3.0 * k / sides) for k in range(sides + 1)] for v in (0, 0.1, 0.2, 0.3, 0.4)], ((0, 1, 2, 3, 4), tuple(range(0, sides + 1, 2))))]
    for i in range(8):
        a = turn * (i + 0.5) / 8
        c, s = math.cos(a), math.sin(a)
        rows = []
        for r, w in ((0.09, 0.034), (0.41, 0.026)):
            at = lambda q, y: Vector((c * r - s * q, y, s * r + c * q))
            rows.append([at(-w, -0.3), at(w, -0.3), at(w, 0.3), at(-w, 0.3), at(-w, -0.3)])
        out.append(grid("wheel", rows, [[(r, 0.05 * k) for k in range(5)] for r in (0, 0.4)], ((0, 1), (0, 1, 2, 3, 4))))
    hub = [ring(y, r, 8) for y, r in ((-0.95, 0.0), (-0.95, 0.07), (-0.6, 0.11), (0.6, 0.11), (0.95, 0.07), (0.95, 0.0))]
    return out, [grid("wheelhub", hub, [[(0.3 + 0.1 * j, 0.3 + 0.05 * k) for k in range(9)] for j in range(6)], ((1, 3, 5), (0, 2, 4, 6, 8)))]


def stone(i, seed, faces):
    """A block broken off a wall or a boulder: a ball cut by flat planes, as stone breaks, then thinned to its large faces."""
    r = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    for _ in range(faces):
        n = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 0.8))).normalized()
        cut = bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=n * (0.86 + 0.26 * r.random()), plane_no=n, clear_outer=True)
        edges = [e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.contextual_create(bm, geom=edges)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.12)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.12, verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    lo = [min(v.co[k] for v in bm.verts) for k in range(3)]
    hi = [max(v.co[k] for v in bm.verts) for k in range(3)]
    for v in bm.verts:
        v.co = Vector(((v.co.x - lo[0]) / (hi[0] - lo[0]) - 0.5, (v.co.y - lo[1]) / (hi[1] - lo[1]) - 0.5, (v.co.z - lo[2]) / (hi[2] - lo[2])))
    me = bpy.data.meshes.new(f"stone_{i}")
    bm.to_mesh(me)
    bm.free()
    uv = me.uv_layers.new(name="UVMap")
    for f in me.polygons:
        n = f.normal
        for loop in f.loop_indices:
            p = me.vertices[me.loops[loop].vertex_index].co
            uv.data[loop].uv = (p.x, p.y) if abs(n.z) > 0.7 else (p.y, p.z) if abs(n.x) > abs(n.y) else (p.x, p.z)
    me.materials.append(bpy.data.materials.get("hessian") or bpy.data.materials.new("hessian"))
    ob = bpy.data.objects.new(f"stone_{i}", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mound():
    """The low bed of grit under broken stone."""
    sides = 9
    rows = []
    for k, (z, r) in enumerate(((-0.12, 0.5), (0.35, 0.4), (0.8, 0.22), (1.0, 0.0))):
        row = [Vector((math.cos(a) * r * w, math.sin(a) * r * w, z + 0.1 * rough(s, k, 5, 1.7) * (0 < k < 3))) for s in range(sides) for a in [6.283185 * s / sides] for w in [1 + 0.16 * rough(s, k, 3, 1.5)]]
        rows.append([*row, row[0].copy()])
    return grid("mound", rows, [[(p.x * 0.6 + 0.5, p.y * 0.6 + 0.5 + p.z * 0.2) for p in row] for row in rows], ((0, 1, 3), (0, 3, 6, 9)))


def build():
    out = {}
    for i in range(3):
        out[f"log_{i}"], out[f"logcut_{i}"] = log(i, i + 1)
    out["stub"], out["stubcut"] = stub()
    for i, torn in enumerate((False, True)):
        out[f"stump_{i}"], out[f"stumpcut_{i}"] = stump(i, 11 + i, torn)
    out["barrel"], out["barrelhead"], out["hoops"] = barrel()
    out["wheel"], out["wheelhub"] = cartwheel()
    for i in range(4):
        out[f"stone_{i}"] = [stone(i, 21 + i, 11)]
    out["mound"] = [mound()]
    return out


def finish(ob):
    """Dark low down, where the wet climbs, and rings in sawn wood."""
    me = ob.data
    shade = me.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = shade
    me.color_attributes.render_color_index = 0
    kind = ob.name.split("_")[0]
    if kind not in ("stone", "mound", "hoops", "wheelhub"):
        along_grain(ob)
    low, high = (f(v.co.z for v in me.vertices) for f in (min, max))
    for i, v in enumerate(me.vertices):
        z = (v.co.z - low) / max(high - low, 1e-6)
        if kind in ("logcut", "stumpcut", "stubcut", "barrelhead"):
            k = 0.86 + 0.14 * z
        elif kind in ("log", "stub"):
            k = 0.72 + 0.28 * z
        elif kind in ("stump", "stone", "mound"):
            k = 0.62 + 0.38 * min(1, z / 0.5)
        else:
            k = 0.78 + 0.22 * z
        shade.data[i].color = (k, k, k, 1)
