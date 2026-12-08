import { loadLocalEnv } from "../lib/env/load";
import { applyMigrations } from "../lib/db/migrate";

loadLocalEnv();

applyMigrations()
  .then(() => console.log("schema ready"))
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
