'use strict';
// Local books never leave the browser. Read entries in memory, never extract a path
// to disk or insert a file's HTML, links, scripts, or styles into the document.
(() => {
  const MB = 1024 * 1024;
  const byId = (id) => document.getElementById(id);
  const fail = (msg) => {
    throw new Error(msg);
  };
  const check = (ok, msg) => {
    if (!ok) fail(msg || '文件不完整，无法打开。请检查文件后重试。');
  };
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  function text(bytes) {
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
    try {
      return utf8.decode(bytes);
    } catch {
      return new TextDecoder('gb18030').decode(bytes);
    }
  }
  function stem(name) {
    return (
      name
        .split('/')
        .pop()
        .replace(/\.[^.]+$/, '')
        .replace(/[\u0000-\u001f]/g, '')
        .trim()
        .slice(0, 100) || '未命名'
    );
  }
  function identify(files) {
    // A stable local key to recognize a re-opened file. Keep its name out of saved progress.
    let n = 2166136261;
    for (const f of files)
      for (const ch of f.name + '|' + f.size + '|' + f.lastModified + ';')
        n = Math.imul(n ^ ch.codePointAt(0), 16777619);
    return 'local-' + (n >>> 0).toString(36) + '-' + files.length;
  }
  const allowedImage = /\.(?:jpe?g|png|gif|webp)$/i;
  const sortName = new Intl.Collator('zh-Hans', { numeric: true, sensitivity: 'base' });
  const sortFiles = (a, b) => sortName.compare(a.name, b.name);
  const loading = document.createElement('dialog');
  loading.id = 'local-load';
  loading.setAttribute('aria-labelledby', 'local-title');
  const heading = document.createElement('h2'),
    desc = document.createElement('p'),
    cancel = document.createElement('button');
  heading.id = 'local-title';
  desc.setAttribute('role', 'status');
  cancel.type = 'button';
  loading.append(heading, desc, cancel);
  document.body.append(loading);
  let task = 0;
  cancel.onclick = () => {
    task++;
    loading.close();
  };
  loading.oncancel = () => task++;
  function guard(my) {
    if (my !== task) fail('已取消');
  }
  function resolve(base, rel) {
    check(
      typeof rel === 'string' && rel.length > 0 && rel.length <= 1200 && !/[\\:\0]|^\//.test(rel),
      '电子书目录有无效的文件路径。',
    );
    const parts = base ? base.split('/').slice(0, -1) : [];
    for (const segment of rel.split('/')) {
      if (!segment || segment === '.') continue;
      if (segment === '..') {
        check(parts.length);
        parts.pop();
      } else parts.push(segment);
    }
    return parts.join('/');
  }
  // ZIP's central directory is sufficient for both EPUB and CBZ. Limit the expanded
  // bytes while streaming as well as before starting, including for malformed files.
  const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
    return i;
  });
  function checksum(b) {
    let n = -1;
    for (let i = 0; i < b.length; i++) n = (n >>> 8) ^ crcTable[(n ^ b[i]) & 255];
    return (n ^ -1) >>> 0;
  }
  async function zip(file, limit, serial) {
    const size = file.size;
    const tail = new DataView(await file.slice(Math.max(0, size - 65557)).arrayBuffer());
    const u16 = (v, p) => v.getUint16(p, true),
      u32 = (v, p) => v.getUint32(p, true);
    let i = tail.byteLength - 22;
    for (; i >= 0; i--)
      if (u32(tail, i) === 0x06054b50 && i + 22 + u16(tail, i + 20) === tail.byteLength) break;
    check(i >= 0, '压缩包不完整，请选择未加密的 EPUB 或 CBZ。');
    const count = u16(tail, i + 10),
      bytes = u32(tail, i + 12),
      offset = u32(tail, i + 16);
    check(
      count > 0 &&
        count <= 6000 &&
        bytes <= 6 * MB &&
        offset + bytes <= size - tail.byteLength + i &&
        u32(tail, i + 4) === 0 &&
        u16(tail, i + 8) === count,
      '请使用普通的小型 ZIP 文件，不支持分卷或 ZIP64。',
    );
    const dir = new DataView(await file.slice(offset, offset + bytes).arrayBuffer());
    const entries = new Map();
    let cursor = 0,
      expanded = 0,
      consumed = 0;
    for (let k = 0; k < count; k++) {
      check(cursor + 46 <= bytes && u32(dir, cursor) === 0x02014b50);
      const flags = u16(dir, cursor + 8),
        method = u16(dir, cursor + 10),
        crc = u32(dir, cursor + 16);
      const packed = u32(dir, cursor + 20),
        unpacked = u32(dir, cursor + 24),
        length = u16(dir, cursor + 28),
        head = u32(dir, cursor + 42);
      check(length && length <= 1200 && cursor + 46 + length <= bytes);
      const name = text(new Uint8Array(dir.buffer, cursor + 46, length));
      cursor += 46 + length + u16(dir, cursor + 30) + u16(dir, cursor + 32);
      if (name.endsWith('/') || /(^|\/)(__MACOSX|[.])/.test(name)) continue;
      check(!(flags & 1), '无法打开加密文件，请选择你有权阅读的无加密版本。');
      check(head + 30 + packed <= offset && cursor <= bytes);
      expanded += unpacked;
      check(expanded <= limit, '书籍解压后过大，请分卷打开。');
      const path = resolve('', name);
      check(!entries.has(path), '压缩包中有重名文件，请检查目录。');
      async function read(cap) {
        guard(serial);
        consumed += unpacked;
        check(unpacked <= cap && consumed <= limit, '文件内容过大，请分卷打开。');
        const meta = new DataView(await file.slice(head, head + 30).arrayBuffer());
        check(u32(meta, 0) === 0x04034b50 && u16(meta, 8) === method && !(u16(meta, 6) & 1));
        const first = head + 30 + u16(meta, 26) + u16(meta, 28);
        check(first + packed <= offset);
        let stream = file.slice(first, first + packed).stream();
        if (method === 8) {
          try {
            stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
          } catch {
            fail('当前浏览器不支持解压。可以升级浏览器，或直接打开 TXT 和图片。');
          }
        } else check(method === 0, '压缩方式暂不支持，请用标准 ZIP 重新打包。');
        const r = stream.getReader(),
          data = new Uint8Array(unpacked);
        let used = 0;
        try {
          while (true) {
            const { done, value } = await r.read();
            guard(serial);
            if (done) break;
            check(used + value.length <= unpacked);
            data.set(value, used);
            used += value.length;
          }
        } finally {
          await r.cancel().catch(() => {});
        }
        check(used === unpacked && checksum(data) === crc, '压缩包校验未通过，请重新选择完整文件。');
        return data;
      }
      entries.set(path, { name: path, size: unpacked, read });
    }
    return entries;
  }
  function asXml(bytes) {
    let value = utf8.decode(bytes);
    check(!/<!ENTITY\b|<\?xml-stylesheet/i.test(value), '不支持带自定义 XML 实体或外部样式指令的电子书。');
    value = value
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&emsp;/g, '　')
      .replace(/&ensp;/g, ' ');
    const doc = new DOMParser().parseFromString(value, 'application/xml');
    check(
      !doc.getElementsByTagNameNS('*', 'parsererror').length,
      'EPUB 的章节格式有误。请检查文件，或改用 TXT。',
    );
    return doc;
  }
  const elements = (el, tag) => Array.from(el.getElementsByTagNameNS('*', tag));
  function section(list, name, line) {
    const value = line.trim();
    if (!value) return;
    // Prevent huge runs of text and enormous CSS multi-column layouts.
    let left = value,
      part = 1;
    while (left) {
      check(list.length < 3000, '章节数量较多，请分卷阅读。');
      let end = Math.min(left.length, 24000);
      if (end < left.length) {
        let p = left.lastIndexOf('\n', end);
        if (p < 12000) p = left.lastIndexOf('。', end);
        if (p >= 12000) end = p + 1;
        else if (/[\uD800-\uDBFF]/.test(left[end - 1])) end--;
      }
      list.push({
        id: String(list.length + 1),
        title: name + (part === 1 ? '' : ' · 续 ' + (part - 1)),
        text: left.slice(0, end).trim(),
      });
      part++;
      left = left.slice(end).trimStart();
    }
  }
  async function fromTxt(file) {
    check(file.size <= 24 * MB, 'TXT 文件太大，请拆成 24 MB 以内的分卷。');
    const value = text(new Uint8Array(await file.arrayBuffer())).replace(/\r\n?/g, '\n');
    check(!/[\0-\x08\x0e-\x1f]/.test(value.slice(0, 4096)), '请选择纯文字文件。');
    const chapters = [],
      title = stem(file.name);
    const headings =
      /^[ \t　]*(第[一二三四五六七八九零〇十百千万两\d０-９]{1,12}[章回卷节集部篇话][^\n]{0,55}|(?:序[章言幕]|楔子|尾声|后记|番外|Chapter +\d+)[ \t　:：\-—]*[^\n]{0,30})[ \t　]*$/gim;
    let first = 0,
      name = title;
    for (const h of value.matchAll(headings)) {
      section(chapters, name, value.slice(first, h.index));
      name = h[1].trim();
      first = h.index + h[0].length;
    }
    section(chapters, name, value.slice(first));
    return { title, author: '本地文本', chapters };
  }
  function paragraphs(body) {
    const parts = [];
    const walker = (el) => {
      if (el.nodeType === Node.TEXT_NODE || el.nodeType === Node.CDATA_SECTION_NODE) {
        parts.push(el.data.replace(/[\t\n\r ]+/g, ' '));
        return;
      }
      if (el.nodeType !== Node.ELEMENT_NODE) return;
      const tag = el.localName.toLowerCase();
      if (
        [
          'script',
          'style',
          'svg',
          'object',
          'iframe',
          'audio',
          'video',
          'canvas',
          'noscript',
          'nav',
          'form',
          'template',
          'math',
        ].includes(tag) ||
        el.hasAttribute('hidden')
      )
        return;
      const block = /^(p|li|br|article|section|blockquote|h[1-6]|div|pre|tr|hr)$/.test(tag);
      if (block) parts.push('\n');
      for (const child of el.childNodes) walker(child);
      if (block) parts.push('\n');
    };
    walker(body);
    return parts
      .join('')
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  async function fromEpub(file, serial) {
    const z = await zip(file, 180 * MB, serial);
    const xml = async (name) => {
      const entry = z.get(name);
      check(entry, 'EPUB 缺少目录中列出的文件。');
      return asXml(await entry.read(5 * MB));
    };
    const root = elements(await xml('META-INF/container.xml'), 'rootfile')[0];
    const opf = resolve('', decodeURIComponent(root?.getAttribute('full-path') || ''));
    const data = await xml(opf),
      title = elements(data, 'title')[0]?.textContent.trim().slice(0, 120) || stem(file.name);
    const author = elements(data, 'creator')[0]?.textContent.trim().slice(0, 120) || '本地电子书';
    const manifest = new Map(elements(data, 'item').map((x) => [x.getAttribute('id'), x]));
    const chapters = [];
    let skipped = 0,
      bytes = 0;
    for (const ref of elements(data, 'itemref')) {
      const item = manifest.get(ref.getAttribute('idref'));
      if (!item || !['application/xhtml+xml', 'text/html'].includes(item.getAttribute('media-type')))
        continue;
      const path = resolve(opf, decodeURIComponent((item.getAttribute('href') || '').split('#')[0]));
      bytes += z.get(path)?.size || 0;
      check(bytes <= 36 * MB, '正文太大，请拆成较小的分卷。');
      const page = await xml(path);
      const body = elements(page, 'body')[0];
      if (!body) {
        skipped++;
        continue;
      }
      const lines = paragraphs(body);
      if (!lines.length) {
        skipped++;
        continue;
      }
      const heading = elements(body, 'h1')[0] || elements(body, 'h2')[0] || elements(body, 'h3')[0];
      const name =
        heading?.textContent.trim().slice(0, 100) ||
        elements(page, 'title')[0]?.textContent.trim().slice(0, 100) ||
        '第 ' + (chapters.length + 1) + ' 节';
      if (lines.length > 1 && lines[0] === name) lines.shift();
      section(chapters, name, lines.join('\n'));
    }
    check(chapters.length, '此 EPUB 没有可排版的文字。纯图片漫画可用 CBZ 或多张图片打开。');
    return {
      title,
      author,
      chapters,
      note:
        '本地 EPUB 按原书顺序排版文字，略去插图、音视频和原有样式。' +
        (skipped ? '略过 ' + skipped + ' 个无正文的页面。' : ''),
    };
  }
  async function makeComic(files, serial, urls) {
    const archive = files.length === 1 && /\.(cbz|zip)$/i.test(files[0].name);
    const pages = [],
      parts = archive
        ? [...(await zip(files[0], 400 * MB, serial)).values()].filter((f) => allowedImage.test(f.name))
        : files;
    check(
      parts.length > 0 && parts.every((f) => allowedImage.test(f.name)),
      '请选择一份 CBZ 漫画，或一起选择多张 JPG、PNG、GIF、WebP 图片。',
    );
    check(parts.length <= 500, '一次最多打开 500 页，请按卷拆分。');
    parts.sort(sortFiles);
    let dir = '',
      chapter;
    for (const part of parts) {
      guard(serial);
      const folder = part.name.slice(0, part.name.lastIndexOf('/') + 1);
      if (!chapter || dir !== folder) {
        dir = folder;
        chapter = { id: String(pages.length + 1), title: folder.split('/').at(-2) || '正文', pages: [] };
        pages.push(chapter);
      }
      desc.textContent = '检查图页 ' + (urls.length + 1) + ' / ' + parts.length;
      check(archive || part.size <= 28 * MB, '单张图片不能超过 28 MB。');
      const data = archive ? await part.read(28 * MB) : new Uint8Array(await part.arrayBuffer());
      const start = String.fromCharCode(...data.slice(0, 12));
      const type = start.startsWith('\xff\xd8\xff')
        ? 'image/jpeg'
        : start.startsWith('\x89PNG\r\n\x1a\n')
          ? 'image/png'
          : /^GIF8[79]a/.test(start)
            ? 'image/gif'
            : start.startsWith('RIFF') && start.endsWith('WEBP')
              ? 'image/webp'
              : '';
      check(type, '图页不是支持的图片格式。');
      const local = URL.createObjectURL(new Blob([data], { type }));
      urls.push(local);
      const img = new Image();
      img.src = local;
      await new Promise((ok, err) => {
        img.onload = ok;
        img.onerror = () => err(new Error('有一页无法读取，请检查漫画图片。'));
      });
      const w = img.naturalWidth,
        h = img.naturalHeight;
      check(w && h && w * h <= 50000000 && h <= 48000 && w <= 20000, '图片尺寸过大，请选择较小的图页。');
      chapter.pages.push({ local, w, h });
    }
    return {
      title: archive
        ? stem(files[0].name)
        : stem(parts[0].name) + (parts.length > 1 ? ' 等 ' + parts.length + ' 页' : ''),
      author: '本地漫画',
      chapters: pages,
    };
  }
  async function open(files) {
    const list = Array.from(files).sort(sortFiles);
    if (!list.length) return;
    const serial = ++task,
      urls = [];
    const dispose = () => {
      for (const u of urls) URL.revokeObjectURL(u);
      urls.length = 0;
    };
    heading.textContent = '正在打开本地文件';
    desc.textContent = '文件只在本机处理，关闭阅读器后释放。';
    cancel.textContent = '取消';
    if (!loading.open) loading.showModal();
    try {
      check(
        list.length <= 500 && list.reduce((n, f) => n + f.size, 0) <= 300 * MB,
        '请选择合计 300 MB 以内的文件，每次最多 500 个。',
      );
      const file = list[0],
        name = file.name;
      const item =
        list.length === 1 && /\.txt$/i.test(name)
          ? await fromTxt(file)
          : list.length === 1 && /\.epub$/i.test(name)
            ? await fromEpub(file, serial)
            : await makeComic(list, serial, urls);
      guard(serial);
      check(item.chapters.length, '没有可读的正文。');
      loading.close();
      window.RizhiReader.launch({ ...item, id: identify(list), local: true, dispose });
    } catch (e) {
      dispose();
      if (serial !== task) return;
      heading.textContent = '暂时无法打开';
      desc.textContent = /[\u3400-\u9fff]/.test(e.message)
        ? e.message
        : '请检查文件。支持 TXT、无加密文字 EPUB、CBZ 或一组漫画图片。';
      cancel.textContent = '知道了';
    }
  }
  function pick(comic) {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = comic;
    input.accept = comic ? '.cbz,.zip,.jpg,.jpeg,.png,.gif,.webp' : '.txt,.epub';
    input.onchange = () => open(input.files);
    input.click();
  }
  const area = byId('native-shelf');
  area.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    area.classList.add('local-drag');
  });
  area.addEventListener('dragleave', (e) => {
    if (!area.contains(e.relatedTarget)) area.classList.remove('local-drag');
  });
  area.addEventListener('drop', (e) => {
    area.classList.remove('local-drag');
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    open(e.dataTransfer.files);
  });
  window.RizhiLocal = { pick };
})();
