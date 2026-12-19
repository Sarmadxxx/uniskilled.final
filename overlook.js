// Tutor dashboard hero, "The Overlook": the campus by the lake in the light of the tutor's own clock.
// Pictures: media/overlook/<season>_<light>.webp (transparent sky), blended over the live sky (living-sky.js).
// The library's upper windows are today's lessons: lit until taught, the next one brightest.
// Overlook.mount(heroElement) once, then Overlook.lessons([{start, end, tag, label, next}]) whenever they change.
(function () {
  'use strict';
  var DIR = '/media/overlook/', MAX = 5;
  var STONE = {"wmorning": "#bfac97", "wday": "#b3afa8", "wgolden": "#c4a180", "wsunset": "#c28b6a", "wdusk": "#caa388", "wnight": "#c9a684", "smorning": "#bfac97", "sday": "#b3afa8", "sgolden": "#c4a17f", "ssunset": "#c28b6a", "sdusk": "#caa388", "snight": "#c9a684"};
  var INK = { morning: 1, golden: 1 };                                   // lights with a pale sky need dark lettering
  var GLOW = { day: .8, golden: .85, morning: .85 };                     // lamps look weaker in daylight
  // shown until the live sky is ready, and instead of it where WebGL is missing or data saving is on
  var SKY = { morning: '#9db7d3,#e9dfd2', day: '#4f86bf,#c4dbec', golden: '#86a3c4,#f0dcbc', sunset: '#6f6f93,#e8a56f', dusk: '#262c4f,#8a6a80', night: '#0b1128,#222c4a' };
  var el, lay, box, pics = {}, list = [], state = null, was = '', month = new Date().getMonth(), season = month === 11 || month < 2 ? 'w' : 's';

  function pic(n) {
    if (!pics[n]) { var i = pics[n] = new Image(); i.alt = ''; i.decoding = 'async'; i.src = DIR + season + '_' + n + '.webp'; lay.appendChild(i); }
    return pics[n];
  }
  function near() { return state.k < .5 ? state.a : state.b; }

  function look(st) {
    state = st;
    var key = st.a + st.b + st.k.toFixed(2); if (key === was) return; was = key;
    ['morning', 'day', 'golden', 'sunset', 'dusk', 'night'].forEach(function (n) {
      var o = n === st.a ? 1 : n === st.b && st.k > .01 ? st.k : 0;
      if (o || pics[n]) { var i = pic(n); i.style.opacity = o; i.style.zIndex = n === st.b && st.a !== st.b ? 2 : 1; }
    });
    el.classList.toggle('ink', !!INK[near()]);
    el.style.setProperty('--sky', 'linear-gradient(' + SKY[near()] + ')');
    el.style.setProperty('--stone', STONE[season + near()]);
    windows();
  }

  function windows() {
    if (!box || !state) return;
    // at most five windows; on a busier day the ones already taught make room
    var L = list.slice(), now = Date.now();
    while (L.length > MAX && L[0].end <= now) L.shift();
    L = L.slice(0, MAX);
    if (box.childElementCount !== L.length) {
      box.textContent = '';
      L.forEach(function (_, i) {
        var g = document.createElement('div'); g.className = 'ovk-win'; g.style.setProperty('--w', 7 - L.length + i);
        g.innerHTML = '<u></u><i></i><button type="button"><b></b></button>';
        g.children[1].style.backgroundImage = 'url("' + DIR + season + '_lights.webp")';
        box.appendChild(g);
      });
    }
    L.forEach(function (l, i) {
      var g = box.children[i], lit = GLOW[near()] || 1, b = g.children[2];
      g.classList.toggle('next', !!l.next);
      g.children[1].style.opacity = l.end <= now ? 0 : lit * (l.next ? 1 : .8);
      b.firstChild.textContent = l.tag; b.setAttribute('aria-label', l.label);
    });
  }

  function clock() {
    var d = new Date(), m = d.getMinutes();
    el.querySelector('.ovk-hh').setAttribute('transform', 'rotate(' + ((d.getHours() % 12) * 30 + m / 2) + ')');
    el.querySelector('.ovk-mh').setAttribute('transform', 'rotate(' + m * 6 + ')');
  }

  window.Overlook = {
    mount: function (hero) {
      if (el) return; el = hero; lay = el.querySelector('.ovk-lay'); box = el.querySelector('.ovk-wins');
      var ticks = ''; for (var i = 0; i < 12; i++) ticks += '<path d="M0-44V-38" transform="rotate(' + i * 30 + ')"/>';
      el.querySelector('.ovk-tk').innerHTML = ticks; clock(); setInterval(clock, 15000);
      // the sun's height depends on latitude; the time zone's continent is close enough and asks for no location
      var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* keep Europe */ }
      var lat = /^(Asia|Africa)\//.test(tz) ? 27 : 50;
      if (window.LivingSky) LivingSky.mount(el.querySelector('.ovk-sky'), { lat: lat, onstate: look });
      else look({ a: 'day', b: 'day', k: 0 });
    },
    lessons: function (l) { list = l || []; windows(); },
  };
})();
