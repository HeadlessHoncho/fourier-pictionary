const fs = require("fs");
const path = require("path");

const wasmPath = path.join(__dirname, "target", "wasm32-unknown-unknown", "release", "fourier_engine.wasm");
const wasm = fs.readFileSync(wasmPath);
const b64 = wasm.toString("base64");
const js = `/* Compiled from engine/src/lib.rs. The page instantiates this directly so it works from a file. */
const ENGINE_B64 = ${JSON.stringify(b64)};
let engineExports = null;

function startEngine() {
  if (engineExports) return Promise.resolve(true);
  if (startEngine.pending) return startEngine.pending;
  startEngine.pending = (async () => {
    const binary = Uint8Array.from(atob(ENGINE_B64), (char) => char.charCodeAt(0));
    const { instance } = await WebAssembly.instantiate(binary, {});
    engineExports = instance.exports;
    return true;
  })().catch(() => false);
  return startEngine.pending;
}

function engineCopy(rgba, width, height, build) {
  if (!engineExports) return null;
  const pointer = engineExports.input_buffer(rgba.length);
  new Uint8Array(engineExports.memory.buffer, pointer, rgba.length).set(rgba);
  const outPointer = build(width, height);
  const outLength = engineExports.output_len();
  return new Uint8Array(engineExports.memory.buffer, outPointer, outLength).slice();
}

function engineBuildCircles(rgba, width, height) {
  if (!engineExports) return null;
  return engineCopy(rgba, width, height, engineExports.build_circles);
}

function engineBuildDrawing(rgba, width, height) {
  if (!engineExports) return null;
  return engineCopy(rgba, width, height, engineExports.build_drawing);
}
`;
fs.writeFileSync(path.join(__dirname, "..", "resources", "engine.js"), js);
console.log("engine.js", wasm.length, "bytes");
