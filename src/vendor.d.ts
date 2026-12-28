declare module "ammojs-typed/wasm" {
  const createAmmo: (
    this: unknown,
    options?: {
      locateFile?: (file: string) => string;
      instantiateWasm?: (imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) => object;
    },
  ) => Promise<any>;
  export default createAmmo;
}
