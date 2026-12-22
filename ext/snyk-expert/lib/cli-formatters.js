import fs from 'node:fs';
import path from 'node:path';

export function printHelp() {
  console.log(`
Usage: npx @evcrate/snyk-expert [options]
       snyk-expert-install [options]

Install portable Snyk specialist instructions and skills into a project's .agents/ directory.

Options:
  -t, --target <target>     Target agent layout (required: 'agents')
  -d, --directory <path>    Project directory to install into
  -n, --dry-run             Preview installation changes without modifying any files
  -f, --force               Authorize overwriting existing files when collisions occur
  -y, --yes                 Confirm overwrite non-interactively (requires --force)
  -h, --help                Show this help message
  -v, --version             Show package version
`);
}

export function printVersion(packageRoot) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
    console.log(pkg.version || '1.0.0');
  } catch (_) {
    console.log('1.0.0');
  }
}

export function printDryRun(plan) {
  console.log(`\nDry run preview for ${plan.targetDir}:`);
  for (const a of plan.additions) {
    console.log(`  + .agents/${a.relativePath || a.relPath} (new)`);
  }
  for (const r of plan.replacements) {
    console.log(`  ! .agents/${r.relativePath || r.relPath} (collision: differs)`);
  }
  for (const u of plan.unchanged) {
    console.log(`  = .agents/${u.relativePath || u.relPath} (identical, will skip)`);
  }
  console.log(`\nSummary: ${plan.additions.length} to add, ${plan.replacements.length} to replace, ${plan.unchanged.length} unchanged.`);
}

export function printInstallationSuccess(targetDir, result, plan) {
  console.log(`\nInstalled assets:`);
  for (const c of result.committed) {
    const isReplacement = plan.replacements.some(r => (r.relativePath || r.relPath) === c);
    console.log(`  ${isReplacement ? '!' : '+'} .agents/${c}`);
  }
  if (result.unchanged.length > 0) {
    console.log(`\nPreserved identical assets:`);
    for (const u of result.unchanged) {
      console.log(`  = .agents/${u}`);
    }
  }

  console.log(`\nInstallation complete! Installed into ${path.join(targetDir, '.agents')}`);
  console.log(`\nNext steps:`);
  console.log(`1. Use .agents/skills/cmd-snyk-remediate/SKILL.md for the main-owned remediation workflow.`);
  console.log(`2. Load .agents/skills/cmd-snyk-remediate/agents/snyk-expert.md for generic subagent dispatch.`);
  console.log(`3. If generic dispatch is unavailable, read the nested prompt and linked skills inline.`);
  console.log(`4. Use snyk-cli for authorized setup/login/scan; snyk-fix for dependency remediation.`);
  console.log(`   Installation does not configure native host discovery or authenticate Snyk.`);
}
