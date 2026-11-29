import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';
import jwt from 'jsonwebtoken';

const usage =
  'Usage: npm run dev:jwt -- --issuer <issuer> --audience <audience> (or set JWT_ISSUER and JWT_AUDIENCE).';

function main() {
  if (process.env.NODE_ENV?.trim().toLowerCase() === 'production') {
    console.error('dev:jwt is forbidden when NODE_ENV=production.');
    process.exitCode = 1;
    return;
  }

  let values;
  try {
    ({ values } = parseArgs({
      options: { issuer: { type: 'string' }, audience: { type: 'string' } },
      strict: true,
      allowPositionals: false,
    }));
  } catch {
    console.error(usage);
    process.exitCode = 1;
    return;
  }
  const issuer = values.issuer ?? process.env.JWT_ISSUER;
  const audience = values.audience ?? process.env.JWT_AUDIENCE;
  if (!issuer?.trim() || !audience?.trim()) {
    console.error('JWT issuer and audience are required. ' + usage);
    process.exitCode = 1;
    return;
  }

  try {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const token = jwt.sign({}, privateKey, {
      algorithm: 'RS256',
      issuer,
      audience,
      subject: '4a76da5b-5465-41e4-8e68-6e3f20424e43',
      expiresIn: 1800,
    });
    // Anchor artifacts to this repository's already ignored .cache directory.
    const cache = fileURLToPath(new URL('../.cache/', import.meta.url));
    mkdirSync(cache, { recursive: true, mode: 0o700 });
    const keyDirectory = mkdtempSync(join(cache, 'dev-jwt-'));
    writeFileSync(join(keyDirectory, 'private.pem'), privateKey, {
      mode: 0o600,
      flag: 'wx',
    });
    writeFileSync(join(keyDirectory, 'public.pem'), publicKey, {
      mode: 0o600,
      flag: 'wx',
    });
    console.log(JSON.stringify({ token, publicKey, keyDirectory }, null, 2));
  } catch {
    console.error('Unable to generate temporary development JWT credentials.');
    process.exitCode = 1;
  }
}

main();
