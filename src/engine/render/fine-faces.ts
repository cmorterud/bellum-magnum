/**
 * The vertex alpha of a face too small for its shadow to be seen: one brick, a
 * window bar. An opaque material has no other use for it. The merged shadow
 * shapes (shadow-proxies.ts) leave such faces out: what they lie on casts.
 */
export const fineFace = 0.5;
