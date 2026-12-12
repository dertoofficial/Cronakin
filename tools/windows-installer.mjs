import { execFile } from 'node:child_process';
import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import manifest from '../package.json' with { type: 'json' };

const run = promisify(execFile);

export async function buildInstaller(directory) {
  if (process.platform !== 'win32') throw new Error('The installer requires Windows and NSIS 3.');
  const source = resolve(directory);
  const output = resolve('dist', 'Cronakin-' + manifest.version + '-Setup.exe');
  const temp = await mkdtemp(resolve('dist', 'installer-'));
  const entries = await readdir(source, { recursive: true, withFileTypes: true });
  const removal = [];
  for (const entry of entries) {
    const relative = join(entry.parentPath, entry.name).slice(source.length + 1);
    if (relative.split('\\')[0] === 'screenshots') continue;
    if (!entry.isFile() && !entry.isDirectory()) throw new Error('Unsupported entry: ' + relative);
    if (/[$"]/.test(relative)) throw new Error('Invalid installer filename: ' + relative);
    const line = (entry.isDirectory() ? 'RMDir' : 'Delete') + ' "$INSTDIR\\' + relative + '"';
    removal.push(line);
  }
  // Remove only the files we ship. Preserve user screenshots and other local files.
  const list = join(temp, 'uninstall.nsh');
  await writeFile(list, '\uFEFF' + removal.reverse().join('\r\n'));
  const exe = process.env.MAKENSIS || 'makensis.exe';
  const [version, beta = '0'] = manifest.version.split('-beta.');
  await run(exe, [
    '/V2',
    '/INPUTCHARSET',
    'UTF8',
    '/DSOURCE=' + source,
    '/DOUTPUT=' + output,
    '/DREMOVAL=' + list,
    '/DVERSION=' + manifest.version,
    '/DWINDOWS_VERSION=' + version + '.' + beta,
    resolve('tools', 'installer.nsi'),
  ]);
  console.log(output);
}
