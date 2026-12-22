// The browser's half of the comparison: plays the same recording as the native
// program, through WebGPU, command for command. `src/player.rs` is its twin.
const query = new URLSearchParams(location.search),
  seconds = Number(query.get("seconds") ?? 20),
  paceMs = Number(query.get("pace") ?? 0),
  // Share of the game's own script time (work.json) to spend before each frame.
  scriptShare = Number(query.get("script") ?? 0),
  shots = query.has("shots") ? query.get("shots").split(",").map(Number) : null,
  label = query.get("label") ?? "browser";
const say = (text) => {
  document.querySelector("p").textContent = text;
};

function reader(buffer) {
  const v = new DataView(buffer),
    text = new TextDecoder();
  let p = 0;
  const r = {
    get done() {
      return p >= buffer.byteLength;
    },
    get at() {
      return p;
    },
    u8: () => v.getUint8(p++),
    u32: () => ((p += 4), v.getUint32(p - 4, true)),
    i32: () => ((p += 4), v.getInt32(p - 4, true)),
    f32: () => ((p += 4), v.getFloat32(p - 4, true)),
    json: () => {
      const n = r.u32();
      p += n;
      return JSON.parse(text.decode(new Uint8Array(buffer, p - n, n)));
    },
    bytes: (n) => ((p += n), new Uint8Array(buffer, p - n, n)),
    // A size, or the rest of the buffer.
    size: () => {
      const n = r.u32();
      return n === 0xffffffff ? undefined : n;
    },
    list: (n, f) => Array.from({ length: n }, f),
  };
  return r;
}

// A frame as a flat list: each command's number, then what it needs.
function decode(buffer) {
  const r = reader(buffer),
    out = [];
  const command = () => {
    const op = r.u8();
    out.push(op);
    if (op === 20 || (op >= 52 && op <= 55)) out.push(r.json());
    else if (op === 21 || op === 41 || op === 29) out.push(r.u32());
    else if (op === 22 || op === 42) {
      out.push(r.u8(), r.u32());
      out.push(r.list(r.u8(), r.u32));
    } else if (op === 23) out.push(r.u8(), r.u32(), r.u32(), r.size());
    else if (op === 24)
      out.push(r.u32(), r.u8() ? "uint32" : "uint16", r.u32(), r.size());
    else if (op === 25 || op === 28)
      out.push(r.u32(), r.u32(), r.u32(), r.u32());
    else if (op === 26) out.push(r.u32(), r.u32(), r.u32(), r.i32(), r.u32());
    else if (op === 27) out.push(...r.list(6, r.f32));
    else if (op === 30) out.push(r.list(4, r.f32));
    else if (op === 33 || op === 34) out.push(r.u32(), r.u32());
    else if (op === 43) out.push(r.u32(), r.u32(), r.u32());
    else if (op === 50) out.push(r.u32(), r.u32(), r.bytes(r.u32()));
    else if (op === 51) out.push(r.u32(), r.u32(), r.u32(), r.u32(), r.u32());
    else if (![31, 40, 44].includes(op)) throw Error("Unknown command " + op);
  };
  while (!r.done) {
    const op = r.u8();
    if (op === 1) out.push(1, r.json());
    else if (op === 2) out.push(2, r.u32());
    else if (op === 3) out.push(3, r.u32(), r.u32(), r.bytes(r.u32()));
    else if (op === 4) {
      const to = r.json();
      out.push(4, to, r.bytes(to.n));
    } else if (op === 10)
      for (let n = r.u32(); n > 0; n--) {
        const end = r.u32() + r.at;
        while (r.at < end) command();
      }
    else throw Error("Unknown record " + op);
  }
  return out;
}

async function main() {
  const adapter = await navigator.gpu.requestAdapter({
    powerPreference: "high-performance",
  });
  const wanted = [
    "float32-filterable",
    "rg11b10ufloat-renderable",
    "shader-f16",
    "depth-clip-control",
    "indirect-first-instance",
    "subgroups",
  ];
  const device = await adapter.requestDevice({
    requiredFeatures: wanted.filter((f) => adapter.features.has(f)),
    requiredLimits: { maxBufferSize: adapter.limits.maxBufferSize },
  });
  const errors = [];
  device.addEventListener(
    "uncapturederror",
    (e) => errors.length < 20 && errors.push(e.error.message),
  );
  // A lost card draws nothing and looks fast.
  device.lost.then((l) =>
    errors.unshift(`The graphics card was lost: ${l.message}`),
  );
  const half = device.features.has("shader-f16");
  const head = await (await fetch("recording/head")).json();
  const canvas = document.querySelector("canvas");
  canvas.width = head.canvas.w;
  canvas.height = head.canvas.h;
  // A stand-in for the canvas where there is no screen to draw to (stills on a software card).
  const usage =
    GPUTextureUsage.RENDER_ATTACHMENT |
    GPUTextureUsage.COPY_SRC |
    GPUTextureUsage.COPY_DST;
  const context = shots ? null : canvas.getContext("webgpu");
  context?.configure({
    device,
    format: head.canvas.format,
    usage,
    alphaMode: "opaque",
  });
  const still =
    shots &&
    device.createTexture({
      size: [canvas.width, canvas.height],
      format: head.canvas.format,
      usage,
    });

  const things = new Array(head.maxId),
    kinds = new Array(head.maxId),
    keep = new Set(head.setup.map((e) => e.id));
  let screen, canvasId;
  // References ({$: id}) become the things themselves.
  const real = (v) => {
    if (v === null || typeof v !== "object" || v instanceof Uint8Array)
      return v ?? undefined;
    if (v.$ !== undefined) return v.$ === canvasId ? screen : things[v.$];
    if (Array.isArray(v)) return v.map(real);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, real(x)]));
  };
  // The machine that recorded had no 16-bit floats; the game uses them on a Mac.
  const source = (code) =>
    half && code.includes("alias half = f32;")
      ? "enable f16;\n" +
        code.replace(
          /alias (half\w*) = (\w+);/g,
          (_, name, type) =>
            `alias ${name} = ${type === "f32" ? "f16" : `${type.slice(0, -1)}<f16>`};`,
        )
      : code;
  const modules = new Map();
  const create = (e) => {
    const d = e.d;
    kinds[e.id] = e.k;
    if (e.k === "buf")
      things[e.id] = device.createBuffer({
        ...d,
        usage: d.usage | GPUBufferUsage.COPY_DST,
      });
    else if (e.k === "tex")
      things[e.id] = device.createTexture({
        ...d,
        usage: d.usage | GPUTextureUsage.COPY_DST,
      });
    else if (e.k === "view")
      things[e.id] = (d.t === canvasId ? screen : things[d.t]).createView(
        real(d.v),
      );
    else if (e.k === "smp") things[e.id] = device.createSampler(d);
    else if (e.k === "sm") {
      if (!modules.has(d.code))
        modules.set(
          d.code,
          device.createShaderModule({ code: source(d.code) }),
        );
      things[e.id] = modules.get(d.code);
    } else if (e.k === "bgl") things[e.id] = device.createBindGroupLayout(d);
    else if (e.k === "abgl")
      things[e.id] = things[d.pipeline].getBindGroupLayout(d.index);
    else if (e.k === "pl") things[e.id] = device.createPipelineLayout(real(d));
    else if (e.k === "bg") things[e.id] = device.createBindGroup(real(d));
    else if (e.k === "rp") things[e.id] = device.createRenderPipeline(real(d));
    else if (e.k === "cp") things[e.id] = device.createComputePipeline(real(d));
  };
  const blob = await (await fetch("recording/blob")).arrayBuffer();
  // Depth cannot be written into a texture, so it is drawn there.
  const depthShader = device.createShaderModule({
    code: `@group(0) @binding(0) var values: texture_2d<f32>;
      @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
        return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
      @fragment fn fs(@builtin(position) at: vec4f) -> @builtin(frag_depth) f32 { return textureLoad(values, vec2i(at.xy), 0).r; }`,
  });
  const drawDepth = (texture, s, data) => {
    const size = [s.w, s.h, s.layers],
      values = device.createTexture({
        size,
        format: "r32float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
    device.queue.writeTexture(
      { texture: values },
      data,
      { bytesPerRow: s.bpr, rowsPerImage: s.h },
      size,
    );
    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: depthShader },
      fragment: { module: depthShader, targets: [] },
      depthStencil: {
        format: texture.format,
        depthWriteEnabled: true,
        depthCompare: "always",
      },
    });
    const encoder = device.createCommandEncoder();
    for (let layer = 0; layer < s.layers; layer++) {
      const one = (t, mip) =>
        t.createView({
          dimension: "2d",
          baseMipLevel: mip,
          mipLevelCount: 1,
          baseArrayLayer: layer,
          arrayLayerCount: 1,
        });
      const pass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: one(texture, s.mip),
          depthLoadOp: "clear",
          depthClearValue: 1,
          depthStoreOp: "store",
        },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 0, resource: one(values, 0) }],
        }),
      );
      pass.draw(3);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  };
  const fill = async (again) => {
    for (const e of head.setup) {
      if (again && !e.dirty) continue;
      if (e.k === "buf")
        device.queue.writeBuffer(things[e.id], 0, blob, e.at, e.n);
      for (const s of e.sub ?? []) {
        const data = new Uint8Array(blob, s.at, s.n);
        if (e.d.format.startsWith("depth")) drawDepth(things[e.id], s, data);
        else
          device.queue.writeTexture(
            { texture: things[e.id], mipLevel: s.mip },
            data,
            { bytesPerRow: s.bpr, rowsPerImage: s.h },
            [s.w, s.h, s.layers],
          );
      }
    }
    await device.queue.onSubmittedWorkDone();
  };
  const canvasViews = [];
  for (const e of head.setup) {
    if (e.canvas) canvasId = e.id;
    else if (e.k === "view" && e.d.t === canvasId) canvasViews.push(e);
    else create(e);
  }
  await fill(false);
  const frames = [];
  const wantedFrames = shots ? Math.max(...shots) + 1 : head.frames.length;
  for (let i = 0; i < wantedFrames; i += 40) {
    say(`Loading the recorded battle: ${i} of ${wantedFrames} frames`);
    const batch = Array.from(
      { length: Math.min(40, wantedFrames - i) },
      async (_, j) =>
        decode(await (await fetch(`recording/frame/${i + j}`)).arrayBuffer()),
    );
    frames.push(...(await Promise.all(batch)));
  }

  const script = (await (await fetch("work.json")).json()).ms;
  const queue = device.queue;
  function draw(c) {
    screen = still || context.getCurrentTexture();
    for (const e of canvasViews) create(e);
    let encoder = device.createCommandEncoder(),
      pass;
    const flush = () => {
      if (!encoder) return;
      queue.submit([encoder.finish()]);
      encoder = undefined;
    };
    for (let i = 0; i < c.length; ) {
      switch (c[i++]) {
        case 23: {
          const slot = c[i++];
          pass.setVertexBuffer(slot, things[c[i++]] ?? null, c[i++], c[i++]);
          break;
        }
        case 22: {
          const slot = c[i++];
          pass.setBindGroup(slot, things[c[i++]] ?? null, c[i++]);
          break;
        }
        case 26:
          pass.drawIndexed(c[i++], c[i++], c[i++], c[i++], c[i++]);
          break;
        case 24:
          pass.setIndexBuffer(things[c[i++]], c[i++], c[i++], c[i++]);
          break;
        case 21:
          pass.setPipeline(things[c[i++]]);
          break;
        case 25:
          pass.draw(c[i++], c[i++], c[i++], c[i++]);
          break;
        case 20:
          encoder ??= device.createCommandEncoder();
          pass = encoder.beginRenderPass(real(c[i++]));
          break;
        case 31:
        case 44:
          pass.end();
          break;
        case 1:
          create(c[i++]);
          break;
        case 2: {
          const id = c[i++];
          if (!keep.has(id)) things[id]?.destroy();
          break;
        }
        // Writes go ahead of the commands not yet submitted, so hand those over first.
        case 3:
          flush();
          queue.writeBuffer(things[c[i++]], c[i++], c[i++]);
          break;
        case 4: {
          flush();
          const to = c[i++];
          queue.writeTexture(real(to.dst), c[i++], to.layout, to.size);
          break;
        }
        case 50:
          flush();
          queue.writeBuffer(things[c[i++]], c[i++], c[i++]);
          break;
        case 51: {
          const from = things[c[i++]],
            fromOffset = c[i++],
            to = things[c[i++]],
            toOffset = c[i++],
            size = c[i++];
          // The game's own GPU timer reads back to a buffer the recording leaves out.
          if (!from || !to) break;
          encoder ??= device.createCommandEncoder();
          encoder.copyBufferToBuffer(from, fromOffset, to, toOffset, size);
          break;
        }
        case 52:
          encoder ??= device.createCommandEncoder();
          encoder.copyTextureToTexture(...real(c[i++]));
          break;
        case 27:
          pass.setViewport(c[i++], c[i++], c[i++], c[i++], c[i++], c[i++]);
          break;
        case 28:
          pass.setScissorRect(c[i++], c[i++], c[i++], c[i++]);
          break;
        case 29:
          pass.setStencilReference(c[i++]);
          break;
        case 30:
          pass.setBlendConstant(c[i++]);
          break;
        case 33:
          pass.drawIndirect(things[c[i++]], c[i++]);
          break;
        case 34:
          pass.drawIndexedIndirect(things[c[i++]], c[i++]);
          break;
        case 40:
          encoder ??= device.createCommandEncoder();
          pass = encoder.beginComputePass();
          break;
        case 41:
          pass.setPipeline(things[c[i++]]);
          break;
        case 42: {
          const slot = c[i++];
          pass.setBindGroup(slot, things[c[i++]] ?? null, c[i++]);
          break;
        }
        case 43:
          pass.dispatchWorkgroups(c[i++], c[i++], c[i++]);
          break;
        default:
          throw Error("Command " + c[i - 1]);
      }
    }
    flush();
  }

  if (shots) {
    for (let i = 0; i < frames.length; i++) {
      draw(frames[i]);
      await queue.onSubmittedWorkDone();
      if (!shots.includes(i)) continue;
      const row = Math.ceil((canvas.width * 4) / 256) * 256,
        buffer = device.createBuffer({
          size: row * canvas.height,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        }),
        encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer(
        { texture: still },
        { buffer, bytesPerRow: row },
        [canvas.width, canvas.height],
      );
      queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      await fetch(`shot/${i}`, {
        method: "POST",
        body: buffer.getMappedRange().slice(0),
      });
    }
    await fetch("result", {
      method: "POST",
      body: JSON.stringify({ label, errors, half }),
    });
    return;
  }

  // Every frame's start, and how long handing it over took.
  const starts = [],
    work = [],
    skip = [];
  let index = 0,
    last = -Infinity,
    begun;
  document.querySelector("p").remove();
  await new Promise((done) => {
    const step = async (now) => {
      begun ??= now;
      if (now - begun > seconds * 1000) return done();
      if (paceMs && now - last < paceMs - 2) return requestAnimationFrame(step);
      last = now;
      if (index === frames.length) {
        index = 0;
        skip.push(starts.length);
        await fill(true);
        return requestAnimationFrame(step);
      }
      const t = performance.now(),
        until = t + script[starts.length % script.length] * scriptShare;
      while (performance.now() < until);
      draw(frames[index++]);
      starts.push(now);
      work.push(performance.now() - t);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await fetch("result", {
    method: "POST",
    body: JSON.stringify({
      label,
      errors,
      half,
      restarts: skip,
      starts: starts.map((t) => t - starts[0]),
      work,
      canvas: [canvas.width, canvas.height],
      window: [innerWidth, innerHeight, devicePixelRatio],
    }),
  });
}
main().catch((e) =>
  fetch("result", {
    method: "POST",
    body: JSON.stringify({ label, errors: [String(e.stack ?? e)] }),
  }),
);
