// Written by tools/cut-voice-takes.mjs from the takes people recorded: do not
// edit by hand. Each take is a stretch of one person's file in
// public/audio/voices. A sound nobody has recorded yet is not listed.
export type VoiceSound = "hit" | "flinch" | "groan" | "cry" | "breath" | "shout" | "heave" | "last" | "charge" | "cheer";
export type VoiceTake = { sound: VoiceSound; file: string; from: number; seconds: number };
export const voiceTakes: VoiceTake[] = [];
