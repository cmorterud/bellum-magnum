// Runs in the real briefing before the existing battle scenarios start.
// `newer` is set when checking a published build, which may come from a branch
// that has added a map these tools do not list yet: the known maps must still
// all be there in order, and extra cards are allowed. A build checked with its
// own tools must match the list exactly.
export function checkBriefing(map, maps, newer = false) {
  const armory = document.querySelector("#menu a.armory-link");
  const picker = document.querySelector("#menu .map-choice");
  if (
    !armory ||
    armory.textContent.trim() !== "Armory" ||
    armory.href !== new URL("armory/", location.href).href ||
    !picker ||
    !(armory.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING)
  )
    throw Error("The briefing needs an Armory link above the map picker");
  // Nimy, Mons 1914 (village) issues no light machine gun: neither army had
  // one in August 1914 (loadouts.ts lightMachineGuns), so it has no Support kit.
  const third = map === "gallipoli" ? ["periscope"] : map === "village" ? [] : ["support"];
  // Sawmill Valley issues no Marksman kit: the scoped rifles wait in the
  // ridge hides instead (scopedAtPerches in src/issued-kits.ts).
  const scoped = map === "sawmill" ? [] : ["marksman"];
  const expected = ["rifleman", ...scoped, ...third, "emplacement"];
  // Builds published before the loadout screen pick the kit from a dropdown.
  const screenId = map === "training" ? "training-loadout" : "loadout";
  const dropdown = document.querySelector(`select#${screenId}`);
  if (dropdown) {
    const select = dropdown;
    if (!select || select.disabled) throw Error(`${map} loadout selector is missing or disabled`);
    for (const value of expected) {
      const option = [...select.options].find((choice) => choice.value === value);
      if (!option || option.disabled || !option.textContent.trim()) throw Error(`${map} briefing is missing ${value}`);
    }
  } else {
    // The loadout screen: one radio per kit, each with its detail panel.
    const screen = document.getElementById(screenId);
    const radios = [...(screen?.querySelectorAll('input[name="loadout"]') ?? [])];
    if (!screen || !radios.length || screen.classList.contains("disabled")) throw Error(`${map} loadout screen is missing or disabled`);
    for (const value of expected) {
      const radio = radios.find((choice) => choice.value === value);
      if (!radio || radio.disabled || !radio.closest(".kit-tile")?.textContent.trim()) throw Error(`${map} briefing is missing ${value}`);
    }
    const choose = (value) => {
      const radio = radios.find((choice) => choice.value === value);
      radio.checked = true;
      radio.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const prior = radios.find((choice) => choice.checked)?.value ?? "rifleman";
    choose("emplacement");
    if (
      screen.querySelector('input[name="loadout"]:checked')?.value !== "emplacement" ||
      !/Emplacement/.test(screen.querySelector(".kit-detail h3")?.textContent ?? "")
    )
      throw Error(`${map} briefing did not select the emplacement kit`);
    choose(prior);
  }

  const cards = [...document.querySelectorAll(".map-choice > *")];
  const order = cards.map((card) => card.dataset.battlefield);
  const known = order.filter((id) => maps.includes(id));
  if (known.length !== maps.length || known.some((id, index) => id !== maps[index]) || (!newer && cards.length !== maps.length))
    throw Error("Battlefield menu is missing a map or displays maps out of order");
  const active = cards.filter((card) => card.getAttribute("aria-current") === "page");
  // A map opened by URL but not offered in the picker has no current card
  // (an older published build may still offer it).
  const offered = maps.includes(map) || (newer && active.length === 1);
  if (offered ? active.length !== 1 || active[0].dataset.battlefield !== map : active.length !== 0)
    throw Error(`Battlefield menu did not select ${map}`);
  for (const card of cards.filter((card) => card !== active[0])) {
    if (!card.href || new URL(card.href).searchParams.get("map") !== card.dataset.battlefield)
      throw Error(`Battlefield menu links ${card.dataset.battlefield} to the wrong destination`);
  }
  // The landing page (src/landing-page.ts): a hero with one Deploy button, and
  // the side, kit and Begin in the deploy sheet it opens. Older builds have none.
  const landing = document.querySelector(".panel.landing-page");
  if (landing && map !== "training") {
    const sheet = document.getElementById("deploy-sheet");
    if (!document.getElementById("hero-deploy") || !sheet) throw Error("The landing page needs a hero Deploy button and a deploy sheet");
    for (const part of ["#loadout", "#primary"]) if (!sheet.querySelector(part)) throw Error(`The deploy sheet is missing ${part}`);
    // Scripted runs (autoplay, Training) offer no side.
    const side = document.querySelector(".side-choice");
    if (side && !sheet.contains(side)) throw Error("The side choice is outside the deploy sheet");
    if (!landing.querySelector("#landing-fields .map-choice")) throw Error("The landing page lists no battlefields");
  }
  return { map, loadouts: expected, order, landing: !!landing };
}

// Compares visible DOM text to the independently bundled game profiles.
export function checkArmory({ factions, weapons }) {
  const check = (condition, message) => {
    if (!condition) throw Error(message);
  };
  const firstNumber = (element) => Number(element?.textContent.trim().match(/^\d+(?:\.\d+)?/)?.[0]);
  const seconds = (value) => (value === 0 ? "instant" : `${Number(value.toFixed(2))} s`);
  const tab = (name) => {
    const button = document.querySelector(`[data-tab="${name}"]`);
    check(button, `Missing Armory tab ${name}`);
    button.click();
    check(document.querySelector(`[data-tab="${name}"]`)?.getAttribute("aria-selected") === "true", `Armory did not open ${name}`);
  };
  for (const faction of factions) {
    tab(faction);
    const cards = [...document.querySelectorAll("#armory .card:not(.mortar)")];
    const roster = weapons.filter((weapon) => (weapon.factions ?? [weapon.faction]).includes(faction));
    check(cards.length === roster.length, `Unexpected weapon count for ${faction}`);
    check(document.querySelectorAll("#armory .card.mortar").length === 1, `Missing trench mortar card for ${faction}`);
    for (const weapon of roster) {
      const card = cards.find((candidate) => candidate.querySelector("h2")?.textContent === weapon.name);
      check(card, `Armory card missing for ${weapon.name}`);
      const stats = new Map([...card.querySelectorAll(".stats dt")].map((label) => [label.textContent, label.nextElementSibling]));
      const rounds = stats.get("Rounds per reload");
      check(
        firstNumber(rounds) === weapon.magazine && Number(rounds.querySelector("small")?.textContent.match(/\d+/)?.[0]) === weapon.reserve,
        `${weapon.name} magazine or reserve differs from the game`,
      );
      check(stats.get("Reload")?.textContent === seconds(weapon.reload), `${weapon.name} reload differs from the game`);
      check(firstNumber(stats.get("Rate of fire")) === Number(weapon.rate.toFixed(2)), `${weapon.name} rate of fire differs from the game`);
      check(firstNumber(stats.get("Muzzle velocity")) === weapon.velocity, `${weapon.name} velocity differs from the game`);
      const rows = [...card.querySelectorAll(".zones tbody tr")];
      check(rows.length === weapon.zones.length, `${weapon.name} has missing hit zones`);
      for (const [index, zone] of weapon.zones.entries()) {
        const [label, damage, shots, time] = rows[index].cells;
        check(
          label?.textContent === zone.label &&
            firstNumber(damage) === zone.damage &&
            firstNumber(shots) === zone.shots &&
            time?.textContent === seconds(zone.seconds),
          `${weapon.name} ${zone.label} values differ from the game`,
        );
      }
    }
  }
  tab("compare");
  const rows = [...document.querySelectorAll(".compare tbody tr")];
  check(rows.length === weapons.length, "Armory comparison is missing weapons");
  const names = new Set(rows.map((row) => row.cells[0].textContent));
  check(
    weapons.every((weapon) => names.has(weapon.name)),
    "Armory comparison has an incorrect weapon roster",
  );
  const columns = [...document.querySelectorAll(".compare thead th")].map((th) => th.textContent.replace(/ [▲▼]$/, ""));
  const velocity = columns.indexOf("Velocity in game (m/s)");
  for (const row of rows) {
    const weapon = weapons.find((candidate) => candidate.name === row.cells[0].textContent);
    const fields = [
      ["Rounds per reload", weapon.magazine],
      ["Rate (rounds/min)", Number(weapon.rate.toFixed(2))],
      ["Velocity in game (m/s)", weapon.velocity],
      ...weapon.zones.map((zone) => [zone.label, zone.damage]),
    ];
    for (const [label, value] of fields) {
      check(firstNumber(row.cells[columns.indexOf(label)]) === value, `${weapon.name} comparison value for ${label} differs from the game`);
    }
    check(
      row.cells[columns.indexOf("Reload")]?.textContent === seconds(weapon.reload),
      `${weapon.name} comparison reload differs from the game`,
    );
    check(
      row.cells[columns.indexOf("Chest time to kill")]?.textContent ===
        seconds(weapon.zones.find((zone) => zone.label === "Chest").seconds),
      `${weapon.name} comparison chest time to kill differs from the game`,
    );
  }
  document.querySelector(`.compare [data-sort="${velocity}"]`).click();
  const ordered = [...document.querySelectorAll(".compare tbody tr")].map((row) => firstNumber(row.cells[velocity]));
  check(
    ordered.every((value, index) => index === 0 || ordered[index - 1] >= value),
    "Armory comparison did not sort by velocity",
  );
  return { factions, weapons: weapons.length, comparison: true };
}
