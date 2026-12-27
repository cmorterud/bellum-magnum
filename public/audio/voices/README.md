# Voices

No voice in the game is computer-generated speech, and every one is wordless.

## The soldiers

`man-1.mp3`, `man-2.mp3` and so on are one person each: grunts, gasps, groans and yells recorded on a phone by people who agreed to their use in the game. `src/voice-takes.ts` lists where each sound lies in its file. A sound nobody has recorded is not listed: the wounded stay silent, and the bayonet's grunt, the charge's yell and the charger's breath stay synthesized until it is.

`node tools/cut-voice-takes.mjs takes.json` makes both the files and the list from the raw takes, which are not kept here.

## Co-op calls

Four wordless clips, one take per player seat for each co-op signal:

- `hold-line-0.wav`, `hold-line-1.wav`: the “Hold the line!” salute, a short chest grunt on the fist raise. A recorded shout takes its place when there is one.
- `on-me-0.wav`, `on-me-1.wav`: the “On me!” regroup call, a two-note finger whistle.

Seat 0 has the lighter voice and higher whistle, seat 1 the deeper voice and lower whistle. The clips are mono 22.05 kHz 16-bit PCM WAV, synthesized locally from seeded sources with no speech engine, microphone recording or speech service. The game serves them as ordinary assets through its spatial audio mix.

Optional regeneration (Python 3 and NumPy):

```sh
python3 tools/generate-coop-calls.py
```

Normal builds and CI use the checked-in WAV files and do not run that script.
