//! Reads the recorded battle: what existed when the recording began (`setup`),
//! then every frame's commands, decoded ahead of time so that playing them
//! costs what drawing costs and nothing else. The recorder is tools/record.js.

use serde_json::Value;
use std::rc::Rc;
use std::sync::Arc;

pub enum Op {
    Create(Rc<Value>),
    Destroy(usize),
    /// Bytes for a buffer, at `data` in the recording.
    Upload {
        buffer: usize,
        offset: u64,
        data: usize,
        size: usize,
    },
    WriteTexture(TextureWrite),
    BeginPass(usize),
    EndPass,
    Pipeline(usize),
    BindGroup {
        index: u32,
        group: usize,
        offsets: Vec<u32>,
    },
    VertexBuffer {
        slot: u32,
        buffer: usize,
        offset: u64,
        size: Option<u64>,
    },
    IndexBuffer {
        buffer: usize,
        wide: bool,
        offset: u64,
        size: Option<u64>,
    },
    Draw([u32; 4]),
    DrawIndexed {
        count: u32,
        instances: u32,
        first: u32,
        base: i32,
        first_instance: u32,
    },
    DrawIndirect {
        buffer: usize,
        offset: u64,
        indexed: bool,
    },
    Viewport([f32; 6]),
    Scissor([u32; 4]),
    Stencil(u32),
    Blend([f32; 4]),
    BeginCompute,
    ComputePipeline(usize),
    ComputeBindGroup {
        index: u32,
        group: usize,
        offsets: Vec<u32>,
    },
    Dispatch([u32; 3]),
    EndCompute,
    CopyBuffer {
        from: usize,
        from_offset: u64,
        to: usize,
        to_offset: u64,
        size: u64,
    },
    CopyTexture(Rc<Value>),
}

pub struct TextureWrite {
    pub texture: usize,
    pub mip: u32,
    pub origin: wgpu::Origin3d,
    pub size: wgpu::Extent3d,
    pub aspect: wgpu::TextureAspect,
    /// Where the pixels are in the recording, and how its rows lie.
    pub data: usize,
    pub row: usize,
    pub stride: usize,
    pub rows: usize,
}
impl TextureWrite {
    /// Rows in a copy start at multiples of 256 bytes.
    pub fn padded(&self) -> usize {
        self.row.next_multiple_of(256)
    }
}

pub struct Pass {
    pub colors: Vec<Option<ColorAttachment>>,
    pub depth: Option<DepthAttachment>,
    pub draws: u32,
}
pub struct ColorAttachment {
    pub view: usize,
    pub resolve: Option<usize>,
    pub clear: Option<wgpu::Color>,
    pub store: bool,
}

pub struct DepthAttachment {
    pub view: usize,
    /// None where the pass leaves that part alone (read only, or not there).
    pub depth: Option<wgpu::Operations<f32>>,
    pub stencil: Option<wgpu::Operations<u32>>,
}

pub struct Frame {
    pub ops: Vec<Op>,
    pub upload: usize,
}

pub struct Recording {
    pub bytes: Arc<Vec<u8>>,
    pub blob: usize,
    /// Where each frame lies in `bytes`.
    pub frame_ranges: Vec<(usize, usize)>,
    pub setup: Vec<Value>,
    pub frames: Vec<Frame>,
    pub passes: Vec<Pass>,
    pub max_id: usize,
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub draws: Vec<f64>,
    pub triangles: Vec<f64>,
}

struct Reader<'a> {
    b: &'a [u8],
    p: usize,
}
impl Reader<'_> {
    fn u8(&mut self) -> u8 {
        self.p += 1;
        self.b[self.p - 1]
    }
    fn u32(&mut self) -> u32 {
        self.p += 4;
        u32::from_le_bytes(self.b[self.p - 4..self.p].try_into().unwrap())
    }
    fn f32(&mut self) -> f32 {
        f32::from_bits(self.u32())
    }
    fn id(&mut self) -> usize {
        self.u32() as usize
    }
    fn json(&mut self) -> Value {
        let n = self.u32() as usize;
        self.p += n;
        serde_json::from_slice(&self.b[self.p - n..self.p]).expect("recording JSON")
    }
    fn data(&mut self, n: usize) -> usize {
        self.p += n;
        self.p - n
    }
    fn size(&mut self) -> Option<u64> {
        let n = self.u32();
        (n != u32::MAX).then_some(n as u64)
    }
    fn offsets(&mut self) -> (u32, usize, Vec<u32>) {
        let index = self.u8() as u32;
        let group = self.id();
        let n = self.u8();
        (index, group, (0..n).map(|_| self.u32()).collect())
    }
}

/// Uploads lie 16 bytes apart in the staging buffer, enough for any texel.
pub const fn aligned(n: usize) -> usize {
    (n + 15) & !15
}

impl Recording {
    pub fn read(bytes: Vec<u8>) -> Self {
        let head_size = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
        let mut head: Value = serde_json::from_slice(&bytes[4..4 + head_size]).expect("recording header");
        let blob = 4 + head_size;
        let first = blob + head["blobSize"].as_u64().unwrap() as usize;
        let (mut frames, mut passes, mut frame_ranges) = (vec![], vec![], vec![]);
        for at in head["frames"].as_array().unwrap() {
            let (start, n) = (first + at[0].as_u64().unwrap() as usize, at[1].as_u64().unwrap() as usize);
            frame_ranges.push((start, start + n));
            frames.push(read_frame(&bytes, start, start + n, &mut passes));
        }
        let numbers = |v: &Value| v.as_array().unwrap().iter().map(|n| n.as_f64().unwrap()).collect();
        Recording {
            blob,
            frame_ranges,
            frames,
            passes,
            max_id: head["maxId"].as_u64().unwrap() as usize,
            width: head["canvas"]["w"].as_u64().unwrap() as u32,
            height: head["canvas"]["h"].as_u64().unwrap() as u32,
            format: head["canvas"]["format"].as_str().unwrap().to_owned(),
            draws: numbers(&head["draws"]),
            triangles: numbers(&head["triangles"]),
            setup: match head["setup"].take() {
                Value::Array(list) => list,
                _ => panic!("no setup"),
            },
            bytes: Arc::new(bytes),
        }
    }
    pub fn blob_range(&self) -> (usize, usize) {
        (self.blob, self.frame_ranges.first().map_or(self.bytes.len(), |f| f.0))
    }
}

fn read_pass(d: &Value) -> Pass {
    let colors = d["colorAttachments"].as_array().into_iter().flatten().map(|c| {
        c.is_object().then(|| ColorAttachment {
            view: crate::convert::id(&c["view"]),
            resolve: c.get("resolveTarget").filter(|r| r.is_object()).map(crate::convert::id),
            clear: (c["loadOp"] == "clear").then(|| crate::convert::color(&c["clearValue"])),
            store: c["storeOp"] == "store",
        })
    });
    let depth = d.get("depthStencilAttachment").filter(|v| v.is_object()).map(|a| {
        let store = |v: &Value| if v == "store" { wgpu::StoreOp::Store } else { wgpu::StoreOp::Discard };
        DepthAttachment {
            view: crate::convert::id(&a["view"]),
            depth: a["depthLoadOp"].is_string().then(|| wgpu::Operations {
                load: match a["depthLoadOp"].as_str() {
                    Some("clear") => wgpu::LoadOp::Clear(a["depthClearValue"].as_f64().unwrap_or(1.0) as f32),
                    _ => wgpu::LoadOp::Load,
                },
                store: store(&a["depthStoreOp"]),
            }),
            stencil: a["stencilLoadOp"].is_string().then(|| wgpu::Operations {
                load: match a["stencilLoadOp"].as_str() {
                    Some("clear") => wgpu::LoadOp::Clear(crate::convert::int(&a["stencilClearValue"], 0) as u32),
                    _ => wgpu::LoadOp::Load,
                },
                store: store(&a["stencilStoreOp"]),
            }),
        }
    });
    Pass { colors: colors.collect(), depth, draws: 0 }
}

fn read_frame(bytes: &[u8], start: usize, end: usize, passes: &mut Vec<Pass>) -> Frame {
    let mut r = Reader { b: bytes, p: start };
    let mut ops = vec![];
    let mut upload = 0;
    while r.p < end {
        let op = r.u8();
        ops.push(match op {
            1 => Op::Create(Rc::new(r.json())),
            2 => Op::Destroy(r.id()),
            3 | 50 => {
                let (buffer, offset, size) = (r.id(), r.u32() as u64, r.u32() as usize);
                upload += aligned(size);
                Op::Upload { buffer, offset, data: r.data(size), size }
            }
            4 => {
                let to = r.json();
                let w = read_texture_write(&to, &mut r);
                upload += (w.padded() * w.rows).next_multiple_of(16);
                Op::WriteTexture(w)
            }
            // The command buffers of a submit follow, each after its length.
            10 => {
                for _ in 0..r.u32() {
                    let n = r.u32() as usize;
                    let end = r.p + n;
                    while r.p < end {
                        let op = read_command(&mut r, passes, &mut upload);
                        ops.push(op);
                    }
                }
                continue;
            }
            other => panic!("unknown record {other}"),
        });
    }
    Frame { ops, upload }
}

fn read_texture_write(to: &Value, r: &mut Reader) -> TextureWrite {
    use crate::convert::*;
    let (dst, n) = (&to["dst"], to["n"].as_u64().unwrap() as usize);
    let (size, layout) = (extent(&to["size"]), &to["layout"]);
    let rows = size.height as usize * size.depth_or_array_layers as usize;
    let start = int(&layout["offset"], 0) as usize;
    let stride = int(&layout["bytesPerRow"], ((n - start) / rows) as u64) as usize;
    // The last row may stop short of the stride: its length is a row's true one.
    let row = (n - start).saturating_sub(stride * (rows - 1)).min(stride);
    TextureWrite {
        texture: id(&dst["texture"]),
        mip: int(&dst["mipLevel"], 0) as u32,
        origin: origin(&dst["origin"]),
        size,
        aspect: aspect(&dst["aspect"]),
        data: r.data(n) + start,
        row,
        stride,
        rows,
    }
}

fn read_command(r: &mut Reader, passes: &mut Vec<Pass>, upload: &mut usize) -> Op {
    let drawn = |passes: &mut Vec<Pass>| {
        if let Some(p) = passes.last_mut() {
            p.draws += 1;
        }
    };
    match r.u8() {
        20 => {
            passes.push(read_pass(&r.json()));
            Op::BeginPass(passes.len() - 1)
        }
        21 => Op::Pipeline(r.id()),
        22 => {
            let (index, group, offsets) = r.offsets();
            Op::BindGroup { index, group, offsets }
        }
        23 => Op::VertexBuffer { slot: r.u8() as u32, buffer: r.id(), offset: r.u32() as u64, size: r.size() },
        24 => Op::IndexBuffer { buffer: r.id(), wide: r.u8() == 1, offset: r.u32() as u64, size: r.size() },
        25 => {
            drawn(passes);
            Op::Draw([r.u32(), r.u32(), r.u32(), r.u32()])
        }
        26 => {
            drawn(passes);
            Op::DrawIndexed { count: r.u32(), instances: r.u32(), first: r.u32(), base: r.u32() as i32, first_instance: r.u32() }
        }
        27 => Op::Viewport(std::array::from_fn(|_| r.f32())),
        28 => Op::Scissor(std::array::from_fn(|_| r.u32())),
        29 => Op::Stencil(r.u32()),
        30 => Op::Blend(std::array::from_fn(|_| r.f32())),
        31 => Op::EndPass,
        33 => Op::DrawIndirect { buffer: r.id(), offset: r.u32() as u64, indexed: false },
        34 => Op::DrawIndirect { buffer: r.id(), offset: r.u32() as u64, indexed: true },
        40 => Op::BeginCompute,
        41 => Op::ComputePipeline(r.id()),
        42 => {
            let (index, group, offsets) = r.offsets();
            Op::ComputeBindGroup { index, group, offsets }
        }
        43 => Op::Dispatch(std::array::from_fn(|_| r.u32())),
        44 => Op::EndCompute,
        50 => {
            let (buffer, offset, size) = (r.id(), r.u32() as u64, r.u32() as usize);
            *upload += aligned(size);
            Op::Upload { buffer, offset, data: r.data(size), size }
        }
        51 => Op::CopyBuffer { from: r.id(), from_offset: r.u32() as u64, to: r.id(), to_offset: r.u32() as u64, size: r.u32() as u64 },
        52 => Op::CopyTexture(Rc::new(r.json())),
        other => panic!("the player does not know command {other}"),
    }
}
