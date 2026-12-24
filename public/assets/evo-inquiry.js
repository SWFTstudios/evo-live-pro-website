/* Evo Live Pro: sends the "Tell us about your event" booking form to /api/inquiry, which puts it
   into Stagera as a new inquiry and emails it to the Evo inbox. Used by the page logic on Home, Contact and Rentals. */
(function () {
  var FIELDS = ['name', 'email', 'phone', 'company', 'event_type', 'event_name', 'start_date', 'end_date',
    'start_time', 'end_time', 'venue', 'venue_address', 'guests', 'budget', 'notes', 'website'];
  var SORRY = 'We couldn\'t send that just now. Please email info@evolivepro.com and we\'ll get right back to you.';

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  // One id per form; kept across retries so a resend can't create a second inquiry.
  function Inquiry() { this.id = newId(); this.started = Date.now(); }

  // `extra` adds or overrides values that aren't fields in the form (the rental quote's gear list).
  Inquiry.prototype.send = function (form, extra) {
    var data = {}, els = form.elements;
    for (var i = 0; i < FIELDS.length; i++) {
      var el = els.namedItem(FIELDS[i]);
      data[FIELDS[i]] = el ? String(el.value || '') : '';
    }
    data.submission_id = this.id;
    data.source = 'booking-form';
    for (var k in extra || {}) data[k] = extra[k];
    data.elapsed_ms = Date.now() - this.started;
    return fetch('/api/inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (res.ok && j.ok) {
          if (window.evoTrack && !data.website) window.evoTrack('generate_lead', data.source);
          return { ok: true };
        }
        var errs = j.errors || {}, first = Object.keys(errs)[0];
        if (first) {
          var el = els.namedItem(first);
          if (el && el.focus) el.focus();
          return { ok: false, message: errs[first] };
        }
        return { ok: false, message: j.message || SORRY };
      });
    }, function () { return { ok: false, message: SORRY }; });
  };

  window.EvoInquiry = Inquiry;
})();
