import { defineConfig } from "drizzle-kit";
import { resolve } from "path";
import { homedir } from "os";

export default defineConfig({
  schema: "./src/infrastructure/database/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: resolve(homedir(), ".yoyaku", "yoyaku.db"),
  },
});
