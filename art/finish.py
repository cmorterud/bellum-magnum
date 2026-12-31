"""What every model gets before it leaves Blender: smooth shading that keeps
hard edges, UVs that suit the game's tiling surfaces, and shade and wear
painted into the vertices."""
import math

import bpy
from mathutils import Vector


def smooth(ob, angle=52):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    # Big faces decide the normals, so bevels round off and flats stay flat.
    m = ob.modifiers.new("weighted", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    m.weight = 60
    bpy.ops.object.modifier_apply(modifier=m.name)


def uvs(ob, axis_y, wood=(1.0, 1.9), metal=5.0):
    """Wood: once round the gun, the grain along it. Metal: one
    slanted sheet through it all."""
    me = ob.data
    layer = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    names = [m.name for m in me.materials]
    for f in me.polygons:
        n = f.normal
        grain = names[f.material_index] == "walnut" and abs(n.y) < 0.8
        first = None
        for li in f.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            if grain:
                u = math.atan2(v.z - axis_y, v.x) / (2 * math.pi)
                if first is None:
                    first = u
                u += round(first - u)
                layer.data[li].uv = (u * wood[0], v.y * wood[1])
            else:
                # One flat sheet run through the whole piece at a slant: no
                # seams, so no vertex is stored twice for it.
                layer.data[li].uv = ((v.x * 0.8 + v.z * 0.6 + v.y * 0.17) * metal, (v.y + v.x * 0.23 - v.z * 0.31) * metal)


def paint(ob, scene_objects, reach=0.035, samples=64, dark=0.5, wear=0.45, worn=("steel", "dark", "walnut")):
    """Shade in the corners (Cycles' ambient occlusion, baked into the
    vertices) and pale wear on the edges (how far the surface bends out)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    if not scene.world:
        scene.world = bpy.data.worlds.new("world")
    scene.world.light_settings.distance = reach
    me = ob.data
    shade = me.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = shade
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    # How far each vertex stands out from its neighbours.
    bend = [0.0] * len(me.vertices)
    count = [0] * len(me.vertices)
    for e in me.edges:
        a, b = (me.vertices[i] for i in e.vertices)
        d = b.co - a.co
        if d.length < 1e-7:
            continue
        d.normalize()
        for v, way in ((a, d), (b, -d)):
            bend[v.index] += max(-1, min(1, -v.normal.dot(way)))
            count[v.index] += 1
    names = [m.name for m in me.materials]
    kind = {}
    for f in me.polygons:
        for i in f.vertices:
            kind[i] = names[f.material_index]
    for i, c in enumerate(shade.data):
        ao = c.color[0]
        out = max(0.0, bend[i] / max(1, count[i]) - 0.08) / 0.3
        k = dark + (1 - dark) * min(1, ao * 1.15)
        k *= 1 + (wear * min(1, out) if kind.get(i) in worn and ao > 0.6 else 0)
        # The brightest the paint can go is 1; the game's material is lifted to match.
        k = min(1.0, k / (1 + wear))
        c.color = (k, k, k, 1)
    me.color_attributes.render_color_index = 0
