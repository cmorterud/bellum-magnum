import * as pc from "playcanvas";

// Every mesh describes for itself how its corners lie in its buffer: a dozen objects and three
// strings each, 12 MB over the 18,000 meshes of Mons, and all of them looked through at each
// garbage collection. Meshes with the same streams and as many corners lie alike, and share one.

interface Stream {
  componentCount: number;
  dataType: number;
  dataTypeNormalize: boolean;
  asInt?: boolean;
}
export interface FormatMaker {
  device: pc.GraphicsDevice;
  _geometryData: { vertexStreamDictionary: Record<string, Stream> };
  _buildVertexFormat(corners: number): pc.VertexFormat;
}

export function installSharedFormats(proto = pc.Mesh.prototype as unknown as FormatMaker) {
  const build = proto._buildVertexFormat,
    kept = new WeakMap<pc.GraphicsDevice, Map<string, pc.VertexFormat>>();
  proto._buildVertexFormat = function (corners) {
    let formats = kept.get(this.device);
    if (!formats) kept.set(this.device, (formats = new Map()));
    let key = `${corners}`;
    const streams = this._geometryData.vertexStreamDictionary;
    for (const name in streams) {
      const { componentCount, dataType, dataTypeNormalize, asInt } = streams[name];
      key += `|${name},${componentCount},${dataType},${dataTypeNormalize},${asInt}`;
    }
    let format = formats.get(key);
    if (!format) formats.set(key, (format = build.call(this, corners)));
    return format;
  };
  return () => {
    proto._buildVertexFormat = build;
  };
}
