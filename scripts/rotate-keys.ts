import { loadLocalEnv } from "../lib/env/load";
import { rotateAll } from "../lib/credentials/rotate";

loadLocalEnv();

const next = process.env.CREDENTIALS_KEY;
const previous = process.env.CREDENTIALS_KEY_PREVIOUS;
if (!next || !previous) {
  console.error("Set CREDENTIALS_KEY_PREVIOUS to the old key and CREDENTIALS_KEY to the new one, then run this again.");
  process.exit(1);
}

rotateAll({ key: previous, previous: next }, next)
  .then((counts) => {
    console.log("re-encrypted", counts);
    console.log("Remove CREDENTIALS_KEY_PREVIOUS once every web and worker process runs with the new key.");
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
