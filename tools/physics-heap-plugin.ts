// sync-ammo is Bullet compiled to JavaScript with a heap that cannot grow:
// 64 MB unless its module object asks for more, and that object is a private
// `{}` inside the file. Spring Offensive's ground alone takes 40 MB of it, and
// a few minutes of shell craters took the rest ("Aborted(OOM)", the game loop
// dead). Zeroed pages cost nothing until they are touched.
export const physicsHeapBytes = 256 * 1024 * 1024;
export function physicsHeapPlugin() {
  return {
    name: "physics-heap",
    transform(code: string, id: string) {
      if (!/sync-ammo[\\/]dist[\\/]ammo\.module\.js/.test(id)) return null;
      const opening = "const t={};";
      if (!code.startsWith(opening))
        throw new Error("sync-ammo changed shape: set its INITIAL_MEMORY another way (tools/physics-heap-plugin.ts)");
      return { code: `const t={INITIAL_MEMORY:${physicsHeapBytes}};` + code.slice(opening.length), map: null };
    },
  };
}
