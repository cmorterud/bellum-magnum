import * as pc from "playcanvas";
import { afterEach, expect, it } from "vitest";
import { installSharedFormats, type FormatMaker } from "./shared-formats";

let undo = () => {};
afterEach(() => undo());

it("gives meshes that lie alike one description, and others their own", () => {
  let made = 0;
  const proto = {
    _buildVertexFormat(this: FormatMaker, corners: number) {
      made++;
      const description = Object.entries(this._geometryData.vertexStreamDictionary).map(([semantic, s]) => ({
        semantic,
        components: s.componentCount,
        type: s.dataType,
        normalize: s.dataTypeNormalize,
      }));
      return new pc.VertexFormat(this.device, description, corners);
    },
  } as FormatMaker;
  undo = installSharedFormats(proto);
  const device = {} as pc.GraphicsDevice,
    floats = (componentCount: number) => ({ componentCount, dataType: pc.TYPE_FLOAT32, dataTypeNormalize: false }),
    mesh = (streams: FormatMaker["_geometryData"]["vertexStreamDictionary"], on = device) =>
      Object.assign(Object.create(proto), { device: on, _geometryData: { vertexStreamDictionary: streams } }) as FormatMaker;
  const plain = { [pc.SEMANTIC_POSITION]: floats(3), [pc.SEMANTIC_NORMAL]: floats(3) };
  const first = mesh(plain)._buildVertexFormat(24);
  expect(mesh({ ...plain })._buildVertexFormat(24)).toBe(first);
  expect(made).toBe(1);
  // Where each stream begins goes by the number of corners before it.
  const longer = mesh(plain)._buildVertexFormat(36);
  expect(longer.elements[1].offset).toBe(36 * 12);
  expect(first.elements[1].offset).toBe(24 * 12);
  const others = [
    mesh({ ...plain, [pc.SEMANTIC_COLOR]: { ...floats(4), dataType: pc.TYPE_UINT8, dataTypeNormalize: true } }),
    mesh({ ...plain, [pc.SEMANTIC_COLOR]: { ...floats(4), dataType: pc.TYPE_UINT8 } }),
    mesh({ [pc.SEMANTIC_NORMAL]: floats(3), [pc.SEMANTIC_POSITION]: floats(3) }),
    // After a lost graphics device, everything is made anew.
    mesh(plain, {} as pc.GraphicsDevice),
  ].map((m) => m._buildVertexFormat(24));
  expect(new Set([first, longer, ...others]).size).toBe(6);
});
