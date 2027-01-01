// Entry point of every page. A visit is either to the website (src/site/),
// which opens at once and never builds a battlefield, or straight to a battle
// (a refreshed or shared deploy link, a co-op invite, Training, a scripted
// run), which downloads the game (src/visit.ts decides).
import "./style.css";
import "./briefing.css";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import { ahead, giveUpAhead, waitForPlay } from "./ahead";
import { countVisit } from "./analytics";
import { showBuildVersion } from "./build-version";
import { lightBattle } from "./light-battle";
import { needsDesktopNotice, readInputSupport, touchVisit } from "./device-gate";
import { coverFailed, raiseCover } from "./loading-cover";
import { difficultyNames, isBattleRoom } from "./coop/squads";
import { mapTraits } from "./map-traits";
import { pads } from "./pads";
import { gameMissing } from "./newer-page";
import { crashedPages } from "./open-pages";
import { phoneAsked, phoneMapsFor, phoneMissions, phoneSizes, phoneVisit, straightOn } from "./phone-visit";
import { publicAsset } from "./public-assets";
import { basicComputer, findBasicComputer } from "./basic-computer";
import { welcomeNewcomer } from "./newcomer";
import { lightMachineGuns } from "./loadouts";
import { migrateSave, saveKeys, saveStore } from "./save-store";
import {
  armyName,
  armyOf,
  coverPicture,
  fieldById,
  fieldPreview,
  lightSize,
  missionPicture,
  modeOf,
  onlySide,
  roleOf,
} from "./site/catalogue";
import { coverCard } from "./site/card";
import { ChoiceStore } from "./site/choices";
import { firstCover } from "./site/first-cover";
import { launch } from "./site/launch";
import { byClass, classOfLoadout, classRules } from "./soldier-classes";
import { startSite } from "./site/site";
import { givenKey } from "./slow-build";
import { thisVisit } from "./this-visit";
import { deploysItself, isGameVisit } from "./visit";

// Before anything reads the browser's storage: bring older entries up to date.
migrateSave();
showBuildVersion();
if (ahead.misplaced) window.parent.location.replace(location.href);
else if (ahead.waiting)
  waitForPlay(() => {
    thisVisit.installPressed();
    pads.start();
  });
else {
  countVisit();
  thisVisit.install();
  // A game controller works on every page, the website included.
  pads.start();
}

// The safety copy of progress, once the page has what it needs to open (src/safe-copy.ts).
if (!ahead.misplaced && !ahead.waiting)
  addEventListener("load", () => setTimeout(() => void import("./safe-copy").then((copy) => copy.startSafeCopy()).catch(() => {}), 500));

const params = new URLSearchParams(location.search);
// Before the website or the battle reads the choices.
welcomeNewcomer(saveStore, params);
// A battle lives at the site's root, whichever page its link was made from.
if (isGameVisit(params) && location.pathname !== import.meta.env.BASE_URL)
  history.replaceState(history.state, "", import.meta.env.BASE_URL + location.search);
phoneVisit.on = phoneAsked(params);
touchVisit.notice = !phoneVisit.on && needsDesktopNotice(readInputSupport(), params);
if (!touchVisit.notice) findBasicComputer(params);
// The phone version has a page of its own, for a battle's address too. Any other
// phone sent a battle's address looks around the website instead: it can't
// play, and building a battlefield can exhaust its memory.
if (ahead.misplaced) {
  // The whole tab is on its way there.
} else if (phoneVisit.on) {
  document.querySelector("#ui .boot-loading")?.remove();
  void Promise.all([import("./phone/start"), crashedPages(saveStore.json(saveKeys.openPages)), basicComputer.known]).then(
    ([{ openPhone }, openPages]) =>
      openPhone(params, {
        launch,
        coverCard,
        fieldById,
        fieldPreview,
        lightSize,
        modeOf,
        lightBattle,
        phoneMaps: phoneMapsFor(basicComputer.weakPhone),
        weakPhone: basicComputer.weakPhone,
        phoneMissions,
        missionPicture,
        straightOn,
        openPages,
        ChoiceStore,
        // Nobody meets better bots on a phone than he asked for.
        levelPicked: saveStore.get(saveKeys.difficulty) !== null,
        settings: {
          difficultyNames,
          mapTraits,
          armyName,
          armyOf,
          lightMachineGuns,
          onlySide,
          roleOf,
          byClass,
          classOfLoadout,
          classRules,
          phoneSizes,
        },
      }),
  );
} else if (isGameVisit(params) && !(touchVisit.notice && params.has("play"))) {
  const field = fieldById(params.get("map"));
  if (deploysItself(params) && field) {
    const mode = modeOf(field, params.get("mode") ?? undefined).id,
      room = params.get("coop");
    // A new battle's server takes seconds to start (docs/BATTLE_SERVERS.md): it does so while this page loads.
    if (room && import.meta.env.VITE_COOP_URL && !params.has("coopReview"))
      void fetch(new URL(`/coop/${encodeURIComponent(room)}/soon`, import.meta.env.VITE_COOP_URL), { method: "POST" }).catch(
        () => undefined,
      );
    raiseCover(
      room
        ? coverCard(isBattleRoom(room) ? "Joining the battle at" : "Joining your friends at", field)
        : {
            ...coverCard(
              params.get(givenKey) === "slow" ? "Now loading a map that runs better on your computer" : "Now loading",
              field,
              mode,
            ),
            first: firstCover(saveStore, field, mode, new ChoiceStore(params).now.side),
          },
    );
  }
  // Training has a briefing of its own; the cover hides only the loading.
  if (mapTraits({ id: params.get("map") ?? "" }).practice && !params.has("playtest") && !touchVisit.notice)
    raiseCover({
      eyebrow: "Now loading",
      name: "Training Grounds",
      facts: ["Étaples, behind the lines"],
      picture: publicAsset("previews/training.jpg"),
      large: coverPicture("training"),
    });
  import("./main").catch((error: unknown) => {
    giveUpAhead();
    if (!ahead.waiting) void gameMissing(error, coverFailed);
  });
} else {
  document.querySelector("#ui .boot-loading")?.remove();
  startSite(params);
}
