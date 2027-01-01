// TEMPORARY: makes every core slower by sharing it.
import { Worker } from "node:worker_threads";
for (let i = 0; i < Number(process.argv[2]); i++) new Worker("for(;;);", { eval: true });
