import { openDb } from "../src/db/client";
import { seedDefaults } from "../src/db/seed-defaults";

const { db, close } = await openDb();
await seedDefaults(db);
await close();
console.log("Database migrated.");
