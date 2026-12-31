"""python build.py <model> <out.glb>: builds the model, finishes it, saves it
as glTF and as a .blend to look at."""
import sys
import time

sys.path.insert(0, __file__.rsplit("/", 1)[0])
import bpy
import importlib
from finish import paint, smooth, uvs
from kit import join, reset

name, out = sys.argv[1], sys.argv[2]
started = time.time()
reset()
model = importlib.import_module(name)
groups = model.build()
if hasattr(model, "write"):
    # It packs itself.
    model.write(groups, out)
    bpy.ops.wm.save_as_mainfile(filepath=out.replace(".glb", ".blend"))
    sys.exit()
made = {}
for key, parts in groups.items():
    # Many small pieces go quicker smoothed as one; no corner is shared, so they come out alike.
    together = getattr(model, "MANY_PIECES", False)
    for p in () if together else parts:
        smooth(p)
    ob = made[key] = join(key, parts)
    if together:
        smooth(ob)
    if not hasattr(model, "finish"):
        uvs(ob, getattr(model, "B", 0))
    t = ob.modifiers.new("t", "TRIANGULATE")
    t.keep_custom_normals = True
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier="t")
    print(key, len(ob.data.vertices), "vertices", len(ob.data.polygons), "triangles", flush=True)
for ob in made.values():
    # The other groups shade it only as they do in the game: the bolt moves away.
    for other in made.values():
        near = model.shades(ob.name, other.name) if hasattr(model, "shades") else {ob.name, other.name} <= set(getattr(model, "TOGETHER", ()))
        other.hide_render = other is not ob and not near
    model.finish(ob) if hasattr(model, "finish") else paint(ob, made)
for ob in made.values():
    ob.hide_render = False
for ob in list(made.values()):
    if hasattr(model, "exported") and not model.exported(ob.name):
        bpy.data.objects.remove(ob, do_unlink=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_animations=False, use_selection=True, export_normals=True, export_tangents=False)
bpy.ops.wm.save_as_mainfile(filepath=out.replace(".glb", ".blend"))
print("built in", round(time.time() - started, 1), "s", flush=True)
