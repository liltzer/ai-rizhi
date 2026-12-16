'use strict';
(() => {
  const endpoint = 'https://commons.wikimedia.org/w/api.php';
  const source = 'Wikimedia Commons';
  const featured = (name) => 'Featured pictures of ' + name;
  const quality = (name) => 'Quality images of ' + name;
  const groups = {
    nature: ['mountains', 'landscapes', 'waterfalls', 'lakes', 'coasts', 'forests'].map(featured),
    city: [featured('cityscapes'), featured('skylines'), quality('cityscapes'), featured('bridges')],
    car: ['Ferrari automobiles', 'Porsche 911', 'Lamborghini automobiles'].map(quality),
    street: [featured('people'), quality('people'), quality('fishing'), featured('concerts')],
    portrait: [featured('women'), quality('women')],
  };
  const cursors = new Map();
  const counts = new Map();
  const unsafe =
    /\b(?:nudes?|nudity|naked|naturis[tm]s?|topless|lingerie|bikinis?|swimwear|swimsuits?|underwear|bare[ -]?(?:chest|breast)\w*|eroti\w*|fetish\w*|porn\w*|sex(?:ual\w*)?|genitals?|penis|vulva|breasts?|body[ -]?(?:paint\w*|makeup)|boudoir|striptease|bondage|nsfw|gore|corpse\w*|blood\w*|wounds?|graphic violence|weapons?|guns?|rifles?|war|warfare|battles?|military|soldiers?|protests?|crash\w*|accidents?|dead|murder|executions?|disasters?|explosions?|fires?|suicide|combat|graffiti|AI|generative|generated|midjourney|stable diffusion|synthetic|renders?|illustrations?|drawings?|paintings?|screenshots?|collages?|sculptures?|statues?|posters?|deletion requests?|copyvio)\b|裸|色情|成人向|血腥|枪支|desnud[ao]s?|nackt|nudisme|ヌード|обнажён/iu;
  const sensitive =
    /\b(?:underage|playboy|burlesque|pole dancing|gotipua|pin-up|bra|undress\w*|nudi\w*|stable-diffusion|deepfakes?|beachwear|swimm\w*|bathing|bathers?|sunbath\w*|bañándose|costume da bagno|badeanzug|裸体|shirtless|undergarments?|see-through|leotard|photo manipulation|computer graphics|artificial intelligence|drug use)\b/i;
  const minor =
    /\b(?:girls?|boys?|child\w*|kids?|teens?|teenagers?|schools?|students?|minors?|babies|baby|youth|junior)\b|儿童|少年|少女/iu;
  const contexts = {
    street:
      /\b(?:fisherm[ae]n|fishers?|rowing|paddling|casting (?:a )?net|markets?|vendors?|jazz|violinists?|pianists?|accordion|classical musicians|guitarists?|workers?|weavers?|farmers?|crafts?m[ae]n|artisans?|dancers?|dancing|dance festivals?|festivals?|street (?:photography|perform\w*|musicians?)|harvesting|tea pickers?|boat race|potters?|textile|agricultur\w*|reflections of people|basket weaving)\b/i,
    portrait:
      /\b(?:headscarves|headscarf|traditional (?:dress|clothing|costume)|wearing (?:a |an )?(?:\w+ ){0,2}(?:dress|sari|hat|coat|shawl|shirt|suit|jacket)|in (?:a |an )?(?:\w+ ){0,2}(?:dress|kimono|sari|coat|shirt|jacket)|women at work|female musicians|pop musicians|singers?|musicians?|violinists?|women reading|woman reading|headshots?|chess players?|venetian mask|folk costumes?|textile drying|female clothing|speaking at|giving a speech)\b/i,
    car: /\b(?:ferrari|lamborghini|porsche|huracán|aventador)\b/i,
  };

  // Commons returns HTML attribution fragments. Extract text only, in both Node and browsers.
  function plain(value) {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_, key) => {
        if (key[0] !== '#') return named[key.toLowerCase()];
        const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
      })
      .replace(/[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function photo(page, category) {
    const image = page?.imageinfo?.[0];
    if (!Number.isSafeInteger(image?.width) || !Number.isSafeInteger(image?.height)) return;
    if (
      page.ns !== 6 ||
      !Number.isSafeInteger(page.pageid) ||
      page.pageid <= 0 ||
      !/^File:.+\.jpe?g$/i.test(page.title) ||
      !image ||
      image.mime !== 'image/jpeg' ||
      image.width < 1920 ||
      image.height < 960 ||
      image.width / image.height < 1.27 ||
      image.width / image.height > 2.35
    )
      return;
    const field = (key) => plain(image.extmetadata?.[key]?.value);
    const originalTitle = plain(page.title.slice(5));
    const categories = field('Categories');
    const context = [originalTitle, field('ImageDescription'), categories].join(' ').replaceAll('_', ' ');
    if (!categories || unsafe.test(context) || minor.test(context) || sensitive.test(context)) return;
    if (contexts[category] && !contexts[category].test(category === 'car' ? originalTitle : context)) return;
    if (
      category === 'car' &&
      /\b(?:engines?|interior|steering wheel|dashboard|motors?|seats?|logos?|badges?|rims?|wheels?|exhaust|scale model|replica|detail|close-up)\b/i.test(
        originalTitle,
      )
    )
      return;
    let author = field('Attribution') || field('Artist');
    author = author
      .replace(/^user:/i, '')
      .replace(/\s*\(\s*talk\s*·\s*contribs\s*\)/gi, '')
      .split(' NOTE: This image is a panorama')[0]
      .split(' or alternatively ')[0]
      .replace(/^This Photo was taken by Timothy A\. Gonsalves .*/i, 'Timothy A. Gonsalves')
      .trim();
    if (!author || author.length > 130 || /^(unknown|anonymous|not provided)$/i.test(author)) return;
    const license = field('LicenseShortName');
    const cc = /^CC (BY(?:-SA)?) ([234]\.\d)(?: ([a-z]{2,3}))?$/.exec(license);
    if (license !== 'CC0' && !cc) return;
    const path = cc
      ? 'licenses/' + cc[1].toLowerCase() + '/' + cc[2] + '/' + (cc[3] ? cc[3] + '/' : '')
      : 'publicdomain/zero/1.0/';
    const licenseUrl = 'https://creativecommons.org/' + path;
    const stated = field('LicenseUrl')
      .replace(/^http:/, 'https:')
      .replace(/\/deed(?:\.[a-z_-]+)?$/i, '/');
    if (stated !== licenseUrl && stated !== licenseUrl.slice(0, -1)) return;
    if (typeof image.thumburl !== 'string') return;
    const url = image.thumburl.split('?')[0];
    if (
      !/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#]+\/1920px-[^/?#]+\.jpe?g$/i.test(
        url,
      )
    )
      return;
    const title = originalTitle
      .replace(/\.jpe?g$/i, '')
      .replaceAll('_', ' ')
      .replace(/\s*\((?:cropped|edited|crop\s*\d*|\d{1,4} of \d{1,4})\)$/i, '')
      .replace(/[, ]+\d{4}-\d\d-\d\d, DD [\d-]+(?: HDR)?$/i, '')
      .replace(/[, .]+(?:\d\d-\d\d-\d{4}\. )?\((?:actm|d\.j\.b)\.?\)(?: \d+)?$/i, '')
      .replace(/[, ]+\d{8} \d{4}(?: \d{4})?$/, '')
      .replace(/\s*\((?:TCE|GIMS|CDB)\d+[\w-]*\)$/i, '')
      .replace(
        /\s*(?:[-, ]+)?\s*\(?(?:IMG|DSC[F_]?|PXL|GPTemp|PANA|A7CR?|1[XY]7A|028A|P)\s*[-_]?\d{3,}[\w-]*\)?$/i,
        '',
      )
      .replace(/\s*\((?:\d{7,}|\d{1,3})\)$/, '')
      .replace(/(?: -- \d{4} -- [\d-]+| - \d\d?| \d{2,3}|-\d{6,})$/, '')
      .trim();
    if (title.length < 3 || /^[\d ._-]+$/.test(title)) return;
    const published = String(image.timestamp).match(/^\d{4}-\d\d-\d\d(?=T)/)?.[0];
    return {
      id: 'wm-' + page.pageid,
      source,
      category,
      title,
      originalTitle,
      author,
      license,
      licenseUrl,
      page:
        'https://commons.wikimedia.org/wiki/File:' +
        encodeURIComponent(page.title.slice(5).replaceAll(' ', '_')),
      url,
      thumb: url.replace('/1920px-', '/500px-'),
      ...(published && { published }),
      ...(category === 'portrait' && { position: '50% 35%' }),
    };
  }

  async function batch(category, group, signal, advance) {
    const cursor = advance && cursors.get(group);
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      origin: '*',
      generator: 'categorymembers',
      gcmtitle: 'Category:' + group,
      gcmtype: 'file',
      gcmsort: 'timestamp',
      gcmdir: 'desc',
      gcmlimit: '48',
      prop: 'imageinfo',
      iiprop: 'timestamp|mime|size|url|extmetadata',
      iiurlwidth: '1920',
      iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl|ImageDescription|Categories',
      ...(cursor && { gcmcontinue: cursor }),
    });
    const res = await globalThis.fetch(endpoint + '?' + params, {
      signal,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      ...(typeof window === 'undefined' && {
        headers: { 'User-Agent': 'AIRizhiGallery/1.0 (https://github.com/liltzer/ai-rizhi)' },
      }),
    });
    if (!res.ok) throw new Error('Commons HTTP ' + res.status);
    const data = await res.json();
    if (!Array.isArray(data.query?.pages))
      throw new Error('Commons ' + (data.error?.code || 'empty category'));
    const next = data.continue?.gcmcontinue;
    if (advance || !cursors.has(group)) {
      if (typeof next === 'string' && next.length < 120) cursors.set(group, next);
      else cursors.delete(group);
    }
    return data.query.pages.map((page) => photo(page, category)).filter(Boolean);
  }

  function turn(key) {
    const n = counts.get(key) || 0;
    counts.set(key, n + 1);
    return n;
  }

  async function load({ signal, topic = 'all' } = {}) {
    signal?.throwIfAborted();
    if (topic !== 'all' && !Object.hasOwn(groups, topic)) throw new RangeError('Unsupported Commons topic');
    const jobs = [];
    if (topic === 'all') {
      const hour = Math.floor(Date.now() / 3600000);
      const i = turn('all') + hour;
      for (const category of ['nature', i % 2 ? 'city' : 'car', i % 2 ? 'street' : 'portrait']) {
        const list = groups[category];
        jobs.push(
          batch(
            category,
            list[(turn(category) + Math.floor(hour / (category === 'nature' ? 1 : 2))) % list.length],
            signal,
            false,
          ),
        );
      }
    } else {
      // Re-read one newest selection, and use the independent category cursor for variety.
      const list = groups[topic];
      const i = turn(topic) % list.length;
      jobs.push(
        batch(topic, list[i], signal, false),
        batch(topic, list[(i + 1) % list.length], signal, true),
      );
    }
    const taken = new Map();
    const results = await Promise.allSettled(jobs);
    signal?.throwIfAborted();
    for (const result of results) {
      if (result.status === 'fulfilled') for (const item of result.value) taken.set(item.id, item);
    }
    if (!taken.size)
      throw (
        results.find((result) => result.status === 'rejected')?.reason ||
        new Error('Commons 暂无符合条件的照片')
      );
    // A single event or a burst of near-identical frames should not dominate the feed.
    const titles = new Set();
    const credits = new Map();
    const recent = [...taken.values()].sort((a, b) => (b.published || '').localeCompare(a.published || ''));
    return recent.filter(({ title, category, author }) => {
      const key = category + ':' + author;
      const count = credits.get(key) || 0;
      if (titles.has(title) || count >= 5) return false;
      titles.add(title);
      credits.set(key, count + 1);
      return true;
    });
  }

  const feed = Object.freeze({ fetch: load });
  if (typeof window !== 'undefined') window.RizhiCommonsFeed = feed;
  if (typeof module !== 'undefined' && module.exports) module.exports = feed;
})();
