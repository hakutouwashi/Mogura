import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RIDDLE_GROUPS } from '../renderer/js/core/Modes.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'docs');
const riddles = {};

function filesIn(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap(entry => {
      const file = path.join(directory, entry.name);
      return entry.isDirectory() ? filesIn(file) : [file];
    })
    .sort();
}

const hash = createHash('sha256');
for (const file of [
  ...filesIn(path.join(root, 'renderer')),
  ...RIDDLE_GROUPS.flatMap(group => filesIn(path.join(root, 'riddles', group))),
  path.join(root, 'settings.json')
]) {
  hash.update(path.relative(root, file).normalize('NFC'));
  hash.update(readFileSync(file));
}
const version = hash.digest('hex').slice(0, 12);
const assets = path.join(output, 'assets', version);

mkdirSync(output, { recursive: true });
for (const name of ['css', 'js', 'images', 'riddles']) {
  rmSync(path.join(output, name), { recursive: true, force: true });
}
cpSync(path.join(root, 'renderer'), output, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });
for (const name of ['css', 'js', 'images']) {
  cpSync(path.join(root, 'renderer', name), path.join(assets, name), { recursive: true });
}
const index = readFileSync(path.join(output, 'index.html'), 'utf8')
  .replace('./images/', `./assets/${version}/images/`)
  .replace('./css/style.css', `./assets/${version}/css/style.css`)
  .replace('./js/app.js', `./assets/${version}/js/app.js`);
writeFileSync(path.join(output, 'index.html'), index);
// RawGitHack redirects image requests to GitHub's raw file host.
const preview = index.replace("img-src 'self'", "img-src 'self' https://raw.githubusercontent.com/hakutouwashi/Mogura/");
writeFileSync(path.join(output, 'preview.html'), preview);
mkdirSync(path.join(output, 'riddles'), { recursive: true });
for (const group of RIDDLE_GROUPS) {
  const source = path.join(root, 'riddles', group);
  const target = path.join(output, 'riddles', group);
  mkdirSync(target, { recursive: true });
  riddles[group] = [];
  for (const name of readdirSync(source)) {
    if (name !== '.gitkeep' && !/\.(png|jpe?g|webp)$/i.test(name)) continue;
    const normalized = name.normalize('NFC');
    cpSync(path.join(source, name), path.join(target, normalized), { force: false, errorOnExist: true });
    if (name !== '.gitkeep') riddles[group].push(normalized);
  }
  riddles[group].sort();
}
cpSync(path.join(root, 'settings.json'), path.join(output, 'settings.json'));
writeFileSync(path.join(output, 'riddles.json'), `${JSON.stringify(riddles, null, 2)}\n`);
writeFileSync(path.join(output, '.nojekyll'), '');
console.log(`Web assets: ${version}`);
