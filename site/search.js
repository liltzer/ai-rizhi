'use strict';
// Keep local search and the command palette consistent across Chinese, Latin,
// half-width text and common punctuation in project identifiers.
(() => {
  const normalize = (value) =>
    String(value ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[·•/_.，。:：—–\-、\s]+/g, ' ')
      .trim();
  const pack = (t) => normalize(t).replace(/\s/g, '');
  const words = (t) => normalize(t).split(/\s+/).filter(Boolean);
  function fields(row) {
    const display = [
      row.title,
      row.originalTitle,
      row.author,
      row.summary,
      row.simple,
      row.category,
      row.company,
      row.channel,
      row.publication,
      row.searchable,
      row.tag,
      row.collection,
      row.dateLabel,
      row.releaseDate,
      row.eventDate,
      row.translation?.title,
      row.translation?.summary,
      row.translation?.simple,
      row.project,
      row.platform,
      row.latest,
      row.status,
    ];
    if (row.isResource)
      display.push(
        row.originalSummary,
        row.use,
        row.format,
        row.task,
        row.language,
        row.license,
        row.tags,
        row.kind,
        row.resourceType,
        row.repo,
        row.library,
        row.modelId,
      );
    return display.filter(Boolean).join(' ');
  }
  const match = (values, query) => {
    if (!query) return true;
    const source = pack(Array.isArray(values) ? values.join(' ') : values);
    return words(query).every((w) => source.includes(w));
  };
  const cache = new WeakMap();
  const topicLabels = new Map(window.RizhiTopics.list.map(({ id, label }) => [id, label]));
  function contains(row, query) {
    if (!query) return true;
    if (!cache.has(row)) {
      const values = [fields(row)];
      if (row.kind === 'model')
        values.push(...Object.values(window.RizhiPlain.explain(row)).filter((x) => typeof x === 'string'));
      if (row.isResource) values.push(...window.RizhiTopics.classify(row).map((id) => topicLabels.get(id)));
      if (row.sources?.length) values.push(row.sources.map((x) => x.name || '').join(' '));
      cache.set(row, pack(values.join(' ')));
    }
    const source = cache.get(row);
    return words(query).every((w) => source.includes(w));
  }
  const shelfIndex = new WeakMap();
  function edition(book, query) {
    const keys = Array.isArray(query) ? query : words(query);
    if (!keys.length) return { match: true };
    if (!shelfIndex.has(book))
      shelfIndex.set(book, {
        meta: pack([book.title, book.author, book.genre, book.summary, book.source].join(' ')),
        chapters: book.titles.map((s, i) => pack(s + ' ' + (book.bylines?.[i] || ''))),
      });
    const data = shelfIndex.get(book);
    const wanted = keys.filter((w) => !data.meta.includes(w));
    if (!wanted.length) return { match: true };
    const chapter = data.chapters.findIndex((title, i) =>
      wanted.every(
        (w) =>
          title.includes(w) ||
          w === '第' + (i + 1) + book.unit ||
          w === '第' + (i + 1) + '章' ||
          (keys.length > 1 && w === String(i + 1)),
      ),
    );
    return chapter < 0 ? { match: false } : { match: true, chapter };
  }
  window.RizhiSearch = { normalize, pack, words, fields, match, contains, edition };
})();
