# Art style

The game has two looks, printed from the same inks. Every battle starts in the **poster** (Cody, 31 December 2026, once the models were made in Blender: the comic hides their finer detail). The **comic**, which was the start for the two days before, is the player's to choose under *Look* in the settings, and stays in the game: ink outlines, sunlight in two flat steps with hard shadows, and texture washed out into patches (`src/engine/render/comic-look.ts`). Low has the flat light and the inks without the outlines. The page draws one of them for as long as it is open, since the shaders are written for it. Judge new art in both: `?style=comic` and `?style=poster` ask for either. How the comic differs:

- Only what is 8 cm across or more is outlined, and only steep faces take a line along a fold: grass came out as black specks and craters as loose wire.
- Cloth is lighter (`clothLight` in `src/model-wear.ts`), as a man has his outline to stand clear by.

## The poster

Every battlefield is a plate from one portfolio of war posters: 1910s lithographs, printed in a few flat inks with crayon grain and a dark keyline. Cody chose it on 22 December 2026, and asked above all that the maps belong together.

The print is laid over the scene's own picture at half strength (`printStrength` in `src/print-strength.ts`), and each player can move it with the *Poster strength* slider on the pause page (Settings) or in Controls. At full strength it went out for a day and a player called it "deep fried": harsh colour, black creases and speckle. Cody had it halved on 23 December 2026, so judge inks and models at half.

The next day the website's clips still looked fried, so the print itself went gentler too (`printRules` in `src/engine/render/print-look.ts`): the scene keeps most of its own light and shade (`tone`), the inks are less strong (`chroma`), the steps blend into each other with little grain, keylines are thinner and none is drawn on what stands in the fog. Sharpening went down with it. The usual causes of a fried picture are those five: contrast, strong colour, speckle, black lines and sharpening. Check a new plate for each, and keep its `light` ink off bright yellow-green.

## What every map shares

- **Seven inks.** A blue-black key (`#1b222e`) and a warm paper (`#f4e9cf`) are the same on every map, which is most of what makes them a set. Land, light, sky, warm and disc belong to the place.
- **One flat sun or moon** with a pale ring, wherever the sky shows it. The painted sky only brightens round it (`core` in `src/sky.ts`), so there is never a second one behind it.
- **Colour kept for meaning.** Own-side blue, enemy red (`src/team-colors.ts`) and fire are the only strong colours, and they pass through unprinted. A test keeps every ink away from them.
- **Men stand clear of the land.** Cloth prints a shade darker than the ground and in its army's own hue: field grey as slate blue, horizon blue as teal, khaki as olive.
- **Bursts light the land.** By day a shell lights, for half a second, the ground, trees, smoke and men round it, white and then orange (`src/burst-light.ts`), on Medium and High; night maps have real lights for it. It brightens what is there by a share, so each keeps its own ink.
- **A skyline stands on its land.** Toward one, the far woods and ground fade to the skyline's own dark tone and not to the sky's pale one, or it floats over them (`src/horizon-haze.ts`). It shows only once the mist is thin enough to see that land.
- **The same few shapes:** the snapped tree, wire, telegraph pole, the trench edge, the cloaked man. Each map adds landmarks of its own.
- **Lettering** is memorial capitals, never stencil.

## The plates, in the order of the war

The land's colour tells the war: straw in 1914, the life gone from it by 1917, and the first green of 1918.

| Map | When | Inks |
| --- | --- | --- |
| Mons | August 1914 | Dusty straw and brick under a pale sky |
| Sawmill Valley | June 1915 | Pine green and hay |
| Gallipoli | August 1915 | Dry clay against a hazy Aegean |
| Verdun | June 1916 | Moss under a flushed dawn |
| Fort Vaux | June 1916 | Lamplight on stone |
| Ypres | August 1917 | Slime under a sulphur sky |
| St Eloi Craters | April 1916 | Wet clay and flood water under flares |
| Night Raid | 1917 | Prussian blue, and lamps |
| Zeppelin | 1917 | Plum and coral above the clouds |
| Beersheba | October 1917 | Red earth and long shadows at sunset |
| Flanders Sky | April 1918 | Green fields and dawn |
| Spring Offensive | March 1918 | Chalk, fog and the first pale green |
| Railhead | March 1918 | Coal smoke and rust |
| Training Grounds | | Khaki |

## A map for the season

Until the end of January 2027 Sawmill Valley is under snow, with two Christmas trees at the mill. It is a look and nothing else (`src/maps/sawmill/christmas.ts`, `src/snow.ts`): same ground, rules and server, and it ends by itself (`src/season.ts`). `?season=christmas` shows it on any day and `?season=0` never; pages opened by our checks and cameras keep the ordinary map unless they ask. `snow: true` in a map's scene lays snow on any other map, which then needs a look and a plate of its own.

## Building for it

- Lightness picks the ink. Give a shape clear light and dark planes; mid-grey all over prints flat.
- Past the fog everything is one flat sky ink, so a landmark is known by its outline. Holes that show sky read well.
- Relief makes lines: an edge gets a keyline where the depth falls away by about 3% on one side. Fine texture is lost in the grain.
- A new map needs a plate in `src/print-inks.ts`. Pick `land` and `light` far enough apart to tell shade from sun, and a `sky` that is neither.
- New cloth goes through `printCloth` (`src/model-wear.ts`), so that it takes the print.

## Where it lives

- `src/engine/render/print-look.ts`: how a pixel is printed. It knows nothing of this game.
- `src/engine/render/smoke-veil.ts`: smoke writes no depth, so the print would draw the outline of a man over the cloud that hides him. This tells it and the ambient shading what smoke covers. Anything new that draws from the depth must ask it too.
- `src/print-inks.ts`: each map's inks, and the switch.
- `src/engine/render/temporal-aa.ts`: finds the keylines and settles them, on Medium and High.
- Low prints in each material, without keylines or grain.

`?style=natural` keeps the scene's own colours, to compare, and `?style=0` to `?style=100` prints at that strength. On a review page, `sectorRenderReview.style("natural")` or `style(0.25)` switches live. Compare speed with `npm run profile -- --ab "style=natural"`.
