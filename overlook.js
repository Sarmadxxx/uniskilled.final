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
  // 56-pixel versions, built in so the campus is there with the first paint; the real picture replaces them
  var TINY = {"sday": "UklGRv4BAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSHAAAAART6CgbRs2VRTt/omIgPU871twGgCAEh2aDzZwaZaIuoezgWYn2tu+ePoY0f8JAJeuv+1jEN2qL/HJLf+SSbljvmUxnxDcwKgnoEBBnEpnU4U0G3jZjiEBAPpxGMbv7zP2xTh8fgcrVrd+dw63/M8BVlA4IGgBAACwBwCdASo4ABkAPu1yq1IppyOiqBgKqTAdiWUAyvJsjV/d6TNvgd7yBCuH/EFP1G+NQJnPO7ZF09dEyQsET12xXldGYt5AAP72iY0grZN9GoWDHBKk9+djP5/pCnK1x42u/WSVWbmwemxz+AtDqzxvEX40M+CmhRP3dXlBKO1Vih0VANaorNOgPJ9VaQ6cz45kHgfYg7upIsVlyr8uQK5g8MHb0rX6YOvxH5/BossOkjUyyn6ThqaLh7vQUB4muJ6Jcaszs3kTFWgk6QfwUjaT88I0VYG1eaadZYBj/4zIAFN6/AJtBfdHTElZKf3j+exDnTt3o3L+KXXRSq58Up4oTBoty+D1u7KJd0Bz0UOID0upHkkCRkAWD76BpCPrA6BlqJIbdvQ0n3eyg0e2QiLjfVesNdOxmjDVJb9W4a01hr5Pmygw9z6faVMLA2xoV/mjSAViKRdOQMcMB6Nf0kRWU3E40x0AAAA=",
    "sdusk": "UklGRsIBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSHAAAAART6CgbRs2VRTt/omIgPU871twGgCAEh2aDzZwaZaIuoezgWYn2tu+ePoY0f8JAJeuv+1jEN2qL/HJLf+SSbljvmUxnxDcwKgnoEBBnEpnU4U0G3jZjiEBAPpxGMbv7zP2xTh8fgcrVrd+dw63/M8BVlA4ICwBAABwBgCdASo4ABkAPu1urlIppiQiqAgBMB2JQBhWdgEOsM5jeg3lMemKlE1fT0Wmww/mDIWclL8XT57P0AAA/vxEAZGHU1y8GsBoUdPO2M5F/52pUAhUpS71M6Lsykk4K9D2KqnuJwLQryOdWsqv07cdBlFBvZ74TxrJNDvGRL+zlgmkyRw/sLIoX4mTIVFfGO1SLUNPV6MxTkc4KC7pEzKowUadfQI+EXxCwDA8ivOkck1u66ULKh+Zaa4SfuaL/GMqCSZtQrl3OqAjD9Szv4+lMHq1WXXFKp9Fpr0J17Cf2mVdM4L+Xu4Jo1K9etJWxtqBt7wWspYex//QG/hmVqMLZgOgoDZiYVJu1Dgk0SL1u/suFuUDyJFKtbEEK0x7ZcVOpbgxc6JL8h7gAAA=",
    "sgolden": "UklGRtYBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSHAAAAART6CgbRs2VRTt/omIgPU871twGgCAEh2aDzZwaZaIuoezgWYn2tu+ePoY0f8JAJeuv+1jEN2qL/HJLf+SSbljvmUxnxDcwKgnoEBBnEpnU4U0G3jZjiEBAPpxGMbv7zP2xTh8fgcrVrd+dw63/M8BVlA4IEABAACQBwCdASo4ABkAPu1wqlIppiOiqBgMATAdiUAYA/u/xE8ZeQ7Dyr8wT34ZHYFKffhqFv34DU5dN/la/Q/s0XG76hsrZwAA/vrmuvANbVuljJzV1tm+C44dgbuYeq3NBXQC8WfTWXwprvSTOI+IkFPjaVlLDyRBCAq+d8By70DkqXf8OwDIZDSGkFe4tJB8cADtd2aXZMW8xJJNHpG9n4FQ4pzcWAVTMdwhjd5ogLBLYnN1x1TfC0mb0h5XMcWBOZyhGKf78R5n2g7uww9gxO8QJERZZvMTWuPUdqgSeNvrIMlbx6PnXFVA0pj2G/FV5I5fVR0fAoxMg5tTy53EnHLrx0znDcJtxh5U0g+LjINShvd7oSMx1jfIi3kSAylgMZdgNNR9n2psAeFPQqBBpnnKFhDurxeSKAkgXqLnST4AAA==",
    "smorning": "UklGRuoBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSHAAAAART6CgbRs2VRTt/omIgPU871twGgCAEh2aDzZwaZaIuoezgWYn2tu+ePoY0f8JAJeuv+1jEN2qL/HJLf+SSbljvmUxnxDcwKgnoEBBnEpnU4U0G3jZjiEBAPpxGMbv7zP2xTh8fgcrVrd+dw63/M8BVlA4IFQBAAAwBwCdASo4ABkAPu1wrVGppqQiqAlZMB2JYwC7BAsVpfdcwiyVaAmS4apu0oTsv4PRKOkUK5qLUVQJat2tts11HzAA/vVvyEEG05PV63/wQPtiDxs3nFd1FoSAogm2BwD8C7Rzlcy1SkpeUAsmU5HcMSYsuQPwleMXhjLEG2y6V1plyq87YsfkL5Tkz4TttdzaNlWyoUTxd87+6h3C12sQhvs8AF/qwDXMawoRVmjQikWhKYfEEZ2b91smLfVQuJUH9hiF6vxKM2YtsDPD14AsFH733kxnOTKbIxn5NXyrBdnsxhnipRT5mRKaubyxDbmrKWe20XCxRBRqGV+mIE5D27q1eeg2pqg3y5eosb5UMTeCUpO7r3uCK+IOQ+kepkXH+Oshs96Z0G5sTxWLTACKQb4Gb7te++jFEm/HVL2XKZKvrrPTwPZPPj7kGT0OPV2cXAAA",
    "snight": "UklGRsIBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSHAAAAART6CgbRs2VRTt/omIgPU871twGgCAEh2aDzZwaZaIuoezgWYn2tu+ePoY0f8JAJeuv+1jEN2qL/HJLf+SSbljvmUxnxDcwKgnoEBBnEpnU4U0G3jZjiEBAPpxGMbv7zP2xTh8fgcrVrd+dw63/M8BVlA4ICwBAABwBwCdASo4ABkAPu1uqlCppqOiqAwBMB2JQBcRoaB/PRBEg/49NBXxYfOkvlRlhuOHfYBzkf5S9CFuwTpSVZgY2tQQAAD+/VFeGHQ5+RPKyxKZM6Y3VSmPJu5rqYtGdTNV6NvOFvc1oxl+zM8Ih6DLUWctKmZOWzJrrgjvGRHgoFcGtfozzjNquirxsJiTftSG8mMuxupAKeVdHZHu+s/gRpuXBO0WVgrtGTDGH2pslzO2iSJ7h8lseeZB3OzfMPOLG9g9pCLnueEtLCYGF261+vgJ7eLHLdQ2rRfeSYw/I6EsVHr3FvbZV0Z8w2svZ3K8ZT3Lz/1lwyqo2yWfTMtRTlwJEdWGvvAJ3mV3x1gsFlcMtiN1VgyWterXXRFouna69JggzgfQ6V8AAAA=",
    "ssunset": "UklGRr4BAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSHAAAAART6CgbRs2VRTt/omIgPU871twGgCAEh2aDzZwaZaIuoezgWYn2tu+ePoY0f8JAJeuv+1jEN2qL/HJLf+SSbljvmUxnxDcwKgnoEBBnEpnU4U0G3jZjiEBAPpxGMbv7zP2xTh8fgcrVrd+dw63/M8BVlA4ICgBAADQBgCdASo4ABkAPu1uqFCppqOiqA1RMB2JQBdmA9n6towPkf8LvT/J4zVlW6KppLfPtS2e7zDEBaTei62QQAAA/vrmuyWqmCl4dlrPTYJvlLNXRqeMWu4W7x03ePzLy88KqeNtV4zeHr9KiKtpwkfkFUy3zMqrSqfEGstU0pigXVDc1ZCWWCl99ZOD5QSct98duY+GHeRdb8lRQVJXiLHr/OJY73tb0aFakKj1tvJF3P5R9+tWrovULdb8yVeInFM3TG4xzghDhMMZnNTJvB4GPVqL55i+l/gs8Q/iygdXs6nmLWp86jobTsd6HG9IkWOfAPF+fpOX+dVtv9LUdDigXgODryH2WBHEbUXXkP9dt3jVRFx0wQnzczP+pSnVqYeZ4SJ+c0woAA==",
    "wday": "UklGRvIBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSGwAAAART6CobSM2Vwy98dt3ERFo72dNONzWtq1EF42tApeMlG68hl8A8t8PGX/9jnsY0f8JwF13fP46Rz833qW2z9V3WYtHbB6yrd5LAsfEsKlKIEQwXNIASEWkiI9KCkHixBcD39VKvncnmeTd/utWUDggYAEAALAHAJ0BKjgAGQA+7XCpUammo6KoCqkwHYlnAMoDL2YAaURovdAehX+sxbM55ftCld9HmOVV8TmzBIvvlwb04NLwhwbuAAAA/vrq79IOpKzmJ3Jo+RvA2r5WcQgK3NDU1H0SVVZiWhVv2ZkSpMzFkrFAqHnfV1pL9v0SPq9yEOwyaX8N/zySp4QHGByeOw3iZPiVD47OQmEI1UrHXg8oRPxIzxRoE/4Up2Gk9ee8SxdVHLSTPoB+UTLVsiDa3lSBUHr1CIJWYGF9vftdAOKw4me7UgDfLTVBVpw68L5oZlJp6zCCNkES1xgpWkuKGxQGDcI8AwYcGsXXHZAQpIanlrvE7qEJFpMhoX2NMQJ0ypcqlLEIFneJdU57LfCBcGi4zITb8vNHnMUQwmNM79PEWfz0pqL4IpkD9Dx/F1CC5TOCW1bGAZp5RCBPImCQqWle6ozYQnLAy/iAVk1QnUAAAAA=",
    "wdusk": "UklGRr4BAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSGwAAAART6CobSM2Vwy98dt3ERFo72dNONzWtq1EF42tApeMlG68hl8A8t8PGX/9jnsY0f8JwF13fP46Rz833qW2z9V3WYtHbB6yrd5LAsfEsKlKIEQwXNIASEWkiI9KCkHixBcD39VKvncnmeTd/utWUDggLAEAALAGAJ0BKjgAGQA+7W6qUKmmo6KoDAEwHYlAF7F6Le2nE2h+u1jt+yWYWSbnsIJ+7pPJ9lSA8NaQkMpiwckAAP700o77r+k/iYCFcEV9k+Vz/QFcOIyNkQRdortvcAgXyE+4dBqDQhVQJARkgDW+j3fiUw8KFeRVxAIwIAxCduznz+ZsI7Yc5rMaZHbX0ogy+ULb6HBKFg7RGdH7X9WGWT01/BH2qYUOJEjkmFVCYHbPYW7l7gbYedQ5+RkckpQ+WEQKeEbQBaxHGVRdE+DrTZ1U+EIs7WpaKYjDsuMgO5ZDw8bqMVuQYxE1bzycfiK7BH/+oaeCdoIpp4ygpnEN/toEKJrfNi8QTy1se+vUJ7QpBGfHZWHWl+KLg+/AJbVgr4tuEfImMaYxEOFYAA==",
    "wgolden": "UklGRuABAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSGwAAAART6CobSM2Vwy98dt3ERFo72dNONzWtq1EF42tApeMlG68hl8A8t8PGX/9jnsY0f8JwF13fP46Rz833qW2z9V3WYtHbB6yrd5LAsfEsKlKIEQwXNIASEWkiI9KCkHixBcD39VKvncnmeTd/utWUDggTgEAADAIAJ0BKjgAGQA+7WyqUKmmI6KoDAEwHYlAGCKwOua+VHoPAGViD1tHlV9W7kBRLQKpMYHJqUd7D4h12WVvOuNDXlran9u8k1lAAP766usxT4vBN+niFfd/P9Iv0hL75tcAd2UE00D306ChHfqQ1il6BboST20nT1s+vf1ns4zdzjXGVGvKjRjb15DT8ApKO58BeZoqX7SI9NGRKyzEe7sx+77di0HGo89r90CGKd65w/od5ZPKBxGRH3PBcaP0agHkbvY5Tg3BlDGGMewciaLgFvEdEbO4lfXGBSlegFXAvFDz6Q4unYG4qYoiE/gu+sWFiEpm7H7KktS/Wp9sDNW26ql4bNEi21Ml/FQhZ4LLwXHDUfquiPoiEvGeZnc2MgdSGJDEvjmtGfpowbtD1MIhd7FatN2SZPYfbL3f0W8VCzzPW5CSD1jwHDAAAAA=",
    "wmorning": "UklGRuQBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSGwAAAART6CobSM2Vwy98dt3ERFo72dNONzWtq1EF42tApeMlG68hl8A8t8PGX/9jnsY0f8JwF13fP46Rz833qW2z9V3WYtHbB6yrd5LAsfEsKlKIEQwXNIASEWkiI9KCkHixBcD39VKvncnmeTd/utWUDggUgEAAHAHAJ0BKjgAGQA+7W6rUimmI6KoCVkwHYljAMBnLB4AaSln7dV+QATU/Ep4LZ1tMyd/lELw+vTkpHllL1KfMcKVkQP2AP76WxnDvpSxBUeBxTUVieBP8Gz8f9v5WawfBENdpIFOLePHQAePtM28UTh+u7RrvwzLGoj6QOWouxboX/HQZmRc1U5ngHTvpA+3Pcp+m0HyJoKVGq3dCECHqmGvjhHuU+C0FP6MdGkisrrfWLm36a82cq2Xo78iAgOZCbQlVkp/KxWE1ypT/eNoU05d5+hyJkcplyc9NebaXCo7GfNxLD87xJmgARtfXc0vEpxxOgvLKX3uHZjm0fV/H6EJZp740MaT7tpUkN3qEXrRzoG8aWLUWTcBSqO+xeEqFIGvrLaG+V9fYbNHYT7lf738zB46O7KfERQQ5m4AcWCvhkAoMzvaGuoXZ3ZpfQkc6AAA",
    "wnight": "UklGRsoBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSGwAAAART6CobSM2Vwy98dt3ERFo72dNONzWtq1EF42tApeMlG68hl8A8t8PGX/9jnsY0f8JwF13fP46Rz833qW2z9V3WYtHbB6yrd5LAsfEsKlKIEQwXNIASEWkiI9KCkHixBcD39VKvncnmeTd/utWUDggOAEAADAHAJ0BKjgAGQA+7XCsUSmmpCKoCqkwHYlAGNX9h2r9rOoiT6G9K8CKXYS8LKQ1qiDEPVOSbz2pdHQ/pqJy5BwoAAD+/P9oKT0jjypMzM9niHGl1GZFVeqQNmU/hEtfLo10FpcjpqDFGAgMeh1ZciY+iEqPP5v1soax1P4/L4jrXd/wg2hD7Mqn9swmRQ46iSawtwLczj25ZihS6SQNUt4321Xry2eZZ3TjcV8skuu96aY8YiLUr4+sSayJkKLJ1ZqnCjWsOR3UcoBiWCoUaTsEuP/7dMTe+laIFXva8KkSFUux7YRhQwdqZkzJLEnFxL3PW9NcU7ks5gnNlbiwdRv8vEHakWLUTU3sY5zu5WDeKmOHCAhPh9e0IBvuiOzUkdm50n4aQmCpZjsmdH+9to6prAUHZU4AAA==",
    "wsunset": "UklGRsgBAABXRUJQVlA4WAoAAAAQAAAANwAAGAAAQUxQSGwAAAART6CobSM2Vwy98dt3ERFo72dNONzWtq1EF42tApeMlG68hl8A8t8PGX/9jnsY0f8JwF13fP46Rz833qW2z9V3WYtHbB6yrd5LAsfEsKlKIEQwXNIASEWkiI9KCkHixBcD39VKvncnmeTd/utWUDggNgEAAJAHAJ0BKjgAGQA+7XCvUammpCKoCVkwHYliAMEVQVa13+OqCrIiWdHRebhsOCiqb9uuq0htPC4SxYqenI+3Xr6ze+6+EAD+/KX2ZiWj/NXe11jr32/2+DqE25UW5Ojm6/uGRYnyC66pNdP1W4csP8f2evmnhSPLkbY6dIK9r07QC1wp/zdbC0wQgO/PeIMwsz0huFmYdblcy1VlabnGmNgT7lhegkSX0GhlMZl1q0HIPsvshazHJEOkpts5FwHVyJCnCmKWf2BQpnUHzbz1l6hcdIaqeMjTuS+ytf2DUWzoUeJo6F3aPiwim7tJtdt5/IAByiN2Guk1Op6GQ7zcJFFF0bQ2ZZSoOVg3johG9oxstUvbcaDKcjCBDja9s6MGfDL2D4O8pPERNRHG2EtMPXpi4N6TgAA="};
  var small = matchMedia('(max-width:699px)').matches ? '-m' : '';
  // the sun's height depends on latitude; the time zone's continent is close enough and asks for no location
  var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* keep Europe */ }
  var LAT = /^(Asia|Africa)\//.test(tz) ? 27 : 50;
  var el, lay, box, pics = {}, list = [], state = null, was = '', month = new Date().getMonth(), season = month === 11 || month < 2 ? 'w' : 's';

  function pic(n) {
    if (!pics[n]) { var i = pics[n] = new Image(); i.alt = ''; i.decoding = 'async'; 
      if (!lay.childElementCount) {            // the first one replaces the built-in version without a fade
        i.style.transition = 'none'; lay.style.backgroundImage = 'url("data:image/webp;base64,' + TINY[season + n] + '")';
        i.onload = function () { lay.style.backgroundImage = ''; requestAnimationFrame(function () { i.style.transition = ''; }); };
      }
      i.fetchPriority = 'high'; i.src = DIR + season + '_' + n + small + '.webp'; lay.appendChild(i); }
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

  // Called in the page's <head>: asks for today's picture and sky before any other script is read.
  function preload() {
    if (!window.LivingSky) return;
    var s = LivingSky.stateAt(new Date(), LAT), looks = s.k > .01 && s.a !== s.b ? [s.a, s.b] : [s.a];
    looks.forEach(function (n) {
      var l = document.createElement('link'); l.rel = 'preload'; l.as = 'image'; l.fetchPriority = 'high'; l.href = DIR + season + '_' + n + small + '.webp'; document.head.appendChild(l);
    });
    if (!(navigator.connection && navigator.connection.saveData)) LivingSky.warm(['alpha.webp', 'skies.png', 'moon.png', s.a + '.webp'].concat(s.b !== s.a ? [s.b + '.webp'] : []));
  }

  window.Overlook = {
    preload: preload,
    mount: function (hero) {
      if (el) return; el = hero; lay = el.querySelector('.ovk-lay'); box = el.querySelector('.ovk-wins');
      var ticks = ''; for (var i = 0; i < 12; i++) ticks += '<path d="M0-44V-38" transform="rotate(' + i * 30 + ')"/>';
      el.querySelector('.ovk-tk').innerHTML = ticks; clock(); setInterval(clock, 15000);
      if (window.LivingSky) LivingSky.mount(el.querySelector('.ovk-sky'), { lat: LAT, onstate: look });
      else look({ a: 'day', b: 'day', k: 0 });
    },
    lessons: function (l) { list = l || []; windows(); },
  };
})();
