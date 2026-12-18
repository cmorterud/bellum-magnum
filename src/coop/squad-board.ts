import { difficultyHints, difficultyNames, readSquadList, squadPhaseLabel, type SquadListing } from "./squads";
import { squadSeats } from "./protocol";
import type { Difficulty } from "../sim-types";

// The landing page's co-op hub (#coop): the open squads anyone can join, read
// from the Worker's lobby (worker/squad-lobby.ts) every 10 seconds, beside a
// card that raises a new squad on any battlefield, side and bot difficulty.
// Each squad's ping is timed once per page with its setup lookup, which is
// answered by the room object itself, wherever Cloudflare placed it.
export type SquadNames = (listing: SquadListing) => { map: string; side: string; href: string } | undefined;
/** A co-op battlefield as the raise card offers it: its name and each side's army. */
// modes: the modes the battlefield plays in co-op, its own first (src/coop/protocol.ts CoopMode).
export type CoopHubMap = {
  id: string;
  name: string;
  sides: { blue: string; red: string };
  preview: string;
  modes: { id: string; label: string }[];
};
export interface CoopHubOptions {
  maps: CoopHubMap[];
  map: string;
  side: "blue" | "red";
  difficulty: Difficulty;
  /** Lists open squads (false in automated browsers and builds with no Worker). */
  board: boolean;
  open: boolean;
}
export interface CoopHubBindings {
  /** The link that raises a squad with these choices. */
  link: (map: string, side: "blue" | "red", difficulty: Difficulty, mode: string) => string;
  /** The raise card's choices changed: main.ts remembers them. */
  chose?: (choice: { side: "blue" | "red"; difficulty: Difficulty; open: boolean }) => void;
}
// A squad someone just raised shows within about ten seconds.
const refreshMs = 10_000;
const pingedRooms = 6;
const difficultyOrder: Difficulty[] = ["recruit", "regular", "veteran"];

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function squadBoardHTML(board: boolean) {
  return `<section class="squad-board" id="squad-board" aria-labelledby="squad-board-title"${board ? "" : " hidden"}>
    <h3 id="squad-board-title">Open squads <span class="squad-live" aria-hidden="true"></span></h3>
    <p class="squad-board-lead">Squads with a free place. Join and you fight on their side and battlefield, straight into the battle if it has begun.</p>
    <ul class="squad-list" id="squad-list"></ul>
    <p class="squad-empty" id="squad-empty" role="status">Looking for open squads…</p>
  </section>`;
}

export function coopHubHTML(o: CoopHubOptions) {
  const chosen = o.maps.find((m) => m.id === o.map) ?? o.maps[0];
  const side = (s: "blue" | "red") =>
    `<label class="coop-side${o.side === s ? " selected" : ""}" data-side="${s}"><input type="radio" name="coop-side" value="${s}"${o.side === s ? " checked" : ""}><span>${escape(chosen.sides[s])}</span></label>`;
  return `<section class="coop-hub" id="coop" aria-labelledby="coop-title">
    <div class="landing-section-head"><div class="eyebrow">CO-OP · UP TO FOUR PLAYERS</div><h2 id="coop-title">Fight beside your friends</h2>
      <p>Up to four of you on one side, with bots filling every other place in both armies. Join an open squad below, or raise your own and send the invite link. Friends can drop in while the battle is on.</p></div>
    <div class="coop-hub-grid${o.board ? "" : " solo"}">
      ${squadBoardHTML(o.board)}
      <form class="coop-raise" id="coop-raise" style="--raise:url('${escape(chosen.preview)}')">
        <div class="coop-raise-picture" aria-hidden="true"></div>
        <h3>Raise a squad</h3>
        <label class="coop-field">Battlefield <select id="coop-map">${o.maps.map((m) => `<option value="${m.id}"${m.id === chosen.id ? " selected" : ""}>${escape(m.name)}</option>`).join("")}</select></label>
        <label class="coop-field coop-mode">Mode <select id="coop-mode"></select></label>
        <fieldset class="coop-field coop-sides"><legend>Your side</legend>${side("blue")}${side("red")}</fieldset>
        <label class="coop-field">Bot difficulty <select id="coop-difficulty">${difficultyOrder.map((d) => `<option value="${d}"${d === o.difficulty ? " selected" : ""}>${difficultyNames[d]}${difficultyHints[d] ? ` · ${difficultyHints[d]}` : ""}</option>`).join("")}</select></label>
        <label class="coop-open"><input type="checkbox" id="coop-open"${o.open ? " checked" : ""}> List it under open squads so anyone can join</label>
        <a class="squad-link coop-raise-go" href="#">Raise squad <span aria-hidden="true">→</span></a>
        <p class="coop-raise-fine">You go straight into the squad with your last kit, and it shows on the open squads list at once (untick above for invite only). Share the invite link, or start alone: others drop in later.</p>
      </form>
    </div>
  </section>`;
}

/** Wires the raise card: the link follows every choice. */
export function bindCoopHub(root: ParentNode, maps: CoopHubMap[], bindings: CoopHubBindings) {
  const form = root.querySelector<HTMLFormElement>("#coop-raise");
  if (!form) return;
  const mapPick = form.querySelector<HTMLSelectElement>("#coop-map")!;
  const difficultyPick = form.querySelector<HTMLSelectElement>("#coop-difficulty")!;
  const modePick = form.querySelector<HTMLSelectElement>("#coop-mode")!;
  const open = form.querySelector<HTMLInputElement>("#coop-open")!;
  const go = form.querySelector<HTMLAnchorElement>(".coop-raise-go")!;
  const sideNow = () =>
    (form.querySelector<HTMLInputElement>('input[name="coop-side"]:checked')?.value === "red" ? "red" : "blue") as "blue" | "red";
  const update = (remember: boolean) => {
    const map = maps.find((m) => m.id === mapPick.value) ?? maps[0],
      side = sideNow(),
      difficulty = difficultyPick.value as Difficulty;
    form.style.setProperty("--raise", `url('${map.preview.replace(/'/g, "%27")}')`);
    for (const tile of Array.from(form.querySelectorAll<HTMLElement>(".coop-side"))) {
      const s = tile.dataset.side as "blue" | "red";
      tile.classList.toggle("selected", s === side);
      tile.querySelector("span")!.textContent = map.sides[s];
    }
    // Each battlefield offers its own modes; a mode it also plays stays picked.
    if (modePick.dataset.map !== map.id) {
      const was = modePick.value;
      modePick.innerHTML = map.modes.map((m) => `<option value="${m.id}">${escape(m.label)}</option>`).join("");
      modePick.dataset.map = map.id;
      if (map.modes.some((m) => m.id === was)) modePick.value = was;
      modePick.disabled = map.modes.length < 2;
    }
    go.href = bindings.link(map.id, side, difficulty, modePick.value);
    if (remember) bindings.chose?.({ side, difficulty, open: open.checked });
  };
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("change", () => update(true));
  update(false);
}

/** Fills the board and keeps it fresh until the page leaves the landing; returns a stop function. */
export function runSquadBoard(root: ParentNode, endpoint: string, names: SquadNames, counted?: (open: number) => void): () => void {
  const board = root.querySelector<HTMLElement>("#squad-board");
  if (!board || board.hidden) return () => {};
  const pings = new Map<string, number | null>();
  let timer: ReturnType<typeof setTimeout> | undefined,
    stopped = false,
    answered = false;
  const empty = board.querySelector<HTMLElement>("#squad-empty")!;
  const ping = async (room: string) => {
    if (pings.has(room)) return;
    pings.set(room, null);
    const started = performance.now();
    try {
      const response = await fetch(new URL(`/coop/${room}/setup`, endpoint), { cache: "no-store" });
      if (response.ok) pings.set(room, Math.round(performance.now() - started));
    } catch {
      /* no ping shown */
    }
  };
  const draw = (squads: SquadListing[]) => {
    const list = board.querySelector<HTMLElement>("#squad-list")!;
    const rows = squads.flatMap((squad) => {
      const named = names(squad);
      if (!named) return [];
      const ms = pings.get(squad.room);
      return [
        `<li class="squad-row"><span class="squad-map">${escape(named.map)}</span><span class="squad-side">${escape(named.side)}</span>` +
          `<span class="squad-players">${squad.players} of ${squadSeats.length} soldiers</span><span class="squad-phase">${squadPhaseLabel(squad.phase)}</span>` +
          `<span class="squad-difficulty">${difficultyNames[squad.difficulty ?? "regular"]} bots</span>` +
          `<span class="squad-ping">${typeof ms === "number" ? `${ms} ms` : ""}</span>` +
          `<a class="secondary squad-join" href="${escape(named.href)}">Join</a></li>`,
      ];
    });
    list.innerHTML = rows.join("");
    empty.hidden = rows.length > 0;
    empty.textContent = "No open squads right now. Raise one and it shows here for others to join.";
    counted?.(rows.length);
  };
  const refresh = async () => {
    if (stopped || !board.isConnected) return;
    try {
      const response = await fetch(new URL("/coop-squads", endpoint), { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const { squads } = readSquadList(await response.json());
      answered = true;
      draw(squads);
      const fresh = squads.slice(0, pingedRooms).filter((s) => !pings.has(s.room));
      if (fresh.length) {
        await Promise.all(fresh.map((s) => ping(s.room)));
        draw(squads);
      }
    } catch {
      // The list stays as it was; before a first answer, say so instead of spinning.
      if (!answered) empty.textContent = "The squad list can't be reached right now. You can still raise a squad and share its link.";
    }
    if (!stopped && board.isConnected) timer = setTimeout(refresh, refreshMs);
  };
  void refresh();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
