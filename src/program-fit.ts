// The engine heads every program with what the visitor's graphics chip and
// computer can do. The list (src/program-list.json) was recorded on a desktop
// chip that can do everything: on another its programs were nobody's, and the
// battle waited behind them for its own (7 s on a GitHub Mac, 2026-12-30).
import type { ProgramText } from "./program-list";

export interface Chip {
  floatFilterable: boolean;
  floatRenderable: boolean;
  colorAttachments: number;
  /** As the engine names it, or nothing for one it doesn't know. */
  platforms: string[];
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
  };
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
  return { vertex: fit(vertex), fragment: fit(fragment), attributes };
}
