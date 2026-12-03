'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

// Pages serves only what scripts/prepare-site.py copies, and that script cannot know what the page asks for:
// a file left off its list builds without complaint and is a 404 on the live site.
test('every local file the page loads is on the deploy allowlist', () => {
  // Arrange
  const allowlist = read('scripts/prepare-site.py').match(/PUBLIC_FILES = \(([\s\S]*?)\n\)/)[1];
  const published = new Set([...allowlist.matchAll(/"([^"]+)"/g)].map(match => match[1]));
  // shortcut: only src and href in index.html are read, not what stylesheets or scripts load; widen it when one of those goes missing.
  const loaded = [...read('index.html').matchAll(/\s(?:src|href)="([^"#?]+)/g)].map(match => match[1]).filter(file => !/^[a-z]+:/.test(file));

  // Act
  const missing = loaded.filter(file => !published.has(file));

  // Assert
  assert.ok(loaded.length > 0);
  assert.deepEqual(missing, []);
});
