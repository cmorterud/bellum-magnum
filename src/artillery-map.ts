import { artillerySector, artillerySectors } from "./artillery-sectors";
import { artilleryRules, artilleryTargetReason, artilleryUncertainty, mapCallRules, sidePosts } from "./artillery";
import { flareRules, flareTargetReason } from "./flares";
import { gasAgent, gasMap, gasStrikeReason, gasStrikeRules } from "./gas";
import { shellKinds, smokeShellRules, type ShellKind } from "./shell-kinds";
import type { MapDefinition } from "./map";

// What a click on the map asks for. Flares exist only on night maps; gas
// shells are an alternate artillery strike wherever artillery is offered.
export type MapCall = "shell" | ShellKind | "flare" | "gas" | FirePlanKind;
// What the battery can fire on this map, in the order F steps through it:
// the shells, flares at night, gas, then the fire plans (src/fire-plans.ts).
export function mapCalls(map: MapDefinition): MapCall[] {
  return ["shell", ...shellKinds, ...(map.night ? ["flare" as const] : []), ...(gasMap(map) ? ["gas" as const] : []), "sos", "lift"];
}
// The call's name on the map and the glasses.
export function mapCallName(map: MapDefinition, call: MapCall) {
  return call === "sos"
    ? "SOS BARRAGE"
    : call === "lift"
      ? "LIFTING BARRAGE"
      : call === "flare"
        ? "FLARE"
        : call === "gas"
          ? gasAgent(map).shells
          : call === "shrapnel"
            ? "SHRAPNEL"
            : call === "smoke"
              ? "SMOKE SHELLS"
              : "HIGH EXPLOSIVE";
}
export const mapCallKey = "KeyF";
export const callName = () => inputNames.pad?.call ?? mapCallKey.slice(3);
import { firePlanReason, firePlanRules, type FirePlanKind } from "./fire-plans";
import type { Game } from "./simulation";
import { playArea } from "./map";
import type { Vec } from "./engine/vec";
import { createTacticalRoutes, drawTacticalTerrain } from "./tactical-terrain";
import { hue, viewerOf } from "./team-colors";
import { allyMarks, drawAllyDot, fitCanvas, teammateColour } from "./ally-marks";
import { mapTraits } from "./map-traits";
import { aimName, clickName, inputNames } from "./input-names";

export class ArtilleryMap {
  open = false;
  private cursor = { x: 0.5, z: 0.5 };
  private panel = document.createElement("section");
  private heading = document.createElement("h2");
  private intro = document.createElement("p");
  private closeButton = document.createElement("button");
  private grid = document.createElement("div");
  private status = document.createElement("p");
  private marker = document.createElement("i");
  private you = document.createElement("i");
  private death = document.createElement("i");
  // Where the shells will fall around the chosen sector, and how far you can call them.
  private impact = document.createElement("i");
  private reach = document.createElement("i");
  private keys = document.createElement("p");
  private terrain = document.createElement("canvas");
  // Friendly soldiers (src/ally-marks.ts), so a fire mission can be called
  // clear of your own men; sized when the map opens.
  private allies = document.createElement("canvas");
  private alliesSize = { width: 0, height: 0 };
  private terrainRevision = -1;
  private shortcut = "Q";
  private targeting = true;
  private mode: MapCall = "shell";
  private modeButton = document.createElement("button");
  private buttons: HTMLButtonElement[] = [];
  private exerciseMarker?: SVGGElement;
  private exerciseIntro = false;
  private flagMarkers: { id: string; dot: Element }[] = [];
  // Drawn over the map after each update, such as the gas front.
  decorate?: (grid: HTMLElement) => void;
  constructor(
    private game: () => Game,
    private call: (target: Vec & { area: true }, kind: MapCall) => void,
    private exerciseTarget?: () => { at: Vec; mode?: "shell" | "gas"; gridExercise?: boolean } | undefined,
    private deathLocation?: () => Vec | undefined,
  ) {
    this.panel.id = "tactical-map";
    this.panel.className = "hidden";
    this.panel.setAttribute("aria-label", "Artillery tactical map");
    this.grid.className = "tactical-grid";
    this.marker.className = "map-cursor";
    this.you.className = "map-you";
    this.you.title = "Your position";
    this.impact.className = "map-impact";
    this.reach.className = "map-reach";
    this.keys.className = "map-keys";
    this.death.className = "map-death";
    this.death.textContent = "×";
    this.death.title = "Last death location";
    this.death.setAttribute("aria-label", "Last death location");
    this.closeButton.onclick = () => this.close();
    this.modeButton.className = "map-mode";
    this.modeButton.onclick = () => this.toggleMode();
    this.panel.append(this.heading, this.intro, this.modeButton, this.grid, this.status, this.keys, this.closeButton);
    document.getElementById("ui")!.append(this.panel);
  }
  setShortcut(key: string) {
    this.shortcut = key;
    this.closeButton.textContent = `${key} / ${inputNames.pad ? aimName() : "RIGHT CLICK"} · ${this.targeting ? "CANCEL" : "CLOSE"}`;
    if (this.open) this.describeKeys();
  }
  // The three things you can do with the map open, spelled out in key caps.
  private describeKeys() {
    const cap = (k: string) => {
      const b = document.createElement("kbd");
      b.textContent = k;
      return b;
    };
    const text = (t: string) => {
      const s = document.createElement("span");
      s.textContent = t;
      return s;
    };
    this.keys.hidden = !this.targeting;
    if (!this.targeting) return;
    const verb =
      this.mode === "flare" ? "SEND A FLARE" : this.mode === "shell" ? "FIRE" : `FIRE ${mapCallName(this.game().map, this.mode)}`;
    // Cancel has its own button below; this row says how to fire.
    const parts: Node[] = [cap(clickName()), text(` A SECTOR TO ${verb}`)];
    const modes = this.modes(),
      next = modes[(modes.indexOf(this.mode) + 1) % modes.length];
    if (modes.length > 1) parts.push(text("   "), cap(callName()), text(` ${mapCallName(this.game().map, next)} INSTEAD`));
    this.keys.replaceChildren(...parts);
  }
  close() {
    this.open = false;
    if (this.panel.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.panel.classList.add("hidden");
  }
  private modes(): MapCall[] {
    return mapCalls(this.game().map);
  }
  // Step the map through what it can call: high explosive, shrapnel, smoke,
  // gas shells, and flares at night.
  toggleMode() {
    const modes = this.modes();
    if (!this.open || modes.length < 2) return;
    this.mode = modes[(modes.indexOf(this.mode) + 1) % modes.length];
    this.describe();
    this.update();
  }
  private describe() {
    const g = this.game(),
      artillery = g.map.artillery !== false,
      flare = this.mode === "flare",
      gas = this.mode === "gas";
    this.heading.textContent = !artillery
      ? "FORT VAUX · FLOOR PLAN"
      : flare
        ? "FLARE · CHOOSE A SECTOR"
        : this.mode !== "shell"
          ? `${mapCallName(g.map, this.mode)} · CHOOSE A SECTOR`
          : "ARTILLERY · CHOOSE A SECTOR";
    this.exerciseIntro = false;
    this.intro.textContent = !artillery
      ? "Barracks, service gallery, cistern, breached court and east casemate. Battle continues."
      : flare
        ? `Lights about ${flareRules.radius} m of ground for ${flareRules.burnTicks / 30} seconds. Its own cooldown. Battle continues.`
        : gas
          ? `${gasStrikeRules.shells} shells over the same ground as a fire mission, each leaving a low cloud about ${gasStrikeRules.radius * 2} m across for ${gasStrikeRules.lifetime / 30} seconds, drifting slowly along the front. It harms anyone unmasked, your own side too. Uses the artillery cooldown. Battle continues.`
          : this.mode === "sos"
            ? `Your red SOS light: the guns box no man's land in front of your line, on the stretch you stand behind, for ${firePlanRules.sos.seconds} seconds. Click anywhere to fire it. Uses the artillery cooldown. Battle continues.`
            : this.mode === "lift"
              ? `A barrage that starts on the line you pick and walks toward the enemy ${firePlanRules.lift.liftMetres} m every ${firePlanRules.lift.liftTicks / 30} seconds, ${firePlanRules.lift.lifts} lifts. Your side's soldiers follow ${firePlanRules.lift.followGap} m behind it. Uses the artillery cooldown. Battle continues.`
              : this.mode === "shrapnel"
                ? "Shells burst in the air over the sector: deadly to men in the open, little to men under cover, and no craters. Uses the artillery cooldown. Battle continues."
                : this.mode === "smoke"
                  ? `${artilleryRules.shellCount} smoke shells lay a screen across the sector for ${smokeShellRules.lifetime / 30} seconds. They harm no one. Uses the artillery cooldown. Battle continues.`
                  : "Broad coordinates, imperfect fire. Battle continues.";
    const modes = this.modes(),
      next = modes[(modes.indexOf(this.mode) + 1) % modes.length];
    this.modeButton.hidden = modes.length < 2;
    this.modeButton.textContent = `${callName()} · SWITCH TO ${next === "shell" ? "HIGH EXPLOSIVE" : mapCallName(g.map, next)}`;
    this.modeButton.setAttribute("aria-pressed", String(this.mode !== "shell"));
    this.describeKeys();
  }
  toggle() {
    if (this.open) {
      this.close();
      return;
    }
    const g = this.game(),
      p = g.localPlayer;
    if (p.hp <= 0) return;
    const artillery = (this.targeting = g.map.artillery !== false);
    this.panel.setAttribute("aria-label", artillery ? "Artillery tactical map" : "Fort floor plan");
    if (!this.modes().includes(this.mode)) this.mode = "shell";
    this.describe();
    this.status.hidden = !artillery;
    this.setShortcut(this.shortcut);
    this.open = true;
    this.panel.style.setProperty("--tactical-aspect", String(playArea(g.map).width / playArea(g.map).depth));
    const sectors = artillery ? artillerySectors(g.map) : [];
    this.grid.replaceChildren();
    this.grid.style.gridTemplateColumns = `repeat(${Math.ceil(playArea(g.map).width / 16)}, 1fr)`;
    this.grid.style.aspectRatio = `${playArea(g.map).width} / ${playArea(g.map).depth}`;
    this.terrain.className = "tactical-terrain";
    this.terrainRevision = -1;
    this.grid.append(this.terrain);
    this.buttons = sectors.map((s) => {
      const b = document.createElement("button");
      b.textContent = s.name;
      b.setAttribute("aria-label", `Call artillery sector ${s.name}`);
      b.onclick = () => this.select(s);
      this.grid.append(b);
      return b;
    });
    const svg = createTacticalRoutes(g.map, viewerOf(g));
    this.flagMarkers = [];
    if (g.scoring === "domination")
      for (const s of g.sectors) {
        const dot = document.createElementNS(svg.namespaceURI, "circle");
        dot.setAttribute("cx", String(s.x + playArea(g.map).width / 2));
        dot.setAttribute("cy", String(s.z + playArea(g.map).depth / 2));
        dot.setAttribute("r", "2.2");
        dot.setAttribute("stroke", "#172324");
        dot.setAttribute("stroke-width", "0.4");
        const label = document.createElementNS(svg.namespaceURI, "text");
        label.setAttribute("x", String(s.x + playArea(g.map).width / 2));
        label.setAttribute("y", String(s.z + playArea(g.map).depth / 2 + 1));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("font-size", "3");
        label.setAttribute("fill", "#172324");
        label.textContent = s.id;
        svg.append(dot, label);
        if (s.name) {
          const name = document.createElementNS(svg.namespaceURI, "text");
          name.setAttribute("x", String(s.x + playArea(g.map).width / 2));
          name.setAttribute("y", String(s.z + playArea(g.map).depth / 2 + 4.3));
          name.setAttribute("text-anchor", "middle");
          name.setAttribute("font-size", "1.65");
          name.setAttribute("fill", "#172324");
          name.textContent = s.name;
          svg.append(name);
        }
        this.flagMarkers.push({ id: s.id, dot });
      }
    if (mapTraits(g.map).practice) {
      const mark = (this.exerciseMarker = document.createElementNS("http://www.w3.org/2000/svg", "g"));
      const ring = document.createElementNS(svg.namespaceURI, "circle");
      ring.setAttribute("r", "7");
      ring.setAttribute("fill", "none");
      ring.setAttribute("stroke", "#f3d16a");
      ring.setAttribute("stroke-width", ".8");
      const label = document.createElementNS(svg.namespaceURI, "text");
      label.setAttribute("y", "-9");
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("font-size", "2.3");
      label.setAttribute("fill", "#f8e9b2");
      label.textContent = "EXERCISE AREA";
      mark.append(ring, label);
      svg.append(mark);
    }
    this.allies.className = "map-allies";
    this.allies.setAttribute("aria-hidden", "true");
    this.grid.append(svg, this.allies, this.you);
    if (artillery) this.grid.append(this.reach, this.impact, this.marker);
    this.grid.append(this.death);
    const exercise = this.exerciseTarget?.();
    const focus = exercise?.mode && !exercise.gridExercise ? exercise.at : { x: p.x + Math.sin(p.yaw) * 45, z: p.z - Math.cos(p.yaw) * 45 };
    const area = playArea(g.map);
    const normalized = (v: number, span: number) => Math.max(0, Math.min(0.999, v / span + 0.5));
    this.cursor = { x: normalized(focus.x, area.width), z: normalized(focus.z, area.depth) };
    this.panel.classList.remove("hidden");
    // Measured once per opening; the map can't resize under an open panel
    // often enough to matter, and a resize re-measures on the next opening.
    this.alliesSize = { width: this.grid.clientWidth, height: this.grid.clientHeight };
    this.update();
  }
  move(e: MouseEvent, locked: boolean) {
    if (this.game().map.artillery === false) return;
    const bounds = this.grid.getBoundingClientRect();
    if (locked) {
      this.cursor.x += e.movementX / bounds.width;
      this.cursor.z += e.movementY / bounds.height;
    } else {
      this.cursor.x = (e.clientX - bounds.left) / bounds.width;
      this.cursor.z = (e.clientY - bounds.top) / bounds.height;
    }
    this.cursor.x = Math.max(0, Math.min(0.999, this.cursor.x));
    this.cursor.z = Math.max(0, Math.min(0.999, this.cursor.z));
    this.update();
  }
  /** A stick pushes the cursor by shares of the map. */
  steer(x: number, z: number) {
    if (this.game().map.artillery === false) return;
    this.cursor.x = Math.max(0, Math.min(0.999, this.cursor.x + x));
    this.cursor.z = Math.max(0, Math.min(0.999, this.cursor.z + z));
    this.update();
  }
  select(target?: Vec) {
    if (!this.open) return;
    const g = this.game();
    if (g.map.artillery === false) return;
    const selected = target ?? this.selected();
    const request = { x: selected.x, z: selected.z, area: true as const };
    if (this.reason(request)) {
      this.update();
      return;
    }
    this.call(request, this.mode);
    this.close();
  }
  private reason(target: Vec & { area: true }) {
    const g = this.game();
    if (this.mode === "sos" || this.mode === "lift") return firePlanReason(g, g.localPlayer, this.mode, target);
    return this.mode === "flare"
      ? flareTargetReason(g, g.localPlayer, target)
      : this.mode === "gas"
        ? gasStrikeReason(g, g.localPlayer, target)
        : artilleryTargetReason(g, g.localPlayer, target);
  }
  private selected() {
    const g = this.game();
    return artillerySector(g.map, {
      x: (this.cursor.x - 0.5) * playArea(g.map).width,
      z: (this.cursor.z - 0.5) * playArea(g.map).depth,
    });
  }
  update() {
    if (!this.open) return;
    const g = this.game(),
      p = g.localPlayer;
    if (p.hp <= 0 || g.phase !== "playing") {
      this.close();
      return;
    }
    const revision = g.map.destruction?.revision ?? 0;
    if (revision !== this.terrainRevision) {
      drawTacticalTerrain(this.terrain, g.map);
      this.terrainRevision = revision;
    }
    if (g.map.artillery !== false) {
      const sectors = artillerySectors(g.map),
        selected = this.selected();
      const exercise = this.exerciseTarget?.();
      const exerciseSector = exercise ? artillerySector(g.map, exercise.at).name : undefined;
      const exerciseMode = !!exercise && exercise.mode === this.mode;
      if (this.exerciseMarker) {
        const area = playArea(g.map);
        this.exerciseMarker.style.display = exercise && !exercise.gridExercise ? "" : "none";
        if (exercise)
          this.exerciseMarker.setAttribute("transform", `translate(${exercise.at.x + area.width / 2} ${exercise.at.z + area.depth / 2})`);
      }
      this.modeButton.classList.toggle("exercise-mode", !!exercise?.mode && !exerciseMode);
      if (exercise?.mode) {
        const shells = exercise.mode === "gas" ? "Gas Shells" : "Artillery";
        const intro = !exerciseMode
          ? `Switch to ${shells} with F or the button below.`
          : exercise.gridExercise
            ? `Find grid ${exerciseSector}. The letter is the column and the number is the row.`
            : `Click highlighted sector ${exerciseSector} to fire.`;
        if (this.intro.textContent !== intro) this.intro.textContent = intro;
        this.exerciseIntro = true;
      } else if (this.exerciseIntro) this.describe();
      this.buttons.forEach((b, i) => {
        const reason = this.reason({ ...sectors[i], area: true });
        // Keep unavailable cells in the mouse event path so right-click cancel
        // and cursor tracking work even over a dimmed sector.
        b.setAttribute("aria-disabled", String(!!reason));
        b.title =
          reason ??
          (this.mode === "flare"
            ? "Send a flare over this sector"
            : this.mode === "gas"
              ? "Fire gas shells into this sector"
              : this.mode === "shell"
                ? "Request broad sector"
                : `Fire ${mapCallName(g.map, this.mode).toLowerCase()} into this sector`);
        b.classList.toggle("selected", sectors[i].name === selected.name);
        b.classList.toggle("exercise-sector", exerciseMode && !exercise?.gridExercise && sectors[i].name === exerciseSector);
      });
      const flare = this.mode === "flare",
        gas = this.mode === "gas",
        reason = this.reason({ ...selected, area: true });
      const ready = Math.max(0, Math.ceil(((flare ? g.flares.readyAt[p.team] : g.artillery.readyAt[p.team]) - g.tick) / 30));
      const error = artilleryUncertainty(g, p, selected);
      this.status.textContent = flare
        ? `${selected.name} · ${reason ? reason + (ready ? ` · ${ready}s` : "") : "CLICK TO SEND A FLARE"} · light in ${flareRules.flightTicks / 30}s`
        : gas
          ? `${selected.name} · ${reason ? reason + (ready ? ` · ${ready}s` : "") : `CLICK TO FIRE ${gasAgent(g.map).shells}`} · cloud in ${gasStrikeRules.flightTicks / 30}s`
          : `${selected.name} · ${reason ? reason + (ready ? ` · ${ready}s` : "") : this.mode === "shell" ? "CLICK TO FIRE" : `CLICK TO FIRE ${mapCallName(g.map, this.mode)}`} · shells in ${artilleryRules.warning / 30}s · ${error === mapCallRules.blind ? "BLIND" : "OBSERVED"} ±${error}m drift + shell scatter`;
      this.status.classList.toggle("can-fire", !reason);
      // The circle the shells (or the gas, or the flare's light) will cover.
      const area = playArea(g.map);
      const radius = flare
        ? flareRules.radius
        : gas
          ? gasStrikeRules.shellScatter + gasStrikeRules.radius
          : artilleryRules.scatterRadius + error;
      this.impact.style.left = `${(selected.x / area.width + 0.5) * 100}%`;
      this.impact.style.top = `${(selected.z / area.depth + 0.5) * 100}%`;
      this.impact.style.width = `${((radius * 2) / area.width) * 100}%`;
      this.impact.style.height = `${((radius * 2) / area.depth) * 100}%`;
      this.impact.classList.toggle("blocked", !!reason);
      // Shells and gas reach 15–70 m from you; a flare goes anywhere.
      this.reach.hidden = flare;
      this.reach.style.left = `${(p.x / area.width + 0.5) * 100}%`;
      this.reach.style.top = `${(p.z / area.depth + 0.5) * 100}%`;
      this.reach.style.width = `${((artilleryRules.maxRange * 2) / area.width) * 100}%`;
      this.reach.style.height = `${((artilleryRules.maxRange * 2) / area.depth) * 100}%`;
      this.marker.style.left = `${this.cursor.x * 100}%`;
      this.marker.style.top = `${this.cursor.z * 100}%`;
    }
    // Positions in the dead zone stay pinned to the panel's edge.
    const edge = (v: number) => Math.max(0, Math.min(100, (v + 0.5) * 100));
    this.you.style.left = `${edge(p.x / playArea(g.map).width)}%`;
    this.you.style.top = `${edge(p.z / playArea(g.map).depth)}%`;
    // The map stays north-up, like the briefing and the landing circle; the
    // cone shows which way you are looking.
    this.you.style.setProperty("--yaw", `${p.yaw.toFixed(3)}rad`);
    const death = this.deathLocation?.();
    this.death.hidden = !death;
    if (death) {
      this.death.style.left = `${edge(death.x / playArea(g.map).width)}%`;
      this.death.style.top = `${edge(death.z / playArea(g.map).depth)}%`;
    }
    for (const marker of this.flagMarkers) {
      const s = g.sectors.find((s) => s.id === marker.id)!;
      marker.dot.setAttribute("fill", s.contested ? "#efd07b" : s.owner ? (hue(g, s.owner) === "blue" ? "#64bdd6" : "#e38e77") : "#d0c7a3");
    }
    this.drawAllies(g);
    this.decorate?.(this.grid);
  }
  // Your side's soldiers as blue dots, people in a co-op squad as green dots
  // with their "P2"-style tag.
  private drawAllies(g: Game) {
    const { width, height } = this.alliesSize,
      ctx = fitCanvas(this.allies, width, height);
    if (!ctx) return;
    const area = playArea(g.map);
    const at = (v: number, span: number, size: number) => Math.max(0, Math.min(1, v / span + 0.5)) * size;
    ctx.font = "700 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    // Your side's observation posts: a small triangle, the post's name over it.
    for (const o of sidePosts(g, g.localPlayer.team)) {
      const x = at(o.x, area.width, width),
        y = at(o.z, area.depth, height);
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 5, y + 3);
      ctx.lineTo(x - 5, y + 3);
      ctx.closePath();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#0d1a1c";
      ctx.stroke();
      ctx.fillStyle = "#efd07b";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeText(o.name, x, y - 9);
      ctx.fillText(o.name, x, y - 9);
    }
    for (const a of allyMarks(g)) {
      const x = at(a.x, area.width, width),
        y = at(a.z, area.depth, height);
      drawAllyDot(ctx, x, y, a.human, a.human ? 1.15 : 1.45, a.section);
      if (a.human) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#0d1a1c";
        ctx.strokeText(`P${a.id + 1}`, x, y - 7);
        ctx.fillStyle = teammateColour;
        ctx.fillText(`P${a.id + 1}`, x, y - 7);
      }
    }
  }
}
