// Website inquiry -> notification email (Cloudflare Email Service, `send_email` binding named EMAIL).
// One email per inquiry, to INQUIRY_TO and cc INQUIRY_CC (each a comma-separated list; INQUIRY_CC is
// optional), from INQUIRY_FROM, with
// Reply-To set to the person who filled in the form so a reply goes straight to them.
// Event inquiries and rental / stage-builder inquiries get different subjects and headers so they
// are easy to tell apart and to filter in the inbox.

export const SOURCES = ['booking-form', 'stage-builder', 'rental-quote'];
const FROM_NAME = 'Evo Live Pro Website';
const SITE = 'https://evolivepro.com';

export function emailConfigured(env) {
  return !!(env && env.EMAIL && typeof env.EMAIL.send === 'function' && env.INQUIRY_TO && env.INQUIRY_FROM);
}

// 'rental' when the person asked for gear only or sent a stage-builder setup; otherwise 'event'.
export function inquiryKind(d, source) {
  return d.event_type === 'Rentals only' || source === 'stage-builder' || source === 'rental-quote' ? 'rental' : 'event';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function niceDate(s) {
  if (!s) return '';
  const d = new Date(s + 'T00:00:00Z');
  if (isNaN(d)) return s;
  return DAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear();
}
export function niceTime(s) {
  if (!s) return '';
  const [h, m] = s.split(':').map(Number);
  return ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM');
}
function when(d) {
  let s = niceDate(d.start_date);
  if (d.end_date && d.end_date !== d.start_date) s += ' to ' + niceDate(d.end_date);
  const t = [niceTime(d.start_time), niceTime(d.end_time)].filter(Boolean).join(' to ');
  return t ? s + ', ' + t : s;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// Header-safe: one line, no control characters, capped.
function oneLine(s, max = 180) { return String(s).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max); }

// Splits the notes into the free text and the stage-builder gear list ("- 2 x Item (option)" lines).
export function splitNotes(notes) {
  const gear = [], rest = [];
  let footprint = '';
  for (const raw of String(notes || '').split('\n')) {
    const line = raw.trim();
    const g = /^-\s*(\d+)\s*x\s+(.+)$/i.exec(line);
    if (g) gear.push({ qty: Number(g[1]), item: g[2] });
    else if (/^Footprint about/i.test(line)) footprint = line;
    else if (!/^Stage builder setup:?$/i.test(line)) rest.push(raw);
  }
  return { gear, footprint, text: rest.join('\n').trim() };
}

// Builds { subject, text, html, headers } for one inquiry. Pure: no I/O.
export function buildEmail(d, { source = 'booking-form', submissionId = '' } = {}) {
  const kind = inquiryKind(d, source);
  const label = kind === 'rental' ? 'Rental inquiry' : 'Event inquiry';
  const date = niceDate(d.start_date);
  const subject = oneLine('[' + label + '] ' + d.event_name + (date ? ' · ' + date : ''), 200);
  const { gear, footprint, text: notes } = splitNotes(d.notes);

  const contact = [
    ['Name', d.name],
    ['Email', d.email],
    ['Phone', d.phone],
    ['Company', d.company]
  ].filter((r) => r[1]);
  const details = [
    ['Type', d.event_type],
    ['When', when(d)],
    ['Venue', d.venue],
    ['Address', d.venue_address],
    ['Guests', d.guests],
    ['Budget', d.budget]
  ].filter((r) => r[1]);
  const from = source === 'stage-builder' ? 'the 3D stage builder on /rentals' : source === 'rental-quote' ? 'the rental quote on /rentals' : 'the website booking form';
  const gearFrom = source === 'rental-quote' ? 'rental quote' : 'stage builder';

  // Plain text
  const t = [];
  t.push(label.toUpperCase() + ': ' + d.event_name, '');
  t.push('CONTACT');
  contact.forEach(([k, v]) => t.push(k + ': ' + v));
  t.push('', kind === 'rental' ? 'RENTAL DETAILS' : 'EVENT DETAILS');
  details.forEach(([k, v]) => t.push(k + ': ' + v));
  if (gear.length) {
    t.push('', 'GEAR LIST (from the ' + gearFrom + ')');
    gear.forEach((g) => t.push('- ' + g.qty + ' x ' + g.item));
    if (footprint) t.push(footprint);
  }
  if (notes) t.push('', 'NOTES', notes);
  t.push('', 'Reply to this email to answer ' + d.name + ' directly.');
  t.push('Sent from ' + from + (submissionId ? ' (ref ' + submissionId + ')' : '') + '.');
  const text = t.join('\n');

  // HTML (inline styles only; email clients strip <style>)
  const accent = kind === 'rental' ? '#E8501E' : '#3B6CF6';
  const row = ([k, v]) => '<tr><td style="padding:6px 12px 6px 0;color:#6b6b76;font-size:13px;vertical-align:top;white-space:nowrap">' + esc(k) +
    '</td><td style="padding:6px 0;font-size:15px;color:#15151a">' + (k === 'Email'
      ? '<a href="mailto:' + esc(v) + '" style="color:' + accent + '">' + esc(v) + '</a>'
      : k === 'Phone' ? '<a href="tel:' + esc(v.replace(/[^0-9+]/g, '')) + '" style="color:' + accent + '">' + esc(v) + '</a>'
        : esc(v)) + '</td></tr>';
  const section = (title, body) => '<h2 style="margin:24px 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b6b76">' + esc(title) + '</h2>' + body;
  const table = (rows) => '<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' + rows.map(row).join('') + '</table>';

  let h = '';
  h += '<!doctype html><html><body style="margin:0;padding:0;background:#f4f4f6">';
  h += '<div style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif">';
  h += '<div style="background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e6e6ea">';
  h += '<div style="background:#0d0d12;padding:20px 24px;border-bottom:4px solid ' + accent + '">';
  h += '<div style="display:inline-block;background:' + accent + ';color:#fff;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:4px 10px;border-radius:999px">' + esc(label) + '</div>';
  h += '<h1 style="margin:12px 0 4px;font-size:22px;line-height:1.3;color:#ffffff">' + esc(d.event_name) + '</h1>';
  h += '<div style="color:#b8b8c4;font-size:14px">' + esc(when(d)) + '</div></div>';
  h += '<div style="padding:8px 24px 24px">';
  h += section('Contact', table(contact));
  h += section(kind === 'rental' ? 'Rental details' : 'Event details', table(details));
  if (gear.length) {
    let g = '<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">';
    gear.forEach((x) => {
      g += '<tr><td style="padding:6px 0;border-bottom:1px solid #eeeef1;font-size:15px;font-weight:700;color:' + accent + ';width:48px">' + x.qty + ' x</td>' +
        '<td style="padding:6px 0;border-bottom:1px solid #eeeef1;font-size:15px;color:#15151a">' + esc(x.item) + '</td></tr>';
    });
    g += '</table>';
    if (footprint) g += '<p style="margin:8px 0 0;font-size:13px;color:#6b6b76">' + esc(footprint) + '</p>';
    h += section('Gear list from the ' + gearFrom, g);
  }
  if (notes) h += section('Notes', '<div style="font-size:15px;line-height:1.5;color:#15151a;white-space:pre-wrap">' + esc(notes) + '</div>');
  h += '<div style="margin-top:28px"><a href="mailto:' + esc(d.email) + '?subject=' + encodeURIComponent('Re: ' + d.event_name) +
    '" style="display:inline-block;background:' + accent + ';color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 20px;border-radius:8px">Reply to ' + esc(d.name.split(' ')[0]) + '</a></div>';
  h += '</div></div>';
  h += '<p style="font-size:12px;color:#8a8a96;text-align:center;margin:16px 0 0">Sent from ' + esc(from) + ' on <a href="' + SITE + '" style="color:#8a8a96">evolivepro.com</a>' +
    (submissionId ? '. Ref ' + esc(submissionId) : '') + '.</p>';
  h += '</div></body></html>';

  return { kind, subject, text, html: h, headers: { 'X-Evo-Inquiry': kind } };
}

// Sends the notification. Throws on failure (the binding's error carries a `code`).
export async function sendInquiryEmail(env, d, meta = {}) {
  const m = buildEmail(d, meta);
  const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  const to = list(env.INQUIRY_TO);
  const toSet = new Set(to.map((a) => a.toLowerCase()));
  const cc = list(env.INQUIRY_CC).filter((a) => !toSet.has(a.toLowerCase()));
  const r = await env.EMAIL.send({
    to,
    ...(cc.length ? { cc } : {}),
    from: { email: env.INQUIRY_FROM, name: FROM_NAME },
    replyTo: { email: d.email, name: oneLine(d.name, 120) },
    subject: m.subject,
    text: m.text,
    html: m.html,
    headers: m.headers
  });
  return { kind: m.kind, messageId: r && r.messageId };
}
