import https from 'node:https';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const address = process.argv[2] || 'localhost';
const ca = readFileSync(fileURLToPath(new URL('../outputs/lan/AS-Connect-Local-CA.pem', import.meta.url)));
async function request(path) {
  return new Promise((resolve, reject) => {
    const req = https.get({ hostname: address, port: 5175, path, ca, timeout: 2000 }, response => {
      response.resume();
      response.on('end', () => response.statusCode === 200 ? resolve() : reject(new Error(`HTTP ${response.statusCode}`)));
    });
    req.on('timeout', () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
  });
}
let ready = false;
for (let attempt = 0; attempt < 30; attempt++) {
  try { await request('/'); await request('/api/health'); ready = true; break; }
  catch (error) { if (attempt === 29) console.error(error.message); else await new Promise(resolve => setTimeout(resolve, 500)); }
}
if (!ready) process.exitCode = 1;
else console.log('TLS identity, certificate chain, frontend and API verified.');
