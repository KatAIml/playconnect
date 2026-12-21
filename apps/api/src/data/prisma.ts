import { PrismaClient } from "@prisma/client";

// One shared connection pool for the whole data layer.
export const prisma = new PrismaClient();
