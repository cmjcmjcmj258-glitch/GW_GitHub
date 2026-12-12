import { execSync } from 'child_process';
import { existsSync, rmSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const distDir = resolve(rootDir, 'dist');
const outZip = resolve(rootDir, 'quotesnap-extension.zip');

if (!existsSync(distDir)) {
  console.error('dist/ does not exist. Run npm run build first.');
  process.exit(1);
}

if (existsSync(outZip)) {
  rmSync(outZip);
}

try {
  execSync(`zip -r "${outZip}" .`, { cwd: distDir, stdio: 'inherit' });
  console.log(`\nPackaged extension to ${outZip}`);
} catch {
  // Fallback to Python zipfile if zip CLI is unavailable
  execSync(
    `python3 -c "import shutil; shutil.make_archive('${outZip.replace(/\.zip$/, '')}', 'zip', '${distDir}')"`,
    { stdio: 'inherit' }
  );
  console.log(`\nPackaged extension to ${outZip}`);
}
