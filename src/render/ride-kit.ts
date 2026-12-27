// The models of what a soldier rides: the patrol car, the motorcycle and the
// timber slides. Fetched only for a battlefield that has them (map-models.ts).
export { SidecarView } from "../sidecar-render";
export { buildTimberSlides, drawTimberSlides } from "./timber-slides";

/** The granite of the valley the slides run down. */
export { outcropMesh } from "../outcrop";

/** The mill stream and its stones. */
export { buildStreams } from "./stream-view";
