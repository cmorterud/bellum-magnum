"""Turns recordings of people walking and running into the strides in src/recorded-strides.ts.

    pip install numpy pandas pyarrow
    python3 tools/mocap/bake_strides.py <folder with P01_OMC.parquet .. P10_OMC.parquet> [--show]

The recordings: Dorschky, Nitschke, Seifer, van den Bogert, Koelewijn and Eskofier, "Lower-body
Inertial Sensor and Optical Motion Capture Recordings of Walking and Running",
https://zenodo.org/records/11522050, CC BY 4.0. Ten people went through a hall at six speeds, ten
times each. Millimetres; X is the way they go, Y up and Z to their right.

A boot is down while its heel or its ball is as low as it ever stands and has all but stopped. Every whole stride is laid over the others, the right leg's mirrored on to the
left's, so the average has no limp. src/recorded-gait.ts says what each channel is.
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROWS = 32
RATE = 200
LOW = 25  # millimetres over where it stands
STOPPED = 0.4  # of his own pace
PACES = ["slowwalking", "normwalking", "fastwalking", "slowrunning", "normrunning", "fastrunning"]
CHANNELS = ["bob", "sway", "lean", "roll", "hipYaw", "chestPitch", "chestRoll", "chestYaw", "progress", "raise", "pitch"]
# A sprint faster than anybody ran: the trend of the three runs, carried on part of the way.
SPRINT = 8.5  # leg lengths a second, 7 m/s on a soldier's legs
CARRIED = 6.6
SPRINT_LEAN = 5  # degrees
HEAD = """// Made by tools/mocap/bake_strides.py; do not edit by hand.
//
// Average strides of nine people walking and running, worked out from:
// E. Dorschky, M. Nitschke, A.-K. Seifer, A. J. van den Bogert, A. D. Koelewijn, B. M. Eskofier,
// "Lower-body Inertial Sensor and Optical Motion Capture Recordings of Walking and Running",
// https://doi.org/10.5281/zenodo.11522050, used under CC BY 4.0
// (https://creativecommons.org/licenses/by/4.0/). Changed: averaged, mirrored and scaled to leg
// lengths; the sprint is the trend of the three runs carried on, not a recording.
import type { GaitClips } from "./recorded-gait";

"""


def markers(rows):
    """Each marker as frames x 3, gaps filled in, or nothing if one is missing too long."""
    seen = rows[rows["CLAV_X"].notna() | rows["SACR_X"].notna()].reset_index(drop=True)
    names = sorted({c[:-2] for c in seen.columns if c[-2:] in ("_X", "_Y", "_Z") and not c.startswith("GR")})
    out = {}
    for name in names:
        part = seen[[f"{name}_{a}" for a in "XYZ"]].interpolate(limit=12, limit_area="inside")
        values = part.to_numpy(dtype=float)
        # A light smoothing: 5 frames of 200 a second.
        out[name] = pd.DataFrame(values).rolling(5, center=True, min_periods=3).mean().to_numpy()
    return out


def degrees(y, x):
    return np.degrees(np.arctan2(y, x))


def look(m):
    """The body in each frame, seen from behind: angles as the rig has them (y up, -z ahead, +x right)."""
    pelvis = (m["LASI"] + m["RASI"] + m["LPSI"] + m["RPSI"]) / 4
    across = (m["RASI"] + m["RPSI"] - m["LASI"] - m["LPSI"]) / 2
    chest = (m["CLAV"] + m["T10"] + m["STRN"]) / 3
    trunk = chest - pelvis
    ahead = (m["CLAV"] + m["STRN"]) / 2 - m["T10"]
    hips = (m["LGTRO"] + m["RGTRO"]) / 2
    # A turn to the left (positive) carries his right side ahead.
    hip_yaw = degrees(across[:, 0], across[:, 2])
    chest_yaw = degrees(-ahead[:, 2], ahead[:, 0])
    boots = {}
    for side in "LR":
        ball = (m[side + "MT1"] + m[side + "MT5"]) / 2
        boot = ball - m[side + "HEEL"]
        boots[side] = {
            "at": m[side + "ANK"],
            "pitch": degrees(boot[:, 1], boot[:, 0]),
            "heel": m[side + "HEEL"],
            "ball": ball,
        }
    return {
        "hips": hips,
        "pelvis": pelvis,
        "lean": -degrees(trunk[:, 0], trunk[:, 1]),
        "roll": degrees(across[:, 1], np.hypot(across[:, 0], across[:, 2])),
        "hipYaw": hip_yaw,
        "chestYaw": chest_yaw - hip_yaw,
        "tilt": -degrees(trunk[:, 2], trunk[:, 1]),
        "boots": boots,
    }


def contacts(boot, floor, pace):
    """When it lands and when it leaves the ground, in frames."""
    # A boot swinging through a walk skims the ground, so low is not enough: it must have stopped too.
    parts = [(boot[part][:, 1] - at < LOW) & (np.gradient(boot[part][:, 0]) < pace * STOPPED) for part, at in zip(("heel", "ball"), floor)]
    down = parts[0] | parts[1]
    seen = np.isfinite(boot["heel"][:, 1]) & np.isfinite(boot["ball"][:, 1])
    # Shorter than a twentieth of a second is a wobble, not a step.
    for want in (True, False):
        edges = np.flatnonzero(np.diff(down.astype(int))) + 1
        for a, b in zip(edges, edges[1:]):
            if b - a < RATE // 20 and down[a] == want:
                down[a:b] = not want
    lands = [f for f in range(1, len(down)) if down[f] and not down[f - 1] and seen[f - 1]]
    leaves = [f for f in range(1, len(down)) if not down[f] and down[f - 1] and seen[f]]
    return lands, leaves


def strides(body, floors):
    """Whole strides: the leg, the frame it lands, the frame it leaves, how long the stride is, and the first frame of it that was seen."""
    pace = np.nanmedian(np.gradient(body["hips"][:, 0]))
    for side in "LR":
        lands, leaves = contacts(body["boots"][side], floors[side], pace)
        whole = []
        for a, b in zip(lands, lands[1:]):
            off = [f for f in leaves if a < f < b]
            if off:
                whole.append((side, a, off[0], b - a, a))
        # The hall is short: from one push off to the next does as well.
        if not whole:
            for a, b in zip(leaves, leaves[1:]):
                land = [f for f in lands if a < f < b]
                if land:
                    whole.append((side, land[0], b, b - a, a))
        yield from (w for w in whole if 0.4 * RATE < w[3] < 1.6 * RATE)


class Stride:
    """Reads a channel at each row of the stride, whichever end of it was filmed."""

    def __init__(self, land, period, first):
        at = land + period * np.arange(ROWS) / ROWS
        self.early = at > first + period
        self.at = np.where(self.early, at - period, at)

    def read(self, values):
        return np.interp(self.at, np.arange(len(values)), values)


def read_person(path):
    table = pd.read_parquet(path)
    # Two of the files write CLAV-X for CLAV_X.
    table.columns = [c.replace("-", "_") for c in table.columns]
    takes = {pace: [look(markers(t)) for _, t in group.groupby("TRIAL")] for pace, group in table.groupby("MOVEMENT")}
    # His legs, from any frame that shows both joints of one.
    m = markers(table[(table["MOVEMENT"] == "normwalking") & (table["TRIAL"] == 1)])
    leg = np.nanmedian(np.linalg.norm(m["RGTRO"] - m["RKNE"], axis=1) + np.linalg.norm(m["RKNE"] - m["RANK"], axis=1))
    # How high the heel and the ball stand when they are down: he spends most of a slow walk on them.
    slowest = [body for pace in PACES[:2] for body in takes.get(pace, [])]
    floors = {
        side: [np.nanpercentile(np.concatenate([b["boots"][side][part][:, 1] for b in slowest]), 20) for part in ("heel", "ball")]
        for side in "LR"
    }
    found = {pace: [(body, *s) for body in takes.get(pace, []) for s in strides(body, floors)] for pace in PACES}
    # What the stride's heights and leans are measured from: he stands about as tall as he
    # does over a straight leg in a slow walk, and as upright.
    slow = [body for body, *_ in found["slowwalking"]]
    tall = np.median([np.nanmax(b["hips"][:, 1]) for b in slow])
    upright = np.median([np.nanmean(b["lean"]) for b in slow])
    flat = {}
    for side in "LR":
        down = [(b, a + int((off - a) * 0.4)) for b, s, a, off, *_ in found["slowwalking"] if s == side]
        flat[side] = (
            np.median([b["boots"][side]["at"][f, 1] for b, f in down]),
            np.median([b["boots"][side]["pitch"][f] for b, f in down]),
        )
    return leg, found, tall, upright, flat


def average(people, pace):
    rows, sums = [], []
    for leg, found, tall, upright, flat in people:
        own_rows, own = [], []
        for body, side, land, off, period, first in found[pace]:
            hips = body["hips"]
            boot = body["boots"][side]
            stride = Stride(land, period, first)
            last = min(first + period, len(hips) - 1)
            length = hips[last, 0] - hips[first, 0]
            frames = np.arange(len(hips))
            plant = np.interp(land + (off - land) * 0.45, frames, boot["at"][:, 0])
            mirror = 1 if side == "L" else -1
            drift = np.interp(frames, [first, last], [body["pelvis"][first, 2], body["pelvis"][last, 2]])
            across = stride.read(body["pelvis"][:, 2] - drift)
            values = {
                "bob": (stride.read(hips[:, 1]) - tall) / leg,
                "sway": (across - np.mean(across)) * mirror / leg,
                "lean": stride.read(body["lean"]) - upright,
                "roll": stride.read(body["roll"]) * mirror,
                "hipYaw": stride.read(body["hipYaw"]) * mirror,
                "chestPitch": np.zeros(ROWS),
                "chestRoll": (stride.read(body["tilt"]) - stride.read(body["roll"])) * mirror,
                "chestYaw": stride.read(body["chestYaw"]) * mirror,
                "progress": (stride.read(boot["at"][:, 0]) - plant) / length + stride.early,
                "raise": (stride.read(boot["at"][:, 1]) - flat[side][0]) / leg,
                "pitch": stride.read(boot["pitch"]) - flat[side][1],
            }
            row = np.stack([values[c] for c in CHANNELS], axis=1)
            seconds = period / RATE
            other = body["boots"]["R" if side == "L" else "L"]["at"]
            apart = np.nanmean(np.abs(other[first:last, 2] - boot["at"][first:last, 2])) / leg
            if not np.isfinite(row).all() or not np.isfinite(apart):
                continue
            own_rows.append(row)
            own.append([length / leg / seconds, length / leg, (off - land) / period, (plant - hips[land, 0]) / length, apart, seconds])
        # Each person counts once, however many of his strides were whole.
        if own_rows:
            rows.append(np.mean(own_rows, axis=0))
            sums.append(np.append(np.mean(own, axis=0), len(own_rows)))
    table = np.mean(rows, axis=0)
    # Left and right halves of the body's own movement are mirror images: no limp, no drift.
    for name in ["sway", "roll", "hipYaw", "chestRoll", "chestYaw"]:
        c = CHANNELS.index(name)
        table[:, c] = (table[:, c] - np.roll(table[:, c], ROWS // 2)) / 2
    for name in ["bob", "lean"]:
        c = CHANNELS.index(name)
        table[:, c] = (table[:, c] + np.roll(table[:, c], ROWS // 2)) / 2
    lean, nod = CHANNELS.index("lean"), CHANNELS.index("chestPitch")
    table[:, nod] = table[:, lean] - table[:, lean].mean()
    table[:, lean] = table[:, lean].mean()
    speed, length, duty, land, apart, seconds, _ = np.mean(sums, axis=0)
    count = int(sum(s[6] for s in sums))
    return {"name": pace, "speed": speed, "length": length, "duty": duty, "land": land, "width": apart, "rows": table}, seconds, count, len(rows)


def sprint(runs):
    """The three runs' trend carried on to a sprint."""
    x = np.array([r["speed"] for r in runs])
    slope = np.polyfit(x, np.array([r["rows"] for r in runs]).reshape(len(runs), -1), 1)
    out = {"name": "sprint", "speed": SPRINT}
    for key in ["length", "duty", "land", "width"]:
        out[key] = float(np.polyval(np.polyfit(x, [r[key] for r in runs], 1), CARRIED))
    table = (slope[0] * CARRIED + slope[1]).reshape(ROWS, -1)
    # The faster a man runs the flatter he lands: the trend of the boots' heel strike stops with the fastest run.
    pitch = CHANNELS.index("pitch")
    table[:, pitch] = np.minimum(table[:, pitch], runs[-1]["rows"][:, pitch] * 0.6 + np.minimum(0, table[:, pitch]) * 0.4)
    # A sprinter drives from further forward than the trend of three easy runs says.
    table[:, CHANNELS.index("lean")] -= SPRINT_LEAN
    out["rows"] = table
    return out


def main():
    people = [read_person(p) for p in sorted(Path(sys.argv[1]).glob("P*_OMC.parquet"))]
    clips = []
    for pace in PACES:
        clip, seconds, count, who = average(people, pace)
        clips.append(clip)
        print(f"{pace:12} {count:4} strides of {who} people, {clip['speed']:.2f} legs/s, length {clip['length']:.2f}, "
              f"duty {clip['duty']:.2f}, land {clip['land']:.3f}, width {clip['width']:.3f}, {seconds:.2f} s")
    clips.append(sprint(clips[3:]))
    if "--show" in sys.argv:
        for clip in clips:
            print(clip["name"], {k: round(v, 3) for k, v in clip.items() if k not in ("name", "rows")})
            print("     " + "".join(f"{c:>10}" for c in CHANNELS))
            for r in range(0, ROWS, 4):
                print(f"{r:4} " + "".join(f"{v:10.3f}" for v in clip["rows"][r]))
    places = {"bob": 4, "sway": 4, "progress": 4, "raise": 4}
    lines = []
    for clip in clips:
        rows = [[round(float(v), places.get(c, 1)) + 0.0 for c, v in zip(CHANNELS, row)] for row in clip["rows"]]
        head = {k: round(float(clip[k]), 3) for k in ("speed", "length", "duty", "land", "width")}
        lines.append(json.dumps({"name": clip["name"], **head, "rows": rows}))
    out = Path(__file__).parents[2] / "src/recorded-strides.ts"
    out.write_text(HEAD + "export const recordedStrides: GaitClips = [\n" + ",\n".join(lines) + ",\n];\n")
    subprocess.run(["npx", "biome", "check", "--write", str(out)], check=True, cwd=out.parents[1])


if __name__ == "__main__":
    main()
