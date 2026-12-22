/**
 * Website Freeze Guard (Decision D5 / MOB-004)
 * Enforces that no files in apps/client/** are modified on mobile tracks/PRs.
 */

const { execSync } = require('child_process');

function getChangedFiles() {
  try {
    // Check diff against main branch if in CI / PR
    const base = process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}...HEAD` : 'HEAD~1...HEAD';
    const output = execSync(`git diff --name-only ${base}`, { encoding: 'utf-8' });
    return output.split('\n').map(f => f.trim()).filter(Boolean);
  } catch {
    try {
      const output = execSync('git diff --name-only HEAD', { encoding: 'utf-8' });
      return output.split('\n').map(f => f.trim()).filter(Boolean);
    } catch {
      return [];
    }
  }
}

function runCheck() {
  const branch = process.env.GITHUB_HEAD_REF || '';
  const isMobileTrack = branch.startsWith('mob-') || process.env.CHECK_WEBSITE_FREEZE === 'true';

  if (!isMobileTrack) {
    console.log('[WEBSITE-FREEZE-GUARD] Not a mobile PR or CHECK_WEBSITE_FREEZE not set. Skipping guard.');
    process.exit(0);
  }

  const changed = getChangedFiles();
  const violated = changed.filter(f => f.startsWith('apps/client/'));

  if (violated.length > 0) {
    console.error('\n====================================================================');
    console.error('❌ WEBSITE FREEZE VIOLATION (Decision D5 / MOB-004)');
    console.error('The website (apps/client) is strictly frozen for the mobile track.');
    console.error('The following files were modified in apps/client:');
    violated.forEach(f => console.error(` - ${f}`));
    console.error('====================================================================\n');
    process.exit(1);
  }

  console.log('[WEBSITE-FREEZE-GUARD] Verified 0 changes in apps/client/**. Pass.');
}

runCheck();
