const UA = 'roadtrip-app-dev/0.1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (html = '') =>
  html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

export async function commons(params) {
  const query = new URLSearchParams({
    action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Assessments|ImageDescription',
    ...params,
  });
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${query}`, { headers: { 'User-Agent': UA } });
    await sleep(700);
    if (!res.ok) {
      await sleep(5000 * attempt);
      continue;
    }
    const data = await res.json();
    return Object.values(data.query?.pages ?? {}).filter((p) => p.imageinfo).map((p) => {
      const i = p.imageinfo[0];
      const m = i.extmetadata ?? {};
      const assessments = m.Assessments?.value ?? '';
      return {
        file: p.title,
        url: i.thumburl,
        width: i.thumbwidth,
        height: i.thumbheight,
        original: i.width,
        mime: i.mime,
        author: text(m.Artist?.value).slice(0, 80) || 'автор не указан',
        license: m.LicenseShortName?.value ?? '',
        licenseUrl: m.LicenseUrl?.value ?? '',
        page: i.descriptionurl,
        description: text(m.ImageDescription?.value).slice(0, 160),
        score: (/featured/.test(assessments) ? 30 : 0) + (/quality/.test(assessments) ? 20 : 0) + (/valued/.test(assessments) ? 15 : 0) + Math.min(10, i.width / 600),
      };
    });
  }
  throw new Error('Commons не отвечает');
}

export function usable(p) {
  const ratio = p.width / p.height;
  return (
    p.mime === 'image/jpeg' &&
    p.original >= 1600 &&
    ratio >= 1.25 && ratio <= 2.1 &&
    /^(CC0|Public domain|CC BY(-SA)? \d)/i.test(p.license) &&
    !/\b(map|plan|plaque|diagram|construction|improvements|poster|logo|historic american|HABS|HAER)\b/i.test(p.file)
  );
}
