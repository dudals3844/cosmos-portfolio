'use strict';
// The page is written in Korean. English is swapped in over it from i18n-en.js, keyed by the Korean text,
// so no markup or script has to know about languages: whatever Korean reaches the page is replaced.
(root => {
  const ATTRIBUTES = Object.freeze(['aria-label', 'alt', 'title', 'content', 'data-title', 'data-scene']);
  const key = text => text.replace(/\s+/g, ' ').trim();
  // The English for one piece of text, keeping the space it had on either side; null when there is no entry.
  const swap = (text, dictionary) => {
    const korean = key(text);
    if (!korean || !Object.hasOwn(dictionary, korean)) return null;
    return (/^\s/.test(text) ? ' ' : '') + dictionary[korean] + (/\s$/.test(text) ? ' ' : '');
  };
  if (typeof module === 'object' && module.exports) { module.exports = { ATTRIBUTES, key, swap }; return; }

  // Without the dictionary there is no English to offer: the page stays Korean and the toggle stays hidden.
  const dictionary = root.I18nEnglish;
  if (!dictionary) return;
  // What each translated text node (a string) or element (its attributes) said in Korean.
  const originals = new WeakMap();
  // The address is the only outside input: anything but exactly "en" is Korean, and its value never reaches the page.
  let lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ko';

  function translateText(node) {
    const english = swap(node.nodeValue, dictionary);
    if (english === null) return;
    originals.set(node, node.nodeValue);
    node.nodeValue = english;
  }
  function translateAttribute(element, name) {
    const korean = element.getAttribute(name);
    const english = korean === null ? null : swap(korean, dictionary);
    if (english === null) return;
    originals.set(element, { ...originals.get(element), [name]: korean });
    element.setAttribute(name, english);
  }
  function restore(node) {
    if (!originals.has(node)) return;
    const korean = originals.get(node);
    if (typeof korean === 'string') node.nodeValue = korean;
    else for (const [name, value] of Object.entries(korean)) node.setAttribute(name, value);
    originals.delete(node);
  }
  function visit(node) {
    if (lang === 'ko') restore(node);
    else if (node.nodeType === Node.TEXT_NODE) translateText(node);
    else for (const name of ATTRIBUTES) translateAttribute(node, name);
  }
  function walk(start) {
    if (start.nodeType === Node.TEXT_NODE) return visit(start);
    if (start.nodeType !== Node.ELEMENT_NODE) return;
    const walker = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = start; node; node = walker.nextNode()) visit(node);
  }

  // Only connected while English is shown: it catches the Korean that scripts write later.
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') translateAttribute(record.target, record.attributeName);
      else if (record.type === 'characterData') translateText(record.target);
      else record.addedNodes.forEach(walk);
    }
  });
  function show(next) {
    observer.disconnect();
    lang = next;
    document.documentElement.lang = lang;
    walk(document.documentElement);
    if (lang === 'en') observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    for (const button of document.querySelectorAll('[data-lang]')) button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  }

  // Longer than the resize debounce in app.js, so the cross-fade lands on a page that has measured its new text.
  const SETTLE_MS = 160;
  // The language asked for last. A switch lands a frame or more after its click, so a second click is judged against the first, not against what is on screen.
  let wanted = lang;
  function choose(next) {
    if (next === wanted || (next !== 'en' && next !== 'ko')) return;
    wanted = next;
    const change = () => {
      show(wanted);
      // The text now takes a different amount of room, so every scene measures itself again.
      root.dispatchEvent(new Event('resize'));
      const url = new URL(location.href);
      if (lang === 'en') url.searchParams.set('lang', 'en');
      else url.searchParams.delete('lang');
      // A page opened from disk may not rewrite its address. It has switched all the same, so there is nothing to undo.
      try { history.replaceState(history.state, '', url); } catch { /* the address stays as it was */ }
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('motion-paused');
    if (still || !document.startViewTransition) change();
    // A second switch skips the first cross-fade; the page has changed by then, so that rejection says nothing.
    else document.startViewTransition(() => { change(); return new Promise(done => setTimeout(done, SETTLE_MS)); }).ready.catch(() => {});
  }

  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-lang]');
    if (button) choose(button.dataset.lang);
  });
  // "interactive" comes after the whole page is parsed and before the deferred scripts run,
  // so they measure and read the page in the language it is shown in. Translating earlier, while the parser
  // is still adding to a text node, could swap half a sentence.
  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'interactive') return;
    if (lang === 'en') show('en');
    const toggle = document.querySelector('.lang-toggle');
    if (toggle) toggle.hidden = false;
  });
})(typeof window === 'undefined' ? globalThis : window);
