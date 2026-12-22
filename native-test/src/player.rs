//! Draws the recording: makes the game's own buffers, textures, shaders and
//! pipelines in wgpu, then plays each frame's commands.

use crate::convert as c;
use crate::recording::{aligned, Op, Recording};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::mpsc::{channel, Receiver, Sender};
use wgpu::*;

/// Frames whose uploads may be in flight at once.
const IN_FLIGHT: usize = 3;

#[derive(Default)]
struct Things {
    buffers: Vec<Option<Buffer>>,
    textures: Vec<Option<Texture>>,
    views: Vec<Option<TextureView>>,
    samplers: Vec<Option<Sampler>>,
    shaders: Vec<Option<ShaderModule>>,
    group_layouts: Vec<Option<BindGroupLayout>>,
    layouts: Vec<Option<PipelineLayout>>,
    groups: Vec<Option<BindGroup>>,
    pipelines: Vec<Option<RenderPipeline>>,
    computes: Vec<Option<ComputePipeline>>,
}

fn slots<T>(n: usize) -> Vec<Option<T>> {
    std::iter::repeat_with(|| None).take(n).collect()
}

/// Which passes write GPU times.
#[derive(Clone, Copy, PartialEq)]
pub enum Timing {
    Frame,
    Passes,
}

struct Timer {
    queries: QuerySet,
    resolve: Buffer,
    read: Buffer,
}

/// GPU times of one frame, in nanoseconds: start and end of each timed pass.
pub struct GpuTimes {
    pub frame: usize,
    pub spans: Vec<(usize, u64, u64)>,
}

pub struct Player {
    pub device: Device,
    pub queue: Queue,
    pub recording: Recording,
    things: Things,
    canvas_id: usize,
    /// Views of the canvas made before the recording began.
    canvas_views: Vec<(usize, Value)>,
    staging_size: u64,
    staging_free: Vec<Buffer>,
    staging_made: usize,
    staging_back: (Sender<Buffer>, Receiver<Buffer>),
    timers: Vec<Timer>,
    timer_back: (Sender<(usize, GpuTimes)>, Receiver<(usize, GpuTimes)>),
    timers_free: Vec<usize>,
    period: f64,
    setup_ids: Vec<bool>,
}

/// The game asks for 16-bit floats where the graphics card has them, as every
/// Apple chip does. The machine that recorded had none, so its shaders say f32
/// in these aliases; put back what the game writes on a Mac.
fn shader_source(code: &str, half: bool) -> String {
    let mut out = String::with_capacity(code.len() + 16);
    if half && code.contains("alias half = f32;") {
        out.push_str("enable f16;\n");
    }
    for line in code.lines() {
        let word = line.trim_start();
        // Language extensions the shaders name but do not use.
        if word.starts_with("requires ") || word.starts_with("enable ") || word.starts_with("diagnostic(") {
            continue;
        }
        if half && word.starts_with("alias half") {
            let (name, ty) = word.trim_end_matches(';').split_once('=').unwrap();
            let ty = match ty.trim() {
                "f32" => "f16".to_owned(),
                short => format!("{}<f16>", short.trim_end_matches('f')),
            };
            out.push_str(&format!("{name}= {ty};\n"));
            continue;
        }
        out.push_str(line);
        out.push('\n');
    }
    out
}

fn convert_name(format: TextureFormat) -> String {
    serde_json::to_value(format).ok().and_then(|v| v.as_str().map(str::to_owned)).unwrap_or_default()
}

impl Player {
    pub fn new(device: Device, queue: Queue, recording: Recording, progress: impl Fn(&str)) -> Self {
        let n = recording.max_id;
        let staging_size = recording.frames.iter().map(|f| f.upload).max().unwrap_or(0).max(256) as u64;
        let half = device.features().contains(Features::SHADER_F16);
        let period = queue.get_timestamp_period() as f64;
        let mut p = Player {
            things: Things {
                buffers: slots(n),
                textures: slots(n),
                views: slots(n),
                samplers: slots(n),
                shaders: slots(n),
                group_layouts: slots(n),
                layouts: slots(n),
                groups: slots(n),
                pipelines: slots(n),
                computes: slots(n),
            },
            canvas_id: usize::MAX,
            canvas_views: vec![],
            staging_size,
            staging_free: vec![],
            staging_made: 0,
            staging_back: channel(),
            timers: vec![],
            timer_back: channel(),
            timers_free: vec![],
            period,
            setup_ids: vec![false; n],
            device,
            queue,
            recording,
        };
        let setup = std::mem::take(&mut p.recording.setup);
        let mut shaders: HashMap<&str, ShaderModule> = HashMap::new();
        progress("Making the battlefield's buffers, textures and shaders");
        for e in &setup {
            let id = e["id"].as_u64().unwrap() as usize;
            p.setup_ids[id] = true;
            if e["canvas"] == true {
                p.canvas_id = id;
            } else if e["k"] == "sm" {
                let code = e["d"]["code"].as_str().unwrap();
                let module = shaders.entry(code).or_insert_with(|| {
                    // The game's shaders index only what they own, so they need no
                    // bounds checks: a native game would ship without them too.
                    unsafe {
                        p.device.create_shader_module_trusted(
                            ShaderModuleDescriptor { label: None, source: ShaderSource::Wgsl(shader_source(code, half).into()) },
                            ShaderRuntimeChecks::unchecked(),
                        )
                    }
                });
                p.things.shaders[id] = Some(module.clone());
            } else if e["k"] == "view" && e["d"]["t"].as_u64() == Some(p.canvas_id as u64) {
                p.canvas_views.push((id, e["d"]["v"].clone()));
            } else {
                p.create(e, None);
            }
        }
        p.recording.setup = setup;
        progress("Filling them");
        p.fill(false);
        // Some cards, virtual ones among them, cannot time their work: those runs go without.
        let timers = if p.device.features().contains(Features::TIMESTAMP_QUERY) { IN_FLIGHT + 1 } else { 0 };
        for _ in 0..timers {
            let size = 8 * 2 * 64;
            let at = |usage| p.device.create_buffer(&BufferDescriptor { label: None, size, usage, mapped_at_creation: false });
            p.timers_free.push(p.timers.len());
            p.timers.push(Timer {
                queries: p.device.create_query_set(&QuerySetDescriptor { label: None, ty: QueryType::Timestamp, count: 128 }),
                resolve: at(BufferUsages::QUERY_RESOLVE | BufferUsages::COPY_SRC),
                read: at(BufferUsages::MAP_READ | BufferUsages::COPY_DST),
            });
        }
        p
    }

    /// Puts buffers and textures back as they were when the recording began:
    /// all of them, or those the frames change (`again`, to play it once more).
    pub fn fill(&self, again: bool) {
        let whole = |s: &Value| s.as_u64().unwrap() as usize;
        let mut written = 0;
        for e in &self.recording.setup {
            if again && e["dirty"].is_null() {
                continue;
            }
            let id = whole(&e["id"]);
            if let Some(buffer) = &self.things.buffers[id] {
                let (at, n) = (self.recording.blob + whole(&e["at"]), whole(&e["n"]));
                self.queue.write_buffer(buffer, 0, &self.recording.bytes[at..at + n]);
                written += n;
            }
            let Some(texture) = &self.things.textures[id] else { continue };
            for s in e["sub"].as_array().into_iter().flatten() {
                let (at, n) = (self.recording.blob + whole(&s["at"]), whole(&s["n"]));
                let data = &self.recording.bytes[at..at + n];
                let mip = whole(&s["mip"]) as u32;
                let size =
                    Extent3d { width: whole(&s["w"]) as u32, height: whole(&s["h"]) as u32, depth_or_array_layers: whole(&s["layers"]) as u32 };
                let layout = TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(whole(&s["bpr"]) as u32), rows_per_image: Some(size.height) };
                written += n;
                if texture.format().is_depth_stencil_format() {
                    self.fill_depth(texture, mip, size, data, layout);
                } else {
                    let to = TexelCopyTextureInfo { texture, mip_level: mip, origin: Origin3d::ZERO, aspect: TextureAspect::All };
                    self.queue.write_texture(to, data, layout, size);
                }
            }
            // Hand over in parts, so the copies never hold the whole battlefield twice.
            if written > 64 << 20 {
                self.queue.submit([]);
                let _ = self.device.poll(PollType::wait_indefinitely());
                written = 0;
            }
        }
        self.queue.submit([]);
        let _ = self.device.poll(PollType::wait_indefinitely());
    }

    /// Depth cannot be copied into a texture, so it is drawn there.
    fn fill_depth(&self, texture: &Texture, mip: u32, size: Extent3d, data: &[u8], layout: TexelCopyBufferLayout) {
        let d = &self.device;
        let values = d.create_texture(&TextureDescriptor {
            label: None,
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: TextureDimension::D2,
            format: TextureFormat::R32Float,
            usage: TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_DST,
            view_formats: &[],
            texture_binding_view_dimension: None,
        });
        self.queue.write_texture(values.as_image_copy(), data, layout, size);
        let shader = d.create_shader_module(ShaderModuleDescriptor {
            label: None,
            source: ShaderSource::Wgsl(
                "@group(0) @binding(0) var values: texture_2d<f32>;
                @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
                    return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0);
                }
                @fragment fn fs(@builtin(position) at: vec4f) -> @builtin(frag_depth) f32 {
                    return textureLoad(values, vec2i(at.xy), 0).r;
                }"
                .into(),
            ),
        });
        let pipeline = d.create_render_pipeline(&RenderPipelineDescriptor {
            label: None,
            layout: None,
            vertex: VertexState { module: &shader, entry_point: None, compilation_options: Default::default(), buffers: &[] },
            primitive: Default::default(),
            depth_stencil: Some(DepthStencilState {
                format: texture.format(),
                depth_write_enabled: Some(true),
                depth_compare: Some(CompareFunction::Always),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            multisample: Default::default(),
            fragment: Some(FragmentState { module: &shader, entry_point: None, compilation_options: Default::default(), targets: &[] }),
            multiview_mask: None,
            cache: None,
        });
        let mut encoder = d.create_command_encoder(&Default::default());
        for layer in 0..size.depth_or_array_layers {
            let one = |t: &Texture, mip| {
                t.create_view(&TextureViewDescriptor {
                    dimension: Some(TextureViewDimension::D2),
                    base_mip_level: mip,
                    mip_level_count: Some(1),
                    base_array_layer: layer,
                    array_layer_count: Some(1),
                    ..Default::default()
                })
            };
            let group = d.create_bind_group(&BindGroupDescriptor {
                label: None,
                layout: &pipeline.get_bind_group_layout(0),
                entries: &[BindGroupEntry { binding: 0, resource: BindingResource::TextureView(&one(&values, 0)) }],
            });
            let mut pass = encoder.begin_render_pass(&RenderPassDescriptor {
                depth_stencil_attachment: Some(RenderPassDepthStencilAttachment {
                    view: &one(texture, mip),
                    depth_ops: Some(Operations { load: LoadOp::Clear(1.0), store: StoreOp::Store }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });
            pass.set_pipeline(&pipeline);
            pass.set_bind_group(0, &group, &[]);
            pass.draw(0..3, 0..1);
        }
        self.queue.submit([encoder.finish()]);
    }

    fn create(&mut self, e: &Value, screen: Option<&Texture>) {
        let id = e["id"].as_u64().unwrap() as usize;
        let d = &e["d"];
        let t = &mut self.things;
        match e["k"].as_str().unwrap() {
            "buf" => {
                t.buffers[id] = Some(self.device.create_buffer(&BufferDescriptor {
                    label: None,
                    size: c::int(&d["size"], 0).next_multiple_of(4),
                    usage: c::buffer_usage(c::int(&d["usage"], 0)) | BufferUsages::COPY_DST,
                    mapped_at_creation: false,
                }))
            }
            "tex" => t.textures[id] = Some(self.device.create_texture(&c::texture(d))),
            "view" => {
                let from = d["t"].as_u64().unwrap() as usize;
                let texture = if from == self.canvas_id { screen } else { t.textures[from].as_ref() };
                t.views[id] = Some(texture.expect("a view's texture").create_view(&c::view(&d["v"])));
            }
            "smp" => t.samplers[id] = Some(self.device.create_sampler(&c::sampler(d))),
            "bgl" => {
                let entries = c::bind_group_layout(d);
                t.group_layouts[id] = Some(self.device.create_bind_group_layout(&BindGroupLayoutDescriptor { label: None, entries: &entries }));
            }
            "abgl" => {
                let pipeline = t.pipelines[d["pipeline"].as_u64().unwrap() as usize].as_ref().unwrap();
                t.group_layouts[id] = Some(pipeline.get_bind_group_layout(c::int(&d["index"], 0) as u32));
            }
            "pl" => {
                let list = d["bindGroupLayouts"].as_array().unwrap();
                let layouts: Vec<_> = list.iter().map(|l| t.group_layouts[c::id(l)].as_ref()).collect();
                t.layouts[id] = Some(self.device.create_pipeline_layout(&PipelineLayoutDescriptor {
                    label: None,
                    bind_group_layouts: &layouts,
                    immediate_size: 0,
                }));
            }
            "bg" => {
                let list = d["entries"].as_array().unwrap();
                let entries: Vec<_> = list
                    .iter()
                    .map(|e| {
                        let r = &e["resource"];
                        let resource = if r["buffer"].is_object() {
                            BindingResource::Buffer(BufferBinding {
                                buffer: t.buffers[c::id(&r["buffer"])].as_ref().unwrap(),
                                offset: c::int(&r["offset"], 0),
                                size: r["size"].as_u64().and_then(std::num::NonZeroU64::new),
                            })
                        } else {
                            let id = c::id(r);
                            match (&t.views[id], &t.samplers[id], &t.buffers[id]) {
                                (Some(view), ..) => BindingResource::TextureView(view),
                                (_, Some(sampler), _) => BindingResource::Sampler(sampler),
                                (.., Some(buffer)) => buffer.as_entire_binding(),
                                _ => panic!("bind group {e}"),
                            }
                        };
                        BindGroupEntry { binding: c::int(&e["binding"], 0) as u32, resource }
                    })
                    .collect();
                t.groups[id] = Some(self.device.create_bind_group(&BindGroupDescriptor {
                    label: None,
                    layout: t.group_layouts[c::id(&d["layout"])].as_ref().unwrap(),
                    entries: &entries,
                }));
            }
            "rp" => {
                let v = &d["vertex"];
                let buffers = c::vertex_buffers(v);
                let buffers: Vec<_> = buffers
                    .iter()
                    .map(|b| b.as_ref().map(|(stride, step, at)| VertexBufferLayout { array_stride: *stride, step_mode: *step, attributes: at }))
                    .collect();
                let targets = c::targets(&d["fragment"]);
                let options = || PipelineCompilationOptions { zero_initialize_workgroup_memory: false, ..Default::default() };
                t.pipelines[id] = Some(self.device.create_render_pipeline(&RenderPipelineDescriptor {
                    label: None,
                    layout: d["layout"].is_object().then(|| t.layouts[c::id(&d["layout"])].as_ref().unwrap()),
                    vertex: VertexState {
                        module: t.shaders[c::id(&v["module"])].as_ref().unwrap(),
                        entry_point: v["entryPoint"].as_str(),
                        compilation_options: options(),
                        buffers: &buffers,
                    },
                    primitive: c::primitive(&d["primitive"]),
                    depth_stencil: c::depth_stencil(&d["depthStencil"]),
                    multisample: c::multisample(&d["multisample"]),
                    fragment: d["fragment"].is_object().then(|| FragmentState {
                        module: t.shaders[c::id(&d["fragment"]["module"])].as_ref().unwrap(),
                        entry_point: d["fragment"]["entryPoint"].as_str(),
                        compilation_options: options(),
                        targets: &targets,
                    }),
                    multiview_mask: None,
                    cache: None,
                }));
            }
            "cp" => {
                t.computes[id] = Some(self.device.create_compute_pipeline(&ComputePipelineDescriptor {
                    label: None,
                    layout: d["layout"].is_object().then(|| t.layouts[c::id(&d["layout"])].as_ref().unwrap()),
                    module: t.shaders[c::id(&d["compute"]["module"])].as_ref().unwrap(),
                    entry_point: d["compute"]["entryPoint"].as_str(),
                    compilation_options: Default::default(),
                    cache: None,
                }));
            }
            "qs" => {}
            other => panic!("the player does not know a {other}"),
        }
    }

    fn staging(&mut self) -> Buffer {
        loop {
            while let Ok(b) = self.staging_back.1.try_recv() {
                self.staging_free.push(b);
            }
            if let Some(b) = self.staging_free.pop() {
                return b;
            }
            if self.staging_made < IN_FLIGHT {
                self.staging_made += 1;
                return self.device.create_buffer(&BufferDescriptor {
                    label: None,
                    size: self.staging_size,
                    usage: BufferUsages::MAP_WRITE | BufferUsages::COPY_SRC,
                    mapped_at_creation: true,
                });
            }
            // Every one is still being read by the graphics card.
            let _ = self.device.poll(PollType::wait_indefinitely());
        }
    }

    /// What a pass draws to, for the table of GPU times.
    pub fn pass_name(&self, i: usize) -> String {
        let p = &self.recording.passes[i];
        let first = p.colors.iter().flatten().map(|a| a.view).next().or(p.depth.as_ref().map(|d| d.view));
        match first.and_then(|v| self.things.views[v].as_ref()).map(|v| v.texture()) {
            Some(t) => format!("{}x{} {}{}", t.width(), t.height(), convert_name(t.format()), if p.draws > 1 { " (scene)" } else { "" }),
            None => "?".into(),
        }
    }

    /// GPU times that have come back since the last call.
    pub fn times(&mut self) -> Vec<GpuTimes> {
        let mut list = vec![];
        while let Ok((slot, times)) = self.timer_back.1.try_recv() {
            self.timers_free.push(slot);
            list.push(times);
        }
        list
    }

    /// Draws frame `index` of the recording onto `screen`. `ticket` comes back with its GPU times.
    pub fn draw(&mut self, index: usize, screen: &Texture, timing: Timing, ticket: usize) {
        let staging = self.staging();
        for (id, v) in &self.canvas_views {
            self.things.views[*id] = Some(screen.create_view(&c::view(v)));
        }
        let slot = self.timers_free.pop();
        let frame = std::mem::replace(&mut self.recording.frames[index], crate::recording::Frame { ops: vec![], upload: 0 });
        let last_pass = frame.ops.iter().rev().find_map(|op| if let Op::BeginPass(i) = op { Some(*i) } else { None });
        let first_pass = frame.ops.iter().find_map(|op| if let Op::BeginPass(i) = op { Some(*i) } else { None });
        let mut mapped = staging.slice(..).get_mapped_range_mut().expect("staging memory");
        let mut used = 0usize;
        let mut encoder = self.device.create_command_encoder(&Default::default());
        let mut pass: Option<RenderPass<'static>> = None;
        let mut compute: Option<ComputePass<'static>> = None;
        let mut timed: Vec<(usize, u32, u32)> = vec![];
        for op in &frame.ops {
            match op {
                Op::VertexBuffer { slot, buffer, offset, size } => {
                    let pass = pass.as_mut().unwrap();
                    match &self.things.buffers[*buffer] {
                        Some(b) => pass.set_vertex_buffer(*slot, b.slice(*offset..size.map_or(b.size(), |n| offset + n))),
                        None => pass.set_vertex_buffer(*slot, None::<BufferSlice>),
                    }
                }
                Op::BindGroup { index, group, offsets } => {
                    pass.as_mut().unwrap().set_bind_group(*index, self.things.groups[*group].as_ref(), offsets)
                }
                Op::DrawIndexed { count, instances, first, base, first_instance } => {
                    pass.as_mut().unwrap().draw_indexed(*first..first + count, *base, *first_instance..first_instance + instances)
                }
                Op::IndexBuffer { buffer, wide, offset, size } => {
                    let b = self.things.buffers[*buffer].as_ref().unwrap();
                    let format = if *wide { IndexFormat::Uint32 } else { IndexFormat::Uint16 };
                    pass.as_mut().unwrap().set_index_buffer(b.slice(*offset..size.map_or(b.size(), |n| offset + n)), format)
                }
                Op::Pipeline(id) => pass.as_mut().unwrap().set_pipeline(self.things.pipelines[*id].as_ref().unwrap()),
                Op::Draw([count, instances, first, first_instance]) => {
                    pass.as_mut().unwrap().draw(*first..first + count, *first_instance..first_instance + instances)
                }
                Op::DrawIndirect { buffer, offset, indexed } => {
                    let b = self.things.buffers[*buffer].as_ref().unwrap();
                    let pass = pass.as_mut().unwrap();
                    if *indexed {
                        pass.draw_indexed_indirect(b, *offset)
                    } else {
                        pass.draw_indirect(b, *offset)
                    }
                }
                Op::Viewport([x, y, w, h, near, far]) => pass.as_mut().unwrap().set_viewport(*x, *y, *w, *h, *near, *far),
                Op::Scissor([x, y, w, h]) => pass.as_mut().unwrap().set_scissor_rect(*x, *y, *w, *h),
                Op::Stencil(n) => pass.as_mut().unwrap().set_stencil_reference(*n),
                Op::Blend([r, g, b, a]) => {
                    pass.as_mut().unwrap().set_blend_constant(Color { r: *r as f64, g: *g as f64, b: *b as f64, a: *a as f64 })
                }
                Op::BeginPass(i) => {
                    let p = &self.recording.passes[*i];
                    let views = &self.things.views;
                    let colors: Vec<_> = p
                        .colors
                        .iter()
                        .map(|a| {
                            a.as_ref().map(|a| RenderPassColorAttachment {
                                view: views[a.view].as_ref().unwrap(),
                                depth_slice: None,
                                resolve_target: a.resolve.map(|r| views[r].as_ref().unwrap()),
                                ops: Operations {
                                    load: a.clear.map_or(LoadOp::Load, LoadOp::Clear),
                                    store: if a.store { StoreOp::Store } else { StoreOp::Discard },
                                },
                            })
                        })
                        .collect();
                    let begins = timing == Timing::Passes || Some(*i) == first_pass;
                    let ends = timing == Timing::Passes || Some(*i) == last_pass;
                    let writes = slot.filter(|_| (begins || ends) && timed.len() < 64).map(|s| {
                        let q = timed.len() as u32 * 2;
                        timed.push((*i, q, q + 1));
                        RenderPassTimestampWrites {
                            query_set: &self.timers[s].queries,
                            beginning_of_pass_write_index: Some(q),
                            end_of_pass_write_index: Some(q + 1),
                        }
                    });
                    let begun = encoder.begin_render_pass(&RenderPassDescriptor {
                        label: None,
                        color_attachments: &colors,
                        depth_stencil_attachment: p.depth.as_ref().map(|a| RenderPassDepthStencilAttachment {
                            view: views[a.view].as_ref().unwrap(),
                            depth_ops: a.depth,
                            stencil_ops: a.stencil,
                        }),
                        timestamp_writes: writes,
                        ..Default::default()
                    });
                    pass = Some(begun.forget_lifetime());
                }
                Op::EndPass => pass = None,
                Op::Upload { buffer, offset, data, size } => {
                    mapped.slice(used..used + size).copy_from_slice(&self.recording.bytes[*data..data + size]);
                    let to = self.things.buffers[*buffer].as_ref().unwrap();
                    encoder.copy_buffer_to_buffer(&staging, used as u64, to, *offset, *size as u64);
                    used += aligned(*size);
                }
                Op::WriteTexture(w) => {
                    let padded = w.padded();
                    for row in 0..w.rows {
                        let (to, from) = (used + row * padded, w.data + row * w.stride);
                        mapped.slice(to..to + w.row).copy_from_slice(&self.recording.bytes[from..from + w.row]);
                    }
                    encoder.copy_buffer_to_texture(
                        TexelCopyBufferInfo {
                            buffer: &staging,
                            layout: TexelCopyBufferLayout {
                                offset: used as u64,
                                bytes_per_row: Some(padded as u32),
                                rows_per_image: Some(w.size.height),
                            },
                        },
                        TexelCopyTextureInfo {
                            texture: self.things.textures[w.texture].as_ref().unwrap(),
                            mip_level: w.mip,
                            origin: w.origin,
                            aspect: w.aspect,
                        },
                        w.size,
                    );
                    used += (padded * w.rows).next_multiple_of(16);
                }
                Op::CopyBuffer { from, from_offset, to, to_offset, size } => {
                    // The game's own GPU timer reads back to a buffer the recording leaves out.
                    if let (Some(from), Some(to)) = (&self.things.buffers[*from], &self.things.buffers[*to]) {
                        encoder.copy_buffer_to_buffer(from, *from_offset, to, *to_offset, *size);
                    }
                }
                Op::CopyTexture(v) => {
                    let side = |v: &Value| (c::id(&v["texture"]), c::int(&v["mipLevel"], 0) as u32, c::origin(&v["origin"]));
                    let info = |(id, mip_level, origin): (usize, u32, Origin3d)| TexelCopyTextureInfo {
                        texture: if id == self.canvas_id { screen } else { self.things.textures[id].as_ref().unwrap() },
                        mip_level,
                        origin,
                        aspect: TextureAspect::All,
                    };
                    encoder.copy_texture_to_texture(info(side(&v[0])), info(side(&v[1])), c::extent(&v[2]));
                }
                Op::Create(e) => self.create(&e.clone(), Some(screen)),
                Op::Destroy(id) => {
                    // What was there at the start is needed again when the recording starts over.
                    if !self.setup_ids[*id] {
                        self.things.buffers[*id] = None;
                        self.things.textures[*id] = None;
                    }
                }
                Op::BeginCompute => compute = Some(encoder.begin_compute_pass(&Default::default()).forget_lifetime()),
                Op::ComputePipeline(id) => compute.as_mut().unwrap().set_pipeline(self.things.computes[*id].as_ref().unwrap()),
                Op::ComputeBindGroup { index, group, offsets } => {
                    compute.as_mut().unwrap().set_bind_group(*index, self.things.groups[*group].as_ref(), offsets)
                }
                Op::Dispatch([x, y, z]) => compute.as_mut().unwrap().dispatch_workgroups(*x, *y, *z),
                Op::EndCompute => compute = None,
            }
        }
        drop(mapped);
        self.recording.frames[index] = frame;
        if let Some(s) = slot.filter(|_| !timed.is_empty()) {
            let (t, n) = (&self.timers[s], timed.len() as u32 * 2);
            encoder.resolve_query_set(&t.queries, 0..n, &t.resolve, 0);
            encoder.copy_buffer_to_buffer(&t.resolve, 0, &t.read, 0, n as u64 * 8);
        }
        staging.unmap();
        self.queue.submit([encoder.finish()]);
        let back = self.staging_back.0.clone();
        staging.clone().map_async(MapMode::Write, .., move |r| {
            if r.is_ok() {
                let _ = back.send(staging);
            }
        });
        if let Some(s) = slot {
            if timed.is_empty() {
                self.timers_free.push(s);
                return;
            }
            let (read, back, period) = (self.timers[s].read.clone(), self.timer_back.0.clone(), self.period);
            self.timers[s].read.map_async(MapMode::Read, 0..timed.len() as u64 * 16, move |r| {
                if r.is_err() {
                    return;
                }
                let spans = {
                    let bytes = read.slice(..timed.len() as u64 * 16).get_mapped_range().expect("GPU times");
                    let tick = |q: u32| {
                        let at = q as usize * 8;
                        (u64::from_le_bytes(bytes[at..at + 8].try_into().unwrap()) as f64 * period) as u64
                    };
                    timed.iter().map(|(i, a, b)| (*i, tick(*a), tick(*b))).collect()
                };
                read.unmap();
                let _ = back.send((s, GpuTimes { frame: ticket, spans }));
            });
        }
    }
}
