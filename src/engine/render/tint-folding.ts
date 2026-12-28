import * as pc from "playcanvas";
import { castAlike } from "./coarse-casters";

// Static scenery is batched one draw per material per 32 m cell
// (src/engine/render/scenery-batches.ts), and most scenery materials differ only in their
// colour: material("#6b5a3e") and material("#5d4f37") are the same shader
// with another `diffuse`, and so are surface("wood", tint) for each tint. On
// Spring Offensive that made ~380 of a frame's ~620 scene draws, each a
// material switch for Chrome's GPU process to translate (Dec 20 T4 profile:
// leaving scenery out of the scene pass saved ~5 ms of GPU-process time and
// ~3 ms of page JS a frame).
//
// So just before the batcher splits a static group by material, each mesh
// whose material is one colour of a registered family gets the family's white
// material with vertex colours instead, and a copy of its mesh carrying that
// colour (linear, as the engine converts `diffuse`) in its colour stream. The
// batcher then merges every colour of a family in a cell into one draw. The
// picture is the same: material_diffuse (1) x vertex colour (tint^2.2) is what
// material_diffuse (tint^2.2) was.
//
// Only families that appear in two or more colours within one group fold,
// so a lone material keeps its mesh untouched. `?tintfold=0` turns it off.

type Tint = { family: string; linear: [number, number, number]; key: string };
type Batcher = {
  prepare(meshInstances: pc.MeshInstance[], dynamic: boolean, maxAabbSize?: number, translucent?: boolean): pc.MeshInstance[][];
};

export const tintFoldStats = { folded: 0, meshes: 0, families: 0 };

export class TintFolding {
  private tints = new WeakMap<pc.Material, Tint>();
  private makers = new Map<string, () => pc.StandardMaterial>();
  private families = new Map<string, pc.StandardMaterial>();
  // Coloured copies of each source mesh, by tint key.
  private copies = new WeakMap<pc.Mesh, Map<string, pc.Mesh>>();
  private owned: pc.Mesh[] = [];
  constructor(private device: pc.GraphicsDevice) {}

  // `material` is one colour (`tint`, an sRGB colour) of `family`; `make`
  // builds the family's material in white (vertex colours are switched on here).
  register(material: pc.Material, family: string, tint: pc.Color, make: () => pc.StandardMaterial) {
    const linear: [number, number, number] = [tint.r ** 2.2, tint.g ** 2.2, tint.b ** 2.2];
    this.tints.set(material, {
      family,
      linear,
      key: linear.map((c) => c.toFixed(5)).join(","),
    });
    if (!this.makers.has(family)) this.makers.set(family, make);
  }

  familyMaterial(family: string) {
    let m = this.families.get(family);
    if (!m) {
      m = this.makers.get(family)!();
      m.diffuse = new pc.Color(1, 1, 1);
      m.diffuseVertexColor = true;
      m.update();
      this.families.set(family, m);
      tintFoldStats.families++;
    }
    return m;
  }

  // Swaps material and mesh on every instance whose family shows two or more
  // colours in this list (`always`: every registered one, as the shader warm-up
  // wants). Returns how many instances it changed.
  fold(instances: pc.MeshInstance[], always = false) {
    const colours = new Map<string, Set<string>>();
    for (const mi of instances) {
      const t = mi.material && this.tints.get(mi.material);
      if (!t || !foldable(mi)) continue;
      let set = colours.get(t.family);
      if (!set) colours.set(t.family, (set = new Set()));
      set.add(t.key);
    }
    let n = 0;
    for (const mi of instances) {
      const t = mi.material && this.tints.get(mi.material);
      if (!t || (!always && (colours.get(t.family)?.size ?? 0) < 2) || !foldable(mi)) continue;
      const had = (mi.material as pc.StandardMaterial).diffuseVertexColor;
      const mesh = this.coloured(mi.mesh!, t, had);
      if (!mesh) continue;
      mi.mesh = mesh;
      // The mesh setter keeps the shader defines of the old mesh, and the
      // batcher copies them onto the batch: without the colour flag the
      // family shader compiles without vertex colours (all tints white).
      (mi as unknown as { _shaderDefs: number })._shaderDefs |= pc.SHADERDEF_VCOLOR;
      mi.material = this.familyMaterial(t.family);
      n++;
    }
    tintFoldStats.folded += n;
    return n;
  }

  private coloured(source: pc.Mesh, t: Tint, keepColours: boolean) {
    let byTint = this.copies.get(source);
    if (!byTint) this.copies.set(source, (byTint = new Map()));
    const key = `${t.key}|${keepColours ? 1 : 0}`;
    const cached = byTint.get(key);
    if (cached) return cached;
    const mesh = colouredCopy(this.device, source, t.linear, keepColours);
    if (!mesh) return undefined;
    mesh.incRefCount();
    castAlike(source, mesh);
    byTint.set(key, mesh);
    this.owned.push(mesh);
    tintFoldStats.meshes++;
    return mesh;
  }

  install(batcher: Batcher) {
    const prepare = batcher.prepare;
    batcher.prepare = (instances, dynamic, ...rest) => {
      if (!dynamic) this.fold(instances);
      return prepare.call(batcher, instances, dynamic, ...rest);
    };
    return () => {
      batcher.prepare = prepare;
    };
  }

  destroy() {
    for (const m of this.owned) {
      m.decRefCount();
      if (m.refCount < 1) m.destroy();
    }
    this.owned = [];
    for (const m of this.families.values()) m.destroy();
    this.families.clear();
  }
}

function foldable(mi: pc.MeshInstance) {
  const p = mi.mesh?.primitive?.[0];
  return !!p && p.type === pc.PRIMITIVE_TRIANGLES && !mi.skinInstance && !mi.morphInstance && !!mi.mesh?.vertexBuffer;
}

// A copy of `source` with every vertex stream it has, and a colour stream of
// `linear` (times its own colours when the material used them).
export function colouredCopy(device: pc.GraphicsDevice, source: pc.Mesh, linear: [number, number, number], keepColours: boolean) {
  type Element = {
    name: string;
    numComponents: number;
    dataType: number;
    normalize: boolean;
  };
  const format = source.vertexBuffer?.format as unknown as { elements: Element[] } | undefined;
  if (!format) return undefined;
  const mesh = new pc.Mesh(device);
  let count = 0,
    colours: number[] | undefined,
    colourScale = 1;
  for (const el of format.elements) {
    // Raw values in the element's own type, written back in that type.
    const data: number[] = [];
    count = source.getVertexStream(el.name, data) || count;
    if (!data.length) continue;
    if (el.name === pc.SEMANTIC_COLOR) {
      colours = data;
      if (el.normalize && el.dataType === pc.TYPE_UINT8) colourScale = 1 / 255;
      else if (el.normalize && el.dataType === pc.TYPE_UINT16) colourScale = 1 / 65535;
      continue;
    }
    mesh.setVertexStream(el.name, data, el.numComponents, undefined, el.dataType, el.normalize);
  }
  if (!count) return undefined;
  const rgba = new Float32Array(count * 4),
    stride = colours ? colours.length / count : 4;
  for (let i = 0; i < count; i++) {
    const own = keepColours && colours;
    rgba[i * 4] = linear[0] * (own ? colours![i * stride] * colourScale : 1);
    rgba[i * 4 + 1] = linear[1] * (own ? colours![i * stride + 1] * colourScale : 1);
    rgba[i * 4 + 2] = linear[2] * (own ? colours![i * stride + 2] * colourScale : 1);
    rgba[i * 4 + 3] = own && stride > 3 ? colours![i * stride + 3] * colourScale : 1;
  }
  mesh.setColors(rgba);
  const indices: number[] = [];
  if (source.indexBuffer?.[0] && source.getIndices(indices)) mesh.setIndices(indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}
