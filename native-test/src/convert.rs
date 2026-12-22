//! The recording's WebGPU descriptors (JSON, as the browser was given them) as wgpu's.

use serde::de::DeserializeOwned;
use serde_json::Value;
use wgpu::*;

/// A WebGPU enum value ("depth32float", "clamp-to-edge"): wgpu reads the same names.
pub fn name<T: DeserializeOwned>(v: &Value) -> T {
    serde_json::from_value(v.clone()).unwrap_or_else(|e| panic!("unknown value {v}: {e}"))
}
pub fn maybe<T: DeserializeOwned>(v: &Value) -> Option<T> {
    (!v.is_null()).then(|| name(v))
}
pub fn int(v: &Value, fallback: u64) -> u64 {
    v.as_f64().map_or(fallback, |n| n as u64)
}
pub fn id(v: &Value) -> usize {
    v["$"].as_u64().unwrap_or_else(|| panic!("not a reference: {v}")) as usize
}
/// `[w, h, layers]` or `{width, height, depthOrArrayLayers}`.
pub fn extent(v: &Value) -> Extent3d {
    let at = |i: usize, key: &str| int(if v.is_array() { &v[i] } else { &v[key] }, 1) as u32;
    Extent3d { width: at(0, "width"), height: at(1, "height"), depth_or_array_layers: at(2, "depthOrArrayLayers") }
}
pub fn origin(v: &Value) -> Origin3d {
    let at = |i: usize, key: &str| int(if v.is_array() { &v[i] } else { &v[key] }, 0) as u32;
    Origin3d { x: at(0, "x"), y: at(1, "y"), z: at(2, "z") }
}
pub fn color(v: &Value) -> Color {
    let at = |i: usize, key: &str| (if v.is_array() { &v[i] } else { &v[key] }).as_f64().unwrap_or(0.0);
    Color { r: at(0, "r"), g: at(1, "g"), b: at(2, "b"), a: at(3, "a") }
}
fn dimension(v: &Value) -> TextureViewDimension {
    match v.as_str().unwrap_or("2d") {
        "1d" => TextureViewDimension::D1,
        "2d" => TextureViewDimension::D2,
        "2d-array" => TextureViewDimension::D2Array,
        "cube" => TextureViewDimension::Cube,
        "cube-array" => TextureViewDimension::CubeArray,
        "3d" => TextureViewDimension::D3,
        other => panic!("view dimension {other}"),
    }
}
pub fn aspect(v: &Value) -> TextureAspect {
    match v.as_str().unwrap_or("all") {
        "depth-only" => TextureAspect::DepthOnly,
        "stencil-only" => TextureAspect::StencilOnly,
        _ => TextureAspect::All,
    }
}

pub fn texture(d: &Value) -> TextureDescriptor<'static> {
    TextureDescriptor {
        label: None,
        size: extent(&d["size"]),
        mip_level_count: int(&d["mipLevelCount"], 1) as u32,
        sample_count: int(&d["sampleCount"], 1) as u32,
        dimension: match d["dimension"].as_str().unwrap_or("2d") {
            "1d" => TextureDimension::D1,
            "3d" => TextureDimension::D3,
            _ => TextureDimension::D2,
        },
        format: name(&d["format"]),
        // Its contents are written before the battle starts.
        usage: TextureUsages::from_bits_truncate(int(&d["usage"], 0) as u32) | TextureUsages::COPY_DST,
        view_formats: &[],
        texture_binding_view_dimension: None,
    }
}

pub fn view(d: &Value) -> TextureViewDescriptor<'static> {
    TextureViewDescriptor {
        format: maybe(&d["format"]),
        dimension: (!d["dimension"].is_null()).then(|| dimension(&d["dimension"])),
        aspect: aspect(&d["aspect"]),
        base_mip_level: int(&d["baseMipLevel"], 0) as u32,
        mip_level_count: d["mipLevelCount"].as_u64().map(|n| n as u32),
        base_array_layer: int(&d["baseArrayLayer"], 0) as u32,
        array_layer_count: d["arrayLayerCount"].as_u64().map(|n| n as u32),
        ..Default::default()
    }
}

pub fn sampler(d: &Value) -> SamplerDescriptor<'static> {
    let address = |key: &str| maybe(&d[key]).unwrap_or(AddressMode::ClampToEdge);
    let linear = |key: &str| d[key].as_str() == Some("linear");
    let filter = |key: &str| if linear(key) { FilterMode::Linear } else { FilterMode::Nearest };
    SamplerDescriptor {
        address_mode_u: address("addressModeU"),
        address_mode_v: address("addressModeV"),
        address_mode_w: address("addressModeW"),
        mag_filter: filter("magFilter"),
        min_filter: filter("minFilter"),
        mipmap_filter: if linear("mipmapFilter") { MipmapFilterMode::Linear } else { MipmapFilterMode::Nearest },
        lod_min_clamp: d["lodMinClamp"].as_f64().unwrap_or(0.0) as f32,
        lod_max_clamp: d["lodMaxClamp"].as_f64().unwrap_or(32.0) as f32,
        compare: maybe(&d["compare"]),
        anisotropy_clamp: int(&d["maxAnisotropy"], 1) as u16,
        ..Default::default()
    }
}

fn stages(bits: u64) -> ShaderStages {
    let named = [(1, ShaderStages::VERTEX), (2, ShaderStages::FRAGMENT), (4, ShaderStages::COMPUTE)];
    named.iter().filter(|(bit, _)| bits & bit != 0).fold(ShaderStages::NONE, |all, (_, stage)| all | *stage)
}

pub fn buffer_usage(bits: u64) -> BufferUsages {
    use BufferUsages as B;
    let named = [
        (4, B::COPY_SRC),
        (8, B::COPY_DST),
        (16, B::INDEX),
        (32, B::VERTEX),
        (64, B::UNIFORM),
        (128, B::STORAGE),
        (256, B::INDIRECT),
        (512, B::QUERY_RESOLVE),
    ];
    named.iter().filter(|(bit, _)| bits & bit != 0).fold(B::empty(), |all, (_, usage)| all | *usage)
}

pub fn bind_group_layout(d: &Value) -> Vec<BindGroupLayoutEntry> {
    let mut entries = vec![];
    for e in d["entries"].as_array().into_iter().flatten() {
        let ty = if let Some(b) = e.get("buffer") {
            BindingType::Buffer {
                ty: match b["type"].as_str().unwrap_or("uniform") {
                    "storage" => BufferBindingType::Storage { read_only: false },
                    "read-only-storage" => BufferBindingType::Storage { read_only: true },
                    _ => BufferBindingType::Uniform,
                },
                has_dynamic_offset: b["hasDynamicOffset"].as_bool().unwrap_or(false),
                min_binding_size: std::num::NonZeroU64::new(int(&b["minBindingSize"], 0)),
            }
        } else if let Some(s) = e.get("sampler") {
            BindingType::Sampler(match s["type"].as_str().unwrap_or("filtering") {
                "comparison" => SamplerBindingType::Comparison,
                "non-filtering" => SamplerBindingType::NonFiltering,
                _ => SamplerBindingType::Filtering,
            })
        } else if let Some(s) = e.get("storageTexture") {
            BindingType::StorageTexture {
                access: match s["access"].as_str().unwrap_or("write-only") {
                    "read-only" => StorageTextureAccess::ReadOnly,
                    "read-write" => StorageTextureAccess::ReadWrite,
                    _ => StorageTextureAccess::WriteOnly,
                },
                format: name(&s["format"]),
                view_dimension: dimension(&s["viewDimension"]),
            }
        } else {
            let t = &e["texture"];
            BindingType::Texture {
                sample_type: match t["sampleType"].as_str().unwrap_or("float") {
                    "unfilterable-float" => TextureSampleType::Float { filterable: false },
                    "depth" => TextureSampleType::Depth,
                    "sint" => TextureSampleType::Sint,
                    "uint" => TextureSampleType::Uint,
                    _ => TextureSampleType::Float { filterable: true },
                },
                view_dimension: dimension(&t["viewDimension"]),
                multisampled: t["multisampled"].as_bool().unwrap_or(false),
            }
        };
        entries.push(BindGroupLayoutEntry { binding: int(&e["binding"], 0) as u32, visibility: stages(int(&e["visibility"], 0)), ty, count: None });
    }
    entries
}

fn blend_component(v: &Value) -> BlendComponent {
    BlendComponent {
        src_factor: maybe(&v["srcFactor"]).unwrap_or(BlendFactor::One),
        dst_factor: maybe(&v["dstFactor"]).unwrap_or(BlendFactor::Zero),
        operation: maybe(&v["operation"]).unwrap_or(BlendOperation::Add),
    }
}

pub fn targets(f: &Value) -> Vec<Option<ColorTargetState>> {
    let list = f["targets"].as_array().cloned().unwrap_or_default();
    list.iter()
        .map(|t| {
            (!t.is_null()).then(|| ColorTargetState {
                format: name(&t["format"]),
                blend: t.get("blend").map(|b| BlendState { color: blend_component(&b["color"]), alpha: blend_component(&b["alpha"]) }),
                write_mask: ColorWrites::from_bits_truncate(int(&t["writeMask"], 15) as u32),
            })
        })
        .collect()
}

/// Stride, step mode and attributes of each vertex buffer.
pub fn vertex_buffers(v: &Value) -> Vec<Option<(u64, VertexStepMode, Vec<VertexAttribute>)>> {
    let list = v["buffers"].as_array().cloned().unwrap_or_default();
    list.iter()
        .map(|b| {
            (!b.is_null()).then(|| {
                let attributes = b["attributes"].as_array().into_iter().flatten().map(|a| VertexAttribute {
                    format: name(&a["format"]),
                    offset: int(&a["offset"], 0),
                    shader_location: int(&a["shaderLocation"], 0) as u32,
                });
                (int(&b["arrayStride"], 0), maybe(&b["stepMode"]).unwrap_or(VertexStepMode::Vertex), attributes.collect())
            })
        })
        .collect()
}

pub fn primitive(p: &Value) -> PrimitiveState {
    PrimitiveState {
        topology: maybe(&p["topology"]).unwrap_or(PrimitiveTopology::TriangleList),
        strip_index_format: maybe(&p["stripIndexFormat"]),
        front_face: maybe(&p["frontFace"]).unwrap_or(FrontFace::Ccw),
        cull_mode: match p["cullMode"].as_str() {
            Some("front") => Some(Face::Front),
            Some("back") => Some(Face::Back),
            _ => None,
        },
        unclipped_depth: p["unclippedDepth"].as_bool().unwrap_or(false),
        ..Default::default()
    }
}

fn stencil_face(v: &Value) -> StencilFaceState {
    StencilFaceState {
        compare: maybe(&v["compare"]).unwrap_or(CompareFunction::Always),
        fail_op: maybe(&v["failOp"]).unwrap_or(StencilOperation::Keep),
        depth_fail_op: maybe(&v["depthFailOp"]).unwrap_or(StencilOperation::Keep),
        pass_op: maybe(&v["passOp"]).unwrap_or(StencilOperation::Keep),
    }
}

pub fn depth_stencil(d: &Value) -> Option<DepthStencilState> {
    d.is_object().then(|| DepthStencilState {
        format: name(&d["format"]),
        depth_write_enabled: Some(d["depthWriteEnabled"].as_bool().unwrap_or(false)),
        depth_compare: Some(maybe(&d["depthCompare"]).unwrap_or(CompareFunction::Always)),
        stencil: StencilState {
            front: stencil_face(&d["stencilFront"]),
            back: stencil_face(&d["stencilBack"]),
            read_mask: int(&d["stencilReadMask"], 0xffff_ffff) as u32,
            write_mask: int(&d["stencilWriteMask"], 0xffff_ffff) as u32,
        },
        bias: DepthBiasState {
            constant: d["depthBias"].as_f64().unwrap_or(0.0) as i32,
            slope_scale: d["depthBiasSlopeScale"].as_f64().unwrap_or(0.0) as f32,
            clamp: d["depthBiasClamp"].as_f64().unwrap_or(0.0) as f32,
        },
    })
}

pub fn multisample(m: &Value) -> MultisampleState {
    MultisampleState {
        count: int(&m["count"], 1) as u32,
        mask: int(&m["mask"], 0xffff_ffff),
        alpha_to_coverage_enabled: m["alphaToCoverageEnabled"].as_bool().unwrap_or(false),
    }
}
