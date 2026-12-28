import { expect, it } from "vitest";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { prepareNavigation } from "./navigation";
import { idle } from "./command";
import { villageMap } from "./village-map";
import { BotDecisionLog, botCard, botDebugRules, decisionLine, nearestBot } from "./bot-debug";

it("the decision log keeps each bot's last decisions from game events and mode changes", () => {
  const g = new Game(new WorldCollision(villageMap), true, 1800, 3, undefined, {
    map: villageMap,
    humanPlayerIds: [],
    ambientArtillery: false,
  });
  prepareNavigation(g.map);
  const log = new BotDecisionLog();
  while (g.tick < 600) {
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    log.observe(g, g.events);
  }
  const busy = g.players.filter((p) => log.of(p.id).length > 0);
  expect(busy.length).toBeGreaterThan(g.players.length / 2);
  for (const p of busy) expect(log.of(p.id).length).toBeLessThanOrEqual(botDebugRules.keep);
  expect(g.players.some((p) => log.of(p.id).some((d) => d.text.startsWith("post for ")))).toBe(true);
  const p = nearestBot(g, g.sectors[0])!;
  const card = botCard(g, p, log);
  expect(card.split("\n")[0]).toContain(`#${p.id} ${p.team}`);
  expect(decisionLine(g, { id: 1, tick: 1, type: "reload", actor: 2 })).toBeUndefined();
  // Twenty seconds of a whole battle on Mons: 2.6 to 5.5 s on a runner.
}, 30_000);
