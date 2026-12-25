import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';

// npm run adds the local Wrangler binary to PATH. Only fixed arguments and
// a generated filename go to the command line, never database metadata.
function wrangler(args, capture = false) {
  return execFileSync('wrangler', args, {
    shell: process.platform === 'win32',
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit'
  });
}

const template = readFileSync('wrangler.toml', 'utf8');
const placeholder = '00000000-0000-0000-0000-000000000000';
const name = 'study-notes-auth';
let config = 'wrangler.toml';
if (template.includes(placeholder)) {
  if (!template.includes('database_name = "' + name + '"')) {
    throw new Error('Check the D1 database_name in wrangler.toml.');
  }
  const databases = JSON.parse(wrangler(['d1', 'list', '--json'], true));
  const matches = databases.filter(db => db.name === name);
  const id = matches[0]?.uuid;
  if (matches.length !== 1 || typeof id !== 'string' || id === placeholder ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Expected one D1 database named ' + name + '. Check the Cloudflare account and D1 permissions.');
  }
  // Keep relative Worker and migration paths intact without editing tracked files.
  config = '.wrangler-deploy-' + randomUUID() + '.toml';
  writeFileSync(config, template.replace(placeholder, id), { flag: 'wx', mode: 0o600 });
}
try {
  wrangler(['d1', 'migrations', 'apply', 'DB', '--remote', '--config', config]);
  wrangler(['deploy', '--config', config]);
} finally {
  if (config !== 'wrangler.toml') unlinkSync(config);
}
