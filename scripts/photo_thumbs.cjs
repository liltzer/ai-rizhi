// Static responsive image build. Regenerate after adding reviewed photos (npm install --no-save sharp).
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');
const site = path.resolve(__dirname, '../site');
const previews = path.join(site, 'photos/previews');
const ids = new Set();
fs.mkdirSync(previews, { recursive: true });
(async () => {
  for (const source of ['commons', 'open', 'film', 'sky']) {
    const photos = JSON.parse(fs.readFileSync(path.join(site, 'photos', source + '.json')));
    for (const p of photos) {
      if (!/^[\w.-]+$/.test(p.id) || ids.has(p.id)) throw Error('Invalid photo id ' + p.id);
      ids.add(p.id);
      const local = path.join(site, p.local);
      const preview = path.join(previews, p.id + '.webp');
      if (!fs.existsSync(preview) || fs.statSync(local).mtimeMs > fs.statSync(preview).mtimeMs) {
        await sharp(local)
          .resize({ width: 480, withoutEnlargement: true })
          .webp({ quality: 73 })
          .toFile(preview);
      }
    }
  }
  console.log('Generated preview set:', ids.size);
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
