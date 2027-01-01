# Service record

One career per browser, kept in `localStorage` (`sector-control-career`). Nothing here changes a weapon, a hit or a rule: rank, ribbons, sleeve insignia and earned kit are presentation only.

## Your soldier

Nobody signs in to play. Each browser's record is an anonymous soldier with a random id (`id`, never a name or an address). Optional sign-in can come later through someone else's login (CrazyGames accounts on their portal; Google or Discord through Clerk on bellummagnum.com), with the record kept server-side under that account: on first sign-in the browser's record is folded in with `mergeRecords` (src/career.ts), which keeps the longer-serving soldier's id. The game never stores passwords.

## What counts

A battle goes on the record when it ends (victory, defeat or draw), in single player or co-op. Training, `?demo`, `?autoplay` and `?playtest` runs are left out.

A battle you leave before the end (tab closed, another battlefield picked, page reloaded, redeployed) still counts once you fought for a minute or scored any points: the battle in progress is kept beside the record (`sector-control-career-open`, rewritten every 5 seconds and when the page closes) and written in as "left" on the next visit or deploy. It keeps its personal points, kills and captures, but earns no finishing or victory merit, no mention and no First action ribbon.

Merit is the game's XP. Merit for a battle is the scoreboard's personal points (100 per kill, 75 per assist, 300 per capture), team work (150 for each downed comrade you bandage back into the fight, 50 for each hurt comrade a stretcher bearer dresses on his feet) plus 200 for finishing, 600 for a victory and 400 for a mention in despatches. A battle left early keeps its team work. A mission won pays 300 more on Easy, 1,000 on Normal and 2,500 on Hard, twice that for the level's first star (`missionMerit`), since a mission has too few enemies for points to add up.

## Ranks

| Rank | Merit | British / ANZAC | French | German | Ottoman |
| --- | --- | --- | --- | --- | --- |
| Private | 0 | Pte. | Soldat | Musketier | Nefer |
| Lance Corporal | 2,000 | L/Cpl. | Soldat de 1re classe | Gefreiter | Onbaşı |
| Corporal | 6,000 | Cpl. | Caporal | Unteroffizier | Çavuş |
| Sergeant | 15,000 | Sgt. | Sergent | Sergeant | Başçavuş |
| Colour Sergeant | 30,000 | C/Sgt. | Sergent-major | Vizefeldwebel | Bölük Emini |
| Company Sergeant Major | 50,000 | CSM | Adjudant | Feldwebel | Zabit Vekili |
| Second Lieutenant | 80,000 | 2nd Lt. | Sous-lieutenant | Leutnant | Mülazım-ı Sani |
| Lieutenant | 120,000 | Lt. | Lieutenant | Oberleutnant | Mülazım-ı Evvel |
| Captain | 170,000 | Capt. | Capitaine | Hauptmann | Yüzbaşı |
| Major | 240,000 | Maj. | Chef de bataillon | Major | Binbaşı |

The first four steps are the original ladder. After Company Sergeant Major the soldier is commissioned, as many long-serving men were in 1916-18. The equivalents across armies are approximate; the Ottoman Bölük Emini (company quartermaster sergeant) and Zabit Vekili (acting officer) are the least certain.

The deploy slip and the operation order use the career rank in that army's own title. At Private a unit keeps its own word for a private soldier (Chasseur, Tpr., Matelot).

## Rank worn

Your own soldier wears his rank (src/personal-kit.ts, src/career-insignia.ts): British and ANZAC NCO chevrons on the right upper sleeve (a crown for Colour Sergeant and Company Sergeant Major) and officers' pips on the shoulder straps and, in first person, on the cuff; French galons on the cuff, seen in first person; German collar buttons, collar braid (Tresse) and officers' silver shoulder boards; Ottoman officers' gold shoulder boards. Bots and other players keep the plain kit.

## Class choices

Class mastery (src/class-mastery.ts) is kept beside the record under a key of its own (`bellum-magnum.mastery`, src/mastery-record.ts): how many of its deeds each choice has, and which are picked. Unlike rank it changes what a soldier carries, always one thing for another. Deeds (src/mastery-deeds.ts) are written as they are done, so a battle left early keeps them. The server doesn't check that a choice was earned, since none is meant to be stronger; it only takes known ones, one for each class.

Gun fittings (src/gun-fittings.ts) work the same way under `bellum-magnum.fittings` (src/fitting-record.ts): kills with each type of gun, and what is fitted to it. The picks travel with the class choices.

## The safety copy

Safari deletes what a page stored after a week of browsing without a visit. So the record, the class choices and the gun fittings also go into a cookie that our own server sets (src/safe-copy.ts, worker/safe-copy.ts, `/safe-copy`): sent at the start of a visit and after each battle, and handed back to a browser whose storage was emptied. The server keeps nothing. A page asks before it first sends, so a fresh record never replaces an old copy, and a battle fought before the answer is added to what comes back. It works where the game and its server share an address (bellummagnum.com), and settings are not in it.

## Kit earned with rank

Each step up the ladder earns one piece of period kit (src/kit-unlocks.ts). All of it is cosmetic: it is drawn on your own soldier only and never changes a weapon or a rule. Everything earned is worn; the record card's buttons take an item off or put it back on (`stowed` in the record).

| Rank | Item | Per army |
| --- | --- | --- |
| Lance Corporal | Unit colours | British battle patch, ANZAC colour patch (sleeves), French fourragère, German collar Litzen, Ottoman collar patches |
| Corporal | Sandbag helmet cover | steel helmets only |
| Sergeant | Trench whistle on its lanyard | all |
| Colour Sergeant | Painted helmet | German 1918 Buntfarbenanstrich patches |
| Company Sergeant Major | Field glasses case on the chest | all |
| Second Lieutenant | Officer's belt and cross strap | Sam Browne, Ceinturon et baudrier, Koppel mit Schulterriemen |
| Lieutenant | Map case at the hip | all |
| Captain | Gallantry ribbon | Military Cross, Croix de guerre, Iron Cross, Ottoman War Medal |
| Major | Your service ribbons worn as a bar on the tunic | all |

Patch colours are illustrative, not one named battalion's. To look at the kit on any soldier, the review bridge has `sectorRenderReview.earnedKit(soldier, rank, worn?, ribbons?)`.

## Ribbons

- First action: finish a battle.
- Mentioned in despatches: lead your side's personal points in a victory. An oak leaf shows on the ribbon; the count is kept.
- Marksman: ten kills in one battle.
- Storming party: three captures in one battle.
- Charmed life: a whole battle without being killed, with at least three kills.
- Old sweat: twenty-five battles.
- A ribbon for every front (each battlefield but training), with a gold bar once you win there.

## Sleeve insignia

Shown on your own left forearm in first person, the only sleeve the view shows:

- Gold wound stripes, one for each battle in which you were hit and lived through the hit (gas excepted), up to five.
- Blue overseas service chevrons, one for each year of the war (1914 to 1918) you have fought a battle in, by the year of each front.

The British Army wore its chevrons on the right sleeve and wound stripes on the left; the French wore front chevrons on the left. Both sit on the left here so they can be seen.

Code: `src/career.ts` (record, ranks, ribbons), `src/career-ui.ts` (briefing card, kit buttons and battle entry), `src/career-insignia.ts` (sleeve and cuff parts), `src/kit-unlocks.ts` (kit earned with rank), `src/personal-kit.ts` (rank and kit on your own model).
