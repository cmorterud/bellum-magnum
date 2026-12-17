// Renders sound bank groups off the main thread (src/sound-bank.ts).
import { groupJobs } from "./sound-bank-render";

self.onmessage = (e: MessageEvent<string>) => {
  const group = e.data;
  const sounds = groupJobs(group).map((job) => {
    const r = job.render();
    return { key: job.key, take: job.take, rate: r.rate, channels: r.channels ?? [r.data] };
  });
  (self as unknown as Worker).postMessage(
    { group, sounds },
    sounds.flatMap((s) => s.channels.map((c) => c.buffer as ArrayBuffer)),
  );
};
