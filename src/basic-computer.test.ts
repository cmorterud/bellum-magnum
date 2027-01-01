import { afterEach, describe, expect, it, vi } from "vitest";
import { basicComputer, findBasicComputer, foundTooSlow, foundWeakPhone } from "./basic-computer";
import { isBasicChip } from "./graphics-chips";
import { AutoQuality } from "./graphics-quality";
import { lightBattle } from "./light-battle";
import { SaveStore, saveKeys } from "./save-store";
import { lighterField } from "./site/heavy-warning";
import { fieldById, fields, lightSize, sizeIn } from "./site/catalogue";
import { ChoiceStore, deployQuery } from "./site/choices";

const d3d = (maker: string, chip: string) => `ANGLE (${maker}, ${chip} Direct3D11 vs_5_0 ps_5_0, D3D11)`;
const browser = (entries: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(entries));
  return new SaveStore(() => ({
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  }));
};
const none = () => new URLSearchParams();

afterEach(() => {
  vi.unstubAllGlobals();
  findBasicComputer(none(), true);
});

describe("a basic computer", () => {
  it("is one whose graphics chip real battles ran slowly on, or an older one", () => {
    for (const name of [
      d3d("Intel", "Intel(R) Graphics (0x0000A7AB)"),
      d3d("AMD", "AMD Radeon(TM) Graphics (0x0000164C)"),
      "ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL ES 3.2)",
      d3d("Intel", "Intel(R) HD Graphics 520 (0x00001916)"),
      d3d("Intel", "Intel(R) Iris(R) Xe Graphics (0x00009A49)"),
      "ANGLE (Intel Inc., Intel(R) Iris(TM) Plus Graphics 640, OpenGL 4.1)",
      d3d("AMD", "AMD Radeon(TM) Vega 8 Graphics (0x000015DD)"),
      "ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2)",
      "Adreno (TM) 710",
      "ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)",
      "PowerVR Rogue GE8320",
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    ])
      expect(isBasicChip(name), name).toBe(true);
  });

  it("is no good machine, and nothing it can't name", () => {
    for (const name of [
      "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)",
      "Apple GPU",
      "Adreno (TM) 740",
      "Mali-G715-Immortalis MC11",
      "Brave",
      "",
      d3d("Intel", "Intel(R) Graphics (0x00007D67)"),
      d3d("Intel", "Intel(R) UHD Graphics 770 (0x00004680)"),
      d3d("Intel", "Intel(R) Arc(TM) A770 Graphics (0x000056A0)"),
      d3d("AMD", "AMD Radeon Graphics (0x000015BF)"),
      d3d("AMD", "AMD Radeon RX 7900 XTX (0x0000744C)"),
      d3d("AMD", "Radeon RX Vega 64 (0x0000687F)"),
      d3d("NVIDIA", "NVIDIA GeForce GTX 1080 Ti (0x00001B06)"),
      d3d("NVIDIA", "NVIDIA GeForce RTX 3050 (0x00002584)"),
      "ANGLE (Qualcomm, Snapdragon(R) X Elite - Qualcomm(R) Adreno(TM) GPU Direct3D11 vs_5_0 ps_5_0, D3D11)",
    ])
      expect(isBasicChip(name), name).toBe(false);
  });

  it("is an Intel Mac in Safari, which calls every Mac's chip the same but can't draw what Apple's own can", () => {
    expect(isBasicChip("Apple GPU", ["EXT_color_buffer_float", "WEBGL_compressed_texture_s3tc"])).toBe(true);
    expect(isBasicChip("Apple GPU", ["WEBGL_compressed_texture_astc", "WEBGL_compressed_texture_s3tc"])).toBe(false);
    // A browser that tells nothing says nothing of the chip.
    expect(isBasicChip("Apple GPU", [])).toBe(false);
    expect(isBasicChip("ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)", ["EXT_color_buffer_float"])).toBe(false);
  });

  it("is asked again where an older version of the game took it for an able one", async () => {
    const started: { onmessage?: (e: { data: boolean }) => void }[] = [];
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          started.push(this);
        }
      },
    );
    const store = browser({ [saveKeys.chip]: "able" });
    findBasicComputer(none(), false, store);
    started[0].onmessage!({ data: false });
    await basicComputer.known;
    expect(basicComputer.on).toBe(false);
    findBasicComputer(none(), false, store);
    expect(started).toHaveLength(1);
  });

  it("is looked up once, by a worker, and remembered", async () => {
    const started: { onmessage?: (e: { data: boolean }) => void }[] = [];
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          started.push(this);
        }
      },
    );
    const store = browser();
    findBasicComputer(none(), false, store);
    expect(basicComputer.on).toBe(false);
    started[0].onmessage!({ data: true });
    await basicComputer.known;
    expect(basicComputer.on).toBe(true);
    findBasicComputer(none(), false, store);
    expect(basicComputer.on).toBe(true);
    expect(started).toHaveLength(1);
    // Scripted browsers draw without a chip, and test the game as it is; the address has the last word.
    findBasicComputer(none(), true, store);
    expect(basicComputer.on).toBe(false);
    findBasicComputer(new URLSearchParams("chip=basic"), true, store);
    expect(basicComputer.on).toBe(true);
  });

  it("is a weak phone by its chip or a far too slow battle, and not because its picture was made plainer", async () => {
    const started: { onmessage?: (e: { data: boolean }) => void }[] = [];
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          started.push(this);
        }
      },
    );
    const ask = async (store: SaveStore, chip?: boolean) => {
      findBasicComputer(none(), false, store, true);
      if (chip !== undefined) started.at(-1)!.onmessage!({ data: chip });
      await basicComputer.known;
      return { on: basicComputer.on, weakPhone: basicComputer.weakPhone };
    };
    const slow = browser();
    expect(await ask(slow, true)).toEqual({ on: true, weakPhone: true });
    expect(await ask(slow)).toEqual({ on: true, weakPhone: true });
    // An iPhone held to 30 frames a second: its chip is asked about once more, and is a good one.
    const held = browser({ [saveKeys.chip]: "basic" });
    expect(await ask(held, false)).toEqual({ on: true, weakPhone: false });
    expect(held.get(saveKeys.chip)).toBe("basic");
    expect(await ask(held)).toEqual({ on: true, weakPhone: false });
    expect(started).toHaveLength(2);
    foundWeakPhone(held);
    expect(basicComputer.weakPhone).toBe(true);
    expect(await ask(held)).toEqual({ on: true, weakPhone: true });
    // A computer is never one.
    findBasicComputer(none(), false, slow, false);
    expect(basicComputer).toMatchObject({ on: true, weakPhone: false });
  });

  it("holds nobody up when no answer comes", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", class {});
    findBasicComputer(none(), false, browser());
    await vi.advanceTimersByTimeAsync(1500);
    await basicComputer.known;
    expect(basicComputer.on).toBe(false);
    vi.useRealTimers();
  });

  it("shows itself in a battle that stays slow at the lowest level", () => {
    const play = (ms: number) => {
      const auto = new AutoQuality();
      for (let i = 0; i < 6000 && !auto.done; i++) auto.frame(ms);
      return auto;
    };
    expect(play(34)).toMatchObject({ quality: "low", done: true, tooSlow: true });
    expect(play(22)).toMatchObject({ quality: "low", done: true, tooSlow: false });
    expect(play(16)).toMatchObject({ quality: "high", done: true, tooSlow: false });
    // So slow that every frame is as long as a freeze; but a freeze now and then says nothing.
    expect(play(450)).toMatchObject({ quality: "low", done: true, tooSlow: true });
    const fine = new AutoQuality();
    for (let i = 0; i < 6000 && !fine.done; i++) fine.frame(i % 50 < 2 ? 400 : 16);
    expect(fine.quality).toBe("high");
    const store = browser({ [saveKeys.chip]: "able" });
    foundTooSlow(store);
    expect(store.get(saveKeys.chip)).toBe("basic");
  });
});

describe("where a basic computer starts", () => {
  it("is the light battle for a newcomer, and the smallest of any other battlefield", () => {
    const choices = new ChoiceStore(none(), browser());
    expect(choices.now).toMatchObject({ field: { id: "spring-offensive" }, size: 40 });
    choices.lighten();
    expect(choices.now).toMatchObject({ field: { id: lightBattle.map }, size: 6 });
    for (const field of fields) {
      choices.set({ field: field.id });
      expect(choices.now.size, field.id).toBe(field.sizes[0]);
      expect(lightSize(field)).toBeLessThanOrEqual(sizeIn(field, "default"));
    }
    choices.set({ field: "spring-offensive" });
    expect(deployQuery(choices.now).get("teamSize")).toBe("16");
  });

  it("gives way to whatever he picks", () => {
    const picked = new ChoiceStore(none(), browser());
    picked.set({ field: "verdun" });
    picked.lighten();
    expect(picked.now).toMatchObject({ field: { id: "verdun" }, size: 12 });
    // The full battle is named too: without a size the address would mean the smallest.
    picked.set({ size: fieldById("verdun")!.size });
    expect(deployQuery(picked.now).get("teamSize")).toBe("40");
    for (const [search, entries] of [
      ["map=verdun", {}],
      ["", { [saveKeys.lastMap]: "verdun" }],
    ] as const) {
      const choices = new ChoiceStore(new URLSearchParams(search), browser(entries));
      choices.lighten();
      expect(choices.now.field.id).toBe("verdun");
    }
  });

  it("is offered another light battlefield in place of a heavy one than the last he played", () => {
    expect(lighterField(null).id).toBe(lightBattle.map);
    expect(lighterField("verdun").id).toBe(lightBattle.map);
    const other = lighterField(lightBattle.map);
    expect(other).toMatchObject({ weight: "light" });
    expect(other.id).not.toBe(lightBattle.map);
  });
});
