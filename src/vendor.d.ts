declare module "ammojs-typed/wasm" {
  const createAmmo: (this: unknown, options?: { locateFile?: (file: string) => string }) => Promise<any>;
  export default createAmmo;
}
