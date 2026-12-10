import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../config/db.js";
import { UserModel } from "../models/userModel.js";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main(): Promise<void> {
  const email = (getArg("--email") || process.env.ADMIN_EMAIL)?.trim().toLowerCase();
  const password = getArg("--password") || process.env.ADMIN_PASSWORD;
  const name = (getArg("--name") || process.env.ADMIN_NAME || "Platform Admin").trim();

  if (!email || !password) {
    console.error(
      "Usage: tsx src/scripts/createAdmin.ts --email admin@example.com --password <min-8-chars> [--name \"Admin Name\"]"
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("Password must be at least 8 characters long.");
    process.exit(1);
  }

  await connectDB();

  const existing = await UserModel.findOne({ email }).lean();
  if (existing) {
    console.error(`User with email ${email} already exists.`);
    await disconnectDB();
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await UserModel.create({
    name,
    email,
    passwordHash,
    role: "admin",
    isActive: true,
    tokenVersion: 0,
  });

  console.info(`Admin created successfully: ${admin.email} (id: ${admin._id.toString()})`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error("Failed to create admin:", err);
  await disconnectDB();
  process.exit(1);
});
