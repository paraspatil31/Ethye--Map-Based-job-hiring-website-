const fs = require("fs");
const path = require("path");

const FORBIDDEN_SECRETS = [
  "JWT_SECRET",
  "MONGODB_URI",
  "TURNSTILE_SECRET_KEY",
  "SMTP_PASS",
  "S3_SECRET_ACCESS_KEY",
  "AWS_SECRET_ACCESS_KEY",
];

function checkDirectory(dir) {
  if (!fs.existsSync(dir)) {
    console.error(`ERROR: Client dist directory not found at ${dir}. Run build first.`);
    process.exit(1);
  }

  const matches = [];
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true });

  for (const entry of files) {
    if (entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".mjs") || entry.name.endsWith(".html"))) {
      const fullPath = path.join(entry.parentPath || entry.path || dir, entry.name);
      try {
        const content = fs.readFileSync(fullPath, "utf8");
        for (const secretName of FORBIDDEN_SECRETS) {
          if (content.includes(secretName)) {
            matches.push({ file: entry.name, secret: secretName });
          }
        }
      } catch {
        // ignore
      }
    }
  }

  return matches;
}

function main() {
  const distDir = path.resolve(__dirname, "../apps/client/dist");
  console.log(`==> Scanning client bundle for server-only secret leaks in ${distDir}...`);

  const leaks = checkDirectory(distDir);
  if (leaks.length > 0) {
    console.error(`\nFAILED: Discovered ${leaks.length} server-only secret token(s) in client distribution:`);
    leaks.forEach((l) => console.error(` - Found '${l.secret}' in ${l.file}`));
    process.exit(1);
  }

  console.log("PASS: Client bundle contains no server-only secrets.");
  process.exit(0);
}

main();
