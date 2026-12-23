import { loadPhysics } from "./physics";

// For tests that need the physics engine: imported first, it is there before they start.
await loadPhysics();
