"""python look_fleet.py out.png <in.blend ...>: the aeroplanes side by side, as from the ground and as from above."""
import math
import sys

import bpy
from mathutils import Vector

out, *paths = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
for i, p in enumerate(paths):
    with bpy.data.libraries.load(p) as (src, dst):
        dst.objects = src.objects
    for k in (0, 1):
        for o in dst.objects:
            if o and o.type == "MESH":
                c = o.copy()
                s.collection.objects.link(c)
                # From before and below, and from behind and above.
                c.rotation_euler = (math.radians(38 if k else 52), math.radians(14), math.radians(28 if k else 205))
                if not k:
                    c.rotation_euler = (math.radians(-125), math.radians(12), math.radians(20))
                c.location = ((i % 4) * 13, 0 if k == 0 else 0, -(i // 4) * 22 - k * 10)
s.render.engine = "CYCLES"
s.cycles.samples = 8
s.cycles.use_denoising = True
s.view_settings.view_transform = "Standard"
s.world = bpy.data.worlds.new("w")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.85, 1)
s.world.node_tree.nodes["Background"].inputs[1].default_value = 1
for m in bpy.data.materials:
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    a = m.node_tree.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Shade"
    m.node_tree.links.new(a.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.8
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 2.5
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
s.collection.objects.link(sun)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type = "ORTHO"
rows = (len(paths) - 1) // 4 + 1
cam.data.ortho_scale = max(54, rows * 22 * 1.6)
cam.location = (19.5, -80, -(rows * 22) / 2 + 6)
cam.rotation_euler = (math.radians(90), 0, 0)
s.collection.objects.link(cam)
s.camera = cam
s.render.resolution_x, s.render.resolution_y = 2000, int(2000 * (rows * 22 + 2) / cam.data.ortho_scale)
s.render.filepath = out
bpy.ops.render.render(write_still=True)
