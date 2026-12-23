import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../artworks');
mkdirSync(outDir, { recursive: true });

const artboards = [
  '01-instawards-grant-announcement',
  '02-six-soroban-attestation-traps',
  '03-oidc-trusted-publishing-v011',
  '04-coreflow-cli-sprint1-ship',
];

for (const name of artboards) {
  const htmlPath = resolve(__dirname, `${name}.html`);
  const pngPath = resolve(outDir, `${name}.png`);
  execFileSync(
    '/usr/bin/google-chrome',
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--window-size=1600,900',
      '--force-device-scale-factor=2',
      `--screenshot=${pngPath}`,
      `file://${htmlPath}`,
    ],
    { stdio: 'inherit' }
  );
  console.log(`Rendered ${pngPath}`);
}
