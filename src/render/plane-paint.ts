// What the aeroplane a gunner rides is painted with (src/render/eye-plane.ts): apart from her, so that the graphics
// driver has its programs from the start of a battle, though she herself is only fetched and built when somebody
// has nearly earned her.
import * as pc from "playcanvas";

export interface PlanePaint {
  solid: pc.StandardMaterial;
  blurred: pc.StandardMaterial;
  glow: pc.StandardMaterial;
}
export function planePaint(): PlanePaint {
  const s = new pc.StandardMaterial();
  s.diffuseVertexColor = true;
  s.gloss = 0.28;
  s.cull = pc.CULLFACE_NONE;
  s.update();
  const b = new pc.StandardMaterial();
  b.diffuseVertexColor = true;
  b.opacityVertexColor = true;
  b.opacityVertexColorChannel = "a";
  b.blendType = pc.BLEND_NORMAL;
  b.depthWrite = false;
  b.cull = pc.CULLFACE_NONE;
  b.update();
  const f = new pc.StandardMaterial();
  f.diffuse = new pc.Color(0, 0, 0);
  f.emissive = new pc.Color(1, 1, 1);
  f.emissiveVertexColor = true;
  f.emissiveIntensity = 3;
  f.useLighting = false;
  f.useFog = false;
  f.blendType = pc.BLEND_ADDITIVEALPHA;
  f.depthWrite = false;
  f.cull = pc.CULLFACE_NONE;
  f.update();
  return { solid: s, blurred: b, glow: f };
}

/** A speck of each of them in the warm-up's drawing. Returns what takes them away again. */
export function warmPaint(app: pc.AppBase, paint: PlanePaint, at: pc.Vec3) {
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0]);
  mesh.setNormals([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  mesh.setColors(new Array(12).fill(1));
  mesh.setIndices([0, 1, 2]);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const e = new pc.Entity("specks of paint");
  for (const material of Object.values(paint) as pc.StandardMaterial[]) {
    const lit = material === paint.solid,
      speck = new pc.Entity();
    speck.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material, speck)], castShadows: lit, receiveShadows: lit });
    e.addChild(speck);
  }
  app.root.addChild(e);
  e.setPosition(at);
  return () => {
    e.destroy();
  };
}
