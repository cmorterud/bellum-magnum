// The engine heads every program with what the visitor's graphics chip and
// computer can do. The list (src/program-list.json) was recorded on Linux
// with a chip that can do everything: elsewhere, and on every Mac, its
// programs were nobody's, and the battle waited behind them for its own (7 s
// on a GitHub Mac, 2026-12-30).
import type { ProgramText } from "./program-list";

export interface Chip {
  floatFilterable: boolean;
  floatRenderable: boolean;
  colorAttachments: number;
  /** As the engine names it, or nothing for one it doesn't know. */
  platforms: string[];
  /** On a Mac, an iPhone or an iPad the engine leaves out the outputs that a program declares and never writes to. */
  usedOutputsOnly: boolean;
}

/** Asks as the engine does (its GraphicsDevice and platform). Read by tools/load-profile.mjs in the page, so it stands alone. */
export function chipOf(gl: WebGL2RenderingContext, userAgent: string): Chip {
  return {
    floatFilterable: !!gl.getExtension("OES_texture_float_linear"),
    floatRenderable: !!gl.getExtension("EXT_color_buffer_float"),
    colorAttachments: gl.getParameter(gl.MAX_COLOR_ATTACHMENTS) as number,
    platforms: /android/i.test(userAgent)
      ? ["MOBILE", "ANDROID"]
      : /ip(?:[ao]d|hone)/i.test(userAgent)
        ? ["MOBILE", "IOS"]
        : /windows|mac os|linux|cros/i.test(userAgent)
          ? ["DESKTOP"]
          : [],
    usedOutputsOnly: /ip(?:[ao]d|hone)|mac os/i.test(userAgent) && !/android|windows/i.test(userAgent),
  };
}

/** As the engine's preprocessor does it: an output that is named once is only declared. The first one always stays. */
function withoutUnusedOutputs(text: string) {
  const named: string[] = text.match(/pcFragColor[1-8]\b/g) ?? [];
  const unused = new Set(named.filter((name) => named.indexOf(name) === named.lastIndexOf(name)));
  return text
    .split("\n")
    .filter((line) => !unused.has(/pcFragColor[1-8]\b/.exec(line)?.[0] ?? ""))
    .join("\n");
}

/** The program as the engine writes it for this chip. */
export function fitted({ vertex, fragment, attributes }: ProgramText, chip: Chip): ProgramText {
  const fit = (text: string) =>
    text
      .split("\n")
      .flatMap((line) => {
        if (line === "#define PLATFORM_DESKTOP") return chip.platforms.map((name) => `#define PLATFORM_${name}`);
        if (line === "#define CAPS_TEXTURE_FLOAT_FILTERABLE" && !chip.floatFilterable) return [];
        if (line === "#define CAPS_TEXTURE_FLOAT_RENDERABLE" && !chip.floatRenderable) return [];
        const attachment = /^(?:#define (?:COLOR_ATTACHMENT|outType)_|layout\(location = \d+\) out highp outType_)(\d+)\b/.exec(line);
        return attachment && Number(attachment[1]) >= chip.colorAttachments ? [] : [line];
      })
      .join("\n");
  const drawn = fit(fragment);
  return { vertex: fit(vertex), fragment: chip.usedOutputsOnly ? withoutUnusedOutputs(drawn) : drawn, attributes };
}
