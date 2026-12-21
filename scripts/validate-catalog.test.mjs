import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCatalog } from './validate-catalog.mjs';

function makeItem(overrides = {}) {
  return {
    id: 'test/demo',
    name: 'Demo',
    owner: 'test',
    repo: 'demo',
    icon: 'https://example.com/icon.png',
    icon_bg: 'linear-gradient(135deg, #000000, #111111)',
    description: '一个演示应用',
    description_en: 'A demo app',
    category: 'dev',
    category_name: '开发编程',
    aliases: ['demo'],
    default_version: 'v1.0.0',
    added_at: '2026-01-01',
    license: 'MIT',
    stars: 1,
    forks: 0,
    is_verified: true,
    homepage: 'https://example.com',
    platforms: ['windows'],
    identifiers: { windows: ['demo.exe'] },
    ...overrides,
  };
}

test('description/description_en 写反时报错', () => {
  const { errors } = validateCatalog([
    makeItem({ description: 'A demo app', description_en: '一个演示应用' }),
  ]);
  assert.ok(errors.some((e) => e.msg.includes('未检测到汉字')));
  assert.ok(errors.some((e) => e.msg.includes('检测到大量汉字')));
});

test('description_en 误填中文原文时报错', () => {
  const { errors } = validateCatalog([
    makeItem({ description_en: '一个演示应用，支持很多功能' }),
  ]);
  assert.ok(errors.some((e) => e.msg.includes('检测到大量汉字')));
});

test('description 与 description_en 相同时报错', () => {
  const { errors } = validateCatalog([makeItem({ description_en: '一个演示应用' })]);
  assert.ok(errors.some((e) => e.msg.includes('内容相同')));
});

test('英文简介中带少量汉字专名时放行', () => {
  const { errors } = validateCatalog([
    makeItem({ description_en: '【鼠鬚管】Rime for macOS' }),
  ]);
  assert.equal(errors.length, 0);
});

test('正常条目通过且简介首尾空白仅警告', () => {
  const ok = validateCatalog([makeItem()]);
  assert.equal(ok.errors.length, 0);
  const { warnings } = validateCatalog([makeItem({ description_en: 'A demo app ' })]);
  assert.ok(warnings.some((w) => w.msg.includes('空白')));
});

test('别名忽略大小写和首尾空白后不得与 ID 或其他别名重合', () => {
  for (const aliases of [[' Test/Demo '], ['demo', ' DEMO ']]) {
    const { errors } = validateCatalog([makeItem({ aliases })]);
    assert.ok(errors.some((e) => e.msg.includes('aliases')));
  }
});
