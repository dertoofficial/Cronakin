import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import project from '../package.json' with { type: 'json' };
import { units } from '../src/data/units.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist', 'site');
const game = join(output, 'game');
const repoUrl = project.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
const release = 'v' + project.version;
const installer = repoUrl + '/releases/download/' + release + '/Cronakin-' + project.version + '-Setup.exe';
const tactics = {
  sword: 'Встаёт на пути врага и прикрывает союзников. Подведи его вплотную к стене, чтобы пробить проход.',
  bow: 'Держится за спиной мечника и стреляет издалека. Технология «Пограничные стрелки» открывает ему посты на стене.',
  potion: 'Лечит соседних союзников и бросает зелье по площади. В центре оно наносит 3 урона, вокруг — 1,5.',
  miner: 'Работает на шахте пять ходов. Направление «Экономика» удваивает добычу маны.',
  spear:
    'Бьёт сильнее вблизи. С помощью «Перелёта» может перепрыгнуть через бойцов и приземлиться на третьей клетке.',
};
const stats = (unit) =>
  [
    ['Здоровье', unit.hp, 'hp'],
    unit.passive
      ? ['Мана за ход', '+1', 'mana']
      : [
          'Урон',
          unit.rangedDamage ? unit.damage + ' / ' + unit.rangedDamage.toLocaleString('ru') : unit.damage,
          'damage',
        ],
    unit.passive ? ['Срок работы', '5 ходов', 'duration'] : ['Дистанция', unit.range, 'range'],
  ]
    .map(
      ([title, value, icon]) => `<div><dt><i class="stat ${icon}"></i>${title}</dt><dd>${value}</dd></div>`,
    )
    .join('');
const party = [];
const roster = [];
const details = {};
for (const [index, [kind, text]] of Object.entries(tactics).entries()) {
  const unit = units[kind];
  details[kind] = `<div class="identity"><i class="portrait" aria-hidden="true" style="--x:${index * 25}%"></i>
    <div><p class="caption">${unit.group}</p><h3>${unit.name}</h3></div></div>
    <p>${text}</p><dl>${stats(unit)}</dl>`;
  const portrait = `<i class="portrait" style="--x:${index * 25}%" aria-hidden="true"></i>`;
  party.push(
    `<a href="#army" class="hero-unit ${kind}" data-unit="${kind}" aria-label="${unit.name}">${portrait}</a>`,
  );
  roster.push(`<button type="button" aria-label="${unit.name} · ${unit.cost} ед. маны" data-unit="${kind}" aria-pressed="${index === 0}" style="--x:${index * 25}%">
    <span class="art">${portrait}<span class="cost"><span class="sr-only">Мана </span>${unit.cost}</span></span>
    <span class="name">${unit.name}</span>
  </button>
  <template id="info-${kind}">${details[kind]}</template>`);
}

await mkdir(game, { recursive: true });
const html = (await readFile(join(root, 'site', 'index.html'), 'utf8'))
  .replaceAll('__SITE_URL__', project.homepage)
  .replaceAll('__REPO_URL__', repoUrl)
  .replaceAll('__RELEASE_TAG__', release)
  .replaceAll('__EXE__', installer)
  .replaceAll('__ZIP__', installer.replace('-Setup.exe', '-win-x64.zip'))
  .replaceAll('__LABEL__', project.version.replace('-beta.', ' · Beta '))
  .replace('__RULES__', repoUrl + '/blob/main/txt/document/' + encodeURIComponent('Кодекс королевств.md'))
  .replace('__PARTY__', party.join(''))
  .replace('__ROSTER__', roster.join(''))
  .replace('__PROFILE__', details.sword);
const template = (await readFile(join(root, 'index.html'), 'utf8'))
  .replace('<html lang="ru">', '<html lang="ru" data-static-demo>')
  .replace('<head>', '<head>\n  <link rel="canonical" href="' + project.homepage + '">');


const styles = /<link rel="stylesheet" href="([^"]+)">/g;
const modules = /<script type="module" src="([^"]+)"><[/]script>/g;
const entries = (pattern) => Array.from(template.matchAll(pattern), (match) => match[1]);
const css = await Promise.all(entries(styles).map((path) => readFile(join(root, path), 'utf8')));
const bundle = async (loader, contents) => {
  const result = await build({
    stdin: { contents, loader, resolveDir: root },
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    external: loader === 'css' ? ['../../assets/*'] : [],
    outfile: join(game, 'src/ui/tutorial.' + loader),
    write: false,
  });
  const file = result.outputFiles[0];
  await mkdir(join(game, 'src/ui'), { recursive: true });
  await writeFile(file.path, file.contents);
  return './src/ui/tutorial.' + loader;
};
const script = await bundle('js', entries(modules).map((path) => 'import "' + path + '";').join('\n'));
const style = await bundle('css', css.join('\n'));
const demo = template.replace(styles, '').replace(modules, '').replace(
  '</head>',
  '<link rel="stylesheet" href="' + style + '">\n  <script type="module" src="' + script + '"></script>\n</head>',
);

await Promise.all([
  writeFile(join(output, 'index.html'), html),
  writeFile(join(output, '.nojekyll'), ''),
  writeFile(
    join(output, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
      project.homepage +
      '</loc></url></urlset>\n',
  ),
  writeFile(join(game, 'index.html'), demo),
  copyFile(join(root, 'src/ui/twilight.css'), join(game, 'src/ui/twilight.css')),
  cp(join(root, 'site', 'fonts'), join(output, 'fonts'), { recursive: true }),
  ...['site.css', 'site.js', 'battle.webp', 'deck.webp', 'tree.webp', 'cover.jpg'].map((file) =>
    copyFile(join(root, 'site', file), join(output, file)),
  ),
  ...['assets'].map((folder) =>
    cp(join(root, folder), join(game, folder), {
      recursive: true,
      filter: (path) => path === join(root, folder) ||
        (!path.endsWith('keep-pixel.png') && /\.(png|webp|svg|woff2)$/.test(extname(path))),
    }),
  ),
]);

console.log(output);
