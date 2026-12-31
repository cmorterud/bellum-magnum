import { test, expect } from "vitest";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { staleClosestAnswers, currentNavigationGraph, staleNavigationChecks } from "./navigation";
import { idle } from "./command";
import { springOffensiveMap } from "./spring-offensive-map";
import { gallipoliMap } from "./gallipoli-map";

// A shell walks again only the retained walk checks over the ground it cut
// (and one cell around it); the rest of the 8 m patches it touched only count
// as walked. Every check kept through a barrage must still give the answer a
// fresh walk gives, and the graph must be the one a rebuild from nothing gives.
for (const [name, map, ticks, seed] of [
  ["Spring Offensive", springOffensiveMap, 1200, 5],
  ["Gallipoli", gallipoliMap, 1500, 3],
] as const)
  test(`${name}: walk checks kept through the shelling match walking them now`, () => {
    // How many remembered nearest answers there are to check comes and goes by
    // the second, and any change to the ground or the bots moves it. So they are
    // looked at every 100 ticks: seeds 1 to 6 on Spring then give 72 to 191,
    // over the 50 this needs to mean anything.
    const g = new Game(new WorldCollision(map), true, 2000, seed, undefined, { map, teamSize: 12, humanPlayerIds: [] });
    let checked = 0,
      nearest = 0,
      carried = 0;
    for (let i = 1; i <= ticks; i++) {
      g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
      if (i % 300 === 0) {
        const result = staleNavigationChecks(g.map);
        checked += result.checked;
        expect(result.stale.slice(0, 3)).toEqual([]);
      }
      if (i % 100 === 0) {
        // Bots' remembered nearest route nodes, kept through shells that cut elsewhere.
        const closest = staleClosestAnswers(g.map);
        nearest += closest.checked;
        carried += closest.carried;
        expect(closest.stale.slice(0, 3)).toEqual([]);
      }
    }
    expect(nearest).toBeGreaterThan(50);
    expect(carried).toBeGreaterThan(2);
    expect(g.map.destruction!.craters.length).toBeGreaterThan(20);
    expect(checked).toBeGreaterThan(10_000);
    const kept = currentNavigationGraph(g.map),
      fresh = currentNavigationGraph(g.map, true);
    expect(kept.nodes).toEqual(fresh.nodes);
    expect(kept.edges).toEqual(fresh.edges);
  }, 300_000);
