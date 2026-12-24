import type { MapTraits } from "../../map-traits";

export const villageTraits: MapTraits = {
  armies: { blue: "british", red: "german" },
  front: true,
  coverPosts: true,
  houseToHouse: true,
  country: "harvest-village",
  landmark: { boxes: "village-church-tower", label: "THE CHURCH" },
  dressing: ["village-outdoors"],
};
