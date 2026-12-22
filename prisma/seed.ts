import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required to seed the database");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

async function main() {
  const templates = [
    {
      slug: "gift",
      name: "Gift Website",
      description: "Create a personalised website to celebrate someone special.",
      category: "gift",
      configuration: {
        version: 1,
        fields: ["title", "message", "buttonLabel", "image", "music"],
      },
    },
    {
      slug: "apology",
      name: "Apology Website",
      description: "Make a thoughtful, personal apology page.",
      category: "apology",
      configuration: {
        version: 1,
        fields: ["title", "message", "buttonLabel", "image", "music"],
      },
    },
  ];

  for (const template of templates) {
    await prisma.template.upsert({
      where: { slug: template.slug },
      update: template,
      create: template,
    });
  }

  // Paid plan pricing and allowances remain unset until supplied by the owner.
  const plans = [
    { slug: "starter", name: "Starter", qrLimit: 2 },
    { slug: "pro", name: "Pro", qrLimit: null },
    { slug: "premium", name: "Premium", qrLimit: null },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      update: {},
      create: {
        ...plan,
        description: `${plan.name} plan; configure pricing before activation.`,
        priceMinor: null,
        currency: null,
        billingInterval: null,
        features: { templates: plan.slug === "starter" ? ["gift", "apology"] : [] },
        isActive: false,
      },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error("Database seed failed", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
