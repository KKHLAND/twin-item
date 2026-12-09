import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(rootDir, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const destDir = path.join(rootDir, 'public');
const dest = path.join(destDir, 'pdf.worker.min.mjs');

if (fs.existsSync(src)) {
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(src, dest);
  console.log('Copied pdf.worker.min.mjs to public/');
} else {
  console.error('Error: pdf.worker.min.mjs not found at', src);
  process.exitCode = 1;
}
