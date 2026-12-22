/* node dev/ending-story-check.js：列出結局故事裡還沒有句子的選項和意外（v0.94 起選項文字包在 T('…') 裡，正規式兩種寫法都認） */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { LINE, OPEN, AGED } = require('../ending-story.js');
const src = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const part = src.slice(src.indexOf("{k:'career'"), src.indexOf('/* 現況檢查'));
const block = (a, b) => part.slice(part.indexOf(a), b ? part.indexOf(b) : undefined);
const opts = new Set([...part.matchAll(/\{t:(?:T\()?'([^']+)'\)?,d:/g), ...part.matchAll(/\{t:(?:T\()?'([^']+)'\)?,show:/g)].map(m => m[1]));
['賣掉，和手足分錢', '賣掉換現金', '55 歲提早退休', '60 歲退休', '65 歲退休', '延後到 68 歲退休'].forEach(t => opts.add(t));
const events = [...part.matchAll(/^ \w+:\{t:(?:T\()?'([^']+)'\)?,pre/gm)].map(m => m[1]);
const aged = [...block('function agedOpts').matchAll(/\{t:(?:T\()?'([^']+)'\)?,x:(?:T\(?)?['`]/g)].map(m => m[1]);
const miss = [...[...opts].filter(t => !LINE[t]), ...events.filter(t => !OPEN[t]), ...aged.filter(t => !AGED[t])];
const stale = Object.keys(LINE).filter(t => !opts.has(t));
assert(opts.size > 100 && events.length === 13 && aged.length >= 7, `抓到的數量不對：${opts.size} / ${events.length} / ${aged.length}`);
assert.deepStrictEqual(miss, [], '缺句子');
assert.deepStrictEqual(stale, [], '遊戲裡已經沒有的選項');
console.log(`OK：${opts.size} 個選項、${events.length} 種意外、${aged.length} 種高齡狀況都有句子`);
