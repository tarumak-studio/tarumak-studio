/* templates-promo.js — one small inline card BELOW the tool, shown only
 * after the visitor has used the tool (a download, a copy or a finished
 * result). Never a popup, never before use, never blocking.
 *
 * Only included on tool pages listed in templates-config.js (promo.tools)
 * and only while the promo is switched on there; the message and link come
 * from the script tag's data attributes, so there is one place to change
 * them. Click event: tool_promo_click {source_tool} (consent-gated).
 * Does not change how any tool works: it only listens to trackEvent().
 */
(function () {
  'use strict';
  var me = document.currentScript;
  if (!me) return;
  var MSG = me.getAttribute('data-msg') || '';
  var HREF = me.getAttribute('data-href') || '/templates';
  var TRIGGERS = { tool_download: 1, tool_process_completed: 1, copy_clicked: 1 };
  var shown = false;

  function slug() { return (document.body && document.body.getAttribute('data-tool-slug')) || ''; }
  function show() {
    if (shown || !MSG) return;
    var mount = document.querySelector('.tp-mount');
    if (!mount || !mount.parentNode) return;
    shown = true;
    if (!document.getElementById('tplPromoCss')) {
      var st = document.createElement('style'); st.id = 'tplPromoCss';
      st.textContent = '.tpl-promo{display:flex;align-items:center;gap:10px;margin:18px 0 0;padding:12px 16px;border-radius:12px;border:1px dashed var(--border-2);background:var(--surface);color:var(--text-dim);font-size:14px;text-decoration:none;transition:border-color .2s,color .2s}'
        + '.tpl-promo:hover{color:var(--text);border-color:var(--p1)}.tpl-promo:focus-visible{outline:none;box-shadow:var(--ring)}.tpl-promo-ico{flex:none;font-size:16px}';
      document.head.appendChild(st);
    }
    var a = document.createElement('a');
    a.className = 'tpl-promo';
    a.href = HREF;
    a.innerHTML = '<span class="tpl-promo-ico" aria-hidden="true">✨</span><span class="tpl-promo-txt"></span>';
    a.querySelector('.tpl-promo-txt').textContent = MSG;
    a.addEventListener('click', function () {
      if (window.trackEvent) window.trackEvent('tool_promo_click', { source_tool: slug() });
    });
    mount.parentNode.insertBefore(a, mount.nextSibling);
  }

  /* Wrap trackEvent once it exists (analytics.js loads before this file) */
  function hook() {
    var orig = window.trackEvent;
    if (typeof orig !== 'function' || orig.__tplPromo) return !!orig;
    var wrapped = function (name) {
      var r = orig.apply(this, arguments);
      if (TRIGGERS[name]) { try { show(); } catch (e) {} }
      return r;
    };
    wrapped.__tplPromo = true;
    window.trackEvent = wrapped;
    return true;
  }
  if (!hook()) document.addEventListener('DOMContentLoaded', hook);
})();
