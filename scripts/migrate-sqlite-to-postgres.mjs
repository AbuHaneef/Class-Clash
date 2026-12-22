/**
 * One-off: copy every row from the old local SQLite database (db/custom.db)
 * into the PostgreSQL database referenced by DATABASE_URL.
 *
 *   1. Set DATABASE_URL in .env to your Postgres connection string
 *   2. npm run db:push            (creates the tables in Postgres)
 *   3. npm run db:copy-sqlite     (this script)
 *
 * Safe to re-run: rows that already exist are skipped.
 */
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { pathToFileURL } from "url";
import { PrismaClient } from "@prisma/client";

const root = process.cwd();
const sqliteFile = path.resolve(root, process.argv[2] ?? "db/custom.db");
if (!fs.existsSync(sqliteFile)) {
  console.error(`SQLite file not found: ${sqliteFile}`);
  process.exit(1);
}

// Load .env (DATABASE_URL) if not already in the environment.
if (!process.env.DATABASE_URL && fs.existsSync(path.join(root, ".env"))) {
  for (const line of fs.readFileSync(path.join(root, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
if (!process.env.DATABASE_URL?.startsWith("postgres")) {
  console.error("DATABASE_URL must be a postgres:// or postgresql:// connection string.");
  process.exit(1);
}

// Build a throw-away SQLite flavour of the schema and generate a client for it.
const tmpDir = path.join(root, "node_modules", ".prisma-sqlite");
fs.mkdirSync(tmpDir, { recursive: true });
const schema = fs
  .readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8")
  .replace(/provider\s*=\s*"postgresql"/, 'provider = "sqlite"')
  .replace(/url\s*=\s*env\("DATABASE_URL"\)/, `url = "file:${sqliteFile.replace(/\\/g, "/")}"`)
  .replace(/provider\s*=\s*"prisma-client-js"/, 'provider = "prisma-client-js"\n  output   = "./client"');
const tmpSchema = path.join(tmpDir, "schema.prisma");
fs.writeFileSync(tmpSchema, schema);
console.log("Generating temporary SQLite client…");
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
execSync(`"${process.execPath}" "${prismaCli}" generate --schema "${tmpSchema}"`, { stdio: "inherit" });

const { PrismaClient: SqliteClient } = await import(
  pathToFileURL(path.join(tmpDir, "client", "index.js")).href
);
const src = new SqliteClient();
const dst = new PrismaClient();

// Parent tables first so foreign keys are always satisfied.
const MODELS = [
  "EducationLevel", "Grade", "Subject", "SubjectGrade", "Topic",
  "Question", "QuestionOption", "School", "User", "AuthSession",
  "QuizSession", "QuestionAttempt", "Challenge", "ChallengeResult",
  "Champion", "ChampionshipHistory", "MatchRecord", "XPTransaction",
  "Badge", "UserBadge", "Mission", "UserMission", "DailyChallenge",
  "DailyEntry", "Notification", "Rivalry", "Report", "ShareLink",
  "AuditLog", "Announcement", "PlatformConfig", "Tournament",
  "TournamentParticipant", "TournamentMatch",
];
const CHUNK = 500;

try {
  for (const model of MODELS) {
    const key = model[0].toLowerCase() + model.slice(1);
    const rows = await src[key].findMany();
    let inserted = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const r = await dst[key].createMany({ data: rows.slice(i, i + CHUNK), skipDuplicates: true });
      inserted += r.count;
    }
    console.log(`${model.padEnd(22)} ${String(rows.length).padStart(6)} read  ${String(inserted).padStart(6)} inserted`);
  }
  console.log("\nDone. Your Postgres database now has all the local data.");
} finally {
  await src.$disconnect();
  await dst.$disconnect();
}
