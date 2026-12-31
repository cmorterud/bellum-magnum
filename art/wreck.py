"""What the wrecks share: bending, dropping and moving the pieces of a whole
vehicle, and laying out a track that has run off."""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from kit import to_blender, turn
from vehicle import along


def lose(ob, at, r, k=(1, 1, 1)):
    """Takes away the loose pieces of a part (rivets) that lie near a point."""
    c = to_blender(at)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    d = lambda v: Vector([(a - b) * w for a, b, w in zip(v.co, c, (k[0], k[2], k[1]))]).length
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if any(d(w) < r for f in v.link_faces for w in f.verts)], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def shift(obs, by=(0, 0, 0), turns=()):
    for o in obs:
        for degrees, axis, about in turns:
            turn(o, degrees, axis, about)
        o.data.transform(Matrix.Translation(to_blender(by)))
    return obs


def run(shoe, pitch, path, x=lambda s: 0.0, flat=0.0, gaps=()):
    """Track shoes laid along (z, y) points, `x(s)` aside after s metres."""
    out = []
    pts = along(path, pitch, closed=False)
    for i, (z, y) in enumerate(pts):
        if i in gaps:
            continue
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        s = i * pitch
        o = shoe()[0]
        m = Matrix.Translation(to_blender((x(s), y, z)))
        yaw = math.atan2(x(s + 0.2) - x(s - 0.2), 0.4)
        m = m @ Matrix.Rotation(-yaw * math.copysign(1, b[0] - a[0]), 4, "Z") @ Matrix.Rotation(math.atan2(b[1] - a[1], -(b[0] - a[0])) + math.pi, 4, "X")
        o.data.transform(m)
        out.append(o)
    return out


class Pieces(list):
    """A vehicle's pieces, found by the name they were made under."""

    def named(self, *names, where=lambda o: True):
        return [o for o in self if o.name.split(".")[0] in names and where(o)]

    def drop(self, obs):
        for o in obs:
            if o in self:
                self.remove(o)
            bpy.data.objects.remove(o, do_unlink=True)


def middle(o):
    """The middle of a piece, in the game's own axes."""
    c = [v.co for v in o.data.vertices]
    m = [(min(v[k] for v in c) + max(v[k] for v in c)) / 2 for k in range(3)]
    return (m[0], m[2], -m[1])


def copies(obs):
    out = []
    for o in obs:
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        out.append(c)
    return out


def crumple(ob, by, size=3.0, only=None):
    """Bends a piece about as fire and blast do; the same shake for near points, so it stays in one piece."""
    for v in ob.data.vertices:
        k = only(v.co) if only else 1
        v.co += Vector([noise.noise(v.co * size + Vector((7 * i, 0, 0))) for i in range(3)]) * by * k


def split(obs, times):
    """Cuts long faces up, so that a flat piece can bend."""
    for o in obs:
        for _ in range(times):
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            long = [e for e in bm.edges if e.calc_length() > 0.34]
            if long:
                bmesh.ops.subdivide_edges(bm, edges=long, cuts=1)
            bm.to_mesh(o.data)
            bm.free()
