import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SaveStore, isSaveKey, migrateSave, saveKeys, saveVersion, saveVersionKey, savedEntries } from "./save-store";

class MemoryStorage {
  items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key(i: number) {
    return [...this.items.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.items.set(k, String(v));
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}
const blocked = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

describe("save store", () => {
  it("never throws when the browser blocks storage", () => {
    const store = new SaveStore(() => blocked);
    expect(store.get(saveKeys.career)).toBeNull();
    expect(() => store.set(saveKeys.career, "x")).not.toThrow();
    expect(() => store.remove(saveKeys.career)).not.toThrow();
    expect(store.flag(saveKeys.tanks, true)).toBe(true);
    const throwing = new SaveStore(() => {
      throw new Error("SecurityError");
    });
    expect(throwing.available).toBe(false);
    expect(throwing.get(saveKeys.lastMap)).toBeNull();
    expect(migrateSave(throwing)).toBe(0);
  });

  it("reads flags and JSON", () => {
    const store = new SaveStore(() => new MemoryStorage());
    const mem = new MemoryStorage();
    const s = new SaveStore(() => mem);
    s.setFlag(saveKeys.rain, false);
    expect(s.flag(saveKeys.rain, true)).toBe(false);
    s.setJson(saveKeys.side, { ypres: "red" });
    expect(s.json<Record<string, string>>(saveKeys.side)).toEqual({ ypres: "red" });
    mem.setItem(saveKeys.side, "{broken");
    expect(s.json(saveKeys.side)).toBeUndefined();
    expect(store.flag(saveKeys.tanks, false)).toBe(false);
  });

  it("stamps a browser from before versions and runs each step once, in order", () => {
    const mem = new MemoryStorage();
    mem.setItem(saveKeys.career, "{}");
    const store = new SaveStore(() => mem);
    expect(migrateSave(store)).toBe(saveVersion);
    expect(mem.getItem(saveVersionKey)).toBe(String(saveVersion));
    expect(mem.getItem(saveKeys.career)).toBe("{}");

    const ran: number[] = [];
    const steps = [() => ran.push(0), () => ran.push(1), () => ran.push(2)];
    mem.setItem(saveVersionKey, "1");
    expect(migrateSave(store, steps, 3)).toBe(3);
    expect(ran).toEqual([1, 2]);
    expect(migrateSave(store, steps, 3)).toBe(3);
    expect(ran).toEqual([1, 2]);
  });

  it("stops at a failing step and tries it again next time", () => {
    const mem = new MemoryStorage();
    const store = new SaveStore(() => mem);
    let fail = true;
    const steps = [
      () => {},
      () => {
        if (fail) throw new Error("bad entry");
      },
    ];
    expect(migrateSave(store, steps, 2)).toBe(1);
    fail = false;
    expect(migrateSave(store, steps, 2)).toBe(2);
  });

  it("leaves a newer browser's entries alone", () => {
    const mem = new MemoryStorage();
    mem.setItem(saveVersionKey, "9");
    expect(migrateSave(new SaveStore(() => mem))).toBe(9);
    expect(mem.getItem(saveVersionKey)).toBe("9");
  });

  it("lists only the game's own entries", () => {
    const mem = new MemoryStorage();
    mem.setItem(saveKeys.career, "{}");
    mem.setItem("map-editor:ypres", "{}");
    mem.setItem("someone-elses-key", "x");
    expect(Object.keys(savedEntries(mem)).sort()).toEqual([saveKeys.career, "map-editor:ypres"].sort());
  });

  // Every localStorage key goes through the store and is listed in saveKeys.
  it("is the only code that touches localStorage, and every stored key is listed", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".ts") && !path.endsWith(".test.ts") && !path.endsWith(".d.ts")) files.push(path);
      }
    };
    walk(join(__dirname));
    const direct = files.filter((f) => !f.endsWith("save-store.ts") && /\blocalStorage\s*[.[]/.test(readFileSync(f, "utf8")));
    expect(direct, "use saveStore (src/save-store.ts) instead of localStorage").toEqual([]);
    const literals = files.flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(/(?:getItem|setItem|removeItem)\(\s*"([^"]+)"/g)].map((m) => `${f}: ${m[1]}`),
    );
    expect(literals, "store keys through saveKeys, not string literals").toEqual([]);
    for (const key of Object.values(saveKeys)) expect(isSaveKey(key)).toBe(true);
  });
});
