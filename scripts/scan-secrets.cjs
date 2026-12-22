const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ALLOWLIST = [
  "CLOUDFLARE_TEST_SITE_KEY",
  "1x0000000000000000000000000000000AA",
  "0x4AAAAAAAxxxx",
  "replace_with_a_secure_random_string",
  "test-jwt-secret",
  "test-refresh-token",
  "your_jwt_secret_here",
  "your-secure-random-jwt-secret",
  "<password>",
  "your_username",
];

const SECRET_PATTERNS = [
  { type: "JWT Secret", regex: /(?:JWT_SECRET|jwt_secret)\s*[:=]\s*["']?([^"'\s\n]{8,})/ },
  { type: "MongoDB URI with Password", regex: /mongodb(?:\+srv)?:\/\/[^:]+:([^@\s\n]+)@/ },
  { type: "Turnstile Secret", regex: /(?:TURNSTILE_SECRET_KEY|turnstile_secret)\s*[:=]\s*["']?([^"'\s\n]{10,})/ },
  { type: "AWS Access Key", regex: /AKIA[0-9A-Z]{16}/ },
  { type: "Generic Private Key", regex: /-----BEGIN (?:RSA )?PRIVATE KEY-----/ },
];

function isAllowlisted(line, filePath) {
  if (filePath.endsWith(".env.example")) return true;
  if (/:\s*z\./.test(line)) return true;
  return ALLOWLIST.some((allowed) => line.includes(allowed));
}

function isTestFile(filePath) {
  return filePath.endsWith(".test.ts") || filePath.endsWith(".spec.ts");
}

function scanFile(filePath) {
  if (
    filePath.includes("node_modules") ||
    filePath.includes(".git") ||
    filePath.endsWith(".png") ||
    filePath.endsWith(".svg") ||
    filePath.endsWith(".woff") ||
    filePath.endsWith(".woff2") ||
    filePath.endsWith(".webm") ||
    filePath.endsWith("pnpm-lock.yaml")
  ) {
    return [];
  }

  const findings = [];
  const inTestFile = isTestFile(filePath);
  try {
    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split("\n");
    lines.forEach((line, idx) => {
      if (isAllowlisted(line, filePath)) return;

      for (const pattern of SECRET_PATTERNS) {
        // Test files intentionally pass dummy JWT_SECRET strings to validate env/auth checks;
        // still scan test files for real MongoDB URIs, AWS keys, private keys, and Turnstile keys.
        if (inTestFile && pattern.type === "JWT Secret") continue;
        const match = pattern.regex.exec(line);
        if (match) {
          const secretSnippet = match[1] ? match[1].slice(0, 4) : match[0].slice(0, 4);
          findings.push({
            file: filePath,
            line: idx + 1,
            type: pattern.type,
            starts: `${secretSnippet}****`,
          });
        }
      }
    });
  } catch {
    // Ignore read errors
  }
  return findings;
}

function main() {
  console.log("==> Running SEC-006 Secret Scanner...");
  const errors = [];

  // Check 1: Check if any real .env file is git-tracked
  try {
    const trackedFiles = execSync("git ls-files", { encoding: "utf8" }).split("\n");
    for (const f of trackedFiles) {
      const trimmed = f.trim();
      if (
        (trimmed === ".env" || trimmed.endsWith("/.env") || trimmed.includes(".env.production")) &&
        !trimmed.endsWith(".example")
      ) {
        errors.push(`CRITICAL: Tracked environment file detected: ${trimmed}`);
      }
    }
  } catch (err) {
    console.warn("Could not execute git ls-files:", err.message);
  }

  // Check 2: Scan tracked working tree files
  try {
    const trackedFiles = execSync("git ls-files", { encoding: "utf8" }).split("\n");
    for (const file of trackedFiles) {
      const trimmed = file.trim();
      if (trimmed && fs.existsSync(trimmed)) {
        const fileFindings = scanFile(trimmed);
        for (const f of fileFindings) {
          errors.push(`Secret found in ${f.file}:${f.line} [${f.type}] (starts with: ${f.starts})`);
        }
      }
    }
  } catch (err) {
    console.warn("Could not scan working tree files:", err.message);
  }

  if (errors.length > 0) {
    console.error(`\nFAILED: Found ${errors.length} secret or tracked env issue(s):`);
    errors.forEach((e) => console.error(` - ${e}`));
    process.exit(1);
  }

  console.log("PASS: No tracked secrets or exposed .env files found.");
  process.exit(0);
}

main();
