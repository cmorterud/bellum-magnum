import { expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { warDate, warDayFor, warDays } from "./great-war-calendar";

it("dates every day properly, in order, and suggests a battlefield the page offers", () => {
  let last = "";
  for (const day of warDays) {
    expect(day.date, day.text).toMatch(/^191[4-8]-\d\d-\d\d$/);
    const [y, m, d] = day.date.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    expect(date.getUTCDate(), day.date).toBe(d);
    expect(day.date > last, day.date).toBe(true);
    last = day.date;
    expect(
      battlefields.some((map) => map.id === day.map),
      `${day.date} ${day.map}`,
    ).toBe(true);
    expect(day.text.length, day.date).toBeLessThan(140);
  }
});

it("shows this day's event, else the latest before it, and says how near", () => {
  expect(warDayFor(new Date(2026, 1, 21))).toEqual({ day: warDays.find((d) => d.date === "1916-02-21"), when: "today" });
  expect(warDate(warDayFor(new Date(2026, 1, 21)).day)).toBe("21 February 1916");
  // Two events on 7 June: the year picks one.
  const june = [new Date(2026, 5, 7), new Date(2027, 5, 7)].map((d) => warDayFor(d).day.date);
  expect(new Set(june)).toEqual(new Set(["1916-06-07", "1917-06-07"]));
  expect(warDayFor(new Date(2026, 11, 8))).toEqual({ day: warDays.find((d) => d.date === "1917-12-07"), when: "season" });
  // Early January wraps back to Christmas 1914.
  expect(warDayFor(new Date(2026, 0, 3)).day.date).toBe("1914-12-25");
});
