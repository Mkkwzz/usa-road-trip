// Кандидаты фото для каждой точки: из категории места на Wikimedia Commons и поиска по названию.
// Отбор делается глазами, выбранные файлы записываются в photo-picks.mjs.
import { readFile, writeFile } from 'node:fs/promises';
import { commons, usable } from './commons.mjs';
import { PHOTO_SOURCES } from './photo-sources.mjs';

const OUT = process.argv[2] ?? new URL('./photo-candidates.json', import.meta.url);
const out = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));

for (const [id, { category, search }] of Object.entries(PHOTO_SOURCES)) {
  if (out[id]?.length) continue;
  const found = new Map();
  const collect = async (params) => {
    for (const photo of await commons(params)) if (usable(photo)) found.set(photo.file, photo);
  };
  await collect({ generator: 'categorymembers', gcmtitle: `Category:${category}`, gcmtype: 'file', gcmlimit: '150' });
  await collect({ generator: 'search', gsrsearch: `${search} filetype:bitmap filew:>1600`, gsrnamespace: '6', gsrlimit: '40' });
  out[id] = [...found.values()].sort((a, b) => b.score - a.score).slice(0, 8);
  console.log(id.padEnd(14), out[id].length);
  await writeFile(OUT, JSON.stringify(out));
}
