#!/usr/bin/env node
/* Academic Skills: the still pictures of each bookshelf (skills/img/shelf/), shown at once while the live 3D shelf gets ready.
 * Run again after changing a course list, a cover or the light:   node scripts/build-shelf-stills.mjs
 * CHROME=/path/to/chrome uses an installed browser. The pictures come from the shelf's own code, so they match it exactly. */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const port = 4199, out = 'skills/img/shelf', server = spawn('python3', ['tests/serve.py', String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1200));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let n = 0, bytes = 0;
try {
  for (const phone of [false, true]) for (const theme of ['day', 'night']) {
    const page = await (await browser.newContext({ viewport: { width: phone ? 740 : 1720, height: 700 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })).newPage();
    await page.addInitScript(t => { localStorage.setItem('us_analytics_consent', 'no'); localStorage.setItem('shq_theme', JSON.stringify(t)); }, theme === 'night' ? 'dark' : 'light');
    await page.goto(`http://127.0.0.1:${port}/academic-skills.html?demo=1#/find`); await page.waitForSelector('#res .ix');
    const jobs = await page.evaluate(phone => {
      const D = window.SkillsData, S = window.Shelf, by = id => D.C.find(c => c.id === id);
      const lists = { home: D.C.filter(c => c.cat === 'ai'), tech: D.C.filter(c => c.cat === 'ai' || c.cat === 'code'), lang: D.C.filter(c => c.cat === 'lang'), skills: D.C.filter(c => c.cat === 'skill' || c.id === 'eap') };
      for (const p of D.P) lists['path-' + p.id] = [...new Set(p.steps.filter(s => s.c).map(s => s.c))].map(by);
      window.__lists = lists;
      return Object.entries(lists).flatMap(([name, l]) => {
        if (phone) return [[name, 'phone', null]];
        const seen = new Map(); for (let stage = 2; stage <= S.WIDE + .01; stage += .05) { const q = S.start(S.length(l, 1000), stage); seen.set(q === null ? 'mid' : 'w' + Math.round(q * 10), q); }
        return [...seen].map(([k, q]) => [name, k, q]);
      });
    }, phone);
    for (const [name, key, q] of jobs) {
      const url = await page.evaluate(async ([name, q, phone]) => {
        document.querySelector('#still')?.remove(); const h = document.createElement('div'); h.id = 'still'; h.className = 's3';
        h.style.cssText = `position:fixed;inset:0 auto auto 0;z-index:9999;width:${phone ? 740 : 1720}px;height:${phone ? 350 : 400}px`; document.body.append(h);
        const m = window.Shelf.mount(h, window.__lists[name], { at: null, marked: () => false, room: n => n ? 'night' : 'day', change() {}, open() {}, as: q });
        while (!h.classList.contains('on')) await new Promise(r => setTimeout(r, 30));
        for (let i = 0; i < 3; i++) { m.shot(); await new Promise(r => setTimeout(r, 40)); }
        return m.shot();
      }, [name, q, phone]);
      const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`${out}/${name}-${theme}-${key}.webp`, b); n++; bytes += b.length;
    }
    await page.context().close();
  }
} finally { await browser.close(); server.kill(); }
console.log(`${n} stills, ${Math.round(bytes / 1024)} KB`);
