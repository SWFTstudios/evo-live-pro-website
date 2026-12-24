// Tests for the inquiry notification email. The EMAIL binding is faked; nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleInquiry } from '../src/inquiry.mjs';
import { buildEmail, splitNotes, inquiryKind, niceTime, niceDate } from '../src/notify.mjs';

const SITE = 'https://evolivepro.example';
const good = {
  name: 'Jordan Rivera', email: 'jordan@example.com', phone: '(201) 555-0100', company: 'Rivera Events',
  event_type: 'Weddings', event_name: '', start_date: '2027-06-12', end_date: '',
  start_time: '17:30', end_time: '23:00', venue: 'The Venetian', venue_address: '546 River Dr, Garfield, NJ',
  guests: '150 to 300', budget: '$5,500 to $8,500', notes: 'Cold sparks for the first dance.',
  website: '', submission_id: '3f2a9c4e-1b7d-4e8a-9c3f-2a1b7d4e8a9c', elapsed_ms: 42000
};
const builderNotes = 'Stage builder setup:\n- 2 x Truss tower (10 ft)\n- 4 x Moving head\n- 1 x Cold spark machine\nFootprint about 24 ft wide x 12 ft deep, tallest point 14 ft.';
const rental = Object.assign({}, good, { event_type: 'Rentals only', venue: 'pickup', notes: builderNotes, source: 'stage-builder' });

function req(body) {
  return new Request(SITE + '/api/inquiry', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SITE }, body: JSON.stringify(body)
  });
}
function fakeEmail(fail) {
  const sent = [];
  return { sent, send: async (m) => { sent.push(m); if (fail) { const e = new Error('nope'); e.code = fail; throw e; } return { messageId: 'msg-1' }; } };
}
const mailEnv = (EMAIL) => ({ EMAIL, INQUIRY_TO: 'elombe@swftstudios.com, tim@example.com', INQUIRY_FROM: 'inquiries@swftstudios.com' });
const quiet = { info() {}, error() {} };
const stageraOk = async (url) => new Response(JSON.stringify({ id: url.endsWith('/clients') ? 'c1d2e3f4-0000-4000-8000-000000000001' : 'e1' }), { status: 201 });
const stageraDown = async () => new Response('{}', { status: 500 });

test('with only email set up, an event inquiry is emailed and succeeds', async () => {
  const EMAIL = fakeEmail();
  let stageraCalls = 0;
  const res = await handleInquiry(req(good), mailEnv(EMAIL), { fetchFn: async () => { stageraCalls++; }, log: quiet });
  assert.equal(res.status, 200);
  assert.equal(stageraCalls, 0);
  assert.equal(EMAIL.sent.length, 1);
  const m = EMAIL.sent[0];
  assert.deepEqual(m.to, ['elombe@swftstudios.com', 'tim@example.com']);
  assert.equal(m.cc, undefined);
  assert.deepEqual(m.from, { email: 'inquiries@swftstudios.com', name: 'Evo Live Pro Website' });
  assert.deepEqual(m.replyTo, { email: 'jordan@example.com', name: 'Jordan Rivera' });
  assert.equal(m.subject, '[Event inquiry] Wedding for Jordan Rivera · Sat, Jun 12, 2027');
  assert.equal(m.headers['X-Evo-Inquiry'], 'event');
  assert.match(m.text, /When: Sat, Jun 12, 2027, 5:30 PM to 11:00 PM/);
  assert.match(m.text, /Budget: \$5,500 to \$8,500/);
  assert.match(m.html, /Cold sparks for the first dance/);
});

test('a stage-builder inquiry is a rental email with the gear list', async () => {
  const EMAIL = fakeEmail();
  const res = await handleInquiry(req(rental), mailEnv(EMAIL), { log: quiet });
  assert.equal(res.status, 200);
  const m = EMAIL.sent[0];
  assert.match(m.subject, /^\[Rental inquiry\] Rental for Jordan Rivera/);
  assert.equal(m.headers['X-Evo-Inquiry'], 'rental');
  assert.match(m.text, /GEAR LIST[^]*- 2 x Truss tower \(10 ft\)[^]*- 4 x Moving head/);
  assert.match(m.text, /Footprint about 24 ft wide/);
  assert.doesNotMatch(m.text, /Stage builder setup/);
  assert.match(m.html, /Gear list from the stage builder/);
});

test('a stage-builder setup for a wedding still counts as a rental', () => {
  assert.equal(inquiryKind({ event_type: 'Weddings' }, 'stage-builder'), 'rental');
  assert.equal(inquiryKind({ event_type: 'Weddings' }, 'booking-form'), 'event');
  assert.equal(inquiryKind({ event_type: 'Rentals only' }, 'booking-form'), 'rental');
});

test('form text is escaped in the HTML and kept to one line in the subject', () => {
  const d = Object.assign({}, good, { name: '<b>Eve</b>', event_name: 'Party\r\nBcc: x@evil.test', notes: '<script>alert(1)</script>', end_date: '2027-06-12' });
  const m = buildEmail(d);
  assert.doesNotMatch(m.html, /<script>|<b>Eve/);
  assert.match(m.html, /&lt;script&gt;/);
  assert.doesNotMatch(m.subject, /[\r\n]/);
});

test('email still lands when Stagera is down, and Stagera still counts when email fails', async () => {
  const env1 = Object.assign({ STAGERA_API_KEY: 'k' }, mailEnv(fakeEmail()));
  assert.equal((await handleInquiry(req(good), env1, { fetchFn: stageraDown, log: quiet })).status, 200);
  const env2 = Object.assign({ STAGERA_API_KEY: 'k' }, mailEnv(fakeEmail('E_DELIVERY_FAILED')));
  assert.equal((await handleInquiry(req(good), env2, { fetchFn: stageraOk, log: quiet })).status, 200);
});

test('when both fail it is a 502 and logs only the error code', async () => {
  const logged = [];
  const env = Object.assign({ STAGERA_API_KEY: 'k' }, mailEnv(fakeEmail('E_SENDER_DOMAIN_NOT_AVAILABLE')));
  const res = await handleInquiry(req(good), env, { fetchFn: stageraDown, log: { info() {}, error: (...a) => logged.push(JSON.stringify(a)) } });
  assert.equal(res.status, 502);
  assert.ok(logged.some((l) => l.includes('E_SENDER_DOMAIN_NOT_AVAILABLE')));
  assert.ok(logged.every((l) => !l.includes('jordan@example.com') && !l.includes('Jordan')));
});

test('spam is dropped without sending email', async () => {
  const EMAIL = fakeEmail();
  await handleInquiry(req(Object.assign({}, good, { website: 'x' })), mailEnv(EMAIL), { log: quiet });
  assert.equal(EMAIL.sent.length, 0);
});

test('an unknown source falls back to the booking form', async () => {
  const EMAIL = fakeEmail();
  await handleInquiry(req(Object.assign({}, good, { source: 'evil' })), mailEnv(EMAIL), { log: quiet });
  assert.match(EMAIL.sent[0].text, /Sent from the website booking form/);
});

test('helpers', () => {
  assert.equal(niceTime('00:05'), '12:05 AM');
  assert.equal(niceTime('12:00'), '12:00 PM');
  assert.equal(niceDate('2027-01-01'), 'Fri, Jan 1, 2027');
  assert.deepEqual(splitNotes('hi\n- 3 x Hazer').gear, [{ qty: 3, item: 'Hazer' }]);
});

test('INQUIRY_CC is sent as cc, skipping anyone already in To', async () => {
  const EMAIL = fakeEmail();
  const env = { EMAIL, INQUIRY_TO: 'elombe@swftstudios.com', INQUIRY_CC: ' tim@example.com , Elombe@swftstudios.com ', INQUIRY_FROM: 'inquiries@swftstudios.com' };
  const res = await handleInquiry(req(rental), env, { log: quiet });
  assert.equal(res.status, 200);
  const m = EMAIL.sent[0];
  assert.deepEqual(m.to, ['elombe@swftstudios.com']);
  assert.deepEqual(m.cc, ['tim@example.com']);
  assert.deepEqual(m.replyTo, { email: 'jordan@example.com', name: 'Jordan Rivera' });
});

test('a rental quote from /rentals is a rental email that names its source', () => {
  const m = buildEmail(Object.assign({}, rental, { notes: '- 2 x RCF ART 915A (15")\nAdd delivery and setup.' }), { source: 'rental-quote' });
  assert.equal(m.kind, 'rental');
  assert.match(m.text, /GEAR LIST \(from the rental quote\)\n- 2 x RCF ART 915A \(15"\)/);
  assert.match(m.text, /NOTES\nAdd delivery and setup\./);
  assert.match(m.text, /Sent from the rental quote on \/rentals/);
});
