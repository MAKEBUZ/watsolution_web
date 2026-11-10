const fs = require('node:fs');
const { randomBytes, generateKeyPairSync } = require('node:crypto');
const path = require('node:path');
const file = path.join(__dirname, '../.env.local');
if (!fs.existsSync(file)) {
  const { privateKey } = generateKeyPairSync('ed25519');
  fs.writeFileSync(file, [
    '# Generated exclusively for the Docker sandbox. Never use production credentials here.',
    `JWT_SECRET_BASE64=${randomBytes(48).toString('base64')}`,
    `OFFLINE_SIGNING_KEY_BASE64=${privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')}`,
    '',
  ].join('\n'), { mode: 0o600, flag: 'wx' });
}
console.log('Docker local configuration ready (.env.local).');
