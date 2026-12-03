'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const scroll = require('../scroll-progress.js');

const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test('a pinned track starts at 0 when its top meets the viewport top and ends at 1 when its bottom meets the viewport bottom', () => {
  assert.equal(scroll.trackProgress(0, 3000, 1000), 0);
  assert.equal(scroll.trackProgress(-1000, 3000, 1000), .5);
  assert.equal(scroll.trackProgress(-2000, 3000, 1000), 1);
});

test('track progress stays inside 0..1 before and after the track', () => {
  assert.equal(scroll.trackProgress(400, 3000, 1000), 0);
  assert.equal(scroll.trackProgress(-9000, 3000, 1000), 1);
});

test('a track no taller than the viewport does not divide by zero', () => {
  assert.equal(scroll.trackProgress(0, 800, 1000), 0);
  assert.equal(scroll.trackProgress(-5, 800, 1000), 1);
});

test('equal steps share the progress evenly and the last step includes the end', () => {
  assert.equal(scroll.stepAt(0, 4), 0);
  assert.equal(scroll.stepAt(.24, 4), 0);
  assert.equal(scroll.stepAt(.25, 4), 1);
  assert.equal(scroll.stepAt(.99, 4), 3);
  assert.equal(scroll.stepAt(1, 4), 3);
});

test('beats begin at the listed progress values', () => {
  const starts = [.3, .7];
  assert.equal(scroll.beatAt(0, starts), 0);
  assert.equal(scroll.beatAt(.29, starts), 0);
  assert.equal(scroll.beatAt(.3, starts), 1);
  assert.equal(scroll.beatAt(.69, starts), 1);
  assert.equal(scroll.beatAt(1, starts), 2);
});

test('damping covers the same share of the gap whatever the frame rate', () => {
  const oneLongFrame = scroll.damp(0, 1, 32, 100);
  const twoShortFrames = scroll.damp(scroll.damp(0, 1, 16, 100), 1, 16, 100);
  near(oneLongFrame, twoShortFrames);
  near(oneLongFrame, 1 - Math.exp(-.32));
});

test('damping moves toward the target from either side without overshooting', () => {
  const rising = scroll.damp(.2, .8, 16, 100), falling = scroll.damp(.8, .2, 16, 100);
  assert.ok(rising > .2 && rising < .8);
  assert.ok(falling < .8 && falling > .2);
});

test('damping lands exactly on the target once the gap is negligible, so the loop can stop', () => {
  assert.equal(scroll.damp(.49999, .5, 16, 100), .5);
  let value = 0, frames = 0;
  while (value !== 1 && frames < 1000) { value = scroll.damp(value, 1, 16, 100); frames++; }
  assert.equal(value, 1);
  assert.ok(frames < 120, `settled after ${frames} frames`);
});

test('without elapsed time or a time constant, damping jumps to the target', () => {
  assert.equal(scroll.damp(0, 1, 0, 100), 1);
  assert.equal(scroll.damp(0, 1, 16, 0), 1);
});

test('the playhead sweeps the whole document: top at the start, bottom at the end', () => {
  assert.equal(scroll.playhead(0, 9000, 1000), 0);
  assert.equal(scroll.playhead(9000, 9000, 1000), 10000);
  assert.equal(scroll.playhead(4500, 9000, 1000), 5000);
  assert.equal(scroll.playhead(0, 0, 1000), 0);
});

test('the timeline fills finished chapters, part of the current one, and none of the rest', () => {
  const spans = [{ top: 0, height: 1000 }, { top: 1000, height: 3000 }, { top: 4000, height: 1000 }];
  assert.deepEqual(scroll.fills(2500, spans), [1, .5, 0]);
  assert.deepEqual(scroll.fills(0, spans), [0, 0, 0]);
  assert.deepEqual(scroll.fills(5000, spans), [1, 1, 1]);
});

test('the current span is the last one the playhead has reached', () => {
  const spans = [{ top: 0, height: 1000 }, { top: 1000, height: 3000 }, { top: 4000, height: 1000 }];
  assert.equal(scroll.spanAt(0, spans), 0);
  assert.equal(scroll.spanAt(999, spans), 0);
  assert.equal(scroll.spanAt(1000, spans), 1);
  assert.equal(scroll.spanAt(99999, spans), 2);
  assert.equal(scroll.spanAt(-50, spans), 0);
  assert.equal(scroll.spanAt(10, []), -1);
});

test('measurements that are not numbers read as no progress instead of spreading NaN into styles', () => {
  assert.equal(scroll.trackProgress(NaN, 3000, 1000), 0);
  assert.equal(scroll.stepAt(NaN, 4), 0);
  assert.equal(scroll.damp(0, 1, NaN, 110), 1);
});

test('a scene with a single step or no listed beats stays on its first step', () => {
  assert.equal(scroll.stepAt(.5, 1), 0);
  assert.equal(scroll.stepAt(1, 1), 0);
  assert.equal(scroll.beatAt(.5, []), 0);
});

test('rubber-band overscroll past either end keeps every chapter fill between 0 and 1', () => {
  const spans = [{ top: 0, height: 1000 }, { top: 1000, height: 9000 }];
  assert.deepEqual(scroll.fills(scroll.playhead(-50, 9000, 1000), spans), [0, 0]);
  assert.deepEqual(scroll.fills(scroll.playhead(9500, 9000, 1000), spans), [1, 1]);
});

test('a chapter with no height fills the moment the playhead passes it', () => {
  assert.deepEqual(scroll.fills(10, [{ top: 10, height: 0 }]), [0]);
  assert.deepEqual(scroll.fills(11, [{ top: 10, height: 0 }]), [1]);
});
