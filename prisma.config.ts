import { defineConfig, env } from "prisma/config";
import { config as loadDotenv } from "dotenv";

// Ensure .env is loaded before env() is resolved (Prisma 7 config doesn't auto-load it).
loadDotenv();

const connectionString = env("DATABASE_URL");

export default defineConfig({
  datasource: {
    url: connectionString, // used by `prisma migrate` / studio
  },
});
