// Points a hurt player to the nearest aid post of his side (src/aid-posts.ts):
// a small red cross over it with the distance, gone once he is well enough.
import { aidPostFor, aidPostRules, aidPostsOpen } from "../aid-posts";
import { dist, groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";

export class AidPostView {
  private readonly root = document.createElement("div");
  private readonly label = document.createElement("span");
  constructor(parent: HTMLElement) {
    this.root.className = "aid-mark";
    this.root.hidden = true;
    // The health card says the same in words.
    this.root.setAttribute("aria-hidden", "true");
    this.root.append(document.createElement("i"), this.label);
    parent.append(this.root);
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    const p = g.localPlayer,
      post = show && p.hp < aidPostRules.below ? aidPostFor(aidPostsOpen(g), p) : undefined,
      at =
        post && dist(post, p) > aidPostRules.reach
          ? renderer.project({ x: post.x, y: groundHeight(post.x, post.z, g.map) + 3, z: post.z })
          : undefined;
    this.root.hidden = !at || at.z <= 0;
    if (!at || this.root.hidden) return;
    const text = `${Math.round(dist(post!, p))} m`;
    if (this.label.textContent !== text) this.label.textContent = text;
    this.root.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}
