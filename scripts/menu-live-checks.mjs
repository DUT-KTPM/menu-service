import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, delimiter } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

// Invoke through npm 11.19.0 exec so all repository checks use the pinned npm.
const npmCli = process.argv[2] ?? process.env.npm_execpath;
if (!npmCli)
  throw new Error(
    'Run via npm 11.19.0 exec -- node scripts/menu-live-checks.mjs',
  );
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_ENABLED: 'false',
  DATABASE_URL: '',
  DIRECT_DATABASE_URL: '',
  PATH: dirname(process.execPath) + delimiter + process.env.PATH,
};
const version = spawnSync(process.execPath, [npmCli, '--version'], {
  encoding: 'utf8',
  env,
});
if (version.stdout.trim() !== '11.19.0')
  throw new Error('Use npm 11.19.0 for verification');
const checks = {
  node: process.version,
  npm: version.stdout.trim(),
  startedAt: new Date().toISOString(),
  commands: [],
};
for (const name of ['build', 'lint', 'format:check', 'test']) {
  const run = spawnSync(process.execPath, [npmCli, 'run', name], {
    encoding: 'utf8',
    env,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  });
  const text = stripVTControlCharacters(run.stdout + run.stderr);
  console.log(text);
  checks.commands.push({
    command: `npm run ${name}`,
    exitCode: run.status,
    result: run.status === 0 ? 'PASS' : 'FAIL',
    ...(name === 'test'
      ? {
          testSuites: text.match(/Test Suites:[^\r\n]*/)?.[0],
          tests: text.match(/Tests:[^\r\n]*/)?.[0],
        }
      : {}),
  });
  if (run.status !== 0) process.exitCode = 1;
}
const audit = spawnSync(process.execPath, [npmCli, 'audit', '--json'], {
  encoding: 'utf8',
  env,
  maxBuffer: 4 * 1024 * 1024,
  windowsHide: true,
});
try {
  const value = JSON.parse(audit.stdout);
  checks.audit = {
    exitCode: audit.status,
    counts: value.metadata.vulnerabilities,
    affectedPackages: Object.keys(value.vulnerabilities),
  };
} catch {
  checks.audit = {
    result: 'UNVERIFIED',
    reason: 'Audit unavailable; raw output suppressed',
  };
}
checks.finishedAt = new Date().toISOString();
writeFileSync('docs/test-report/checks.json', JSON.stringify(checks, null, 2));
