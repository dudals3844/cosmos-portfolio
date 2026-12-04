'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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
// The entry screen deliberately presents both languages and is removed before the portfolio is translated.
const onPage = pageStrings(html.replace(/<section id="language-entry"[^>]*>[\s\S]*?<\/section>/, ''));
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

// The switch needs a page to act on. This stands in for the few parts of one that i18n.js touches,
// and holds each cross-fade until land() is called, the way a browser holds it for a frame.
function pageWithToggle(url = 'http://localhost/') {
  const listeners = {};
  const waiting = [];
  const activations = [];
  const html = { nodeType: 1, lang: 'ko', getAttribute: () => null };
  const buttons = ['ko', 'en'].map(lang => ({ dataset: { lang }, setAttribute(name, value) { this[name] = value; } }));
  const entryButtons = ['ko', 'en'].map(entryLang => ({ dataset: { entryLang }, disabled: true }));
  const location = new URL(url);
  const portfolio = { inert: true };
  const entry = { remove: () => activations.push('dismiss') };
  const heading = { focus: () => activations.push('entry-title') };
  const main = { focus: () => activations.push('main') };
  const destination = {
    hasAttribute: () => false,
    setAttribute() {},
    focus: () => activations.push('focus-ops'),
    scrollIntoView: () => activations.push('scroll-ops'),
  };
  const ids = { 'language-entry': entry, 'language-entry-title': heading, portfolio, main, automation: destination };
  html.removeAttribute = name => activations.push(name);
  const page = vm.createContext({
    I18nEnglish: {}, URL, URLSearchParams, Event, location,
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    NodeFilter: { SHOW_ELEMENT: 1, SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ matches: false }),
    setTimeout: done => done(),
    addEventListener() {},
    dispatchEvent() {},
    scrollTo: () => activations.push('scroll-top'),
    history: { state: null, replaceState(state, title, url) { location.href = url.href; } },
    document: {
      documentElement: html,
      body: { classList: { contains: () => false } },
      addEventListener(type, listener) { listeners[type] = listener; },
      createTreeWalker: () => ({ nextNode: () => null }),
      getElementById: id => Object.hasOwn(ids, id) ? ids[id] : null,
      querySelector: () => null,
      querySelectorAll: selector => selector === '[data-entry-lang]' ? entryButtons : buttons,
      startViewTransition(update) { waiting.push(update); return { ready: Promise.resolve() }; },
    },
  });
  page.window = page;
  vm.runInContext(read('i18n.js'), page);
  listeners.DOMContentLoaded();
  const click = (list, field, lang) => listeners.click({ target: { closest: () => list.find(button => button.dataset[field] === lang) } });
  return {
    click: lang => click(buttons, 'lang', lang),
    enter: lang => click(entryButtons, 'entryLang', lang),
    activations,
    portfolio,
    location,
    land: () => waiting.splice(0).forEach(update => update()),
    state: () => ({ lang: html.lang, pressed: buttons.find(button => button['aria-pressed'] === 'true')?.dataset.lang, search: location.search }),
  };
}

test('the portfolio waits for an entry choice even when the URL specifies English and an anchor', () => {
  const page = pageWithToggle('http://localhost/?lang=en#automation');
  assert.equal(page.portfolio.inert, true);
  assert.equal(page.state().lang, 'ko');
  assert.deepEqual(page.activations, ['entry-title']);
  page.click('en');
  page.land();
  assert.equal(page.portfolio.inert, true);

  page.enter('ko');
  assert.equal(page.portfolio.inert, false);
  assert.deepEqual(page.state(), { lang: 'ko', pressed: 'ko', search: '' });
  assert.equal(page.location.hash, '#automation');
  assert.deepEqual(page.activations, ['entry-title', 'dismiss', 'data-language-pending', 'scroll-ops', 'focus-ops']);
});

test('choosing English opens the portfolio directly with English selected', () => {
  const page = pageWithToggle();
  page.enter('en');
  assert.equal(page.portfolio.inert, false);
  assert.deepEqual(page.state(), { lang: 'en', pressed: 'en', search: '?lang=en' });
  assert.deepEqual(page.activations.slice(-2), ['scroll-top', 'main']);
});

test('quick clicks on the language buttons end in the language clicked last', () => {
  for (const [clicks, last] of [[['en', 'ko'], 'ko'], [['en', 'ko', 'en'], 'en'], [['en', 'en', 'ko'], 'ko']]) {
    // Arrange
    const page = pageWithToggle();
    page.enter('ko');

    // Act: every click comes before the first switch has landed.
    clicks.forEach(page.click);
    page.land();

    // Assert
    assert.deepEqual(page.state(), { lang: last, pressed: last, search: last === 'en' ? '?lang=en' : '' }, clicks.join(', '));
  }
});
