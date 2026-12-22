import { PrismaClient } from "@prisma/client";

// DATABASE_URL must point at a hosted PostgreSQL database (Neon, Supabase,
// Vercel Postgres, ...). A local SQLite file cannot work on Vercel because
// serverless functions run on a read-only, ephemeral filesystem.
if (!process.env.DATABASE_URL) {
  console.error("[db] DATABASE_URL is not set — database calls will fail.");
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db = globalForPrisma.prisma ?? new PrismaClient();

// Reuse one client per runtime instance (dev hot-reload and warm serverless
// invocations) to avoid exhausting database connections.
globalForPrisma.prisma = db;
