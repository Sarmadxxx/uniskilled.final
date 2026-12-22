/* Course names while you type, from the public course pages of the student's university (syllabus_suggest).
 *   CourseSuggest.attach([inputs], place, { sb, uni: () => name, pick: ({ label, code, name }) => ... })
 *   CourseSuggest.find(sb, text, uni) -> Promise<[label]>
 * Typing freely always stays possible. Used by join.html and the "Add a course" window in Study Campus. */
(function () {
  'use strict';
  var n = 0;
  async function find(sb, text, uni) {
    try { var r = await sb.rpc('syllabus_suggest', uni ? { p_q: text, p_uni: uni } : { p_q: text }); return r.error ? [] : (r.data || []).map(function (x) { return x.label; }).filter(Boolean); } catch (e) { return []; }
  }
  function split(label) { var m = /^(\p{L}{2,8} ?\d{2,5}\p{L}?)\s+(.+)$/u.exec(label); return { label: label, code: m ? m[1] : '', name: m ? m[2] : label }; }
  function attach(inputs, place, o) {
    if (!document.getElementById('csgCss')) {
      var st = document.createElement('style'); st.id = 'csgCss';
      st.textContent = '.csg{list-style:none;margin:8px 0 14px;padding:4px;border:1px solid #ccd5e2;border-radius:12px;background:#fff;color:#0f2460;max-height:248px;overflow:auto}.csg[hidden]{display:none}' +
        '.csg li{display:flex;gap:12px;align-items:center;min-height:44px;padding:6px 10px;border-radius:8px;font:600 15px/1.3 Manrope,system-ui,sans-serif;cursor:pointer}.csg li b{flex:none;min-width:76px;font-weight:800}' +
        '.csg li[aria-selected=true],.csg li:hover{background:#e6edf9}html[data-theme=dark] .csg{background:#14244a;border-color:#2a3f6d;color:#eef5ff}html[data-theme=dark] .csg li[aria-selected=true],html[data-theme=dark] .csg li:hover{background:#223864}';
      document.head.append(st);
    }
    var ul = document.createElement('ul'), id = 'csg' + (++n), list = [], at = -1, from = inputs[0], turn = 0, timer = 0;
    ul.className = 'csg'; ul.id = id; ul.hidden = true; ul.setAttribute('role', 'listbox'); ul.setAttribute('aria-label', 'Courses'); place.after(ul);
    function close() { turn++; clearTimeout(timer); ul.hidden = true; at = -1; inputs.forEach(function (i) { i.setAttribute('aria-expanded', 'false'); i.removeAttribute('aria-activedescendant'); }); }
    function mark(i) {
      at = i; [].forEach.call(ul.children, function (li, j) { li.setAttribute('aria-selected', String(j === i)); if (j === i) li.scrollIntoView({ block: 'nearest' }); });
      if (i < 0) from.removeAttribute('aria-activedescendant'); else from.setAttribute('aria-activedescendant', id + '-' + i);
    }
    function take(i) { var c = split(list[i]); close(); o.pick(c); }
    async function ask(input) {
      var my = ++turn, text = input.value.trim(); if (text.length < 2) return close();
      var got = await find(o.sb, text, o.uni ? o.uni() : ''); if (my !== turn || document.activeElement !== input) return;
      list = got; from = input; if (!list.length) return close();
      ul.textContent = ''; list.forEach(function (l, i) { var c = split(l), li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); li.id = id + '-' + i; li.setAttribute('role', 'option'); b.textContent = c.code; s.textContent = c.name; li.append(b, s); ul.append(li); });
      ul.hidden = false; input.setAttribute('aria-expanded', 'true'); mark(-1);
    }
    inputs.forEach(function (input) {
      input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', id); input.autocomplete = 'off';
      input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(ask, 180, input); });
      input.addEventListener('blur', close);
      input.addEventListener('keydown', function (e) {
        if (ul.hidden) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var d = e.key === 'ArrowDown' ? 1 : -1; mark(at < 0 && d < 0 ? list.length - 1 : (at + d + list.length) % list.length); }
        else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); take(at); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      });
    });
    ul.addEventListener('mousedown', function (e) { e.preventDefault(); });      // keep the cursor in the field
    ul.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) take([].indexOf.call(ul.children, li)); });
  }
  window.CourseSuggest = { attach: attach, find: find, split: split };
})();
