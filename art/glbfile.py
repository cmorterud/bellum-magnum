"""A glTF file written straight from arrays, for models that pack themselves."""
import json

GLB = {"version": "2.0", "generator": "Blender, packed for Bellum Magnum"}
KINDS = {"int8": 5120, "uint8": 5121, "int16": 5122, "uint16": 5123, "float32": 5126}
TYPES = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}


class Glb:
    def __init__(self, material, credit=None):
        self.buffer, self.views, self.accessors, self.nodes, self.meshes = bytearray(), [], [], [], []
        self.material, self.credit = material, credit

    def put(self, array, target, normalized=False, width=None, **more):
        b = array.tobytes()
        stride = {"byteStride": len(b) // len(array)} if target == 34962 else {}
        self.views.append({"buffer": 0, "byteOffset": len(self.buffer), "byteLength": len(b), "target": target, **stride})
        self.buffer.extend(b + b"\0" * (-len(b) % 4))
        kind = TYPES[width or (1 if array.ndim == 1 else array.shape[1])]
        self.accessors.append({"bufferView": len(self.views) - 1, "componentType": KINDS[array.dtype.name], "count": len(array), "type": kind, **({"normalized": True} if normalized else {}), **more})
        return len(self.accessors) - 1

    def mesh(self, name, half, attributes, index, extras=None):
        """`attributes`: name to (array, normalized) or (array, normalized, width); positions are given as shares of `half`."""
        at = {}
        for key, (array, normalized, *width) in attributes.items():
            more = {"min": array[:, :3].min(0).tolist(), "max": array[:, :3].max(0).tolist()} if key == "POSITION" else {}
            at[key] = self.put(array, 34962, normalized, *width, **more)
        part = {"attributes": at, "indices": self.put(index, 34963), "material": 0, **({"extras": extras} if extras else {})}
        self.nodes.append({"name": name, "mesh": len(self.meshes), "scale": [half] * 3})
        self.meshes.append({"name": name, "primitives": [part]})

    def save(self, path):
        doc = {
            "asset": {**GLB, **({"copyright": self.credit} if self.credit else {})},
            "extensionsUsed": ["KHR_mesh_quantization"],
            "extensionsRequired": ["KHR_mesh_quantization"],
            "scene": 0,
            "scenes": [{"nodes": list(range(len(self.nodes)))}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": [{"name": self.material}],
            "accessors": self.accessors,
            "bufferViews": self.views,
            "buffers": [{"byteLength": len(self.buffer)}],
        }
        head = json.dumps(doc, separators=(",", ":")).encode()
        head += b" " * (-len(head) % 4)
        with open(path, "wb") as f:
            f.write(b"glTF" + (2).to_bytes(4, "little") + (28 + len(head) + len(self.buffer)).to_bytes(4, "little"))
            f.write(len(head).to_bytes(4, "little") + b"JSON" + head + len(self.buffer).to_bytes(4, "little") + b"BIN\0" + self.buffer)
