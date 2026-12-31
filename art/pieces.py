"""What a script with many small pieces in one file shares (railway.py, airship.py): boards, bars and pipes,
one side made for two, leaving out what nobody can see, and the groups' names."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from kit import loft, mesh_object, to_blender
from vehicle import name, rivets


def put(ob, at=(0, 0, 0), yaw=0.0):
    """Turned about the vertical, then moved, in the game's axes."""
    ob.data.transform(Matrix.Translation(to_blender(at)) @ Matrix.Rotation(yaw, 4, "Z"))
    return ob


def copied(p, matrix):
    q = p.copy()
    q.data = p.data.copy()
    bpy.context.scene.collection.objects.link(q)
    q.data.transform(matrix)
    if matrix.determinant() < 0:
        q.data.flip_normals()
    q.name = p.name
    q["twin"] = 1
    return q


def both(make):
    """What stands on one side, and again on the other, turned half round. The file holds
    it once ("van half"): the second is here only to shade the first."""
    out = make()
    for p in out:
        p["half"] = "half"
    return out + [copied(p, Matrix.Rotation(math.pi, 4, "Z")) for p in out]


def pair(parts):
    """The right side's pieces, and their mirror images on the left ("engine mirror")."""
    for p in parts:
        p["half"] = "mirror"
    return parts + [copied(p, Matrix.Diagonal((-1, 1, 1, 1))) for p in parts]


def faced(ob, out):
    """An open sheet has no inside to tell from: turns each face to look `out`."""
    way = to_blender(out)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.dot(way) < 0])
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def boards(n, at, along, up, out, count, wide, high, m, rng=None, gap=0.014, deep=0.03, uneven=0.0, ends=False):
    """Boards side by side: each a face with its long edges planed off, so that a groove runs between them.
    `at` is the first one's corner; `along`, `up` and `out` are unit vectors, `high` runs up each board."""
    a, u, o, p = Vector(along), Vector(up), Vector(out), Vector(at)
    verts, faces = [], []
    for i in range(count):
        proud = rng.uniform(-0.006, 0.006) if rng else 0
        top = high + (rng.uniform(-uneven, uneven) if uneven else 0)
        k = len(verts)
        for s, t, d in ((0, 0, -deep), (gap, 0, proud), (wide - gap, 0, proud), (wide, 0, -deep)):
            for h in (0, top):
                verts.append(tuple(p + a * (i * wide + s) + u * h + o * d))
        faces += [(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 5, k + 4), (k + 4, k + 5, k + 7, k + 6)]
        if ends:
            for h in (0, 1):
                faces.append((k + h, k + 2 + h, k + 4 + h, k + 6 + h))
    ob = mesh_object(n, verts, faces, m)
    # The ends look along the boards, everything else out.
    ob_out = to_blender(tuple(o))
    ob_up = to_blender(tuple(u))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    mid = to_blender(tuple(p + u * high / 2))
    turn = []
    for f in bm.faces:
        if abs(f.normal.dot(ob_up)) > 0.9:
            if f.normal.dot(ob_up) * (f.calc_center_median() - mid).dot(ob_up) < 0:
                turn.append(f)
        elif f.normal.dot(ob_out) < 0:
            turn.append(f)
    bmesh.ops.reverse_faces(bm, faces=turn)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def beam(n, a, b, wide, thick, m, out=(1, 0, 0)):
    """A flat bar from a to b, `wide` across and `thick` along `out`."""
    p, q, o = Vector(a), Vector(b), Vector(out).normalized()
    w = (q - p).normalized().cross(o).normalized() * wide / 2
    t = o * thick / 2
    ring = lambda c: [tuple(c - w - t), tuple(c + w - t), tuple(c + w + t), tuple(c - w + t)]
    return name(loft(n, [ring(p), ring(q)], m), n)


def pipe(n, a, b, r, m, sides=5):
    """A straight round bar from a to b."""
    p, q = Vector(a), Vector(b)
    d = (q - p).normalized()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    ring = lambda c: [tuple(c + (u * math.cos(2 * math.pi * k / sides) + v * math.sin(2 * math.pi * k / sides)) * r) for k in range(sides)]
    return name(loft(n, [ring(p), ring(q)], m), n)


def bolts(places, out, r=0.024):
    return rivets("bolts", places, out, "black", r=r, high=0.02)


def unseen(parts):
    """Takes off the faces nobody can see: a board's back against the wall behind it."""
    verts, faces, whose = [], [], []
    for p in parts:
        first = len(verts)
        verts += [v.co.copy() for v in p.data.vertices]
        for f in p.data.polygons:
            faces.append([first + i for i in f.vertices])
            whose.append((p, f.index))
    tree = BVHTree.FromPolygons(verts, faces)
    ways = [Vector((math.cos(a) * math.sin(b), math.sin(a) * math.sin(b), math.cos(b))) for b in (0.1, 0.75, 1.2, 1.45) for a in [k * 1.2566 + b for k in range(5)]]
    gone = {}
    for (p, index), corners in zip(whose, faces):
        if p.get("twin"):
            continue
        n = p.data.polygons[index].normal
        q = n.to_track_quat("Z", "Y")
        mid = sum((verts[i] for i in corners), Vector()) / len(corners)
        spots = [mid, *(mid.lerp(verts[i], k) for k in (0.6, 0.3, 0.97) for i in corners)]
        if not any(tree.ray_cast(at + n * 0.0015, q @ w, 0.7)[0] is None for at in spots for w in ways):
            gone.setdefault(p.name, (p, []))[1].append(index)
    for p, list_ in gone.values():
        bm = bmesh.new()
        bm.from_mesh(p.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in list_], context="FACES")
        bm.to_mesh(p.data)
        bm.free()
    return [p for p in parts if p.data.polygons]


def split(groups, casts):
    """Names each group by what the game does with it: "van half paint fine" (src/painted-parts.ts).
    `casts`: the pieces that cast a shadow; the rest are too small, or lie on one that does."""
    out = {}
    for key, parts in groups.items():
        for p in unseen(parts):
            solid = p.name.split(".")[0] in casts
            half = f" {p['half']}" if p.get("half") else ""
            # The company's own colour, which the game may change for another's.
            half += " paint" if p.data.materials[0].name.startswith("oxide") else ""
            fine = "" if solid else " fine"
            twin = " twin" if p.get("twin") else ""
            out.setdefault(f"{key}{half}{fine}{twin}", []).append(p)
    return out


def shades(a, b):
    """What stands together darkens the other's corners."""
    whole = lambda n: n.replace(" twin", "").replace(" fine", "").replace(" paint", "").replace(" half", "").replace(" mirror", "")
    return whole(a) == whole(b)


def exported(n):
    return not n.endswith(" twin")
