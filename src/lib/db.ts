import "server-only";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

/**
 * Um cliente só, com o adaptador certo para a DATABASE_URL:
 * file:... → SQLite local; postgresql://... → Postgres (Supabase, Neon, VPS).
 */
function criar() {
  const url = process.env.DATABASE_URL?.trim() || "file:./dados/garimpo.db";
  if (url.startsWith("file:")) {
    return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  }

  const connection = new URL(url);
  const supavisorNaVercel = process.env.VERCEL === "1" &&
    connection.hostname.endsWith(".pooler.supabase.com") &&
    ["", "5432", "6543"].includes(connection.port);

  // O Prisma CLI continua usando DATABASE_URL em modo de sessão para o db push.
  // As funções usam transações para liberar a conexão ao fim de cada operação.
  if (supavisorNaVercel) connection.port = "6543";

  const ca = process.env.DATABASE_CA_CERT?.trim();
  // O pg prioriza sslmode da URI sobre o objeto ssl configurado abaixo.
  if (ca) connection.searchParams.delete("sslmode");
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: supavisorNaVercel || ca ? connection.toString() : url,
      ...(ca ? { ssl: { ca, rejectUnauthorized: true } } : {}),
      ...(supavisorNaVercel ? { max: 3, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 } : {}),
    }),
  });
}

const global = globalThis as unknown as { __db?: PrismaClient };
export const db = global.__db ?? criar();
if (process.env.NODE_ENV !== "production") global.__db = db;

export const ehSqlite = () => (process.env.DATABASE_URL?.trim() || "file:").startsWith("file:");
