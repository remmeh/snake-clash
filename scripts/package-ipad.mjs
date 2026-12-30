import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../ios/SnakeClash/WebGame/index.html', import.meta.url);
const html = await readFile(file, 'utf8');
const app = html
  .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>')
  .replace(/(<link rel="stylesheet") crossorigin /, '$1 ')
  .replace('href="./" aria-label="Snake Clash home"', 'href="./index.html" aria-label="Snake Clash home"')
  .replace(/\s*<link rel="manifest"[^>]*>/, '');

if (!app.includes('<script defer src=') || app.includes('type="module"')) {
  throw new Error('The iPad game needs a single classic JavaScript bundle.');
}
await writeFile(file, app);
