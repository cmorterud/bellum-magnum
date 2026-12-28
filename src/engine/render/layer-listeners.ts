import type * as pc from "playcanvas";

// Every drawn part of the map listens for layers coming and going: three
// listeners each, in lists the engine searches from the start whenever a part
// is taken away. With thousands of parts on a map, knocking down a house spent
// most of its time in those searches. The parts share one listener an event
// here, and leave it by a set's delete.

type Heard = { callback: (...args: unknown[]) => void; scope: unknown };
type Source = { on: (name: string, callback: Heard["callback"], scope?: unknown) => unknown };

/** Has everything `shares` accepts, listening to one of `names` on `source`, share one listener. */
export function shareListeners(source: pc.EventHandler, names: readonly string[], shares: (scope: unknown) => boolean) {
  const handler = source as unknown as Source,
    on = handler.on,
    lists = new Map<string, Set<Heard>>();
  handler.on = function (name, callback, scope) {
    if (!names.includes(name) || !shares(scope)) return on.call(this, name, callback, scope);
    let heard = lists.get(name);
    if (!heard) {
      const list = (heard = new Set<Heard>());
      lists.set(name, list);
      on.call(this, name, (...args: unknown[]) => {
        // As in the engine, who joins meanwhile is not told.
        for (const h of [...list]) if (list.has(h)) h.callback.apply(h.scope, args);
      });
    }
    const list = heard,
      entry = { callback, scope };
    list.add(entry);
    return { off: () => list.delete(entry) };
  };
  return { heard: (name: string) => lists.get(name)?.size ?? 0 };
}

/** The render components of an app share their listeners for layers. Install before the first is made. */
export function shareLayerListeners(app: pc.AppBase) {
  const system = app.systems.render,
    part = (scope: unknown) => (scope as { system?: unknown } | undefined)?.system === system;
  shareListeners(app.scene, ["set:layers"], part);
  return shareListeners(app.scene.layers, ["add", "remove"], part);
}
