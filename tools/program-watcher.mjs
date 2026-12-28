// Runs in a page before its own code: keeps the text of every program (shader)
// it links, in the order it asks, in window.__programs.
export const programWatcher = `(() => {
  const gl = WebGL2RenderingContext.prototype, { shaderSource, attachShader, bindAttribLocation, linkProgram } = gl;
  const texts = new WeakMap(), parts = new WeakMap(), linked = (window.__programs = []);
  const partsOf = (program) => parts.get(program) ?? (parts.set(program, { texts: [], attributes: {} }), parts.get(program));
  gl.shaderSource = function (shader, text) { texts.set(shader, text); return shaderSource.call(this, shader, text); };
  gl.attachShader = function (program, shader) { partsOf(program).texts.push(texts.get(shader)); return attachShader.call(this, program, shader); };
  gl.bindAttribLocation = function (program, at, name) { partsOf(program).attributes[name] = at; return bindAttribLocation.call(this, program, at, name); };
  gl.linkProgram = function (program) {
    const { texts: [vertex, fragment], attributes } = partsOf(program);
    linked.push({ vertex, fragment, attributes: { ...attributes } });
    return linkProgram.call(this, program);
  };
})()`;
