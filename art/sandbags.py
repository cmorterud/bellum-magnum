"""Filled bags for sandbag walls. Each is sewn from two sheets, blown up and
pressed between two boards as cloth, so it sags, creases and flattens as a real
one does. What the game draws is a few faces laid over that: the side that shows
in a wall (front, head), or all but the underside of one on top (top, burst).
src/bag-walls.ts stacks them.

A bag lies along x with its bed at y 0. A front's face reaches z 0 and faces +z."""
import math
import random

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

LONG, WIDE = 0.56, 0.36  # the empty bag
shapes = {}  # what each group is laid over: its real normals are taken from there


def board(name, z, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z), rotation=(tilt, tilt * 0.6, 0))
    ob = bpy.context.object
    ob.name = name
    ob.scale = (2, 2, 0.1)
    ob.modifiers.new("board", "COLLISION")
    ob.collision.thickness_outer = 0.004
    return ob


def filled(seed, pressed, pressure=60, tilt=0.0, long=LONG, wide=WIDE):
    """The bag as cloth, as a list of points and faces with its bed at z 0 (Blender's axes)."""
    scene = bpy.context.scene
    r = random.Random(seed)
    nx, ny = 28, 18
    verts, faces = [], []
    for side in (-1, 1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                hem = i in (0, nx) or j in (0, ny)
                verts.append(((i / nx - 0.5) * long, (j / ny - 0.5) * wide, 0.16 + (0 if hem else side * 0.02) + r.uniform(-0.002, 0.002)))
    k = (nx + 1) * (ny + 1)
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            quad = (a, a + 1, a + nx + 2, a + nx + 1)
            faces += [tuple(reversed(quad)), tuple(k + v for v in quad)]
    me = bpy.data.meshes.new("bag")
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new("bag", me)
    scene.collection.objects.link(ob)
    boards = [board("ground", -0.05), board("press", 0.45, tilt)]
    boards[1].keyframe_insert("location", frame=10)
    boards[1].location.z = 0.05 + pressed
    boards[1].keyframe_insert("location", frame=40)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0045)
    bpy.ops.object.mode_set(mode="OBJECT")
    cloth = ob.modifiers.new("cloth", "CLOTH")
    s = cloth.settings
    s.quality = 8
    s.mass = 0.4
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness = 8
    s.bending_stiffness = 0.6
    s.use_pressure = True
    s.uniform_pressure_force = pressure
    cloth.collision_settings.collision_quality = 4
    cloth.collision_settings.distance_min = 0.004
    cloth.point_cache.frame_end = 60
    for frame in range(1, 61):
        scene.frame_set(frame)
    done = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    low = min(v.co.z for v in done.vertices)
    mid = [(max(v.co[i] for v in done.vertices) + min(v.co[i] for v in done.vertices)) / 2 for i in (0, 1)]
    points = [Vector((v.co.x - mid[0], v.co.y - mid[1], v.co.z - low)) for v in done.vertices]
    out = points, [tuple(f.vertices) for f in done.polygons]
    for o in (ob, *boards):
        bpy.data.objects.remove(o, do_unlink=True)
    scene.frame_set(1)
    return out


def turned(shape, degrees):
    a = math.radians(degrees)
    return [Vector((p.x * math.cos(a) - p.y * math.sin(a), p.x * math.sin(a) + p.y * math.cos(a), p.z)) for p in shape[0]], shape[1]


def grid(name, rows, uv, far=None):
    """Skins rows of points (Blender's axes), each with its place on the game's picture of a bag.
    `far`: the rows and the columns that are enough from far off (src/prop-parts.ts)."""
    w = len(rows[0])
    me = bpy.data.meshes.new(name)
    faces = [
        (r * w + c, r * w + c + 1, (r + 1) * w + c + 1, (r + 1) * w + c) for r in range(len(rows) - 1) for c in range(w - 1)
    ]
    near = len(faces)
    if far:
        rs, cs = far
        faces += [(a * w + c, a * w + d, b * w + d, b * w + c) for a, b in zip(rs, rs[1:]) for c, d in zip(cs, cs[1:])]
    points = [p for row in rows for p in row]
    # Where the ends of the bag draw together a face loses a corner, or goes.
    kept = [[i for k, i in enumerate(f) if (points[i] - points[f[k - 1]]).length > 1e-4] for f in faces]
    near = sum(len(f) > 2 for f in kept[:near])
    me.from_pydata(points, [], [f for f in kept if len(f) > 2])
    layer = me.uv_layers.new(name="UVMap")
    flat = [q for row in uv for q in row]
    for loop in me.loops:
        layer.data[loop.index].uv = flat[loop.vertex_index]
    for material in ("hessian", "far"):
        me.materials.append(bpy.data.materials.get(material) or bpy.data.materials.new(material))
    for f in me.polygons[near:]:
        f.material_index = 1
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def along_grain(ob):
    """The game's picture of wood has its grain running up it: turned a quarter for a piece that was laid along it."""
    for mark in ob.data.uv_layers[0].data:
        mark.uv = (mark.uv.y, mark.uv.x)


def front(name, shape, across=(-0.965, -0.8, 0.0, 0.8, 0.965), up=(-0.96, -0.5, 0.45, 0.96)):
    """The side of a bag that shows in a wall, seen square on."""
    points, faces = shape
    tree = BVHTree.FromPolygons(points, faces)
    hx = max(p.x for p in points)
    high = max(p.z for p in points)
    rows, uv = [], []
    for v in up:
        row, marks = [], []
        for u in across:
            # A pillow's outline: its corners are drawn in, and its ends are narrower than its middle.
            hit = None
            shy = 1 - 0.1 * max(0, abs(u) - 0.7) / 0.265 * max(0, abs(v) - 0.5) / 0.46
            while hit is None:
                hit = tree.ray_cast(Vector((u * hx * shy, -1, high * (0.5 + 0.5 * v * shy * (0.84 if abs(u) > 0.9 else 1)))), Vector((0, 1, 0)))[0]
                shy -= 0.02
            row.append(hit)
            marks.append((0.25 + u * 0.225, 0.25 + v * 0.215))
        rows.append(row)
        uv.append(marks)
    face = min(p.y for row in rows for p in row)
    rows = [[Vector((p.x, p.y - face, p.z)) for p in row] for row in rows]
    shapes[name] = [Vector((p.x, p.y - face, p.z)) for p in points], faces
    return grid(name, rows, uv, ((0, 1, 2, 3), (1, len(across) - 2)))


def over(name, shape, along=(-1.0, -0.8, -0.3, 0.3, 0.8, 1.0), sides=5, foot=-28):
    """A bag lying on top: everything but what it lies on."""
    points, faces = shape
    tree = BVHTree.FromPolygons(points, faces)
    hx = max(p.x for p in points)
    high = max(p.z for p in points)
    rows, uv = [], []
    for k in range(sides + 1):
        a = math.radians(foot + (180 - 2 * foot) * k / sides)
        row, marks = [], []
        for u in along:
            # The ends are looked at from the end, not from the side.
            end = max(0.0, (abs(u) - 0.8) / 0.2)
            axis = Vector((math.copysign(min(abs(u), 0.86), u) * hx, 0, high * 0.42))
            out = Vector((math.copysign(end * 0.9, u), -math.cos(a) * (1 - end * 0.55), math.sin(a) * (1 - end * 0.55)))
            out.normalize()
            hit = tree.ray_cast(axis + out, -out)[0] or tree.find_nearest(axis)[0]
            row.append(hit)
            marks.append((0.25 + u * 0.225, 0.54 + 0.4 * (1 - abs(2 * k / sides - 1))))
        rows.append(row)
        uv.append(marks)
    shapes[name] = shape
    return grid(name, rows, uv, ((0, 2, 3, 5), (1, 4)))


def sand():
    """What a burst bag spilled: a low heap, one metre across."""
    r = random.Random(5)
    rings = [(0.5, -0.01), (0.34, 0.45), (0.12, 0.92)]
    rows = [
        [Vector((d * (0.86 + 0.14 * math.sin(3 * a + 1) + 0.07 * r.random()) * math.cos(a), d * (0.9 + 0.1 * math.cos(2 * a)) * math.sin(a), y * 0.2)) for a in [2 * math.pi * i / 9 for i in range(9)]]
        for d, y in rings
    ]
    rows = [[*row, row[0].copy()] for row in rows]
    rows.append([Vector((0, 0, 0.2))] * 10)
    # A plain patch of the cloth's picture: at this size it reads as grain.
    return grid("sand", rows, [[(0.16 + p.x * 0.16, 0.24 + p.y * 0.16) for p in row] for row in rows])


def build():
    full = [filled(seed, pressed, 60, tilt) for seed, pressed, tilt in ((1, 0.175, 0.03), (2, 0.18, -0.05), (3, 0.17, 0.02))]
    plump = [filled(seed, pressed, 90, tilt) for seed, pressed, tilt in ((4, 0.21, 0.07), (5, 0.2, -0.06), (6, 0.215, 0.02))]
    out = {}
    for i, shape in enumerate(full[:3]):
        out[f"front_{i}"] = [front(f"front_{i}", shape)]
    out["head_0"] = [front("head_0", turned(full[0], 90), across=(-0.95, -0.7, 0.7, 0.95))]
    for i, shape in enumerate(plump):
        out[f"top_{i}"] = [over(f"top_{i}", shape)]
    out["burst_0"] = [over("burst_0", filled(7, 0.12, 14, 0.12))]
    out["burst_1"] = [over("burst_1", filled(8, 0.16, 22, -0.16))]
    out["sand"] = [sand()]
    return out


def finish(ob):
    """The cloth's own bend for the light, and shade where the next bag lies against it."""
    me = ob.data
    shade = me.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = shade
    me.color_attributes.render_color_index = 0
    shape = shapes.get(ob.name)
    normals = []
    deep = ob.name.startswith(("front", "head"))
    tall = max(v.co.z for v in me.vertices)
    if shape:
        # Smoothed over the cloth's own corners, so a big face takes the bend of all it covers.
        cloth = bpy.data.meshes.new("cloth")
        cloth.from_pydata(shape[0], [], shape[1])
        bend = [v.normal.copy() for v in cloth.vertices]
        spread = [list(n) for n in bend]
        for _ in range(3):
            ways = [Vector(n) for n in spread]
            for e in cloth.edges:
                a, b = e.vertices
                ways[a] += Vector(spread[b])
                ways[b] += Vector(spread[a])
            spread = [list(n.normalized()) for n in ways]
        near = BVHTree.FromPolygons(*shape)
        centre = Vector((0, 0, tall / 2))
        ways_of = [[] for _ in me.vertices]
        for f in me.polygons:
            for i in f.vertices if f.area > 1e-6 else ():
                ways_of[i].append(f.normal.copy())
        for v in me.vertices:
            _, _, face, _ = near.find_nearest(v.co)
            n = sum((Vector(spread[i]) for i in shape[1][face]), Vector())
            n = n.normalized() if n.length else (v.co - centre).normalized()
            # At a hem the cloth turns back on itself: there the drawn face's own way counts.
            n = (n + v.normal * (2.5 if n.dot(v.normal) < 0.6 else 0.5)).normalized()
            # Never lit from behind any face it belongs to.
            for _ in range(12):
                for way in ways_of[v.index]:
                    if n.dot(way) < 0.15:
                        n = (n + way * (0.17 - n.dot(way))).normalized()
            normals.append(n)
    for i, v in enumerate(me.vertices):
        if ob.name == "sand":
            k = 0.62 + 0.38 * min(1, v.co.z / 0.1)
        elif deep:
            # In a wall the light only reaches as far back as the gap between two bags is wide.
            k = 0.55 + 0.45 * max(0.0, 1 - (max(0.0, v.co.y) / 0.095) ** 1.1)
        else:
            k = 0.5 + 0.5 * min(1, max(0.0, v.co.z) / (tall * 0.55))
        shade.data[i].color = (k, k, k, 1)
    if normals:
        me.normals_split_custom_set_from_vertices(normals)


