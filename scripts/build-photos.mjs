// Собирает манифест фото по списку из photo-picks.json: ссылки, авторы, лицензии.
// Файлы не скачиваются: сайт показывает их напрямую с Wikimedia Commons. Запуск: npm run photos
import { readFile, writeFile } from 'node:fs/promises';
import { commons } from './commons.mjs';

const picks = JSON.parse(await readFile(new URL('./photo-picks.json', import.meta.url), 'utf8'));
const titles = Object.values(picks).flat();
const found = new Map();
for (let i = 0; i < titles.length; i += 40) {
  for (const p of await commons({ titles: titles.slice(i, i + 40).join('|') })) found.set(p.file, p);
}
const out = {};
for (const [id, list] of Object.entries(picks)) {
  out[id] = list.map((file) => {
    const p = found.get(file);
    if (!p) throw new Error(`Нет файла на Commons: ${file}`);
    if (!/^(CC0|Public domain|CC BY(-SA)? \d)/i.test(p.license)) throw new Error(`Неподходящая лицензия ${p.license}: ${file}`);
    const { url, width, height, author, license, licenseUrl, page } = p;
    return { url, width, height, author, license, licenseUrl, page };
  });
}
await writeFile(new URL('../src/data/photos.generated.json', import.meta.url), JSON.stringify(out));
console.log(`Мест: ${Object.keys(out).length}, фото: ${titles.length}`);
