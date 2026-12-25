# Co-op protocol versions

What changed at each `coopProtocol` number up to 79. The newer ones are beside the number itself, in [src/coop/protocol.ts](../src/coop/protocol.ts); add yours there.

- **20**: bayonet lunge, one-thrust kills and rewound melee contact (src/melee.ts).
- **21**: the squad leader picks the next battlefield after a round ("next"), the
  rematch message carries it, and lobbies hear who is in the squad ("squad").
- **22**: a co-op room picks its mode (CoopSetup.mode), and snapshots carry capture the flag.
- **23**: the squad musters before the first round: players ready up ("ready"),
  the leader sets the match and lists the squad ("listed"), and the squad and
  rematch messages carry every seat's kit, readiness, the setup and the listing.
- **24**: soldiers' hot fields go only when they change (null = gone); copies carry every soldier whole.
- **25**: field guns on the tank maps (src/field-guns.ts): Emplacement.field,
  field-gun shells among the tank shells, and Command.shell.
- **28**: destruction changes carry the round hole a blast broke through walls
  (DestructionChange.breaks, src/wall-holes.ts); clients make the same remnants.
- **29**: Sawmill's run vehicle is a patrol car: Command.drive.toward (drive where
  you look), Sidecar.air/climb (airborne over crests), the 360° pedestal gun.
- **30**: the patrol car slides through fast turns (Sidecar.slip) and runs faster.
- **31**: the patrol car slides down hillsides too steep to cross and rides clear of rising ground.
- **33**: public battles (and Command.deploy: where a dead player comes back, a squadmate included) (CoopSetup.public, pb- rooms) seat up to 32 players, split between the sides.
- **32**: objects and lists in a snapshot (tanks, field guns, artillery...) go as
  nested changes (WireSnapshot.patch), and tanks no longer carry their bot's plans.
- **34**: soldiers by relevance (src/coop/soldier-relay.ts): far soldiers go less
  often, each player's own; a soldier left out of a snapshot is held.
- **35**: classes (src/soldier-classes.ts): a sniper's hit marks the man (Soldier.marked), and grenades per class.
- **36**: fair play (src/coop/fair-play.ts): input step budget, reports and vote-kick.
- **37**: field glasses (src/field-glasses.ts): Command.artillery.ranging calls a
  ranging round; the snapshot's artillery carries each side's spotting, and
  each player's own soldier carries shell shock (src/shell-shock.ts);
  Command.artillery.shell fires shrapnel or smoke (src/shell-kinds.ts).
- **38**: gunners' ammunition boxes ("resupplied") and sappers' wire cutting
  ("wireCut", Soldier.wireCut) and bundled charges (Grenade.kind "charge").
- **39**: snipers' loophole plates (src/loophole-plate.ts): Soldier.plateLaid and
  "plate" destruction changes carrying their pieces as shapes.
- **40**: half-buried soldiers (src/shell-shock.ts): Soldier.buriedUntil/buriedAt
  in the local snapshot, and the dugOut event.
- **41**: observers (src/observation-posts.ts): Command.observing in input and the
  pose command; fire plans (src/fire-plans.ts): Command.artillery.plan, the
  snapshot's artillery.plans and the firePlan event.
- **42**: a dead player's input names the comrade on their screen (Input.watch), so
  the soldiers round him come every snapshot; the final state carries the
  round's honours (src/round-honours.ts).
- **43**: slides and dives (src/dash.ts): Soldier.dash and nextDash, and the dash event.
- **44**: close-quarters weapons (src/close-quarters.ts): the shotgun, smg and club
  weapon kinds, Soldier.club and the "club" melee.
- **45**: valour (src/valour.ts): Command.valour, Soldier.valour in the local
  snapshot, the snapshot's strafes, and the valour and strafe events.
- **46**: a player's section (src/section.ts): Command.order, the snapshot's
  sections and the section event.
- **47**: the iron trooper (src/iron-trooper.ts): Soldier.plate, the "iron" valour
  order and the iron event.
- **48**: kicks (src/kick.ts: Command.kick, Soldier.kick and shove, the kick event)
  and the "takedown" melee.
- **49**: men who carry over between battles (src/section-veterans.ts):
  Command.veterans, Soldier.name, SectionMan.battles and Section.reserve.
- **50**: Hold the Line (src/hold-line.ts): the "hold" mode, Snapshot.hold,
  Soldier.away and sides of different sizes.
- **51**: what players build in it (src/hold-works.ts): Command.build and
  callWave, HoldState's stores and works, DestructionChange.laid and "work" events.
- **52**: co-op missions (src/missions/): the "mission" mode, Snapshot.mission,
  Soldier.chute and "mission" events.
- **53**: 60 Hz (src/engine/tick.ts StepTicks): a room says how far it steps
  (Snapshot.stepTicks), a page sends an input per step, and the snapshots
  between whole ticks carry only what moved (wireHalfTick). A page's own
  soldier, fallen weapons, presence and pings go only when they change, and
  craters in millimetres.
- **54**: Eye in the Sky (src/missions/eye-in-the-sky.ts): MissionState.planes and
  partner, and Soldier.aloft.
- **55**: the Ypres mine (src/mine.ts): Snapshot.mine, the mine event, and "mine"
  destruction changes, whose ground each page works out from DestructionChange.mine.
- **56**: Dawn Patrol (src/missions/dawn-patrol.ts): the flanders-sky field,
  MissionState.air, the shapes of its planes, and "burst" and "air" events.
- **57**: Soldier.scavenged.
- **58**: the big maps' set pieces: solid siege guns at Verdun and the Spring
  Offensive, Ypres' reared tank and church gable, and the shell hole behind the tank.
- **59**: OffensiveState.lanes, Soldier.deployAt "lane:<n>" and the "retaken" event.
- **60**: the Spring Offensive's covered ways and posts, ground both ends walk on.
- **61**: Verdun's attack in four phases, and Fort Souville's gate and ditch, solid, on the field.
- **62**: Verdun's French posts, its second ravine and the living wood.
- **63**: Nimy's lanes and its two moored barges.
- **64**: Nimy's new terraces and the side street between them.
- **65**: Railhead's rolling wagons, trolley and footbridge (src/rolling-stock.ts):
  a page walks its own rider along with them, and "shunt" changes.
- **66**: the flooded Hanebeek at Ypres: MapDefinition.flood, its bed, and the pace of wading it.
- **68**: Verdun's German capture-the-flag drop, in the support trench: a page works out the drops for itself.
- **69**: Ypres' closed pillboxes, solid, and a phase's counterattack (OffensiveState.counterattack).
- **71**: Ypres' pillboxes take four direct hits a part, on footings 1.6 m deep: both ends work out what a shell does.
- **72**: Gallipoli's attack in five phases.
- **75**: the artillery revamp: calls reach 150 m on the map, shells fall inside a
  FireMission's `radius`, and shrapnel, ranging rounds and fire plans are gone.
- **76**: Sawmill Valley's timber slides (Soldier.slide, src/timber-slides.ts), its
  motorcycles beside the cars, and the covered way out of each base.
- **77**: Gallipoli's terraces, narrower Nek and cliff path, ground both ends walk on.
- **78**: the Zeppelin's slung cars and catwalk, her loose chests, and the voyage a
  page reads from the tick (src/airship-voyage.ts).
- **79**: Command.planning, so that a side's bots leave the guns to a player with the map open.
