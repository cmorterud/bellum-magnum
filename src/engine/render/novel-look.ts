// A trial: the comic look taken further, to a serious graphic novel
// (`?style=novel`, off for players). Where comic-look.ts changes how the scene
// is drawn, this changes what is drawn: buildings stand crooked and heavy, men
// are simpler and top-heavy (src/render/soldier-build.ts), shade is solid ink
// with hatching at its edge, and one strong colour is left on the page.

export const novelRules = {
  /** Metres of lean for each metre above the ground, and metres from one lean to the next. */
  lean: 0.17,
  leanEvery: 17,
  /** How much taller things stand, and how much narrower or wider walls grow on their way up. */
  tall: 0.2,
  /** Height the ground reaches: below it nothing moves. */
  ground: 0.6,
  /** Hatching lines to the metre, a metre from the eye. */
  hatch: 230,
  /** How dark the picture is before it is solid ink, and where the ink is gone. */
  black: [0.07, 0.17],
};

const f = (n: number) => n.toFixed(4);

/** Bends what the engine's own vertex text places: goes before getPosition. What sits close to the eye (his rifle) keeps its shape. */
export const novelWarp = (vertex: string) =>
  vertex
    .replace(
      "vec4 evalWorldPosition(",
      `uniform vec3 view_position;
vec3 bmNovelBend(vec3 p) {
  float up = max(p.y - ${f(novelRules.ground)}, 0.0);
  vec2 q = p.xz * ${f((Math.PI * 2) / novelRules.leanEvery)};
  vec2 lean = vec2(sin(q.x + 1.7 * sin(q.y * 0.61)), sin(q.y * 1.13 + 1.3 * sin(q.x * 0.47) + 2.0));
  float close = smoothstep(1.1, 1.9, distance(p, view_position));
  // Next to nothing low down, where the ground itself rises and men stand on it.
  up = up * up / (up + 2.2);
  float reach = min(up, 9.0) + 0.35 * max(up - 9.0, 0.0);
  p.xz += lean * reach * ${f(novelRules.lean)} * close;
  p.y += min(up, 14.0) * ${f(novelRules.tall)} * close;
  return p;
}
vec4 evalWorldPosition(`,
    )
    .replace(
      "\treturn posW;\n}\nvec4 getPosition",
      `	#if !defined(SKIN) && !defined(BATCH) && !defined(SCREENSPACE)
		posW.xyz = bmNovelBend(posW.xyz);
	#endif
	return posW;
}
vec4 getPosition`,
    );

const hatchGLSL = `
// Pen strokes laid on the thing itself, as many to the picture at any distance.
float bmHatch(float amount) {
  float away = max(distance(vPositionW, view_position), 0.6), size = exp2(floor(log2(away)));
  float at = dot(vPositionW, vec3(0.62, 1.0, 0.62)) * ${f(novelRules.hatch)} / 4.0 / size;
  float wobble = 0.35 * sin(dot(vPositionW, vec3(3.1, 1.7, -2.3)));
  float stroke = abs(fract(at + wobble) - 0.5) * 2.0, soft = max(fwidth(at) * 2.0, 0.05);
  return smoothstep(amount - soft, amount + soft, stroke);
}
`;
export const novelLambert = `${hatchGLSL}
float getLightDiffuse(vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm) {
	float lit = max(dot(normalize(mix(dVertexNormalW, worldNormal, 0.15)), -lightDirNorm), 0.0);
	float full = smoothstep(0.42, 0.46, lit), some = smoothstep(0.03, 0.07, lit);
	// The ground, and what he holds, take a plain wash: strokes on them swim.
	float plain = max(smoothstep(0.55, 0.75, dVertexNormalW.y), 1.0 - smoothstep(1.3, 1.8, distance(vPositionW, view_position)));
	return max(full, some * mix(bmHatch(1.0 - lit / 0.42), 0.45, plain)) * 0.95;
}
`;
