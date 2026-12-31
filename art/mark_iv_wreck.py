"""A Mark IV that has burned out: today's own tank, brought in from the game's
code (out/mark-iv.json, written from src/tank-geometry.ts) and broken here.
Its outline stays where the battle's collision has it."""
import json
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from kit import bevel, cut, block, join, to_blender, turned

SOURCE = os.path.join(os.path.dirname(__file__), "out", "mark-iv.json")


def bring(name, data):
    p, n = data["positions"], data["indices"]
    verts = [to_blender(p[i : i + 3]) for i in range(0, len(p), 3)]
    faces = [n[i : i + 3] for i in range(0, len(n), 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name="UVMap")
    col = me.color_attributes.new("Shade", "FLOAT_COLOR", "CORNER")
    for loop in me.loops:
        i = loop.vertex_index
        uv.data[loop.index].uv = data["uvs"][i * 2 : i * 2 + 2]
        col.data[loop.index].color = data["colors"][i * 4 : i * 4 + 4]
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(bpy.data.materials["steel"])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges, delimit={"UV"})
    bm.to_mesh(me)
    bm.free()
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.mesh.separate(type="LOOSE")
    return list(bpy.context.selected_objects)


def span(ob):
    """Its middle and its size, in the game's frame."""
    c = [v.co for v in ob.data.vertices]
    lo = [min(v[k] for v in c) for k in range(3)]
    hi = [max(v[k] for v in c) for k in range(3)]
    m, s = [(a + b) / 2 for a, b in zip(lo, hi)], [b - a for a, b in zip(lo, hi)]
    return (m[0], m[2], -m[1]), (s[0], s[2], s[1])


def dice(ob, size):
    """Cuts a plate's faces small enough to bend."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for _ in range(7):
        long = [e for e in bm.edges if e.calc_length() > size * 1.5]
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(ob.data)
    bm.free()


def tear(ob, at, radius, blow, seed=0, facing=None, petal=0.55, rough=0.45):
    """A ragged hole through a plate, its lips bent the way the blast went."""
    c, way = to_blender(at), to_blender(blow)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    look = to_blender(facing) if facing else None

    def reach(p):
        d = p - c
        d -= way.normalized() * d.dot(way.normalized())
        ragged = 1 + rough * noise.noise(Vector((d.normalized() * 2.3 + Vector((seed, seed * 2.1, 0))))) * 1.6
        return d.length / (radius * ragged), d

    gone = [f for f in bm.faces if (not look or f.normal.dot(look) > 0.5) and reach(f.calc_center_median())[0] < 1]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    rim = {v for e in bm.edges if e.is_boundary for v in e.verts}
    for v in bm.verts:
        if look and not any(f.normal.dot(look) > 0.5 for f in v.link_faces):
            continue
        r, d = reach(v.co)
        if r < 1.9:
            k = max(0, min(1, (1.9 - r) / 0.9)) ** 2
            jag = 0.45 + 0.9 * abs(noise.noise(v.co * 3.1 + Vector((seed, 0, 0)))) + (0.35 if v in rim else 0)
            v.co += way * petal * k * jag + d.normalized() * radius * 0.16 * k
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def thicken(ob, by=0.035):
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("s", "SOLIDIFY")
    m.thickness = by
    m.offset = -1
    m.use_even_offset = False
    bpy.ops.object.modifier_apply(modifier="s")


def thin_out(ob, share):
    """Fewer triangles, the bends kept."""
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = share
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier="d")


def move(obs, by=(0, 0, 0), turn=0, axis="x", about=(0, 0, 0)):
    v = {"x": Vector((1, 0, 0)), "y": Vector((0, 0, 1)), "z": Vector((0, -1, 0))}[axis]
    c = to_blender(about)
    m = Matrix.Translation(to_blender(by)) @ Matrix.Translation(c) @ Matrix.Rotation(math.radians(turn), 4, v) @ Matrix.Translation(-c)
    for o in obs:
        o.data.transform(m)


def drop(obs):
    for o in obs:
        bpy.data.objects.remove(o, do_unlink=True)


def flat_paint(ob, rgb, like):
    """New pieces take a patch of plain metal from the game's atlas."""
    me = ob.data
    u = like.data.uv_layers[0].data[0].uv[:]
    v = like.data.uv_layers[0].data[2].uv[:]
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    col = me.color_attributes.new("Shade", "FLOAT_COLOR", "CORNER")
    for loop in me.loops:
        p = me.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (u[0] + (v[0] - u[0]) * (p.y * 0.7 % 1), u[1] + (v[1] - u[1]) * (p.z * 0.7 % 1))
        col.data[loop.index].color = (*rgb, 1)


def build():
    data = json.load(open(SOURCE))
    hull = bring("hull", data["hull"])
    where = {o: span(o) for o in hull}

    def find(x=None, y=None, z=None, size=None, near=0.06):
        out = []
        for o, (m, s) in where.items():
            if all(w is None or abs(m[k] - w) < near for k, w in enumerate((x, y, z))) and (not size or all(abs(s[k] - size[k]) < 0.12 for k in range(3))):
                out.append(o)
        return out

    box = find(0, 1.42, 0.3, (2.4, 1.7, 6.2))[0]
    roof = find(0, 2.29, 0.4)[0]
    plain = roof
    # The magazine went up: the roof is burst from inside, forward of the middle.
    for o, size in ((box, 0.2), (roof, 0.17)):
        dice(o, size)
        tear(o, (0.12, 2.3, -0.55), 0.78, (0.05, 1, 0.1), seed=3, facing=(0, 1, 0), petal=0.42)
    # And a shell came in low on the left.
    left_hole = (-1.75, 1.3, 1.35)
    tear(box, left_hole, 0.5, (-0.3, 0, 0), seed=8, facing=(-1, 0, 0), petal=0.2)
    thicken(box)
    thicken(roof, 0.02)
    plates = [o for o, (m, s) in where.items() if m[0] < -1.3 and s[2] > 4]
    for o in plates:
        dice(o, 0.24)
        tear(o, left_hole, 0.52, (0.5, 0, 0), seed=8, petal=0.3)
        if span(o)[1][0] < 0.12:
            thicken(o, 0.03)
    near_hole = [o for o, (m, s) in where.items() if m[0] < -1.5 and max(s) < 1.4 and math.hypot(m[1] - 1.3, m[2] - 1.35) < 0.62]
    gone = near_hole + find(0, 2.34, -0.9)
    # Rivets and rails over the burst roof.
    gone += [o for o, (m, s) in where.items() if abs(m[0]) < 0.72 and m[1] > 2.3 and max(s) < 0.4 and -1.5 < m[2] < 0.4]
    # The left sponson, sprung from its bolts and hanging.
    sponson = [o for o, (m, s) in where.items() if o not in gone and m[0] < -1.75 and -2.0 < m[2] < 0.6 and s[2] < 2.5 and 0.6 < m[1] < 1.8]
    move(sponson, by=(-0.14, -0.2, 0), turn=-15, axis="z", about=(-1.7, 0.8, 0))
    move(sponson, turn=9, axis="y", about=(-1.7, 0.8, 0.4))
    # The cab: knocked back, its roof thrown up on edge.
    cab = [o for o, (m, s) in where.items() if o not in gone and abs(m[0]) < 0.8 and m[1] > 2.3 and m[2] < -1.85]
    lid = [o for o in cab if where[o][1][1] < 0.08 and where[o][1][2] > 0.8]
    body = find(0, 2.55, -2.45, (1.5, 0.55, 1.15))[0]
    move([o for o in cab if o not in lid], turn=-7, axis="z", about=(0.7, 2.27, -2.45))
    dice(body, 0.2)
    tear(body, (0.1, 2.85, -2.35), 0.42, (0, 1, 0), seed=5, facing=(0, 1, 0), petal=0.12)
    thicken(body, 0.03)
    for o in lid:
        dice(o, 0.3)
        for v in o.data.vertices:
            v.co.z += 0.16 * math.cos((v.co.x) * 2.0) - 0.1
    move(lid, by=(0.42, 0.18, 0.55), turn=-64, axis="x", about=(0, 2.85, -1.9))
    move(lid, turn=17, axis="z", about=(0.4, 2.8, -1.4))
    # The rails sag where the roof went, and the beam has burnt through.
    for o, (m, s) in where.items():
        if s[2] > 5 and abs(abs(m[0]) - 0.95) < 0.05 and m[1] > 2.5:
            dice(o, 0.35)
            for v in o.data.vertices:
                z = -v.co.y
                v.co.z -= 0.26 * math.exp(-((z + 0.6) / 0.9) ** 2)
                v.co.x += math.copysign(0.16, m[0]) * math.exp(-((z + 0.6) / 0.8) ** 2)
    beam = find(0, 2.84, 2.55, (3.1, 0.32, 0.32))[0]
    cut(beam, block("burnt", (0.25, 2, 2), (3, 4, 4), "steel"))
    dice(beam, 0.16)
    for v in beam.data.vertices:
        burnt = max(0, min(1, (v.co.x + 0.45) / 0.7))
        v.co += Vector((noise.noise(v.co * 6) * 0.22 * burnt, noise.noise(v.co * 5 + Vector((4, 0, 0))) * 0.1 * burnt, 0.02 - 0.1 * burnt * abs(noise.noise(v.co * 7))))
    move([beam], turn=-9, axis="z", about=(-1.2, 2.7, 2.55))
    gone += find(1.2, 2.84, 2.55)
    # The exhaust, broken off its brackets and leaning on the rail.
    pipes = [o for o, (m, s) in where.items() if abs(m[0] - 0.55) < 0.05 and s[2] > 0.4 and m[1] > 2.45]
    move(pipes, by=(0.1, -0.02, 0.12), turn=13, axis="y", about=(0.55, 2.55, 2.1))
    for o, share in ((box, 0.3), (roof, 0.5), (body, 0.45), *((o, 0.4) for o in plates)):
        thin_out(o, share)
    drop(set(gone))
    hull = [o for o in hull if o not in gone]

    # Inside: the engine, and ribs that stood too close to the blast.
    inside = []
    engine = block("engine", (-0.42, 0.75, 0.1), (0.42, 1.55, 1.7), "steel")
    bevel(engine, 0.06, 1)
    inside.append(engine)
    for i in range(4):
        inside.append(turned("cylinder", [(1.5, 0.15), (1.85, 0.15), (1.9, 0.11)], "steel", at=(0, 0, 0.32 + i * 0.38), axis="y", sides=10))
    for z, lean in ((-1.35, 14), (-0.1, -22), (0.45, -8)):
        for side in (-1, 1):
            rib = block("rib", (side * 1.12 - 0.035, 0.7, z - 0.035), (side * 1.12 + 0.035, 2.24, z + 0.035), "steel")
            move([rib], turn=lean * (0.6 if side > 0 else 1), axis="x", about=(0, 0.9, z))
            inside.append(rib)
    for o in inside:
        flat_paint(o, (0.02, 0.016, 0.013), plain)
    # Guns: the right one still points, the left one is in the mud.
    for side in (-1, 1):
        g = turned("six pounder", [(0, 0.075), (-0.5, 0.075), (-0.52, 0.062), (-1.2, 0.058), (-1.25, 0.066)], "steel", at=(side * 2.15, 1.25, -1.25), sides=10)
        if side < 0:
            move([g], by=(-0.2, -0.32, 0), turn=-24, axis="x", about=(-2.15, 1.25, -1.25))
            move([g], turn=22, axis="y", about=(-2.15, 1.25, -1.25))
        else:
            move([g], turn=-7, axis="x", about=(2.15, 1.25, -1.25))
        flat_paint(g, (0.028, 0.025, 0.02), plain)
        inside.append(g)

    # The left track has parted at the nose: the top run has slid back and lies in folds, the end trails on the ground.
    tracks = {}
    for side, key in ((-1, "left"), (1, "right")):
        tracks[side] = bring(key, data[key])
    shoes = []
    for o in tracks[-1]:
        m, s = span(o)
        if s[0] > 0.45 and max(s[1], s[2]) < 0.45:
            shoes.append((o, m))
    for o, m in shoes:
        x, y, z = m
        if z < -2.35 and y > 0.35:
            # What ran round the nose lies before it, link by link.
            along = (z + 4.1) * 0.35 + (y - 0.4) * 0.75
            flat = Matrix.Translation(-to_blender(m))
            o.data.transform(flat)
            a = math.atan2(1.05, 1.3) if y < 1.4 else -math.atan2(1.05, 1.0)
            o.data.transform(Matrix.Rotation(-a + 0.12 * noise.noise(Vector((along * 3, 0, 0))), 4, "X"))
            wind = 0.32 * math.sin(along * 1.9)
            o.data.transform(Matrix.Rotation(0.5 * math.cos(along * 1.9), 4, "Z"))
            o.data.transform(Matrix.Translation(to_blender((-1.42 - wind * 0.6 - along * 0.12, 0.01 + 0.04 * abs(noise.noise(Vector((along * 4, 2, 0)))), -2.75 - along * 0.9))))
        elif y > 2.3 and z < 1.2:
            sag = math.exp(-((z + 1.5) / 0.9) ** 2)
            o.data.transform(Matrix.Translation(to_blender((0.05 * math.sin(z * 3), -0.0 - 0.09 * sag, 0))))
    return {"wreck": hull + inside + tracks[-1] + tracks[1]}


def soot(ob):
    """Burnt round the holes, rusted where it was hot, some paint left on the horns."""
    me = ob.data
    col = me.color_attributes["Shade"]
    fires = [(Vector(to_blender((0.1, 2.3, -0.6))), 2.3), (Vector(to_blender((-1.7, 1.3, 1.35))), 1.5), (Vector(to_blender((-0.2, 2.6, 2.4))), 1.1)]
    for loop in me.loops:
        p = me.vertices[loop.vertex_index].co
        c = Vector(col.data[loop.index].color[:3])
        heat = max(max(0, 1 - (p - at).length / r) for at, r in fires)
        n = noise.noise(p * 1.7) * 0.5 + noise.noise(p * 5.3) * 0.3
        burnt = max(0, min(1, 0.42 + heat * 1.5 + n * 0.7))
        rust = max(0, min(1, (n + 0.12) * 2.2)) * max(0, min(1, 1.2 - heat * 1.3))
        c = c * (1 - burnt * 0.86)
        c = c.lerp(Vector((0.115, 0.047, 0.018)), rust * 0.62)
        col.data[loop.index].color = (*c, 1)


def shade(ob, reach=0.7):
    """Darkness inside and in the corners, from Cycles."""
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = 48
    s.world = s.world or bpy.data.worlds.new("w")
    s.world.light_settings.distance = reach
    me = ob.data
    ao = me.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = ao
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    col = me.color_attributes["Shade"]
    ao = me.color_attributes["AO"]
    for i, d in enumerate(col.data):
        k = 0.3 + 0.7 * ao.data[me.loops[i].vertex_index].color[0]
        d.color = (*(v * k for v in d.color[:3]), 1)
    me.color_attributes.remove(ao)
    me.color_attributes.active_color = me.color_attributes["Shade"]
    me.color_attributes.render_color_index = 0


def finish(ob):
    soot(ob)
    shade(ob)
