import * as pc from "playcanvas";

/**
 * Has the engine's own cylinder go from end to end in one step instead of five. Every step is straight, so it
 * looks the same with 76 triangles as with 236. A stack of 20 pit props had 14,000, drawn again in each cascade
 * of shadows: they were the largest part of the shadows beside the player on Mons (2026-12-28). To be called
 * before anything is drawn or batched.
 */
export function installPlainCylinders(app: pc.AppBase) {
  const sample = new pc.Entity("a cylinder", app);
  sample.addComponent("render", { type: "cylinder" });
  // The engine makes one, for every entity of the kind.
  const { mesh } = (sample.render as pc.RenderComponent).meshInstances[0],
    shape = new pc.CylinderGeometry({ radius: 0.5, height: 1, heightSegments: 1 });
  mesh!.clear();
  mesh!.setPositions(shape.positions!);
  mesh!.setNormals(shape.normals!);
  mesh!.setUvs(0, shape.uvs!);
  mesh!.setUvs(1, shape.uvs1!);
  mesh!.setIndices(shape.indices!);
  mesh!.update();
  sample.destroy();
}
