// "On this day in the Great War": dated events from the battles the game's
// battlefields stand in, each with the battlefield it suggests. Static data,
// read in the visitor's own calendar day.

export interface WarDay {
  /** YYYY-MM-DD. */
  date: string;
  text: string;
  /** The battlefield (map id) it suggests. */
  map: string;
}

export const warDays: readonly WarDay[] = [
  { date: "1914-10-19", map: "trenches", text: "The First Battle of Ypres begins as both armies race north for the sea." },
  { date: "1914-11-11", map: "trenches", text: "At Nonne Bosschen, east of Ypres, the Prussian Guard's attack is thrown back." },
  {
    date: "1914-12-25",
    map: "st-eloi",
    text: "The Christmas truce: along stretches of the line near Ypres, British and German soldiers meet in no man's land.",
  },
  { date: "1915-01-19", map: "zeppelin", text: "The first Zeppelin raid on Britain: L 3 and L 4 bomb Great Yarmouth and King's Lynn." },
  { date: "1915-03-10", map: "village", text: "Neuve Chapelle: after a short, heavy bombardment the British break into the German line." },
  { date: "1915-03-18", map: "gallipoli", text: "The Allied fleet tries to force the Dardanelles and loses three battleships to mines." },
  {
    date: "1915-04-22",
    map: "trenches",
    text: "Second Ypres: the Germans release chlorine from cylinders, the first great gas attack on the Western Front.",
  },
  { date: "1915-04-25", map: "gallipoli", text: "Australians and New Zealanders land at Anzac Cove before dawn." },
  { date: "1915-05-08", map: "trenches", text: "The Battle of Frezenberg Ridge opens east of Ypres." },
  { date: "1915-05-31", map: "zeppelin", text: "The first Zeppelin raid on London." },
  { date: "1915-08-06", map: "gallipoli", text: "The August offensive: Australians storm the Ottoman trenches at Lone Pine." },
  { date: "1915-08-07", map: "gallipoli", text: "At dawn the Australian Light Horse charges across the narrow ridge of the Nek." },
  { date: "1915-08-08", map: "gallipoli", text: "New Zealanders of the Wellington Battalion take the summit of Chunuk Bair." },
  { date: "1915-09-25", map: "village", text: "Loos: the British use gas for the first time." },
  { date: "1915-12-20", map: "gallipoli", text: "The last troops slip away from Anzac Cove and Suvla Bay, almost without loss." },
  { date: "1916-01-09", map: "gallipoli", text: "The last British troops leave Cape Helles, and the Gallipoli campaign is over." },
  { date: "1916-02-21", map: "verdun", text: "The Battle of Verdun begins with a bombardment from more than a thousand German guns." },
  { date: "1916-02-25", map: "verdun", text: "Fort Douaumont, the strongest of Verdun's forts, falls to a handful of German soldiers." },
  {
    date: "1916-03-27",
    map: "st-eloi",
    text: "Six mines go up under the German trenches at St Eloi, south of Ypres, and the fight for the craters begins.",
  },
  { date: "1916-06-02", map: "fort-vaux", text: "German troops reach the roof of Fort Vaux, and the siege of its galleries begins." },
  { date: "1916-06-07", map: "fort-vaux", text: "Out of water, Major Raynal surrenders Fort Vaux after a week underground." },
  { date: "1916-06-23", map: "verdun", text: "Phosgene shells fall ahead of the German attack on Fleury and Thiaumont." },
  { date: "1916-07-01", map: "village", text: "The first day on the Somme, the worst single day in the British Army's history." },
  { date: "1916-07-14", map: "village", text: "A dawn attack takes Bazentin Ridge on the Somme." },
  {
    date: "1916-09-03",
    map: "zeppelin",
    text: "In the small hours over Cuffley, Lieutenant Leefe Robinson brings the airship SL 11 down in flames.",
  },
  { date: "1916-09-15", map: "spring-offensive", text: "Tanks go into battle for the first time, at Flers-Courcelette on the Somme." },
  { date: "1916-10-24", map: "verdun", text: "The French retake Fort Douaumont." },
  { date: "1916-11-02", map: "fort-vaux", text: "The Germans abandon Fort Vaux, and French troops walk back in." },
  { date: "1916-11-18", map: "village", text: "The Battle of the Somme ends in sleet and mud." },
  { date: "1916-12-18", map: "verdun", text: "The Battle of Verdun ends, ten months after it began." },
  { date: "1917-03-16", map: "spring-offensive", text: "The Germans fall back to the Hindenburg Line, behind St. Quentin." },
  { date: "1917-04-09", map: "village", text: "Arras: the Canadian Corps storms Vimy Ridge." },
  { date: "1917-06-07", map: "trenches", text: "Nineteen mines go up under Messines Ridge, south of Ypres." },
  { date: "1917-07-31", map: "trenches", text: "The Third Battle of Ypres begins, and the rain begins with it." },
  { date: "1917-08-16", map: "trenches", text: "Langemarck: the British attack again across the flooded ground east of Ypres." },
  { date: "1917-09-20", map: "trenches", text: "Menin Road Ridge: a methodical advance behind a dense creeping barrage." },
  {
    date: "1917-10-20",
    map: "zeppelin",
    text: "Blown south by a gale, the Zeppelin L 49 comes down in France and is captured almost intact.",
  },
  { date: "1917-10-31", map: "beersheba", text: "The Australian Light Horse charges the trenches at Beersheba, at sunset, for its wells." },
  { date: "1917-11-06", map: "trenches", text: "Canadian troops take the ruins of Passchendaele." },
  { date: "1917-11-20", map: "spring-offensive", text: "Cambrai: hundreds of tanks lead a surprise attack into the Hindenburg Line." },
  { date: "1917-12-07", map: "spring-offensive", text: "The Battle of Cambrai ends, most of its gains lost to the German counter-attack." },
  {
    date: "1918-03-21",
    map: "spring-offensive",
    text: "Operation Michael: in thick fog, the German Spring Offensive falls on the British line around St. Quentin.",
  },
  { date: "1918-04-09", map: "st-eloi", text: "Operation Georgette: the German offensive on the Lys threatens Ypres once more." },
  {
    date: "1918-04-24",
    map: "spring-offensive",
    text: "At Villers-Bretonneux, British Mark IVs meet German A7Vs in the first battle between tanks.",
  },
  {
    date: "1918-08-08",
    map: "spring-offensive",
    text: 'Amiens: Allied tanks and infantry break through on the German Army\'s "black day".',
  },
  { date: "1918-09-29", map: "spring-offensive", text: "At Riqueval the St. Quentin Canal is crossed and the Hindenburg Line broken." },
  { date: "1918-11-11", map: "trenches", text: "At eleven o'clock the guns fall silent: the Armistice." },
];

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayOfYear = (month: number, day: number) => Date.UTC(2001, month - 1, day) / 86_400_000 - Date.UTC(2001, 0, 1) / 86_400_000;

/** "21 February 1916". */
export function warDate(day: WarDay) {
  const [y, m, d] = day.date.split("-").map(Number);
  return `${d} ${months[m - 1]} ${y}`;
}

/**
 * The day to show on a date: one from this very day (by the year, where
 * there are two), else the latest before it in the year, saying how near.
 */
export function warDayFor(now: Date): { day: WarDay; when: "today" | "season" | "calendar" } {
  const today = dayOfYear(now.getMonth() + 1, now.getDate());
  const at = (w: WarDay) => {
    const [, m, d] = w.date.split("-").map(Number);
    return dayOfYear(m, d);
  };
  const exact = warDays.filter((w) => at(w) === today);
  if (exact.length) return { day: exact[now.getFullYear() % exact.length], when: "today" };
  let best = warDays[0],
    gap = Infinity;
  for (const w of warDays) {
    const back = (today - at(w) + 365) % 365;
    if (back < gap) {
      gap = back;
      best = w;
    }
  }
  return { day: best, when: gap <= 21 ? "season" : "calendar" };
}
