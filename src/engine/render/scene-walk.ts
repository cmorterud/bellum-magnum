import * as pc from "playcanvas";

// Every frame the engine walks the scene to work out where moved things are.
// It passes over what stands still, but asks each child of a node that has
// anything moving in it: one balloon over the battlefield had it look at all
// of the map's 3,000 to 4,500 pieces a frame, each a trip to memory (0.4 ms a
// frame in a container, about twice that on the T4).
//
// A node with that many children keeps a list of those something moved in, and
// the walk goes to these alone. The engine tells every parent up to the root
// when a node is moved, switched on or put in, which is where the list is
// written. When the node itself moves or gets a child, the whole of it is
// walked once, as before. The result is the same.
type Node = {
  _parent: Node | null;
  _children: Node[];
  _enabled: boolean;
  _frozen: boolean;
  _dirtyLocal: boolean;
  _dirtyWorld: boolean;
  _sync(): void;
  syncHierarchy(): void;
  _dirtifyWorldInternal(): void;
  _unfreezeParentToRoot(): void;
  _onInsertChild(node: Node): void;
  /** Children with something to do since the last walk; "all" when any may have. */
  stirred?: Set<Node> | "all";
};

/** From this many children on, a list is worth keeping. */
export const crowd = 200;

/** Changes `proto`, the engine's GraphNode prototype or a stand-in for it. */
export function installSceneWalk(proto: Node = pc.GraphNode.prototype as unknown as Node) {
  if (Object.hasOwn(proto, "stirred")) return;
  proto.stirred = undefined;
  const { _dirtifyWorldInternal, _onInsertChild } = proto;

  proto._unfreezeParentToRoot = function () {
    let child: Node = this,
      p = this._parent;
    while (p) {
      p._frozen = false;
      if (p.stirred !== undefined && p.stirred !== "all") p.stirred.add(child);
      child = p;
      p = p._parent;
    }
  };
  // Moving a node marks everything in it.
  proto._dirtifyWorldInternal = function () {
    if (this.stirred !== undefined) this.stirred = "all";
    _dirtifyWorldInternal.call(this);
  };
  // A new child may have been marked before it had this parent to tell.
  proto._onInsertChild = function (node) {
    if (this.stirred !== undefined) this.stirred = "all";
    _onInsertChild.call(this, node);
  };
  proto.syncHierarchy = function () {
    if (!this._enabled || this._frozen) return;
    this._frozen = true;
    if (this._dirtyLocal || this._dirtyWorld) this._sync();
    const children = this._children,
      stirred = this.stirred;
    if (stirred !== undefined && stirred !== "all") {
      for (const child of stirred) if (child._parent === this) child.syncHierarchy();
      stirred.clear();
      return;
    }
    // Everything is walked now, so the list starts empty.
    if (children.length >= crowd) this.stirred = new Set();
    else if (stirred !== undefined) this.stirred = undefined;
    for (let i = 0, n = children.length; i < n; i++) children[i].syncHierarchy();
  };
}
