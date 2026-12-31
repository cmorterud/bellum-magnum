"""python look_vehicle.py <in.blend> <out.png> [size] [view ...]: a vehicle from several sides
on one sheet, in its own colours, in a few seconds. The game's own look is `tools/model-compare.mjs`."""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import to_blender
from vehicle import along, rounded

path, out, *more = sys.argv[1:]
size = float(more[0]) if more else 8
only = more[1:]
bpy.ops.wm.open_mainfile(filepath=path)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 12
s.cycles.use_denoising = True
s.view_settings.view_transform = "Standard"
s.world = s.world or bpy.data.worlds.new("w")
s.world.use_nodes = True
s.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.85, 1)
s.world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
for m in bpy.data.materials:
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes.get("Principled BSDF")
    a = t.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Shade"
    t.links.new(a.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.8
obs = bpy.data.objects
# A model with track shoes stands on them: the game lays them the same way (src/render/blender-tank.ts).
if "shoe" in obs:
    tanks = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "tank-tracks.json")))
    gear = tanks[os.path.basename(path).split(".")[0].replace("_", "-")]
    loop = rounded(gear["corners"])
    places = along(loop, gear["pitch"])
    for i, (z, y) in enumerate(places):
        if y > gear.get("hidden", 9):
            continue
        a, b = places[i - 1], places[(i + 1) % len(places)]
        t = math.atan2(b[1] - a[1], -(b[0] - a[0]))
        for x in (-gear["x"], gear["x"]):
            c = obs["shoe"].copy()
            s.collection.objects.link(c)
            c.matrix_world = Matrix.Translation(to_blender((x, y, z))) @ Matrix.Rotation(t + math.pi, 4, "X")
    obs["shoe"].hide_render = True
if "elevator" in obs or "bristol" in path:
    # Up on its wheels, or as it lies.
    lift = 1.76 if "elevator" in obs else 0.75
    for o in obs:
        if o.type == "MESH":
            o.location.z += lift
if "elevator" in obs:
    for part, at in (("rudder", (0, 0.35, 4.28)), ("elevator", (0, 0.36, 4.02)), ("propeller", (0, 0.02, -3.28))):
        obs[part].location += to_blender(at)
if "slide" in obs:
    for part in ("cradle", "slide"):
        obs[part].location = to_blender((0, 1.04, 0))
if "bars" in obs:
    # The motorcycle: src/motorcycle-render.ts puts its fork on the head and its wheels on the axles.
    for part in ("bars", "bars painted"):
        obs[part].location = to_blender((0, 0.86, -0.47))
    for z in (-0.7, 0.7):
        c = obs["wheel"].copy()
        s.collection.objects.link(c)
        c.location = to_blender((0, 0.34, z))
    obs["wheel"].hide_render = True
elif "wheel" in obs:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import patrol_car

    axle, track, back, f, side = patrol_car.rules()
    for z in (-axle, axle):
        for k in (-1, 1):
            c = obs["wheel"].copy()
            s.collection.objects.link(c)
            c.matrix_world = Matrix.Translation(to_blender((k * track, 0.4, z))) @ Matrix.Rotation(0 if k > 0 else math.pi, 4, "Z")
    obs["wheel"].hide_render = True
    for part, at in (("steering", (-0.36, 1.18, -0.28)), ("gun", (side, 2.02, -f)), ("pan", (side, 2.08, 0.02 - f)), ("handle", (side + 0.0375, 2.02, 0.12 - f))):
        obs[part].location += to_blender(at)
    obs["steering"].rotation_euler = (math.radians(31), 0, 0)
# (across, up, along, degrees to the left) of each gun, from machineGunMounts in src/tanks.ts and src/tank-render.ts.
mounts = {
    "mark_iv": {"gun": [(k * 2.75, 1.25, -1.25, -k * 90) for k in (-1, 1)], "machine gun": [(0, 1.3, -3.25, 0), (-2.05, 1.25, 0.1, 104), (2.05, 1.25, 0.1, -104), (0, 1.45, 3.3, 180)]},
    "a7v": {"gun": [(0, 1.45, -4.05, 0)], "machine gun": [(k * s_, y, -f, -k * a) for k in (-1, 1) for f, s_, y, a in ((1.6, 1.62, 1.45, 60), (-0.8, 1.62, 1.45, 101), (-3.35, 0.8, 1.6, 180))]},
    "saint_chamond": {"gun": [(0, 1.25, -4.7, 0)], "machine gun": [(0.75, 1.6, -3.6, 0), (-1.4, 1.6, -0.5, 90), (1.4, 1.6, -0.5, -90), (0, 1.6, 3.85, 180)]},
}.get(os.path.basename(path).split(".")[0], {})
for name, places in mounts.items():
    for x, y, z, left in places:
        c = obs[name].copy()
        s.collection.objects.link(c)
        c.matrix_world = Matrix.Translation(to_blender((x, y, z))) @ Matrix.Rotation(math.radians(left), 4, "Z")
    obs[name].hide_render = True
ground = bpy.data.objects.new("ground", bpy.data.meshes.new("ground"))
ground.data.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
g = bpy.data.materials.new("ground")
g.use_nodes = True
g.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.3, 0.27, 0.14, 1)
ground.data.materials.append(g)
s.collection.objects.link(ground)
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3
sun.data.angle = 0.02
sun.rotation_euler = (0.75, -0.55, 0.3)
s.collection.objects.link(sun)
k = size / 8
views = {
    "front": ((-6.6, 2.3, -7.4), (0, 1.2, -0.2), 38),
    "side": ((-10, 2.2, -0.4), (0, 1.25, 0), 42),
    "back": ((7.2, 3.4, 7.4), (0, 1.2, 0.2), 38),
    "top": ((4.4, 7.5, -5.4), (0, 1.2, 0), 42),
}
sheets = []
for name, (eye, at, lens) in views.items():
    if only and name not in only:
        continue
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    s.collection.objects.link(cam)
    cam.location = to_blender([c * k for c in eye])
    cam.rotation_euler = (to_blender([c * k for c in at]) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = math.radians(lens)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = 960, 600
    s.render.filepath = f"{out}.{name}.png"
    bpy.ops.render.render(write_still=True)
    sheets.append(s.render.filepath)
import numpy as np

tiles = []
for p in sheets:
    im = bpy.data.images.load(p)
    tiles.append(np.array(im.pixels[:]).reshape(im.size[1], im.size[0], 4))
    os.remove(p)
if len(tiles) == 4:
    sheet = np.concatenate([np.concatenate(tiles[2:], 1), np.concatenate(tiles[:2], 1)], 0)
else:
    sheet = np.concatenate(tiles, 1)
im = bpy.data.images.new("sheet", sheet.shape[1], sheet.shape[0])
im.pixels = sheet.ravel()
im.filepath_raw, im.file_format = out, "PNG"
im.save()
