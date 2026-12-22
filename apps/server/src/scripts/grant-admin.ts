import readline from "node:readline";
import mongoose from "mongoose";
import { UserModel, AdminAuditLogModel } from "../models/index.js";
import { getEnv } from "../config/env.js";

async function promptConfirmation(promptText: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export async function grantAdmin(targetEmail: string, allowProduction = false): Promise<void> {
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction && !allowProduction) {
    throw new Error(
      "SAFETY REFUSAL: Running in production requires explicit flag --allow-production."
    );
  }

  const env = getEnv();
  const mongoUri = env.MONGODB_URI || "mongodb://127.0.0.1:27017/ethye";

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(mongoUri);
  }

  const normalizedEmail = targetEmail.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail });

  if (!user) {
    throw new Error(`User not found with email: ${normalizedEmail}`);
  }

  const existingRoles = Array.isArray(user.roles) ? user.roles : [user.activeRole || "seeker"];
  if (existingRoles.includes("admin")) {
    console.log(`User ${normalizedEmail} is already an administrator.`);
    return;
  }

  console.log(`Target User ID: ${user._id}`);
  console.log(`Target Full Name: ${user.fullName}`);
  console.log(`Current Roles: ${existingRoles.join(", ")}`);

  // Require typed confirmation
  const confirmation = await promptConfirmation(
    `Type 'CONFIRM_GRANT_ADMIN' to grant administrator privileges to ${normalizedEmail}: `
  );

  if (confirmation !== "CONFIRM_GRANT_ADMIN") {
    console.log("Operation cancelled. Confirmation text did not match.");
    return;
  }

  user.roles = [...existingRoles, "admin"];
  user.status = "active";
  await user.save();

  await AdminAuditLogModel.create({
    actorEmail: "CLI_OPERATOR",
    action: "grant_admin",
    targetType: "user",
    targetId: user._id,
    before: { roles: existingRoles },
    after: { roles: user.roles },
    reasonCode: "CLI_HUMAN_GRANT",
    note: `Administrator role granted via CLI script to ${normalizedEmail}`,
  });

  console.log(`SUCCESS: Administrator privileges successfully granted to ${normalizedEmail}.`);
}

// CLI execution
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  const args = process.argv.slice(2);
  const emailIdx = args.indexOf("--email");
  const allowProd = args.includes("--allow-production");

  if (emailIdx === -1 || !args[emailIdx + 1]) {
    console.error("Usage: pnpm tsx src/scripts/grant-admin.ts --email <user-email> [--allow-production]");
    process.exit(1);
  }

  const email = args[emailIdx + 1];
  grantAdmin(email, allowProd)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Error granting admin:", err.message);
      process.exit(1);
    });
}
