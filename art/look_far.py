"""python look_far.py out/<name>.blend out.png [group ...]: the pieces of a box of far scenery, side by side, in the colours of a grey day."""
import math
import sys

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import bpy
from mathutils import Vector

path, out, *only = sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=path)
s = bpy.context.scene
colours = {"wall": "8a6f5c", "roof": "4f565b", "trim": "b8ae98", "dark": "1c1a18", "wood": "4a3c2e", "heart": "a08a63", "earth": "6b5d47", "cloth": "a39d88", "metal": "3c3f3e", "paint": "565a3e", "coal": "2f2c29"}
for m in bpy.data.materials:
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes.get("Principled BSDF")
    if not b:
        continue
    a = t.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Shade"
    x = t.nodes.new("ShaderNodeMix")
    x.data_type, x.blend_type = "RGBA", "MULTIPLY"
    x.inputs[0].default_value = 1
    h = colours.get(m.name, "888888")
    x.inputs[6].default_value = (*[(int(h[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)], 1)
    t.links.new(a.outputs[0], x.inputs[7])
    t.links.new(x.outputs[2], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 1
things = [o for o in s.objects if o.type == "MESH" and (not only or o.name in only)]
for o in s.objects:
    o.hide_render = o not in things
s.render.engine = "CYCLES"
s.cycles.samples = 12
s.cycles.use_denoising = True
s.view_settings.view_transform = "Standard"
s.world = s.world or bpy.data.worlds.new("w")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.76, 0.84, 1)
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.rotation_euler = 3, (0.8, -0.5, 0.3)
s.collection.objects.link(sun)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
s.collection.objects.link(cam)
s.camera = cam
cam.data.angle = math.radians(40)
s.render.resolution_x, s.render.resolution_y = 480, 400
import os

shots = []
for o in things:
    for p in things:
        p.hide_render = p is not o
    lo = Vector([min(c[k] for c in o.bound_box) for k in range(3)])
    hi = Vector([max(c[k] for c in o.bound_box) for k in range(3)])
    mid, size = (lo + hi) / 2, (hi - lo).length
    way = Vector((0.55, -1, 0.32)).normalized()
    cam.location = mid + way * size * 1.45
    cam.data.clip_end = 2000
    cam.rotation_euler = (-way).to_track_quat("-Z", "Y").to_euler()
    s.render.filepath = f"{out}.{o.name}.png"
    bpy.ops.render.render(write_still=True)
    shots.append((s.render.filepath, f"{o.name}  {len(o.data.polygons)} tris"))
from PIL import Image, ImageDraw

cols = min(4, len(shots))
sheet = Image.new("RGB", (cols * 480, (len(shots) + cols - 1) // cols * 400))
for i, (p, name) in enumerate(shots):
    im = Image.open(p).convert("RGB")
    ImageDraw.Draw(im).text((8, 8), name, fill="black")
    sheet.paste(im, (i % cols * 480, i // cols * 400))
    os.remove(p)
sheet.save(out)
