// Runs in the game's page before its own scripts (record.mjs puts it there). It
// wraps WebGPU so every call can be written down, and replaces the page's clock
// with one that moves 1/72 s a frame, so a software graphics card that takes
// seconds over a frame still records a battle at full speed.
//
// A frame is a list of records, each a number and what follows it (little
// endian; "json" is a length and text; `src/recording.rs` reads them):
//   1 create {id, k: kind, d: descriptor}   2 destroy id
//   3 write buffer: id, offset, size, bytes 4 write texture: json, bytes
//   10 submit: count, then for each command buffer its size and commands
// Commands: 20 begin render pass json, 21 pipeline, 22 bind group, 23 vertex
// buffer, 24 index buffer, 25 draw, 26 draw indexed, 27 viewport, 28 scissor,
// 29 stencil, 30 blend constant, 31 end, 33/34 indirect draws, 40-44 compute,
// 50 a staging copy with its bytes, 51 buffer copy, 52-55 texture copies, clear.
(() => {
  const S = (window.__rec = { recording: false, dt: 1000 / 72, draws: 0, errors: [] });
  let nextId = 1;
  const ID = Symbol("id"),
    idOf = (o) => o?.[ID];
  const objs = new Map();
  function reg(kind, o, d) {
    const id = nextId++;
    o[ID] = id;
    objs.set(id, { k: kind, d, o });
    if (S.recording) {
      json(1, { id, k: kind, d });
    }
    return o;
  }
  const ser = (v) => {
    if (v === null || v === undefined || typeof v !== "object") return v;
    if (v[ID]) return { $: v[ID] };
    if (ArrayBuffer.isView(v)) return [...v];
    if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : ser(x)));
    if (v[Symbol.iterator]) return [...v].map(ser);
    const r = {};
    for (const k in v) {
      const x = v[k];
      if (x !== undefined && k !== "timestampWrites") r[k] = ser(x);
    }
    return r;
  };
  // Grows as it is written to.
  class W {
    constructor(n = 1 << 16) {
      this.b = new ArrayBuffer(n);
      this.v = new DataView(this.b);
      this.u = new Uint8Array(this.b);
      this.p = 0;
    }
    need(n) {
      if (this.p + n > this.b.byteLength) {
        let m = this.b.byteLength * 2;
        while (m < this.p + n) m *= 2;
        const u = new Uint8Array(m);
        u.set(this.u.subarray(0, this.p));
        this.u = u;
        this.b = u.buffer;
        this.v = new DataView(this.b);
      }
    }
    u8(x) {
      this.need(1);
      this.v.setUint8(this.p++, x);
    }
    u32(x) {
      this.need(4);
      this.v.setUint32(this.p, x, true);
      this.p += 4;
    }
    f32(x) {
      this.need(4);
      this.v.setFloat32(this.p, x, true);
      this.p += 4;
    }
    i32(x) {
      this.need(4);
      this.v.setInt32(this.p, x, true);
      this.p += 4;
    }
    bytes(a) {
      this.need(a.byteLength);
      this.u.set(a, this.p);
      this.p += a.byteLength;
    }
    get out() {
      return this.u.subarray(0, this.p);
    }
  }
  let F = new W(1 << 22);
  const te = new TextEncoder();
  function json(op, o) {
    const t = te.encode(JSON.stringify(o));
    F.u8(op);
    F.u32(t.length);
    F.bytes(t);
  }
  const u8of = (src, off = 0, size) => {
    const isV = ArrayBuffer.isView(src),
      bpe = isV ? (src.BYTES_PER_ELEMENT ?? 1) : 1;
    const buf = isV ? src.buffer : src,
      base = isV ? src.byteOffset : 0,
      len = isV ? src.byteLength : src.byteLength;
    const o = off * bpe,
      n = size === undefined ? len - o : size * bpe;
    return new Uint8Array(buf, base + o, n);
  };
  const wrap = (P, n, f) => {
    const orig = P[n];
    P[n] = function (...a) {
      return f.call(this, orig, a);
    };
  };
  const D = GPUDevice.prototype;
  const o_ = {
    cb: D.createBuffer,
    ce: D.createCommandEncoder,
    fin: GPUCommandEncoder.prototype.finish,
    sub: GPUQueue.prototype.submit,
    gmr: GPUBuffer.prototype.getMappedRange,
    des: GPUBuffer.prototype.destroy,
  };
  const enc0 = {
    copyBufferToBuffer: GPUCommandEncoder.prototype.copyBufferToBuffer,
    copyTextureToBuffer: GPUCommandEncoder.prototype.copyTextureToBuffer,
  };
  const RB = (d, x) => {
      const b = o_.cb.call(d, x);
      b.destroy_ = () => o_.des.call(b);
      return b;
    },
    CE = (d) => o_.ce.call(d),
    FIN = (e) => o_.fin.call(e),
    SUB = (q, l) => o_.sub.call(q, l),
    GMR = (b) => o_.gmr.call(b);
  const mk = (n, kind, fix) =>
    wrap(D, n, function (o, a) {
      const d0 = a[0] ?? {};
      const d = fix ? fix(d0) : d0;
      return reg(kind, o.call(this, d), kind === "sm" ? { code: d.code } : ser(d0));
    });
  mk("createBuffer", "buf", (d) => ({
    ...d,
    usage: d.usage & GPUBufferUsage.MAP_READ || d.usage & GPUBufferUsage.MAP_WRITE ? d.usage : d.usage | GPUBufferUsage.COPY_SRC,
  }));
  mk("createTexture", "tex", (d) => ({ ...d, usage: d.usage & 0x20 ? d.usage : d.usage | GPUTextureUsage.COPY_SRC }));
  mk("createSampler", "smp");
  mk("createShaderModule", "sm");
  mk("createBindGroupLayout", "bgl");
  mk("createBindGroup", "bg");
  mk("createPipelineLayout", "pl");
  mk("createRenderPipeline", "rp");
  mk("createComputePipeline", "cp");
  mk("createQuerySet", "qs");
  mk("createRenderBundleEncoder", "rbe");
  for (const [n, k] of [
    ["createRenderPipelineAsync", "rp"],
    ["createComputePipelineAsync", "cp"],
  ])
    wrap(D, n, async function (o, a) {
      const r = await o.apply(this, a);
      return reg(k, r, ser(a[0]));
    });
  for (const P of [GPURenderPipeline.prototype, GPUComputePipeline.prototype])
    wrap(P, "getBindGroupLayout", function (o, a) {
      return reg("abgl", o.apply(this, a), { pipeline: idOf(this), index: a[0] });
    });
  wrap(GPUTexture.prototype, "createView", function (o, a) {
    return reg("view", o.apply(this, a), { t: idOf(this), v: ser(a[0] ?? {}) });
  });
  for (const P of [GPUBuffer.prototype, GPUTexture.prototype])
    wrap(P, "destroy", function (o, a) {
      const id = idOf(this);
      if (S.recording) {
        F.u8(2);
        F.u32(id);
      }
      const e = objs.get(id);
      if (e) {
        e.dead = true;
        e.o = null;
      }
      return o.apply(this, a);
    });
  S.textureOf = (v) => {
    const e = objs.get(idOf(v));
    return objs.get(e?.d?.t)?.o;
  };
  // mapped writes
  wrap(GPUBuffer.prototype, "getMappedRange", function (o, a) {
    const r = o.apply(this, a);
    (this.__m ??= []).push([a[0] ?? 0, r]);
    return r;
  });
  wrap(GPUBuffer.prototype, "unmap", function (o, a) {
    if (this.__m) {
      if (S.recording && !(this.usage & GPUBufferUsage.MAP_READ))
        for (const [off, r] of this.__m) {
          const c = new Uint8Array(r).slice();
          objs.get(idOf(this)).pend = [off, c];
        }
      this.__m = null;
    }
    return o.apply(this, a);
  });
  // encoder
  const EP = GPUCommandEncoder.prototype;
  wrap(D, "createCommandEncoder", function (o, a) {
    const e = o.apply(this, a);
    e.__w = S.recording ? new W() : null;
    return e;
  });
  wrap(EP, "finish", function (o, a) {
    const c = o.apply(this, a);
    c.__w = this.__w;
    return c;
  });
  const jw = (w, op, o) => {
    const t = te.encode(JSON.stringify(o));
    w.u8(op);
    w.u32(t.length);
    w.bytes(t);
  };
  wrap(EP, "beginRenderPass", function (o, a) {
    const p = o.apply(this, a);
    p.__w = this.__w;
    if (p.__w) jw(p.__w, 20, ser(a[0]));
    p.__skip = S.skip && S.skip(a[0]);
    return p;
  });
  wrap(EP, "beginComputePass", function (o, a) {
    const p = o.apply(this, a);
    p.__w = this.__w;
    p.__w?.u8(40);
    return p;
  });
  wrap(EP, "copyBufferToBuffer", function (o, a) {
    let [s, so, d, dof, n] = a;
    if (so instanceof GPUBuffer) {
      n = d;
      d = so;
      so = 0;
      dof = 0;
    }
    n ??= s.size - so;
    const w = this.__w;
    if (w) {
      const e = objs.get(idOf(s)); // staging: fold the write into the destination
      if (e.pend) {
        const [off, c] = e.pend;
        w.u8(50);
        w.u32(idOf(d));
        w.u32(dof);
        w.u32(n);
        w.bytes(c.subarray(so - off, so - off + n));
      } else {
        w.u8(51);
        w.u32(idOf(s));
        w.u32(so);
        w.u32(idOf(d));
        w.u32(dof);
        w.u32(n);
      }
    }
    return o.apply(this, a);
  });
  for (const [n, op] of [
    ["copyTextureToTexture", 52],
    ["copyBufferToTexture", 53],
    ["copyTextureToBuffer", 54],
    ["clearBuffer", 55],
    ["resolveQuerySet", 56],
  ])
    wrap(EP, n, function (o, a) {
      if (this.__w && n !== "resolveQuerySet") jw(this.__w, op, ser(a));
      return o.apply(this, a);
    });
  const RP = GPURenderPassEncoder.prototype;
  wrap(RP, "setPipeline", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(21);
      w.u32(idOf(a[0]));
    }
    return o.apply(this, a);
  });
  const sbg = (P, op) =>
    wrap(P, "setBindGroup", function (o, a) {
      const w = this.__w;
      if (w) {
        let off = a[2] ?? [];
        if (a.length > 3) off = off.subarray(a[3], a[3] + a[4]);
        off = [...off];
        w.u8(op);
        w.u8(a[0]);
        w.u32(idOf(a[1]) ?? 0);
        w.u8(off.length);
        for (const x of off) w.u32(x);
      }
      return o.apply(this, a);
    });
  sbg(RP, 22);
  sbg(GPUComputePassEncoder.prototype, 42);
  wrap(RP, "setVertexBuffer", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(23);
      w.u8(a[0]);
      w.u32(idOf(a[1]) ?? 0);
      w.u32(a[2] ?? 0);
      w.u32(a[3] ?? 0xffffffff);
    }
    return o.apply(this, a);
  });
  wrap(RP, "setIndexBuffer", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(24);
      w.u32(idOf(a[0]));
      w.u8(a[1] === "uint16" ? 0 : 1);
      w.u32(a[2] ?? 0);
      w.u32(a[3] ?? 0xffffffff);
    }
    return o.apply(this, a);
  });
  wrap(RP, "draw", function (o, a) {
    S.draws++;
    const w = this.__w;
    if (w) {
      w.u8(25);
      w.u32(a[0]);
      w.u32(a[1] ?? 1);
      w.u32(a[2] ?? 0);
      w.u32(a[3] ?? 0);
    }
    if (!this.__skip) return o.apply(this, a);
  });
  wrap(RP, "drawIndexed", function (o, a) {
    S.draws++;
    const w = this.__w;
    if (w) {
      w.u8(26);
      w.u32(a[0]);
      w.u32(a[1] ?? 1);
      w.u32(a[2] ?? 0);
      w.i32(a[3] ?? 0);
      w.u32(a[4] ?? 0);
    }
    if (!this.__skip) return o.apply(this, a);
  });
  for (const [n, op] of [
    ["drawIndirect", 33],
    ["drawIndexedIndirect", 34],
  ])
    wrap(RP, n, function (o, a) {
      const w = this.__w;
      if (w) {
        w.u8(op);
        w.u32(idOf(a[0]));
        w.u32(a[1]);
      }
      return o.apply(this, a);
    });
  wrap(RP, "setViewport", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(27);
      a.forEach((x) => w.f32(x));
    }
    return o.apply(this, a);
  });
  wrap(RP, "setScissorRect", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(28);
      a.forEach((x) => w.u32(x));
    }
    return o.apply(this, a);
  });
  wrap(RP, "setStencilReference", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(29);
      w.u32(a[0]);
    }
    return o.apply(this, a);
  });
  wrap(RP, "setBlendConstant", function (o, a) {
    const w = this.__w,
      c = a[0];
    if (w) {
      w.u8(30);
      for (const x of c[Symbol.iterator] ? c : [c.r, c.g, c.b, c.a]) w.f32(x);
    }
    return o.apply(this, a);
  });
  wrap(RP, "executeBundles", function (o, a) {
    S.errors.push("bundles");
    return o.apply(this, a);
  });
  wrap(RP, "end", function (o, a) {
    this.__w?.u8(31);
    return o.apply(this, a);
  });
  const CP = GPUComputePassEncoder.prototype;
  wrap(CP, "setPipeline", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(41);
      w.u32(idOf(a[0]));
    }
    return o.apply(this, a);
  });
  wrap(CP, "dispatchWorkgroups", function (o, a) {
    const w = this.__w;
    if (w) {
      w.u8(43);
      w.u32(a[0]);
      w.u32(a[1] ?? 1);
      w.u32(a[2] ?? 1);
    }
    return o.apply(this, a);
  });
  wrap(CP, "end", function (o, a) {
    this.__w?.u8(44);
    return o.apply(this, a);
  });
  const Q = GPUQueue.prototype;
  wrap(Q, "writeBuffer", function (o, a) {
    if (S.recording) {
      const d = u8of(a[2], a[3] ?? 0, a[4]);
      F.u8(3);
      F.u32(idOf(a[0]));
      F.u32(a[1]);
      F.u32(d.length);
      F.bytes(d);
    }
    return o.apply(this, a);
  });
  wrap(Q, "writeTexture", function (o, a) {
    if (S.recording) {
      const d = u8of(a[1]);
      json(4, { dst: ser(a[0]), layout: ser(a[2]), size: ser(a[3]), n: d.length });
      F.bytes(d);
    }
    return o.apply(this, a);
  });
  wrap(Q, "copyExternalImageToTexture", function (o, a) {
    if (S.recording) {
      const src = a[0].source,
        sz = a[2],
        w = sz.width ?? sz[0],
        h = sz.height ?? sz[1] ?? 1;
      const c = new OffscreenCanvas(w, h),
        x = c.getContext("2d");
      if (a[0].flipY) {
        x.translate(0, h);
        x.scale(1, -1);
      }
      x.drawImage(src, 0, 0);
      const d = x.getImageData(0, 0, w, h).data;
      json(4, { dst: ser(a[1]), layout: { bytesPerRow: w * 4, rowsPerImage: h }, size: [w, h], n: d.length });
      F.bytes(new Uint8Array(d.buffer));
    }
    return o.apply(this, a);
  });
  wrap(Q, "submit", function (o, a) {
    S.queue = this;
    if (S.recording) {
      const l = [...a[0]];
      F.u8(10);
      F.u32(l.length);
      for (const c of l) {
        const w = c.__w;
        if (!w) S.errors.push("cb without record");
        F.u32(w ? w.p : 0);
        if (w) F.bytes(w.out);
      }
    }
    return o.apply(this, a);
  });
  if (navigator.gpu) GPU.prototype.getPreferredCanvasFormat = () => "bgra8unorm"; // what a Mac prefers
  wrap(GPUAdapter.prototype, "requestDevice", async function (o, a) {
    S.adapterFeatures = [...this.features];
    S.limits = {};
    for (const k in this.limits) S.limits[k] = this.limits[k];
    const d = await o.apply(this, a);
    S.device = d;
    S.features = [...d.features];
    d.addEventListener("uncapturederror", (e) => {
      if (S.errors.length < 50) S.errors.push(String(e.error.message).slice(0, 600));
    });
    return d;
  });
  // The canvas: a plain texture, since the software card has no way to show one.
  wrap(HTMLCanvasElement.prototype, "getContext", function (o, a) {
    if (a[0] !== "webgpu") return o.apply(this, a);
    const cv = this;
    let cfg, t;
    return (this.__ctx ??= {
      canvas: cv,
      configure(c) {
        cfg = c;
        t = null;
      },
      unconfigure() {},
      getConfiguration: () => cfg,
      getCurrentTexture() {
        if (!t || t.width !== cv.width || t.height !== cv.height) {
          t = cfg.device.createTexture({
            label: "CANVAS",
            size: [cv.width, cv.height],
            format: cfg.format,
            usage: cfg.usage | 4 | 1,
            viewFormats: cfg.viewFormats ?? [],
          });
          S.canvasTex = t;
          S.canvas = { w: cv.width, h: cv.height, format: cfg.format };
        }
        return t;
      },
    });
  });
  // The clock.
  const rnow = performance.now.bind(performance),
    rraf = window.requestAnimationFrame.bind(window);
  let vbase = null,
    rbase = 0;
  const vnow = () => (vbase === null ? rnow() : vbase + Math.min((rnow() - rbase) * S.cpuScale, S.dt * 0.9));
  S.cpuScale = 0.35;
  performance.now = vnow;
  let cbs = [],
    cbId = 1,
    pumping = false;
  S.virtual = () => {
    vbase = rnow();
    rbase = rnow();
  };
  S.budget = 0;
  let wake;
  window.requestAnimationFrame = (f) => {
    cbs.push([cbId, f]);
    if (!pumping) pump();
    return cbId++;
  };
  window.cancelAnimationFrame = (i) => {
    cbs = cbs.filter((c) => c[0] !== i);
  };
  async function pump() {
    pumping = true;
    while (cbs.length) {
      if (vbase === null) await new Promise((r) => rraf(r));
      else {
        while (S.budget <= 0) await new Promise((r) => (wake = r));
        S.budget--;
        if (S.queue) await S.queue.onSubmittedWorkDone();
        await new Promise((r) => {
          const c = new MessageChannel();
          c.port1.onmessage = r;
          c.port2.postMessage(0);
        });
        vbase += S.dt;
        rbase = rnow();
      }
      const list = cbs;
      cbs = [];
      S.draws = 0;
      const t = vbase ?? rnow();
      for (const [, f] of list)
        try {
          f(t);
        } catch (e) {
          S.errors.push("raf " + e.stack);
        }
      if (vbase !== null && S.budget <= 0) S.idle?.();
    }
    pumping = false;
  }
  S.run = (n) =>
    new Promise((r) => {
      S.idle = r;
      S.budget = n;
      wake?.();
    });
  const post = async (name, body) => {
    const r = await fetch("/__rec/" + name, { method: "POST", body });
    if (!r.ok) throw Error("post " + name);
  };
  S.post = post;
  // Everything there is as the recording begins: descriptors, and the contents
  // of buffers and textures read back from the graphics card.
  S.snapshot = async () => {
    const dev = S.device,
      q = dev.queue;
    await q.onSubmittedWorkDone();
    const meta = [],
      blobs = [];
    let bytes = 0;
    const skipped = [];
    const fm = {
      r8unorm: 1,
      rg8unorm: 2,
      rgba8unorm: 4,
      "rgba8unorm-srgb": 4,
      bgra8unorm: 4,
      "bgra8unorm-srgb": 4,
      r16float: 2,
      rg16float: 4,
      rgba16float: 8,
      r32float: 4,
      rgba32float: 16,
      rg32float: 8,
      depth32float: 4,
      rg11b10ufloat: 4,
      r8uint: 1,
      r16uint: 2,
      r32uint: 4,
      rgb10a2unorm: 4,
      rgba8uint: 4,
      rgba16uint: 8,
      depth16unorm: 2,
      rgba32uint: 16,
      rg32uint: 8,
      rg16uint: 4,
    };
    let parts = [],
      size = 0,
      at = 0,
      n = 0;
    const flush = async () => {
      if (!size) return;
      await post(`snap-${n++}`, new Blob(parts));
      parts = [];
      size = 0;
    };
    const add = async (u) => {
      parts.push(u);
      size += u.byteLength;
      const p = at;
      at += u.byteLength;
      if (size > 64e6) await flush();
      return p;
    };
    for (const [id, e] of objs) {
      if (e.dead) continue;
      const m = { id, k: e.k, d: e.d };
      meta.push(m);
      if (e.o === S.canvasTex) {
        m.canvas = true;
        continue;
      }
      if (e.k === "buf") {
        const b = e.o;
        if (b.usage & (GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE)) {
          m.staging = true;
          continue;
        }
        const sz = Math.ceil(b.size / 4) * 4,
          r = RB(dev, { size: sz, usage: 9 }),
          enc = CE(dev);
        enc0.copyBufferToBuffer.call(enc, b, 0, r, 0, sz & ~3);
        SUB(q, [FIN(enc)]);
        await r.mapAsync(1);
        m.at = await add(new Uint8Array(GMR(r)).slice());
        m.n = sz;
        r.destroy_();
      }
      if (e.k === "tex") {
        const t = e.o,
          bpp = fm[t.format];
        if (t.sampleCount > 1 || !bpp || t.usage & 0x20) {
          skipped.push([id, t.format, t.sampleCount, t.label]);
          continue;
        }
        m.sub = [];
        for (let mip = 0; mip < t.mipLevelCount; mip++) {
          const w = Math.max(1, t.width >> mip),
            h = Math.max(1, t.height >> mip),
            layers = t.dimension === "3d" ? Math.max(1, t.depthOrArrayLayers >> mip) : t.depthOrArrayLayers,
            bpr = Math.ceil((w * bpp) / 256) * 256;
          const sz = bpr * h * layers,
            r = RB(dev, { size: sz, usage: 9 }),
            enc = CE(dev);
          enc0.copyTextureToBuffer.call(enc, { texture: t, mipLevel: mip }, { buffer: r, bytesPerRow: bpr, rowsPerImage: h }, [
            w,
            h,
            layers,
          ]);
          SUB(q, [FIN(enc)]);
          await r.mapAsync(1);
          m.sub.push({ mip, w, h, layers, bpr, at: await add(new Uint8Array(GMR(r)).slice()), n: sz });
          r.destroy_();
        }
      }
    }
    await flush();
    await post("meta.json", JSON.stringify({ meta, skipped, features: S.features, limits: S.limits, canvas: S.canvas, bytes: at }));
    return { objects: meta.length, bytes: at, skipped };
  };
  // The canvas as last drawn, sent on its own, with its size and format.
  S.picture = async () => {
    const t = S.canvasTex,
      bpr = Math.ceil((t.width * 4) / 256) * 256,
      buffer = RB(S.device, { size: bpr * t.height, usage: 9 }),
      encoder = CE(S.device);
    enc0.copyTextureToBuffer.call(encoder, { texture: t }, { buffer, bytesPerRow: bpr }, [t.width, t.height]);
    SUB(S.device.queue, [FIN(encoder)]);
    await buffer.mapAsync(1);
    await post("picture", new Uint8Array(GMR(buffer)).slice());
    buffer.destroy_();
    return { width: t.width, height: t.height, bytesPerRow: bpr, format: t.format };
  };
  S.flushFrame = async (i) => {
    const b = F.out.slice();
    F.p = 0;
    await post(`frame-${String(i).padStart(5, "0")}`, b);
    return b.length;
  };
})();
