// Builds the sibling vefixxoffice site into the admin dist folder.
// The deployed domain then serves vefixxoffice at / and the HRMS app at /hrms.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const adminRoot = path.dirname(fileURLToPath(import.meta.url));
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

  // The office page uses its own favicon path so it does not clash with the HRMS favicon.
  let html = await fsp.readFile(path.join(tempSrc, 'index.html'), 'utf8');
  html = html.replace('href="/favicon.webp"', 'href="/office-favicon.webp"');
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
  const faviconSrc = path.join(officeRoot, 'public', 'favicon.webp');
  if (fs.existsSync(faviconSrc)) {
    await fsp.copyFile(faviconSrc, path.join(distDir, 'office-favicon.webp'));
  }

  // Vercel serves dist/index.html for a missing route, so the HRMS shell uses another name.
  const hrmsIndex = path.join(distDir, 'index.html');
  if (fs.existsSync(hrmsIndex)) {
    await fsp.rename(hrmsIndex, path.join(distDir, 'hrms.html'));
  }

  console.log('[build-office] office built to /office.html, HRMS shell at /hrms.html');
}

try {
  await main();
} finally {
  await fsp.rm(tempSrc, { recursive: true, force: true });
}
