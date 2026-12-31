"""Small modelling kit for Bellum Magnum's Blender models.

Everything is written in the game's own frame: x right, y up, -z forward,
metres. `mesh_object` turns it into Blender's (x, -z, y), and the glTF
exporter turns it back.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


def to_blender(p):
    return Vector((p[0], -p[2], p[1]))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name in ("walnut", "steel", "edge", "dark", "brass"):
        m = bpy.data.materials.new(name)
        colour = {
            "walnut": (0.12, 0.045, 0.016, 1),
            "steel": (0.035, 0.037, 0.042, 1),
            "edge": (0.16, 0.165, 0.16, 1),
            "dark": (0.006, 0.007, 0.008, 1),
            "brass": (0.36, 0.2, 0.05, 1),
        }[name]
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = colour
        b.inputs["Roughness"].default_value = 0.55
        m.diffuse_color = colour


def mesh_object(name, verts, faces, material):
    me = bpy.data.meshes.new(name)
    me.from_pydata([to_blender(v) for v in verts], [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(bpy.data.materials[material])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return ob


def use(ob, kind, **settings):
    """Adds a modifier and applies it at once."""
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new(kind, kind)
    for k, v in settings.items():
        setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def bevel(ob, width, segments=2, angle=35):
    return use(
        ob, "BEVEL", width=width, segments=segments, limit_method="ANGLE", angle_limit=math.radians(angle), profile=0.6, use_clamp_overlap=True
    )


def cut(ob, tool, keep=False, how="DIFFERENCE"):
    use(ob, "BOOLEAN", object=tool, operation=how, solver="EXACT")
    if not keep:
        bpy.data.objects.remove(tool, do_unlink=True)
    return ob


def oval(z, w, top, bottom, n=2.4, sides=28, x=0.0):
    """A ring round the gun: a superellipse, 2 is an ellipse and more is boxier."""
    mid, half = (top + bottom) / 2, (top - bottom) / 2
    out = []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        c, s = math.cos(a), math.sin(a)
        out.append((x + w * math.copysign(abs(c) ** (2 / n), c), mid + half * math.copysign(abs(s) ** (2 / n), s), z))
    return out


def loft(name, rings, material):
    """Skins rings of equal length and closes both ends."""
    k = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = []
    for i in range(len(rings) - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            faces.append((a, b, b + k, a + k))
    faces.append(tuple(range(k)))
    faces.append(tuple((len(rings) - 1) * k + j for j in range(k)))
    return mesh_object(name, verts, faces, material)


def smooth_rings(sections, steps=4, **kw):
    """Catmull-Rom between (z, w, top, bottom, n) sections."""
    out = []
    for i in range(len(sections) - 1):
        p = [sections[max(0, i - 1)], sections[i], sections[i + 1], sections[min(len(sections) - 1, i + 2)]]
        for s in range(steps):
            t = s / steps
            v = [
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
                for a, b, c, d in zip(*p)
            ]
            out.append(oval(*v, **kw))
    out.append(oval(*sections[-1], **kw))
    return out


def turned(name, profile, material, at=(0, 0, 0), axis="z", sides=24):
    """Lathe work: (place along the axis, radius) pairs."""
    rings = []
    for along, r in profile:
        ring = []
        for i in range(sides):
            a = 2 * math.pi * i / sides
            c, s = r * math.cos(a), r * math.sin(a)
            p = {"z": (c, s, along), "x": (along, c, s), "y": (c, along, s)}[axis]
            ring.append(tuple(p[k] + at[k] for k in range(3)))
        rings.append(ring)
    return loft(name, rings, material)


def plate(name, outline, x0, x1, material):
    """A flat piece: a (z, y) outline between two x."""
    k = len(outline)
    verts = [(x0, y, z) for z, y in outline] + [(x1, y, z) for z, y in outline]
    faces = [tuple(range(k)), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
    return mesh_object(name, verts, faces, material)


def block(name, lo, hi, material):
    return plate(name, [(lo[2], lo[1]), (hi[2], lo[1]), (hi[2], hi[1]), (lo[2], hi[1])], lo[0], hi[0], material)


def cross(name, outline, z0, z1, material):
    """A piece seen from behind: an (x, y) outline between two z."""
    k = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = [tuple(range(k)), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
    return mesh_object(name, verts, faces, material)


def rod(name, points, radius, material, sides=6, strap=None, resolution=6, radii=None):
    """A bent rod, or with `strap` (half width in x, half thickness) a bent strip."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.resolution_u = resolution
    s = cu.splines.new("NURBS")
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*to_blender(p), 1)
        s.points[i].radius = radii[i] if radii else 1
    s.order_u = 3
    s.use_endpoint_u = True
    cu.use_fill_caps = True
    if strap:
        prof = bpy.data.curves.new(name + " section", "CURVE")
        prof.dimensions = "2D"
        q = prof.splines.new("POLY")
        q.points.add(3)
        w, t = strap
        for i, (a, b) in enumerate([(-w, -t), (w, -t), (w, t), (-w, t)]):
            q.points[i].co = (a, b, 0, 1)
        q.use_cyclic_u = True
        po = bpy.data.objects.new(name + " section", prof)
        bpy.context.scene.collection.objects.link(po)
        cu.bevel_mode = "OBJECT"
        cu.bevel_object = po
        cu.twist_mode = "Z_UP"
    else:
        cu.bevel_depth = radius
        cu.bevel_resolution = max(0, sides // 2 - 2)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    out = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(out)
    bpy.data.objects.remove(ob, do_unlink=True)
    if strap:
        bpy.data.objects.remove(po, do_unlink=True)
    me.materials.clear()
    me.materials.append(bpy.data.materials[material])
    return out


def mirror_x(ob):
    c = ob.copy()
    c.data = ob.data.copy()
    bpy.context.scene.collection.objects.link(c)
    c.data.transform(Matrix.Diagonal((-1, 1, 1, 1)))
    c.data.flip_normals()
    return c


def turn(ob, degrees, axis, about):
    """Turns a piece about a line through `about`, in the game's own axes."""
    v = {"x": Vector((1, 0, 0)), "y": Vector((0, 0, 1)), "z": Vector((0, -1, 0))}[axis]
    c = to_blender(about)
    ob.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.radians(degrees), 4, v) @ Matrix.Translation(-c))
    return ob


def join(name, parts):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = name
    parts[0].data.name = name
    return parts[0]
