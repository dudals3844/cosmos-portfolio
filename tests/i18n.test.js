'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const english = require('../i18n-en.js');
const { ATTRIBUTES, key, swap } = require('../i18n.js');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const hangul = /[가-힣]/;
const unique = list => [...new Set(list)];
const decode = text => text.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// shortcut: a regex reading of this one hand-written page, not an HTML parser; use a parser if the page gains inline scripts.
function pageStrings(html) {
  const markup = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  const texts = markup.split(/<[^>]+>/);
  const attributes = [...markup.matchAll(new RegExp(`\\s(?:${ATTRIBUTES.join('|')})="([^"]*)"`, 'g'))].map(match => match[1]);
  return unique([...texts, ...attributes].map(decode).map(key).filter(text => hangul.test(text)));
}

// shortcut: comments are stripped by pattern, so a string literal holding "//" would be cut short; none of the scripts has one in Korean text.
function scriptStrings(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const literals = [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)].map(match => match[1] ?? match[2]);
  return unique(literals.map(key).filter(text => hangul.test(text)));
}

const html = read('index.html');
const scripts = [...html.matchAll(/<script src="([^"?]+)/g)].map(match => match[1]).filter(name => name !== 'i18n-en.js');
const onPage = pageStrings(html);
const inScripts = unique(scripts.flatMap(name => scriptStrings(read(name))));

test('every Korean string in the page has an English entry', () => {
  assert.deepEqual(onPage.filter(text => !(text in english)), []);
});

test('every Korean string a script writes has an English entry', () => {
  assert.deepEqual(inScripts.filter(text => !(text in english)), []);
});

test('English entries are filled in and contain no Korean', () => {
  const bad = Object.entries(english).filter(([, value]) => typeof value !== 'string' || !value.trim() || hangul.test(value));
  assert.deepEqual(bad, []);
});

test('no entry is left over from text that is no longer shown', () => {
  const shown = new Set([...onPage, ...inScripts]);
  assert.deepEqual(Object.keys(english).filter(text => !shown.has(text)), []);
});

test('line breaks and repeated spaces in the markup do not change which entry is found', () => {
  assert.equal(key('  연구\n      샌드박스  '), '연구 샌드박스');
});

test('a translated string keeps the spaces around it, so words next to inline tags stay apart', () => {
  assert.equal(swap(' 연구 샌드박스 ', { '연구 샌드박스': 'Research sandbox' }), ' Research sandbox ');
  assert.equal(swap('연구\n샌드박스', { '연구 샌드박스': 'Research sandbox' }), 'Research sandbox');
});

test('text without an entry is left as it is', () => {
  assert.equal(swap('gVisor', { '연구 샌드박스': 'Research sandbox' }), null);
  assert.equal(swap('   ', {}), null);
});

test('no Korean is left in an attribute the page does not translate', () => {
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  const untranslated = [...markup.matchAll(/\s([a-z-]+)="[^"]*[가-힣][^"]*"/g)].map(match => match[1]).filter(name => !ATTRIBUTES.includes(name));
  assert.deepEqual(untranslated, []);
});

test('an entry named like a built-in property is not mistaken for a translation', () => {
  assert.equal(swap('constructor', {}), null);
  assert.equal(swap('toString', {}), null);
});
