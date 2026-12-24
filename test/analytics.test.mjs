import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gtmId } from '../src/analytics.mjs';

const live = { GTM_ID: 'GTM-P8H8TVRK' };
const at = (env, u) => gtmId(env, new URL(u));

test('Tag Manager loads on the real domain', () => {
  assert.equal(at(live, 'https://evolivepro.com/'), 'GTM-P8H8TVRK');
  assert.equal(at(live, 'https://www.evolivepro.com/stage-builder/'), 'GTM-P8H8TVRK');
});

test('it stays off on other hostnames and on the old drafts', () => {
  assert.equal(at(live, 'https://evo-live-pro-website.elombe.workers.dev/'), '');
  assert.equal(at(live, 'https://evolivepro.com/preview/home'), '');
});

test('a missing or malformed id adds nothing', () => {
  assert.equal(at({}, 'https://evolivepro.com/'), '');
  assert.equal(at({ ...live, GTM_ID: 'GTM-"><script>' }, 'https://evolivepro.com/'), '');
});
