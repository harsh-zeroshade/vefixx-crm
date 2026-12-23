// Builds the sibling vefixxoffice site into the admin dist folder.
// The deployed domain then serves vefixxoffice at / and the CRM app at /crm.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const adminRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const officeRoot = path.resolve(adminRoot, '..', 'vefixxoffice');
const distDir = path.join(adminRoot, 'dist');
const tempSrc = path.join(adminRoot, '.office-build-src');

async function main() {
  if (!fs.existsSync(path.join(officeRoot, 'index.html'))) {
    console.warn('[build-office] ../vefixxoffice not found, skipping office build');
    return;
  }

  await fsp.rm(tempSrc, { recursive: true, force: true });
  await fsp.mkdir(tempSrc, { recursive: true });
  await fsp.cp(path.join(officeRoot, 'src'), path.join(tempSrc, 'src'), { recursive: true });
  await fsp.copyFile(path.join(officeRoot, 'index.html'), path.join(tempSrc, 'index.html'));

  // The office page uses its own favicon path so it does not clash with the CRM favicon.
  let html = await fsp.readFile(path.join(tempSrc, 'index.html'), 'utf8');
  html = html.replace('href="/favicon.svg"', 'href="/office-favicon.svg"');
  await fsp.writeFile(path.join(tempSrc, 'index.html'), html);

  const outDir = path.join(distDir, 'office-tmp');
  await build({
    configFile: false,
    root: tempSrc,
    base: '/',
    publicDir: false,
    logLevel: 'warn',
    plugins: [react(), tailwindcss()],
    build: {
      outDir,
      emptyOutDir: true,
      assetsDir: 'office-assets',
      target: 'es2020',
      sourcemap: false,
      cssCodeSplit: true,
    },
  });

  await fsp.rename(path.join(outDir, 'index.html'), path.join(distDir, 'office.html'));
  await fsp.rm(path.join(distDir, 'office-assets'), { recursive: true, force: true });
  await fsp.rename(path.join(outDir, 'office-assets'), path.join(distDir, 'office-assets'));
  await fsp.rm(outDir, { recursive: true, force: true });

  // Office images are loaded by absolute /images/... paths.
  const imagesSrc = path.join(officeRoot, 'public', 'images');
  if (fs.existsSync(imagesSrc)) {
    await fsp.cp(imagesSrc, path.join(distDir, 'images'), { recursive: true });
  }
  const faviconSrc = path.join(officeRoot, 'public', 'favicon.svg');
  if (fs.existsSync(faviconSrc)) {
    await fsp.copyFile(faviconSrc, path.join(distDir, 'office-favicon.svg'));
  }

  // Vercel serves dist/index.html for a missing route, so the CRM shell uses another name.
  const crmIndex = path.join(distDir, 'index.html');
  if (fs.existsSync(crmIndex)) {
    await fsp.rename(crmIndex, path.join(distDir, 'crm.html'));
  }

  console.log('[build-office] office built to /office.html, CRM shell at /crm.html');
}

try {
  await main();
} finally {
  await fsp.rm(tempSrc, { recursive: true, force: true });
}
