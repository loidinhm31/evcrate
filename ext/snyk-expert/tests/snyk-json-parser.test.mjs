import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { parseSnykJson } from '../.agents/skills/snyk-cli/scripts/parse-snyk-json.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PARSER_PATH = path.join(PACKAGE_ROOT, '.agents', 'skills', 'snyk-cli', 'scripts', 'parse-snyk-json.mjs');

function finding(id, packageName, version, from) {
  return {
    id,
    identifiers: { CVE: [`CVE-${id}`] },
    packageName,
    version,
    severity: 'high',
    fixedIn: ['2.0.0'],
    from,
    description: 'Original finding detail'
  };
}

describe('Snyk JSON parser', () => {
  test('parses a single-project root vulnerabilities array without double-counting remediation records', () => {
    const document = {
      ok: false,
      projectName: 'example:service',
      displayTargetFile: 'pom.xml',
      packageManager: 'maven',
      vulnerabilities: [finding('ADV-1', 'group:library', '1.0.0', ['root@1', 'group:library@1.0.0'])],
      remediation: { unresolved: [finding('ADV-1', 'group:library', '1.0.0', ['root@1', 'group:library@1.0.0'])] }
    };

    const result = parseSnykJson(JSON.stringify(document));

    assert.equal(result.projectCount, 1);
    assert.equal(result.findingCount, 1);
    assert.equal(result.projects[0].projectName, 'example:service');
    assert.equal(result.projects[0].targetFile, 'pom.xml');
    assert.equal(result.projects[0].packageManager, 'maven');
    assert.equal(result.findings[0].id, 'ADV-1');
    assert.deepEqual(result.findings[0].fixedIn, ['2.0.0']);
    assert.deepEqual(result.findings[0].from, ['root@1', 'group:library@1.0.0']);
    assert.equal(result.findings[0].sourcePointer, '/vulnerabilities/0');
    assert.ok(result.findings[0].rawPropertyNames.includes('description'));
    assert.equal(Object.hasOwn(result.findings[0], 'raw'), false);
  });

  test('parses multi-project vulnerabilities and issues while preserving source order and paths', () => {
    const document = {
      projects: [
        {
          projectName: 'first',
          targetFile: 'first/pom.xml',
          packageManager: 'maven',
          vulnerabilities: [finding('ADV-1', 'group:first', '1.0.0', ['first@1', 'group:first@1.0.0'])]
        },
        {
          name: 'second',
          target: 'second/package.json',
          packageManagerName: 'npm',
          issues: [{
            issueData: { id: 'ADV-2', title: 'Second issue', severity: 'critical' },
            pkgName: 'second-package',
            pkgVersion: '3.0.0',
            paths: ['second@1', 'second-package@3.0.0']
          }]
        }
      ]
    };

    const result = parseSnykJson(JSON.stringify(document));

    assert.equal(result.projectCount, 2);
    assert.equal(result.findingCount, 2);
    assert.deepEqual(result.findings.map(item => item.id), ['ADV-1', 'ADV-2']);
    assert.equal(result.findings[1].projectName, 'second');
    assert.equal(result.findings[1].targetFile, 'second/package.json');
    assert.equal(result.findings[1].packageName, 'second-package');
    assert.equal(result.findings[1].version, '3.0.0');
    assert.equal(result.findings[1].severity, 'critical');
    assert.deepEqual(result.findings[1].from, ['second@1', 'second-package@3.0.0']);
    assert.equal(result.findings[1].sourcePointer, '/projects/1/issues/0');
  });

  test('supports bounded pages and optional raw records', () => {
    const document = {
      projectName: 'example',
      vulnerabilities: [
        finding('ADV-1', 'group:first', '1.0.0', ['root@1', 'group:first@1.0.0']),
        finding('ADV-2', 'group:second', '1.0.0', ['root@1', 'group:second@1.0.0'])
      ]
    };

    const result = parseSnykJson(JSON.stringify(document), { offset: 1, limit: 1, includeRaw: true });

    assert.equal(result.findingCount, 2);
    assert.deepEqual(result.page, { offset: 1, limit: 1, returned: 1, hasMore: false });
    assert.equal(result.findings[0].id, 'ADV-2');
    assert.equal(result.findings[0].raw.id, 'ADV-2');
  });

  test('rejects malformed JSON and invalid page bounds', () => {
    assert.throws(() => parseSnykJson('{not-json'), /Invalid Snyk JSON/);
    assert.throws(() => parseSnykJson('{}', { offset: -1 }), /non-negative integer/);
    assert.throws(() => parseSnykJson('{}', { limit: 0 }), /positive integer/);
  });

  test('CLI reads stdin, emits a bounded projection, and writes only to a new output file', () => {
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'snyk-json-parser-'));
    const input = JSON.stringify({
      projectName: 'stdin-project',
      vulnerabilities: [
        finding('ADV-1', 'group:first', '1.0.0', ['root@1', 'group:first@1.0.0']),
        finding('ADV-2', 'group:second', '1.0.0', ['root@1', 'group:second@1.0.0'])
      ]
    });
    const outputPath = path.join(temporaryDirectory, 'projection.json');

    try {
      const stdout = execFileSync(process.execPath, [PARSER_PATH, '-', '--offset', '1', '--limit', '1'], {
        encoding: 'utf8',
        input
      });
      const projection = JSON.parse(stdout);
      assert.equal(projection.findingCount, 2);
      assert.equal(projection.findings[0].id, 'ADV-2');

      execFileSync(process.execPath, [PARSER_PATH, '-', '--output', outputPath], {
        encoding: 'utf8',
        input
      });
      assert.equal(JSON.parse(fs.readFileSync(outputPath, 'utf8')).findingCount, 2);
      assert.throws(() => execFileSync(process.execPath, [PARSER_PATH, '-', '--output', outputPath], {
        encoding: 'utf8',
        input,
        stdio: ['pipe', 'pipe', 'ignore']
      }));
    } finally {
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  test('prints a projection when the script is run through a symlinked path', { skip: process.platform === 'win32' }, () => {
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'snyk-json-parser-link-'));
    try {
      const linkedParser = path.join(temporaryDirectory, 'parse-snyk-json.mjs');
      fs.symlinkSync(PARSER_PATH, linkedParser);

      const stdout = execFileSync(process.execPath, [linkedParser, '-'], {
        encoding: 'utf8',
        input: JSON.stringify({ vulnerabilities: [finding('ADV-1', 'group:library', '1.0.0', ['root@1'])] })
      });

      assert.equal(JSON.parse(stdout).findingCount, 1);
    } finally {
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });
});
