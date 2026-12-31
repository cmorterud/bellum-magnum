"""python look.py <in.blend> <out folder> [name ...]: quick pictures of a model."""
import importlib
import math
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit("/", 1)[0])
from kit import to_blender

path, out, *only = sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=path)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 24
s.cycles.use_denoising = True
s.view_settings.view_transform = "Standard"
s.world = s.world or bpy.data.worlds.new("w")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.85, 1)
s.world.node_tree.nodes["Background"].inputs[1].default_value = 0.9
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    t = m.node_tree
    b = t.nodes.get("Principled BSDF")
    a = t.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Shade"
    x = t.nodes.new("ShaderNodeMix")
    x.data_type = "RGBA"
    x.blend_type = "MULTIPLY"
    x.inputs[0].default_value = 1
    c = [v * 3.2 for v in b.inputs["Base Color"].default_value[:3]]
    x.inputs[6].default_value = (*c, 1)
    t.links.new(a.outputs[0], x.inputs[7])
    t.links.new(x.outputs[2], b.inputs["Base Color"])
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3
sun.data.angle = 0.02
sun.rotation_euler = (0.6, -0.5, 0.3)
s.collection.objects.link(sun)
views = {
    # eye, looks at, lens (degrees up and down)
    "hip": ((-0.18, 0.25, 0.45), (-0.10, 0.03, -0.35), 58),
    "sights": ((0, 0.1125, 0.40), (0, 0.1125, -1), 45),
    "action": ((-0.22, 0.30, 0.22), (0, 0.06, 0.04), 40),
    "right": ((0.34, 0.24, 0.30), (0, 0.05, 0.06), 42),
    "nose": ((-0.22, 0.24, -0.50), (0, 0.07, -0.63), 34),
    "clip": ((0.03, 0.09, 0.16), (0, 0.035, 0), 45),
    "side": ((1.6, 0.05, -0.08), (0, 0.03, -0.08), 45),
}
if "wreck" in path:
    for m in bpy.data.materials:
        b = m.node_tree.nodes.get("Principled BSDF")
        for n in m.node_tree.nodes:
            if n.type == "MIX":
                n.inputs[6].default_value = (2.2, 2.2, 2.2, 1)
        b.inputs["Roughness"].default_value = 0.9
    views = {"left": ((-6.5, 3.4, -5.0), (0, 1.2, -0.2), 46), "right": ((6.2, 4.2, -4.6), (0, 1.2, -0.2), 46), "top": ((-2.6, 5.2, -3.4), (0, 1.9, -0.5), 46), "back": ((-6.0, 2.6, 5.6), (0, 1.2, 0.4), 46)}
model = importlib.import_module(path.rsplit("/", 1)[-1].removesuffix(".blend"))
views = {**views, **getattr(model, "VIEWS", {})}
for name, (eye, at, lens) in views.items():
    if only and name not in only:
        continue
    # The clip and its rounds only show while reloading, and have a picture of their own.
    for ob in s.objects:
        ob.hide_render = ob.type == "MESH" and (ob.name in ("clip", "rounds", "loader")) != (name == "clip")
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    s.collection.objects.link(cam)
    cam.location = to_blender(eye)
    cam.rotation_euler = (to_blender(at) - to_blender(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = math.radians(lens)
    cam.data.clip_start = 0.01
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = (1200, 420) if name == "side" else (800, 600)
    s.render.filepath = f"{out}/{name}.png"
    bpy.ops.render.render(write_still=True)
