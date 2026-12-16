/* UniSkilled — clean page addresses (16 Dec 2026).
 * uniskilled.com/about and uniskilled.com/about.html are the same page (GitHub Pages serves both).
 * Links on the site use the short form; this removes ".html" from the address bar when someone
 * arrives through an older link (an email, a bookmark, a search result), keeping ?query and #hash.
 * Nothing reloads and nothing else changes. Loaded first on every page, before other scripts. */
(function () {
  'use strict';
  try {
    var l = window.location, p = l.pathname;
    if (!/\.html$/i.test(p) || !window.history || !history.replaceState) return;
    var clean = p.replace(/(^|\/)index\.html$/i, '$1').replace(/\.html$/i, '');
    history.replaceState(history.state, '', clean + l.search + l.hash);
  } catch (e) { /* old browser: the .html address simply stays */ }
})();
