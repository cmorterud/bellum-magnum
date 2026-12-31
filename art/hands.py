"""The player's own hands. The skin starts from the W3C Immersive Web group's
hand (MIT licence, art/sources), bent by its own bones to the game's poses
(out/hands.json, written from src/view-hand.ts), so every grip stays where it
is. A pose is one group: the right hand about its wrist, palm down, fingers
along -z. The left hand is its mirror image."""
import json
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from kit import to_blender, use

HERE = os.path.dirname(__file__)
KINDS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"]


def source():
    """Points, triangles, the weight of every joint on every point, and each joint's rest frame."""
    raw = open(os.path.join(HERE, "sources", "webxr-hand-right.glb"), "rb").read()
    n = int.from_bytes(raw[12:16], "little")
    doc, data = json.loads(raw[20 : 20 + n]), raw[28 + n :]

    def read(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        kind, w = np.dtype(KINDS[a["componentType"]]), WIDTHS[a["type"]]
        at, step = v.get("byteOffset", 0) + a.get("byteOffset", 0), v.get("byteStride") or kind.itemsize * w
        out = np.stack([np.frombuffer(data, kind, w, at + k * step) for k in range(a["count"])])
        return out / np.iinfo(kind).max if a.get("normalized") else out

    skin = doc["skins"][0]
    prim = doc["meshes"][0]["primitives"][0]
    at = prim["attributes"]
    points, faces = read(at["POSITION"]).astype(float), read(prim["indices"]).reshape(-1, 3)
    joints, weights = read(at["JOINTS_0"]).astype(int), read(at["WEIGHTS_0"]).astype(float)
    names = [doc["nodes"][j]["name"] for j in skin["joints"]]
    rest = {k: np.linalg.inv(m.reshape(4, 4).T.astype(float)) for k, m in zip(names, read(skin["inverseBindMatrices"]))}
    pull = np.zeros((len(points), len(names)))
    for k in range(4):
        np.add.at(pull, (np.arange(len(points)), joints[:, k]), weights[:, k])
    pull /= pull.sum(1, keepdims=True)
    # The same point twice (a texture seam) is one.
    _, first, back = np.unique(np.round(points, 5), axis=0, return_index=True, return_inverse=True)
    faces = back.reshape(-1)[faces]
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]
    return points[first], faces, pull[first], names, rest


def frame(at, along, back):
    """A joint's frame: -z along the bone, y out of the back of the hand."""
    z = -np.array(along, float)
    z /= np.linalg.norm(z)
    y = np.array(back, float)
    y -= z * y.dot(z)
    y /= np.linalg.norm(y)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = np.cross(y, z), y, z, at
    return m


def bend(pose, rest):
    """Where each joint goes in this pose."""
    # The hand at rest, about its wrist: the knuckles give its set, not the wrist joint's own axes.
    wrist = rest["wrist"][:3, 3]
    knuckles = np.mean([rest[f + "-phalanx-proximal"][:3, 3] for f in FINGERS], 0)
    back = np.mean([rest[f + "-metacarpal"][:3, 1] for f in FINGERS], 0)
    home = frame(wrist, knuckles - wrist, back)
    into = np.linalg.inv(home)
    to = {k: into @ m for k, m in rest.items()}
    moved = {"wrist": np.eye(4)}
    for f, bones in zip(FINGERS + ["thumb"], pose):
        parts = ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal"] if f != "thumb" else ["metacarpal", "phalanx-proximal", "phalanx-distal"]
        ends = parts[1:] + ["tip"]
        for part, end, bone in zip(parts, ends, bones):
            a, b = to[f"{f}-{part}"], to[f"{f}-{end}"]
            old = frame(a[:3, 3], b[:3, 3] - a[:3, 3], a[:3, 1])
            # The thumb's root stays in its own socket: moved, the skin round it folds.
            start = a[:3, 3] if part == "metacarpal" else np.array(bone["a"])
            new = frame(start, np.array(bone["b"]) - start, bone["back"])
            moved[f"{f}-{part}"] = new @ np.linalg.inv(old)
        moved[f"{f}-tip"] = moved[f"{f}-{parts[-1]}"]
        if f != "thumb":
            # The bone inside the palm: its root stays, its end follows the knuckle.
            a, b = to[f + "-metacarpal"], to[f + "-phalanx-proximal"]
            up = a[:3, 1]
            moved[f + "-metacarpal"] = frame(a[:3, 3], np.array(bones[0]["a"]) - a[:3, 3], up) @ np.linalg.inv(frame(a[:3, 3], b[:3, 3] - a[:3, 3], up))
    return into, moved


def gauss(d, width):
    return np.exp(-((d / width) ** 2))


def subdivide(points, faces, pull, times=2):
    """Loop's rounding, in Blender; the bones' pull goes along as the points do."""
    me = bpy.data.meshes.new("skin")
    me.from_pydata(points.tolist(), [], faces.tolist())
    ob = bpy.data.objects.new("skin", me)
    bpy.context.scene.collection.objects.link(ob)
    for j in range(pull.shape[1]):
        g = ob.vertex_groups.new(name=str(j))
        for v in np.nonzero(pull[:, j])[0]:
            g.add([int(v)], float(pull[v, j]), "REPLACE")
    use(ob, "SUBSURF", levels=times, render_levels=times)
    use(ob, "TRIANGULATE")
    return ob


def soften(ob, pull, names):
    """The bones' pull spread out where the thumb leaves the palm, so that it bends in a curve."""
    pairs = np.array([list(e.vertices) for e in ob.data.edges])
    count = np.bincount(pairs.reshape(-1), minlength=len(pull))[:, None]
    root = pull[:, names.index("thumb-metacarpal")]
    here = np.clip(root * 4 * (1 - pull[:, names.index("thumb-phalanx-distal")]), 0, 1)[:, None]
    for _ in range(40):
        total = np.zeros_like(pull)
        np.add.at(total, pairs[:, 0], pull[pairs[:, 1]])
        np.add.at(total, pairs[:, 1], pull[pairs[:, 0]])
        pull = pull + 0.6 * here * (total / count - pull)
        here = np.maximum(here, np.clip(pull[:, names.index("thumb-metacarpal")] * 4, 0, 1)[:, None] * (1 - pull[:, [names.index("thumb-phalanx-distal")]]))
    for v in ob.data.vertices:
        if here[v.index] > 0:
            for j in range(len(names)):
                w = float(pull[v.index, j])
                if w > 0.002:
                    ob.vertex_groups[j].add([v.index], w, "REPLACE")
                else:
                    ob.vertex_groups[j].remove([v.index])
    return pull


def numbers(ob, joints):
    me = ob.data
    points = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("co", points)
    normals = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get("normal", normals)
    pull = np.zeros((len(me.vertices), joints))
    for v in me.vertices:
        for g in v.groups:
            pull[v.index, g.group] = g.weight
    return points.reshape(-1, 3), normals.reshape(-1, 3), pull / np.maximum(pull.sum(1, keepdims=True), 1e-9)


def sculpt(points, normals, pull, names, to):
    """A working man's hand from a slim one: thicker fingers, knuckles, sinews and nails. Also how red, how pale and how dark each point is."""
    out = points.copy()
    red, pale, dark = np.zeros(len(points)), np.zeros(len(points)), np.zeros(len(points))
    for f in FINGERS + ["thumb"]:
        thumb = f == "thumb"
        chain = [f + "-" + p for p in ((["metacarpal"] if thumb else []) + ["phalanx-proximal"] + ([] if thumb else ["phalanx-intermediate"]) + ["phalanx-distal", "tip"])]
        for part, end in zip(chain, chain[1:]):
            a, b, back = to[part][:3, 3], to[end][:3, 3], to[part][:3, 1]
            axis = b - a
            length = np.linalg.norm(axis)
            axis /= length
            along = (points - a) @ axis
            off = points - a - along[:, None] * axis
            share = pull[:, names.index(part)] + (pull[:, names.index(end)] if end.endswith("tip") else 0)
            if not (thumb and part.endswith("metacarpal")):
                out += off * (share * (0.12 if thumb else 0.15))[:, None]
            up = back - axis * back.dot(axis)
            up /= np.linalg.norm(up)
            over = np.clip(normals @ up, 0, 1)
            # The joint this bone starts at: a bump on the back, creases across it, a fold on the palm side.
            if not (thumb and part.endswith("metacarpal")):
                own = np.clip(share * 2.2, 0, 1) if not part.endswith("proximal") or thumb else 1
                near = gauss(np.linalg.norm(points - a - up * 0.006, axis=1), 0.0115 if part.endswith("proximal") and not thumb else 0.0085)
                height = 0.0022 if part.endswith("proximal") and not thumb else 0.0003 if thumb and part.endswith("proximal") else 0.0008
                out += normals * (near * over * height)[:, None]
                red = np.maximum(red, near * over)
                if not part.endswith("proximal") or thumb:
                    lines = sum(gauss(along - at, 0.0007) for at in (-0.0028, 0, 0.0028))
                    crease = lines * np.clip(over * 1.6 - 0.5, 0, 1) * own * (np.abs(along) < 0.006)
                    out -= normals * (crease * 0.0004)[:, None]
                    dark = np.maximum(dark, crease * 0.35)
                    fold = gauss(along, 0.0011) * np.clip(-(normals @ up) * 1.6 - 0.3, 0, 1) * np.clip(share * 2.2 + 0.4, 0, 1) * (np.linalg.norm(off, axis=1) < 0.014)
                    out -= normals * (fold * 0.0007)[:, None]
                    dark = np.maximum(dark, fold * 0.5)
            if end.endswith("tip"):
                # The nail: a flat plate with a groove round it.
                side = np.cross(axis, up)
                wide = 0.0068 if thumb else 0.0048 if f.startswith("pinky") else 0.0056
                x = (off @ side) / wide
                t = (along - length * 0.95) / (wide * 1.25)
                shape = (np.abs(x) ** 2.6 + np.abs(t) ** 2.6) ** (1 / 2.6)
                on = (over > 0.12) * np.clip(share * 3 - 1, 0, 1)
                plate = np.clip((1.02 - shape) / 0.12, 0, 1) * on
                rim = gauss(shape - 1.1, 0.12) * on
                out += normals * (plate * 0.00035 - rim * 0.00055)[:, None]
                pale = np.maximum(pale, plate)
                dark = np.maximum(dark, rim * 0.75)
        if not thumb:
            # The sinew from the knuckle to the wrist.
            a, b = to[f + "-metacarpal"][:3, 3], to[f + "-phalanx-proximal"][:3, 3]
            axis = (b - a) / np.linalg.norm(b - a)
            along = (points - a) @ axis / np.linalg.norm(b - a)
            up = to[f + "-metacarpal"][:3, 1]
            side = np.abs((points - a) @ np.cross(axis, up))
            ridge = gauss(side, 0.0032) * np.clip(normals @ up, 0, 1) ** 2 * np.clip(along * 1.6, 0, 1) * np.clip((1.08 - along) * 4, 0, 1)
            out += normals * (ridge * 0.0011)[:, None]
    # Behind the wrist it closes in a round end about the joint, inside the forearm's own round
    # end (src/view-sleeve.ts): however the hand is bent, the two meet with no corner showing.
    z = np.clip(points[:, 2] / 0.0211, 0, 1)
    middle = np.array([0.0012, 0.0])
    near = gauss(points[:, 2], 0.022)
    grow = (1 + near * np.array([0.09, 0.05])[:, None]) * np.sqrt(np.maximum(0.0004, 1 - z**2))
    out[:, :2] = middle + (out[:, :2] - middle) * grow.T
    return out, red, pale, dark


def slack_of(points, pull, names):
    """Where the skin is loose, 0 to 1: the root of the thumb and the web to the first finger. It is drawn smooth once bent."""
    root = pull[:, names.index("thumb-metacarpal")] + 0.35 * pull[:, names.index("thumb-phalanx-proximal")]
    first = pull[:, names.index("index-finger-metacarpal")]
    return np.clip(np.maximum(root * 1.8, first * 1.3 * (points[:, 0] < -0.012)), 0, 1) * np.clip(1 - pull[:, names.index("index-finger-phalanx-proximal")] * 1.5, 0, 1)


def draw_smooth(points, tris, slack, times=10):
    """The same as `drawSmooth` in src/blender-hand.ts."""
    tris = np.array(tris)
    pairs = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    count = np.bincount(pairs[:, 0], minlength=len(points))[:, None]
    for _ in range(times):
        total = np.zeros_like(points)
        np.add.at(total, pairs[:, 0], points[pairs[:, 1]])
        points = points + 0.5 * slack[:, None] * (total / np.maximum(count, 1) - points)
    return points


def posed(points, pull, names, moved):
    flat = np.concatenate([points, np.ones((len(points), 1))], 1)
    out = np.zeros((len(points), 3))
    for j, name in enumerate(names):
        out += pull[:, j : j + 1] * (flat @ moved[name].T)[:, :3]
    return out


TRIANGLES = 6400


def build():
    points, faces, pull, names, rest = source()
    poses = json.load(open(os.path.join(HERE, "out", "hands.json")))
    into, _ = bend(poses["plant"], rest)
    to = {k: into @ m for k, m in rest.items()}
    points = (np.concatenate([points, np.ones((len(points), 1))], 1) @ into.T)[:, :3]
    skin = subdivide(points, faces, pull)
    fine, normals, pull = numbers(skin, len(names))
    pull = soften(skin, pull, names)
    fine, red, pale, dark = sculpt(fine, normals, pull, names, to)
    skin.data.vertices.foreach_set("co", fine.reshape(-1))
    # Fewer triangles where nothing happens.
    keep = skin.vertex_groups.new(name="keep")
    for v, k in enumerate(np.clip(1 - np.maximum(pale, np.maximum(dark, red * 0.6)), 0, 1)):
        keep.add([v], float(k), "REPLACE")
    paint = skin.data.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
    paint.data.foreach_set("color", np.stack([red, pale, dark, np.ones(len(red))], 1).astype(np.float32).reshape(-1))
    m = skin.modifiers.new("fewer", "DECIMATE")
    m.ratio = TRIANGLES / len(skin.data.polygons)
    m.vertex_group = "keep"
    m.vertex_group_factor = 0.35
    bpy.context.view_layer.objects.active = skin
    bpy.ops.object.modifier_apply(modifier="fewer")
    skin.vertex_groups.remove(skin.vertex_groups["keep"])
    rough, _, pull = numbers(skin, len(names))
    print("hand", len(rough), "points", len(skin.data.polygons), "triangles", flush=True)
    tint = np.zeros(len(rough) * 4, np.float32)
    skin.data.color_attributes["Tint"].data.foreach_get("color", tint)
    tint = tint.reshape(-1, 4)
    tris = [list(p.vertices) for p in skin.data.polygons]
    slack = slack_of(rough, pull, names)
    tint[:, 3] = slack
    material = skin_material()
    groups = {}
    for key, pose in poses.items():
        _, moved = bend(pose, rest)
        me = bpy.data.meshes.new(key)
        me.from_pydata([to_blender(p) for p in draw_smooth(posed(rough, pull, names, moved), tris, slack)], [], tris)
        ob = bpy.data.objects.new(key, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(material)
        for f in me.polygons:
            f.use_smooth = True
        t = me.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
        t.data.foreach_set("color", tint.reshape(-1))
        me.color_attributes.active_color = t
        groups[key] = [ob]
    bpy.data.objects.remove(skin)
    build.made = {"points": rough, "pull": pull, "names": names, "to": to, "tint": tint, "tris": tris}
    return groups


def shades(groups):
    """How open each point is to the light, a pose at a time (Cycles)."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.world = scene.world or bpy.data.worlds.new("world")
    scene.world.light_settings.distance = 0.03
    out = []
    for key, (ob,) in groups.items():
        for other, (o,) in groups.items():
            o.hide_render = other != key
        a = ob.data.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
        ob.data.color_attributes.active_color = a
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        v = np.zeros(len(ob.data.vertices) * 4, np.float32)
        a.data.foreach_get("color", v)
        out.append(v.reshape(-1, 4)[:, 0])
    return np.stack(out, 1)


def write(groups, path):
    """One hand, flat, with its bones: the game bends it to each pose itself (src/blender-hand.ts), so nine poses cost one."""
    made = build.made
    points, pull, names = made["points"], made["pull"], made["names"]
    shade = shades(groups)
    count = len(points)
    top = np.argsort(-pull, 1)[:, :4]
    share = np.take_along_axis(pull, top, 1)
    share /= share.sum(1, keepdims=True)
    half = float(np.abs(points).max())
    shade = np.concatenate([shade, np.ones((count, -shade.shape[1] % 4))], 1)
    buffer, views, accessors = bytearray(), [], []

    def put(array, component, kind, target, normalized=False, **more):
        b = array.tobytes()
        views.append({"buffer": 0, "byteOffset": len(buffer), "byteLength": len(b), "target": target, **({"byteStride": len(b) // len(array)} if target == 34962 else {})})
        buffer.extend(b + b"\0" * (-len(b) % 4))
        accessors.append({"bufferView": len(views) - 1, "componentType": component, "count": len(array), "type": kind, **({"normalized": True} if normalized else {}), **more})
        return len(accessors) - 1

    whole = np.concatenate([np.rint(points / half * 32767), np.zeros((count, 1))], 1).astype(np.int16)
    attributes = {
        "POSITION": put(whole, 5122, "VEC3", 34962, True, min=whole[:, :3].min(0).tolist(), max=whole[:, :3].max(0).tolist()),
        "COLOR_0": put(np.rint(np.clip(made["tint"], 0, 1) * 255).astype(np.uint8), 5121, "VEC4", 34962, True),
        "JOINTS_0": put(top.astype(np.uint8), 5121, "VEC4", 34962),
        "WEIGHTS_0": put(np.rint(share * 255).astype(np.uint8), 5121, "VEC4", 34962, True),
    }
    for k in range(shade.shape[1] // 4):
        attributes[f"_SHADE_{k}"] = put(np.rint(np.clip(shade[:, k * 4 : k * 4 + 4], 0, 1) * 255).astype(np.uint8), 5121, "VEC4", 34962, True)
    index = put(np.array(made["tris"], np.uint16).reshape(-1), 5123, "SCALAR", 34963)
    bones = {n: [round(float(v), 5) for v in (*made["to"][n][:3, 3], *made["to"][n][:3, 1])] for n in names}
    doc = {
        "asset": {"version": "2.0", "generator": "Blender, packed for Bellum Magnum", "copyright": "Hand from the WebXR Input Profiles, MIT licence, (c) 2019 Amazon"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": "hand", "mesh": 0, "scale": [half] * 3}],
        "meshes": [{"name": "hand", "primitives": [{"attributes": attributes, "indices": index, "material": 0, "extras": {"bones": bones, "poses": list(groups)}}]}],
        "materials": [{"name": "skin"}],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(buffer)}],
    }
    head = json.dumps(doc, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(path, "wb") as f:
        f.write(b"glTF" + (2).to_bytes(4, "little") + (28 + len(head) + len(buffer)).to_bytes(4, "little"))
        f.write(len(head).to_bytes(4, "little") + b"JSON" + head + len(buffer).to_bytes(4, "little") + b"BIN\0" + buffer)


def skin_material():
    m = bpy.data.materials.new("skin")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.6
    # For looking at in Blender only: the game mixes the same three itself.
    at, split = nodes.new("ShaderNodeAttribute"), nodes.new("ShaderNodeSeparateColor")
    at.attribute_name = "Tint"
    links.new(at.outputs["Color"], split.inputs[0])
    last = None
    for channel, colour, most in ((0, (0.5, 0.21, 0.14, 1), 0.5), (1, (0.66, 0.47, 0.36, 1), 0.8), (2, (0.12, 0.06, 0.035, 1), 1)):
        mix, k = nodes.new("ShaderNodeMix"), nodes.new("ShaderNodeMath")
        mix.data_type = "RGBA"
        k.operation = "MULTIPLY"
        k.inputs[1].default_value = most
        links.new(split.outputs[channel], k.inputs[0])
        links.new(k.outputs[0], mix.inputs[0])
        if last:
            links.new(last, mix.inputs[6])
        else:
            mix.inputs[6].default_value = (0.47, 0.29, 0.19, 1)
        mix.inputs[7].default_value = colour
        last = mix.outputs[2]
    links.new(last, b.inputs["Base Color"])
    return m
