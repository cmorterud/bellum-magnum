# Native Rust against the browser, on Verdun

Would a native Rust build of the game run smoother than the browser on a given
computer? This answers it without rewriting the game: it plays the same recorded
battle natively and in Chrome.

- `record/` records a real Verdun battle (100 soldiers, High, 1600x813, 30 s in)
  from the game's WebGPU mode: every buffer, texture, shader, pipeline and draw.
- `src/` is the native player: Rust and wgpu, which draws with Metal on a Mac.
- `web/player.js` plays the same recording in Chrome through WebGPU.

So geometry, draw calls, shadows and finishing effects are the game's own on
both sides. The game itself is measured in the same sitting too.

## Runs

| Label | What it is |
|---|---|
| `native-free`, `browser-free` | Only drawing, as fast as it goes (Chrome stops at the display's rate) |
| `native-72-half` | 72 FPS asked for, plus half the game's script time before each frame |
| `native-72-full`, `browser-72-full` | The same with all of it, as if Rust ran the game code no faster than JavaScript |
| `game` | The real game in Chrome, as it ships |
| `native-passes` | GPU time of each render pass |

They run there and back again, so a laptop that warms up weighs on all alike.
The script time (`web/work.json`) is what Verdun took per frame on an M3, less
its calls to the graphics API.

What the native side leaves out: the HUD, sound and co-op. Text over the
picture costs a native game little; Chrome draws no HUD in the player either.

## Running it

The "Native test" workflow builds a folder for Macs with Apple chips. In it:

    bash run.sh

To build by hand, record (see the top of `record/record.mjs`), then
`cargo run --release -- --home . --recording verdun.bin`.
`--shots 0` saves the first frame as a picture instead, to hold against the game's.
