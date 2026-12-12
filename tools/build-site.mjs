import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import project from '../package.json' with { type: 'json' };

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist', 'site');
const game = join(output, 'game');
const repoUrl = project.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');

await mkdir(game, { recursive: true });
const html = (await readFile(join(root, 'site', 'index.html'), 'utf8'))
  .replaceAll('__SITE_URL__', project.homepage)
  .replaceAll('__REPO_URL__', repoUrl)
  .replaceAll('__RELEASE_TAG__', 'v' + project.version);
const demo = (await readFile(join(root, 'index.html'), 'utf8'))
  .replace('<html lang="ru">', '<html lang="ru" data-static-demo>')
  .replace('<head>', '<head>\n  <link rel="canonical" href="' + project.homepage + '">');

await Promise.all([
  writeFile(join(output, 'index.html'), html),
  writeFile(join(output, '.nojekyll'), ''),
  writeFile(join(output, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
    project.homepage + '</loc></url></urlset>\n'),
  writeFile(join(game, 'index.html'), demo),
  ...['site.css', 'battle.png'].map(file => copyFile(join(root, 'site', file), join(output, file))),
  ...['src/ui', 'src/data', 'src/game', 'src/map', 'assets'].map(folder =>
    cp(join(root, folder), join(game, folder), {
      recursive: true,
      filter: path => path === join(root, folder) || /\.(js|css|png|webp)$/.test(extname(path)),
    })),
]);

console.log(output);
