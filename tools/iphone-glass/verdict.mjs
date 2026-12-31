// Reads what each touch told (serve.mjs): every one must have landed on the
// square drawn where it was, over a picture that starts where the screen does.
// The fault itself (&way=late) is only reported: Apple may mend it one day.
//
//   node tools/iphone-glass/verdict.mjs told.log
import { readFile } from "node:fs/promises";

const told = (await readFile(process.argv[2], "utf8"))
  .split("\n")
  .filter((line) => line.startsWith("TOLD "))
  .map((line) => JSON.parse(line.slice(5)));
const wanted = { sideways: 2, upright: 1, mended: 1, late: 1 };
let wrong = 0;
for (const [run, touches] of Object.entries(wanted)) {
  const of = told.filter((t) => t.run === run);
  if (of.length < touches && run !== "late") {
    console.log(`FAIL ${run}: ${of.length} of ${touches} touches reached the page`);
    wrong++;
  }
  for (const t of of) {
    const right = t.landed === t.drawn && Number(t.picture) === 0;
    if (!right && run !== "late") wrong++;
    console.log(
      `${right ? "ok  " : run === "late" ? "the fault" : "FAIL"} ${run}: touched ${t.x},${t.y} on square ${t.drawn}, landed on ${t.landed}, picture at ${t.picture}`,
    );
  }
}
process.exitCode = wrong ? 1 : 0;
