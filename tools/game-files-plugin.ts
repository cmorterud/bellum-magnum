// The website fetches the game's files while a visitor reads, so Deploy finds
// them already here (src/site/launch.ts prefetchGame). File names carry a hash
// that only the finished build knows, so this writes the list into each page
// that boots the website, as <script type="application/json" id="game-files">.
interface Chunk {
  type: string;
  fileName: string;
  facadeModuleId?: string | null;
  imports?: string[];
  viteMetadata?: { importedCss?: Set<string>; importedAssets?: Set<string> };
}

/** The game's entry chunk and everything it imports before it can start. */
export function gameFiles(bundle: Record<string, Chunk>, entry = "/src/main.ts"): string[] {
  const main = Object.values(bundle).find((c) => c.type === "chunk" && c.facadeModuleId?.replace(/\\/g, "/").endsWith(entry));
  if (!main) return [];
  const files = new Set<string>(),
    waiting = [main.fileName];
  while (waiting.length) {
    const file = waiting.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    const chunk = bundle[file];
    for (const css of chunk?.viteMetadata?.importedCss ?? []) files.add(css);
    // The physics engine; pictures and fonts can wait for whoever shows them.
    for (const asset of chunk?.viteMetadata?.importedAssets ?? []) if (asset.endsWith(".wasm")) files.add(asset);
    waiting.push(...(chunk?.imports ?? []));
  }
  return [...files];
}

export function gameFilesPlugin() {
  return {
    name: "game-files",
    apply: "build" as const,
    transformIndexHtml: {
      order: "post" as const,
      handler(html: string, ctx: { bundle?: unknown }) {
        if (!ctx.bundle || !html.includes('id="game"')) return html;
        const files = gameFiles(ctx.bundle as Record<string, Chunk>);
        if (!files.length) throw Error("The game's chunk is missing from the build, so the website can't fetch it ahead");
        return html.replace("</body>", `  <script type="application/json" id="game-files">${JSON.stringify(files)}</script>\n  </body>`);
      },
    },
  };
}
