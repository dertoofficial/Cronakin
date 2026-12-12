import { packager } from '@electron/packager';
import { access, mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import manifest from '../package.json' with { type: 'json' };
import { buildInstaller } from './windows-installer.mjs';

// Only the shipped runtime belongs in app.asar. Private design notes and drawing tools stay in the project.
const runtime = /^(?:(?:assets|src)(?:\/|$)|package\.json$|index\.html$|preload\.cjs$|desktop\.mjs$|serve\.mjs$)/;
const appName = manifest.productName;
let out = join('dist', manifest.version);
try {
  await access(join(out, appName + '-win32-x64'));
  // A portable game may have player screenshots alongside the executable.
  out = await mkdtemp(join(out, 'beta3-build-'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const directories = await packager({
  dir: '.', out, name: appName, executableName: appName,
  platform: 'win32', arch: 'x64', icon: 'assets/kingdom.ico', asar: true, prune: false,
  electronVersion: manifest.devDependencies.electron, electronZipDir: process.env.KINGDOM_ELECTRON_ZIP_DIR,
  overwrite: false,
  ignore: path => Boolean(path) && !runtime.test(path.replaceAll('\\', '/').replace(/^\/+/, '')),
});
for (const directory of directories) {
  await mkdir(join(directory, 'screenshots'), { recursive: true });
  console.log(directory);
  if (process.argv.includes('--installer')) await buildInstaller(directory);
}
