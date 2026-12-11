/* templates.js — Templates pages: waitlist form + click events.
 *
 * Events go through trackEvent() (analytics.js) -> _ga() (config.js),
 * which sends nothing unless the visitor accepted analytics cookies.
 *   template_card_click  {slug, is_free}
 *   template_cta_click   {slug, is_free}
 *   waitlist_submit      {kit, business_type}
 *   waitlist_error       {kit, reason}
 * The email address itself is never sent to analytics.
 */
(function () {
  'use strict';
  function track(name, p) { if (window.trackEvent) window.trackEvent(name, p || {}); }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a) return;
    var free = a.getAttribute('data-free') === 'true';
    if (a.hasAttribute('data-tpl-card')) track('template_card_click', { slug: a.getAttribute('data-slug'), is_free: free });
    else if (a.hasAttribute('data-tpl-cta')) track('template_cta_click', { slug: a.getAttribute('data-slug'), is_free: free });
  });

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setup(form) {
    var input = form.querySelector('input[type=email]');
    var type = form.querySelector('select');
    var btn = form.querySelector('button[type=submit]');
    var msg = form.querySelector('.tpl-wl-msg');
    var label = btn.textContent;
    var kit = form.getAttribute('data-kit') || 'all';

    function show(text, kind) {
      msg.textContent = text;
      msg.className = 'tpl-wl-msg' + (kind ? ' is-' + kind : '');
    }
    function invalid(text) {
      input.setAttribute('aria-invalid', 'true');
      show(text, 'error');
      input.focus();
    }
    input.addEventListener('input', function () {
      if (input.getAttribute('aria-invalid') === 'true' && EMAIL_RE.test(input.value.trim())) {
        input.removeAttribute('aria-invalid'); show('', '');
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.botcheck && form.botcheck.value) return; /* bots fill the hidden field */
      var email = input.value.trim();
      if (!email) { invalid('Please enter your email address.'); return; }
      if (!EMAIL_RE.test(email)) { invalid('That email address doesn’t look right. Please check it.'); return; }
      input.removeAttribute('aria-invalid');
      var biz = type ? type.value : '';
      var endpoint = form.getAttribute('data-endpoint');

      if (!endpoint) {
        /* No signup service configured: be honest that nothing is saved yet */
        var to = form.getAttribute('data-fb-user') + '@' + form.getAttribute('data-fb-domain');
        show('Your email app should open with a message ready. You’re only on the list once you send that email.', 'info');
        track('waitlist_submit', { kit: kit, business_type: biz || 'not_given', method: 'mailto' });
        window.location.href = 'mailto:' + to + '?subject=' + encodeURIComponent('Templates waitlist') +
          '&body=' + encodeURIComponent('Please add me to the Tarumak templates waitlist.\n\nEmail: ' + email + (biz ? '\nBusiness: ' + biz : '') + (kit !== 'all' ? '\nKit: ' + kit : ''));
        return;
      }

      btn.disabled = true; btn.textContent = 'Sending…';
      form.setAttribute('aria-busy', 'true');
      show('', '');
      var ctl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
      var payload = {
        email: email, business_type: biz, kit: kit,
        subject: 'Templates waitlist' + (kit !== 'all' ? ' — ' + kit : ''),
        from_name: 'Tarumak Studio templates waitlist', botcheck: ''
      };
      var key = form.getAttribute('data-key');
      if (key) payload.access_key = key;
      fetch(endpoint, {
        method: 'POST', signal: ctl ? ctl.signal : undefined,
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        return r.json().catch(function () { return { success: r.ok }; });
      }).then(function (d) {
        if (!d || d.success === false) throw new Error((d && d.message) || 'rejected');
        track('waitlist_submit', { kit: kit, business_type: biz || 'not_given', method: 'form' });
        var done = document.createElement('div');
        done.className = 'tpl-wl-success';
        done.setAttribute('role', 'status');
        done.setAttribute('tabindex', '-1');
        done.innerHTML = '<strong>You’re on the list.</strong> We’ll email <span class="tpl-wl-addr"></span> when the kits launch. Waitlist members get the free kit first.';
        done.querySelector('.tpl-wl-addr').textContent = email;
        form.parentNode.replaceChild(done, form);
        done.focus();
      }).catch(function (err) {
        var reason = err && err.name === 'AbortError' ? 'timeout' : (navigator.onLine === false ? 'offline' : 'request_failed');
        track('waitlist_error', { kit: kit, reason: reason });
        var to = form.getAttribute('data-fb-user') + '@' + form.getAttribute('data-fb-domain');
        show(reason === 'offline'
          ? 'You seem to be offline. Please check your connection and try again.'
          : 'Sorry, that didn’t go through. Please try again, or email ' + to + ' to join the list.', 'error');
      }).then(function () {
        clearTimeout(timer);
        btn.disabled = false; btn.textContent = label;
        form.removeAttribute('aria-busy');
      });
    });
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll('.tpl-wl-form'), setup); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
