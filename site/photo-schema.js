'use strict';
(() => {
  // Only copy the metadata the gallery uses. Cache paths belong to the packaged catalogue.
  const topics = new Set(['nature', 'city', 'street', 'portrait', 'car']);
  const fields = {
    id: 60,
    source: 32,
    category: 12,
    title: 320,
    author: 512,
    license: 24,
    licenseUrl: 128,
    page: 1536,
    url: 2048,
    thumb: 2048,
  };
  const optional = { originalTitle: 512, published: 10, position: 16 };
  const limits = Object.entries({ ...fields, ...optional });
  const unsafe = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
  const fraction = /^(?:100|[1-9]?\d)% (?:100|[1-9]?\d)%$/;
  const films = {
    tearsofsteel: ['tearsofsteel/tearsofsteel-1080-png', 'graded_edit_final_', 'CC BY 3.0'],
    sintel: ['sintel/sintel-1080-png', '000', 'CC BY 3.0'],
    bbb: ['BBB/BBB-1080-png', 'big_buck_bunny_', 'CC BY 3.0'],
    cosmos: ['cosmoslaundromat/Cosmos_Laundromat_1-2k-png', '', 'CC BY-SA 4.0'],
    ed: ['ED/ED-1080-png', '', 'CC BY 2.5'],
  };

  function licenseMatches(p) {
    const base = 'https://creativecommons.org/';
    if (p.license === 'CC0' || p.license === 'CC0 1.0')
      return p.licenseUrl === base + 'publicdomain/zero/1.0/';
    const match = /^CC (BY(?:-SA)?) (2\.0|2\.5|3\.0|4\.0)(?: ([a-z]{2,3}))?$/.exec(p.license);
    if (!match) return false;
    const [, kind, version, country] = match;
    return (
      p.licenseUrl ===
      base + 'licenses/' + kind.toLowerCase() + '/' + version + '/' + (country ? country + '/' : '')
    );
  }

  function commons(p) {
    if (!topics.has(p.category) || !/^wm-[1-9]\d{0,14}$/.test(p.id)) return false;
    const page = /^https:\/\/commons\.wikimedia\.org\/wiki\/File:([^/?#]+\.jpe?g)$/i.exec(p.page);
    const image =
      /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/thumb\/[a-f\d]\/[a-f\d]{2}\/([^/?#]+\.jpe?g)\/1920px-([^/?#]+\.jpe?g)$/i.exec(
        p.url,
      );
    if (!page || !image || p.thumb !== p.url.replace('/1920px-', '/500px-')) return false;
    // Both Commons code paths use UTF-8 filenames, sometimes with different percent encoding.
    // Reject malformed encodings before a credit can reach decodeURIComponent in the gallery.
    const filename = decodeURIComponent(page[1]).replaceAll(' ', '_');
    return (
      !unsafe.test(filename) &&
      !/[\\/<>]/.test(filename) &&
      filename === decodeURIComponent(image[1]) &&
      (image[2] === 'thumbnail.jpg' || filename === decodeURIComponent(image[2]))
    );
  }

  function flickr(p) {
    const page = /^https:\/\/www\.flickr\.com\/photos\/([\w.@~-]{1,128})\/([1-9]\d{0,18})\/?$/.exec(p.page);
    if (!page || page[1] === '.' || page[1] === '..' || p.id !== 'op-' + page[2] || !topics.has(p.category))
      return false;
    const image =
      /^https:\/\/live\.staticflickr\.com\/\d{1,8}\/(\d+)_[a-z0-9]{1,64}(?:_[a-z0-9]{1,8})?\.jpg$/;
    return [p.url, p.thumb].every((link) => image.exec(link)?.[1] === page[2]);
  }

  function hubble(p) {
    const key = /^hst-((?:pot[mw]|heic|opo)\d{4}[a-z])$/.exec(p.id)?.[1];
    const cdn = 'https://cdn.esahubble.org/archives/images/';
    return (
      !!key &&
      p.category === 'cosmos' &&
      p.license === 'CC BY 4.0' &&
      p.page === 'https://esahubble.org/images/' + key + '/' &&
      p.url === cdn + 'wallpaper4/' + key + '.jpg' &&
      p.thumb === cdn + 'thumb700x/' + key + '.jpg'
    );
  }

  function blender(p) {
    const parts = /^film-([a-z]+)-(\d{5})$/.exec(p.id);
    if (p.category !== 'film' || !parts || !Object.hasOwn(films, parts[1])) return false;
    const [folder, prefix, license] = films[parts[1]];
    const root = 'https://media.xiph.org/' + folder + '/';
    return (
      p.license === license &&
      p.page === root + 'README.txt' &&
      p.url === root + prefix + parts[2] + '.png' &&
      p.thumb === p.url
    );
  }

  const sources = new Map([
    ['Wikimedia Commons', commons],
    ['Flickr', flickr],
    ['ESA/Hubble', hubble],
    ['Blender Studio', blender],
  ]);

  function clean(value) {
    try {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const p = {};
      for (const [key, limit] of limits) {
        if (!Object.hasOwn(value, key)) {
          if (Object.hasOwn(optional, key)) continue;
          return null;
        }
        const part = value[key];
        if (typeof part !== 'string' || part.length > limit || !part.trim() || unsafe.test(part)) return null;
        p[key] = part;
      }
      if (p.position && !fraction.test(p.position)) return null;
      if (
        p.published &&
        (p.published.startsWith('0000') ||
          !/^\d{4}-\d{2}-\d{2}$/.test(p.published) ||
          new Date(p.published).toISOString().slice(0, 10) !== p.published)
      )
        return null;
      if ([p.url, p.page, p.thumb].some((url) => !url.startsWith('https://') || /[\s"<>\\]/.test(url)))
        return null;
      if (!licenseMatches(p) || !sources.get(p.source)?.(p)) return null;
      for (const key of ['title', 'author', 'originalTitle']) {
        if (p[key]) p[key] = p[key].trim().replaceAll('<', '＜').replaceAll('>', '＞');
      }
      return p;
    } catch {
      return null;
    }
  }

  const schema = Object.freeze({ clean });
  if (typeof window !== 'undefined') window.RizhiPhotoSchema = schema;
  if (typeof module !== 'undefined' && module.exports) module.exports = schema;
})();
