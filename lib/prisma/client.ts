import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { getDatabaseUrl } from "@/config/environment";
import { createLazySingleton } from "@/lib/prisma/lazy-singleton";

const globalForPrisma = globalThis as typeof globalThis & {
  mrAnttPrisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: getDatabaseUrl() });
  return new PrismaClient({ adapter });
}

const getModulePrismaClient = createLazySingleton(createPrismaClient);

/** Defer configuration reads until a database operation is actually requested. */
export function getPrismaClient(): PrismaClient {
  if (globalForPrisma.mrAnttPrisma) return globalForPrisma.mrAnttPrisma;

  const client = getModulePrismaClient();
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.mrAnttPrisma = client;
  }
  return client;
}
