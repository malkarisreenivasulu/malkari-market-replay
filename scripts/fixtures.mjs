import { writeFileSync } from "node:fs";
import { makeSession, cases } from "../demo/data.js";
import { validateSession } from "../dist/malkari-replay.js";
for (const c of cases)
  writeFileSync(
    `examples/${c.id}.json`,
    JSON.stringify(validateSession(makeSession(c.id)), null, 2) + "\n",
  );
console.log("Generated three synthetic recording fixtures.");
