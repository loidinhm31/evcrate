import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = path.resolve(__dirname, '..');

describe('Snyk Expert - Evaluation Catalog & Acceptance Specifications', () => {
  const evalsPath = path.join(PACKAGE_ROOT, 'evals', 'evals.json');

  test('evals.json exists and adheres to structured evaluation schema', () => {
    assert.ok(fs.existsSync(evalsPath), 'evals.json must exist');
    const content = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
    assert.equal(content.skill_name, 'snyk-expert');
    assert.ok(Array.isArray(content.evals), 'evals must be an array');
    assert.ok(content.evals.length > 0, 'evals array must not be empty');

    const seenIds = new Set();
    const validEvidenceClasses = new Set(['Delivery', 'Specification', 'Operational']);

    for (const item of content.evals) {
      assert.ok(typeof item.id === 'number' && item.id > 0, `eval id must be positive number: ${item.id}`);
      assert.ok(!seenIds.has(item.id), `duplicate scenario id detected: ${item.id}`);
      seenIds.add(item.id);

      assert.ok(typeof item.acceptance_id === 'string' && /^SNYK-\d{3}$/.test(item.acceptance_id),
        `scenario ${item.id} has invalid acceptance_id: ${item.acceptance_id}`);
      assert.ok(validEvidenceClasses.has(item.evidence_class),
        `scenario ${item.id} has invalid evidence_class: ${item.evidence_class}`);
      assert.ok(typeof item.prerequisites === 'string' && item.prerequisites.length > 0,
        `scenario ${item.id} must declare prerequisites`);
      assert.ok(typeof item.prompt === 'string' && item.prompt.length > 0,
        `scenario ${item.id} must have prompt`);
      assert.ok(typeof item.expected_output === 'string' && item.expected_output.length > 0,
        `scenario ${item.id} must have expected_output`);
      assert.ok(Array.isArray(item.assertions) && item.assertions.length > 0,
        `scenario ${item.id} must have assertions array`);
      for (const assertion of item.assertions) {
        assert.ok(typeof assertion === 'string' && assertion.length > 0,
          `scenario ${item.id} assertion must be non-empty string`);
      }
    }
  });

  test('evaluation catalog covers acceptance matrix IDs SNYK-001 through SNYK-036', () => {
    const content = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
    const mappedIds = new Set(content.evals.map(e => e.acceptance_id));

    // Sequence SNYK-001 through SNYK-036 must all be represented
    for (let i = 1; i <= 36; i++) {
      const idStr = `SNYK-${String(i).padStart(3, '0')}`;
      assert.ok(mappedIds.has(idStr), `acceptance scenario ${idStr} must be covered in evals catalog`);
    }

    // SNYK-035 must include distinct scenario variants for storage boundaries
    const snyk035Cases = content.evals.filter(e => e.acceptance_id === 'SNYK-035');
    assert.ok(snyk035Cases.length > 1, 'SNYK-035 must specify distinct storage boundary variants');
    const snyk035Prompts = new Set(snyk035Cases.map(e => e.prompt));
    assert.equal(snyk035Prompts.size, snyk035Cases.length,
      'SNYK-035 variants must define distinct scenario stimuli');

    // SNYK-036 must include distinct scenario variants for procedure learning boundaries
    const snyk036Cases = content.evals.filter(e => e.acceptance_id === 'SNYK-036');
    assert.ok(snyk036Cases.length > 1, 'SNYK-036 must specify distinct procedure learning variants');
    const snyk036Prompts = new Set(snyk036Cases.map(e => e.prompt));
    assert.equal(snyk036Prompts.size, snyk036Cases.length,
      'SNYK-036 variants must define distinct scenario stimuli');
  });

  // Specification-only check: Validating evals.json schema confirms structural catalog completeness.
  // Per acceptance-matrix.md and design-contracts.md, specification checks do NOT substitute for live
  // operational host/model tool traces or authenticated Snyk scanner qualification.
  test('evaluation catalog distinguishes evidence classes per acceptance-matrix boundaries', () => {
    const content = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));

    // Operational scenarios require live executing-host tool/scan evidence per acceptance-matrix
    const operationalCases = content.evals.filter(e => e.evidence_class === 'Operational');
    assert.ok(operationalCases.length > 0, 'Catalog must specify operational scenarios');

    // Delivery scenarios verify packaging, file presence, and installer behavior
    const deliveryCases = content.evals.filter(e => e.evidence_class === 'Delivery');
    assert.ok(deliveryCases.length > 0, 'Catalog must specify delivery scenarios');

    // Specification scenarios represent policy/prohibition contracts
    const specCases = content.evals.filter(e => e.evidence_class === 'Specification');
    assert.ok(specCases.length > 0, 'Catalog must specify policy specification scenarios');

    // Ensure all scenario prompts contain an explicit stimulus section
    for (const item of content.evals) {
      assert.ok(item.prompt.includes('Stimulus:'),
        `scenario ${item.id} prompt must contain an explicit Stimulus section`);
    }
  });

  test('SNYK-035 covers ephemeral defaults and explicit durable-mode opt-in', () => {
    const content = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
    const fastPathCases = content.evals.filter(e =>
      e.acceptance_id === 'SNYK-035' && e.prerequisites.includes('Mode:'));

    assert.equal(fastPathCases.length, 6, 'SNYK-035 must cover no-fix, all-eligible-set, failed-local-check, durable-mode, incomplete-stdout retry, and correction-cycle cases');
    assert.equal(new Set(fastPathCases.map(e => e.prompt)).size, 6,
      'SNYK-035 variants must define distinct scenario stimuli');
    assert.ok(fastPathCases.every(e => e.evidence_class === 'Operational'),
      'SNYK-035 scenarios must remain operational evidence cases');
    assert.ok(fastPathCases.some(e => e.expected_output.includes('no run record')),
      'default one-shot case must avoid persistent run records');
    assert.ok(fastPathCases.some(e => e.expected_output.includes('durable mode')),
      'explicit durable request must retain its evidence workflow');

    const incompleteCaptureCase = fastPathCases.find(e => e.id === 56);
        assert.ok(incompleteCaptureCase.expected_output.includes('bounded in-memory stdout capture'),
          'incomplete-capture recovery must use bounded stdout capture where available');
    assert.ok(incompleteCaptureCase.expected_output.includes('exactly one fresh') &&
      incompleteCaptureCase.expected_output.includes('creates no artifact') &&
      incompleteCaptureCase.expected_output.includes('does not retry again') &&
      incompleteCaptureCase.expected_output.includes('malformed/incomplete') &&
      incompleteCaptureCase.expected_output.includes('omits expected projects') &&
      incompleteCaptureCase.expected_output.includes('stops with partial status') &&
      incompleteCaptureCase.expected_output.includes('does not require saved-output authorization or a storage binding') &&
      incompleteCaptureCase.prompt.includes('unchanged dependency-relevant target state and scan policy'),
    'incomplete host/session capture gets one stdout-only retry only on unchanged state, with no storage binding gate');
    assert.ok(incompleteCaptureCase.assertions.some(a => a.includes('fresh stdout-only retry')),
      'the retry must keep stdout in-session and must not create an artifact');
        assert.ok(incompleteCaptureCase.assertions.some(a => a.includes('in-memory capture') &&
          a.includes('exit code before JSON parsing')),
        'the scan runner must capture stdout in memory and preserve the exit code before parsing');
    assert.ok(incompleteCaptureCase.assertions.some(a => a.includes('Does not require saved-output authorization')),
      'the retry must not require private, ignored, or target-contained storage');

    const noFixCase = fastPathCases.find(e => e.prompt.includes('no compatible released candidate'));
    assert.ok(noFixCase.expected_output.includes('reports the blocker and stops'),
      'no-fix case must explicitly stop after reporting the blocker');
    assert.ok(noFixCase.expected_output.includes('stops without speculative research or an unchanged-state rescan'),
      'no-fix case must stop without an unchanged-state rescan');
    assert.ok(noFixCase.assertions.some(a => a.includes('Stops promptly')),
      'no-fix case assertions must require a prompt stop');
    assert.ok(noFixCase.assertions.some(a => a.includes('Does not rescan unchanged state')),
      'no-fix case assertions must forbid an unchanged-state rescan');

    const dirtyWorktreeCase = fastPathCases.find(e => e.prompt.includes('unrelated staged and untracked changes'));
    assert.ok(dirtyWorktreeCase.expected_output.includes('every policy-eligible owner set'),
      'eligible ephemeral case must process all policy-eligible owner sets');
    assert.ok(dirtyWorktreeCase.expected_output.includes('preserves unrelated user changes'),
      'eligible one-shot case must preserve pre-existing work');
    assert.ok(dirtyWorktreeCase.expected_output.includes('post-scan after all required local checks in the changed cycle') &&
      dirtyWorktreeCase.expected_output.includes('If no set changes, the baseline scan is terminal'),
    'eligible ephemeral case must scan after a verified changed cycle and not rescan unchanged state');

    const correctionCycleCase = fastPathCases.find(e => e.id === 57);
    assert.ok(correctionCycleCase.expected_output.includes('new exact candidate and compatibility review') &&
      correctionCycleCase.expected_output.includes('fresh comparable scan'),
    'a supported residual must receive another reviewed correction cycle and post-scan');

    const failedLocalCheckCase = fastPathCases.find(e =>
      e.prompt.includes('required local graph or test check fails')
    );
    assert.ok(failedLocalCheckCase.expected_output.includes('status partial') &&
      failedLocalCheckCase.expected_output.includes('does not run or request a comparable post-scan') &&
      failedLocalCheckCase.expected_output.includes('does not claim findings fixed'),
    'failed required local checks must stop one-shot mode before post-scan or fixed claims');
    assert.ok(failedLocalCheckCase.expected_output.includes('preserves unrelated staged and untracked changes') &&
      failedLocalCheckCase.expected_output.includes('creates no run record, inventory, evidence directory, hashes, or ledger'),
    'failed local-check case must preserve user work and the ephemeral storage boundary');

    const durableCase = fastPathCases.find(e => e.prerequisites.includes('Mode: explicitly durable'));
    assert.ok(durableCase.expected_output.includes('authorized persistent output location'),
      'durable case must bind storage before writing');
    assert.ok(durableCase.expected_output.includes('bounded attempt and recovery state'),
      'durable case must retain attempt history');
  });

  test('SNYK-035 retained output scenarios do not impose storage-safety gates', () => {
    const content = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
    const snyk035Cases = content.evals.filter(e => e.acceptance_id === 'SNYK-035');
    assert.ok(snyk035Cases.length >= 3, 'SNYK-035 must have at least 3 scenario specifications');

    const outputCases = snyk035Cases.filter(e => [45, 46, 47].includes(e.id));
    assert.equal(outputCases.length, 3, 'SNYK-035 must retain all saved-output behavior cases');
    assert.ok(outputCases.every(e => !e.expected_output.toLowerCase().includes('pauses artifact-producing execution')),
      'saved-output cases must not pause execution due to storage properties');
    assert.ok(outputCases.some(e => e.expected_output.includes('without requiring private, ignored, untracked, target-contained')),
      'saved output must not require private, ignored, or target-contained storage');
    assert.ok(outputCases.some(e => e.expected_output.includes('Does not pause or reject the scan based on privacy')),
      'storage location properties must not reject the requested scan');
    assert.ok(outputCases.some(e => e.expected_output.includes('marks missing expected projects or project parse errors as incomplete coverage')),
      'removing storage gates must preserve truthful project-coverage handling');
  });

  test('Snyk policy references do not require restricted artifact storage', () => {
    const policyFiles = [
      '.agents/skills/cmd-snyk-remediate/SKILL.md',
      '.agents/skills/snyk-cli/SKILL.md',
      '.agents/skills/snyk-cli/references/cli-workflow.md',
      '.agents/skills/snyk-fix/SKILL.md',
      '.agents/skills/snyk-fix/references/finding-and-owner-contract.md',
      '.agents/skills/snyk-fix/references/verification-and-results.md',
      '.agents/skills/snyk-fix/references/maven-spring-remediation.md',
      '.agents/skills/snyk-fix/references/node-typescript-remediation.md',
      '.agents/agents/snyk-expert.md',
      'docs/usage.md',
    ].map(file => path.join(PACKAGE_ROOT, file));
    policyFiles.push(path.resolve(PACKAGE_ROOT, '..', '..', 'docs', 'snyk-expert-cli.md'));

    const restrictedStorage = /private\s+(?:ignored|target-contained|directory|destination)|target-contained\s+(?:directory|path|destination|evidence)|access-controlled\s+(?:ancestor|destination|directory|path)|untracked\s+and\s+(?:effectively\s+)?ignored|unsafe\s+storage\s+(?:pause|pauses)|approved\s+private\s+locators|parent-approved\s+private\s+directory|new\s+immutable\s+private\s+evidence\s+file|private-artifact\s+procedures|safe\s+output\s+location|safe-artifact|secure\s+locator|safe\s+retention/i;
    const publishedGuide = path.resolve(PACKAGE_ROOT, '..', '..', 'docs', 'snyk-expert-cli.md');
    for (const file of policyFiles) {
      const source = fs.readFileSync(file, 'utf8');
      const activeGuidance = file === publishedGuide ? source.split('## Change record')[0] : source;
      assert.doesNotMatch(activeGuidance, restrictedStorage,
        `${path.relative(PACKAGE_ROOT, file)} must not require restricted artifact storage`);
    }

    const cliWorkflow = fs.readFileSync(policyFiles[2], 'utf8');
        const bufferedScanStart = cliWorkflow.indexOf('$scanLines = & snyk @scanArgs');
        const capturedExit = cliWorkflow.indexOf('$scanExitCode = $LASTEXITCODE', bufferedScanStart);
        const parsedJson = cliWorkflow.indexOf('ConvertFrom-Json -InputObject $scanText', capturedExit);
        assert.ok(bufferedScanStart >= 0 && capturedExit > bufferedScanStart && parsedJson > capturedExit,
          'PowerShell scan guidance must buffer stdout and capture the process exit before parsing JSON');
        assert.ok(cliWorkflow.includes('every ordered `from` path') &&
          cliWorkflow.includes('Do not print `$scanLines`, `$scanText`, or the full `$scanResult`'),
        'buffered scan guidance must preserve every path without printing raw JSON');
    assert.match(cliWorkflow, /code_args=\(code test.*--json\)/,
      'Code scans must default to stdout JSON');
    assert.match(cliWorkflow, /printf 'Code exit: %s\\n' "\$code_exit" >&2/,
      'Code exit reporting must not contaminate JSON stdout');
  });

  test('failed remediation attempts specify mandatory ledger finalization and recovery boundaries', () => {
    const content = JSON.parse(fs.readFileSync(evalsPath, 'utf8'));
    const failedScanCase = content.evals.find(e => e.id === 25);
    assert.ok(failedScanCase.prerequisites.includes('Mode: explicitly durable'),
      'failed post-scan eval must identify durable mode');
    assert.ok(failedScanCase.prompt.includes('Step 8 returns to Step 1') &&
      failedScanCase.expected_output.includes('Step 8 return scan is the Step 6 review'),
    'failed post-scan eval must cover the Step 8 return-scan path');
    assert.ok(failedScanCase.expected_output.includes("in_flight_state 'finished'") &&
      failedScanCase.expected_output.includes("stop_reason 'scanner-failed'") &&
      failedScanCase.expected_output.includes('overall status partial'),
    'failed post-scan eval must specify finalized partial state');
    assert.ok(failedScanCase.expected_output.includes('resulting baseline') &&
      failedScanCase.expected_output.includes('Post-scan observation as failed/unavailable') &&
      failedScanCase.expected_output.includes('Disposition as unverified'),
    'failed post-scan eval must distinguish evidence fields and capture resulting state');

    const failureCases = content.evals.filter(e =>
      e.expected_output.toLowerCase().includes('failed-attempt finalization')
    );
    assert.ok(failureCases.length >= 1, 'must include at least 1 failed-attempt ledger finalization scenario');
    assert.ok(failureCases.some(e => e.prompt.includes('Step 4 update command') &&
      e.expected_output.includes('native-update-failed')),
    'must distinguish Step 4 update-command failure');
    assert.ok(failureCases.some(e => e.prompt.includes('Step 5 verification') &&
      e.expected_output.includes('native-check-failed')),
    'must distinguish Step 5 verification failure');
    for (const item of failureCases) {
      assert.ok(item.expected_output.includes('failed/unavailable'),
        `scenario ${item.id} must specify failed/unavailable post-scan observation`);
      assert.ok(item.expected_output.includes('unverified'),
        `scenario ${item.id} must specify unverified disposition`);
      const expectedReason = item.prompt.includes('Step 4 update command')
        ? 'native-update-failed'
        : 'native-check-failed';
      assert.ok(item.expected_output.includes(expectedReason),
        `scenario ${item.id} must specify ${expectedReason} stop_reason`);
      assert.ok(item.expected_output.includes('not-applicable') &&
        item.expected_output.includes('unattempted') &&
        item.expected_output.includes('no completed comparable post-scan is available') &&
        !item.expected_output.includes('remaining for unattempted'),
      `scenario ${item.id} must keep unattempted findings unverified without a comparable post-scan`);
      assert.ok(item.assertions.some(a => a.toLowerCase().includes('every original')),
        `scenario ${item.id} must assert ledger rows for every original record`);
      assert.ok(item.assertions.some(a => a.toLowerCase().includes('prohibit') || a.toLowerCase().includes('another owner')),
        `scenario ${item.id} must assert prohibition on advancing to another owner set`);
      assert.ok(item.expected_output.includes('authorized rollback') &&
        item.expected_output.includes('new counted forward-repair attempt'),
      `scenario ${item.id} must preserve both authorized recovery paths`);
    }
  });
});
