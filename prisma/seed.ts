import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PrismaClient, QuestionType } from "@prisma/client";

// Load .env automatically when running via `tsx prisma/seed.ts` (without overriding existing env vars)
function loadLocalEnv() {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIndex = line.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      let val = line.slice(eqIndex + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

loadLocalEnv();

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

const DEFAULT_QUESTIONS: Array<{
  order: number;
  slug: string;
  text: string;
  type: QuestionType;
}> = [
  {
    order: 1,
    slug: "last-sorry-exact",
    // Exact wording required by user — do NOT translate or modify.
    text: "Kadaisiya soldrenga last sorry, last year enna theivasenji mothal yepidi irunthingalo apdiyae irunga",
    type: QuestionType.YES_NO,
  },
  {
    order: 2,
    slug: "fresh-new-year-start",
    text: "Will you let me walk into this New Year gently, honestly, and make things right between us?",
    type: QuestionType.YES_NO,
  },
  {
    order: 3,
    slug: "what-hurt-most",
    text: "What hurt you the most that you want me to truly understand and never repeat?",
    type: QuestionType.OPEN_ENDED,
  },
  {
    order: 4,
    slug: "keep-good-memories",
    text: "Can we leave every heavy moment behind in last year and keep our softness alive?",
    type: QuestionType.YES_NO,
  },
  {
    order: 5,
    slug: "anything-in-heart",
    text: "Before this New Year truly begins, is there anything left in your heart you want to tell me?",
    type: QuestionType.OPEN_ENDED,
  },
];

const DEFAULT_CONFIG: Array<{ key: string; value: string }> = [
  {
    key: "closing_title",
    value: process.env.CLOSING_TITLE || "Happy New Year, Truly.",
  },
  {
    key: "closing_message",
    value:
      process.env.CLOSING_MESSAGE ||
      "Thank you for reading every word and giving me one more honest chance. I promise to protect what matters, stay gentle, listen better, and show up the way you always deserved.",
  },
  {
    key: "closing_signature",
    value: process.env.CLOSING_SIGNATURE || "Always sorry, always hoping for us.",
  },
];

async function main() {
  console.log("Seeding questions...");
  for (const q of DEFAULT_QUESTIONS) {
    await prisma.question.upsert({
      where: { slug: q.slug },
      update: {
        order: q.order,
        text: q.text,
        type: q.type,
        isActive: true,
      },
      create: {
        order: q.order,
        slug: q.slug,
        text: q.text,
        type: q.type,
        isActive: true,
      },
    });
  }

  console.log("Seeding app config...");
  for (const item of DEFAULT_CONFIG) {
    await prisma.appConfig.upsert({
      where: { key: item.key },
      update: {},
      create: item,
    });
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || "Admin";

  if (adminEmail && adminPassword && adminPassword.length >= 8) {
    console.log(`Ensuring admin user exists for ${adminEmail}...`);
    await prisma.adminUser.upsert({
      where: { email: adminEmail },
      update: {
        name: adminName,
        passwordHash: hashPassword(adminPassword),
      },
      create: {
        email: adminEmail,
        name: adminName,
        passwordHash: hashPassword(adminPassword),
      },
    });
    console.log("Admin user seeded.");
  } else {
    console.warn(
      "Skipped admin user seed: set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in .env to create an admin account."
    );
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
