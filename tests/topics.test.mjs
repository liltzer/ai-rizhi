import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(read('site/topics.js'), { window });
const { list, classify } = window.RizhiTopics;
const ids = new Set(list.map(({ id }) => id));
assert.equal(ids.size, list.length);
assert.equal(ids.has('all'), false);
assert.ok(list.every(({ label }) => label));

const items = JSON.parse(read('site/discovery.json')).items;
const snapshot = structuredClone(items);
const used = new Set();
for (const item of items) {
  const topics = classify(item);
  assert.ok(topics.length > 0 && topics.length <= 2, item.title);
  assert.equal(new Set(topics).size, topics.length, item.title);
  for (const topic of topics) {
    assert.ok(ids.has(topic), item.title);
    used.add(topic);
  }
  if (item.resourceType === 'workflow-file') assert.equal(topics[0], 'workflows', item.title);
  if (item.resourceType === 'space') assert.equal(topics.includes('workflows'), false, item.title);
}
assert.deepEqual(items, snapshot);

const expect = (item, ...topics) => assert.deepEqual([...classify(item)], topics, JSON.stringify(item));
const model = (pipeline, extra = {}) => ({ kind: 'model', pipeline, ...extra });
const flow = (originalTitle) => ({ kind: 'workflow', resourceType: 'workflow-file', originalTitle });
expect(flow('templates/audio_ace_step_1_t2a_instrumentals.json'), 'workflows', 'audio');
expect(flow('templates/video_ltx2_depth_to_video.json'), 'workflows', 'video');
expect(flow('templates/3d_hunyuan3d_image_to_model.json'), 'workflows', 'image');
expect(flow('Pinkstack/LiliPixel-V1-190M/comfyui-workflow/LiliPixel_V1.json'), 'workflows', 'games');
expect({ kind: 'workflow', resourceType: 'space', category: '编程与 Agent' }, 'coding');
expect({ kind: 'workflow', resourceType: 'space', category: '音频与语音' }, 'audio');
expect({ kind: 'workflow', title: 'ComfyUI-Docker', tags: ['stable-diffusion'] }, 'deploy', 'tools');
expect(
  { kind: 'software', title: 'ComfyUI', category: '图像与设计', originalSummary: 'Local inference engine' },
  'workflows',
  'image',
);
expect({ kind: 'software', title: 'n8n', category: '自动化工作流' }, 'workflows');
expect({ kind: 'software', tags: ['game-development', 'pixel-art'] }, 'games', 'image');
expect({ kind: 'software', title: 'Game-changing console logger', tags: ['game-capture'] }, 'tools');
for (const title of ['手游开发', 'Android game', 'A mobile game', 'game for iOS']) {
  assert.ok(!classify({ title, tags: ['game'], category: '游戏与开发' }).includes('games'));
}
expect(model('text-to-image', { tags: ['comfyui'] }), 'image');
expect(model('image-to-video', { tags: ['text-to-image', 'audio'] }), 'video');
expect(model('automatic-speech-recognition', { tags: ['feature-extraction'] }), 'audio');
expect(model('audio-to-audio', { tags: ['translation'] }), 'audio', 'chat');
expect(model('text-ranking', { tags: ['text-generation'] }), 'data');
expect(model('robotics', { tags: ['world-model'] }), 'robotics');
expect(model('translation'), 'chat');
expect(model('image-text-to-text', { tags: ['docling', 'ocr'] }), 'tools');
expect(model('unknown', { originalTitle: 'tencent/TiMiHOKGameTranslator' }), 'games', 'chat');
expect(
  model('text-generation', { profile: { cardHash: 'old', purpose: '游戏开发' }, cardHash: 'new' }),
  'chat',
);
expect(model('unknown', { tags: ['audio'] }), 'audio');

const sources = JSON.parse(read('scripts/resource_sources.json'));
for (const [repo, primary] of [
  ['OpenTTD/OpenTTD', 'games'],
  ['pioneerspacesim/pioneer', 'games'],
  ['godotengine/godot', 'games'],
  ['mapeditor/tiled', 'games'],
  ['localsend/localsend', 'tools'],
  ['obsproject/obs-studio', 'tools'],
  ['node-red/node-red', 'workflows'],
  ['n8n-io/self-hosted-ai-starter-kit', 'workflows'],
]) {
  const cfg = sources.github.find((g) => g.repo === repo);
  assert.ok(cfg?.name && cfg.summary && cfg.start && cfg.requirements, repo);
  assert.equal(classify({ ...cfg, originalTitle: repo, title: cfg.name })[0], primary, repo);
}
for (const [repo, pipeline, primary] of [
  ['gokaygokay/Flux-2D-Game-Assets-LoRA', 'text-to-image', 'games'],
  ['ibm-granite/granite-docling-v2-500m', 'image-text-to-text', 'tools'],
]) {
  assert.ok(sources.hfModels.some((m) => m.curated && m.repo === repo));
  const notes = sources.hfNotes[repo];
  assert.ok(notes?.purpose && notes.summary && notes.start && notes.requirements, repo);
  assert.equal(classify(model(pipeline, { ...notes, originalTitle: repo }))[0], primary);
}
console.log(
  'PASS: ' +
    items.length +
    ' resources classified across ' +
    used.size +
    ' topics, including template, Space and game checks.',
);
