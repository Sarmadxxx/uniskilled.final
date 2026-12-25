/* Carries the shared paper between the two browsers, next to the video call.
 *
 * PaperRoom is the existing classroom (classroom.js) with two extra direct channels:
 *   "paper"  changes to the paper, the other person's pointer and pen while they draw
 *   "files"  PDFs and photos, sent only when the other side asks for them, so drawing never waits
 * The video, chat and connection code in classroom.js is not changed. */
(function () {
  'use strict';
  const PART = 12000, CHUNK = 16 * 1024, MAX = 25 * 1024 * 1024;
  const hex = (b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  const sha = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));

  class PaperRoom extends UsClassroom {
    constructor(o) { super(o); this.paperHooks = o.paper; this.asked = new Set(); this.getting = null; this.toSend = []; this.sending = false; }

    newPeerConnection() {
      const pc = super.newPeerConnection();
      const ch = this.paperCh = pc.createDataChannel('paper', { negotiated: true, id: 1 });
      const fc = this.fileCh = pc.createDataChannel('files', { negotiated: true, id: 2 });
      fc.binaryType = 'arraybuffer'; fc.bufferedAmountLowThreshold = 48 * 1024; // little is queued at once, so a new line never waits behind a big file
      this.getting = null; this.toSend = []; this.sending = false;
      let parts = [];
      ch.onmessage = (e) => {
        if (this.paperCh !== ch || typeof e.data !== 'string') return;
        try {
          let s = e.data;
          if (s[0] === '+' || s[0] === '.') { // a long message in several pieces
            if (parts.length > 4000) parts = [];
            parts.push(s.slice(1)); if (s[0] === '+') return;
            s = parts.join(''); parts = [];
          }
          const m = JSON.parse(s);
          if (m && m.ops) this.paperHooks.ops(m.ops); else if (m && m.l) this.paperHooks.live(m);
        } catch (err) { parts = []; console.warn('paper message ignored', err.message); }
      };
      ch.onopen = () => {
        if (this.paperCh !== ch) return;
        this.sendPaper({ ops: this.paperHooks.snapshot() }); // each side sends everything; duplicates are harmless
        this.paperHooks.open();
      };
      ch.onclose = () => { if (this.paperCh === ch) this.paperHooks.closed(); };
      fc.onopen = () => { if (this.fileCh === fc) { const l = [...this.asked]; this.asked.clear(); l.forEach((h) => this.ask(h)); } };
      fc.onmessage = (e) => { if (this.fileCh === fc) this.onFile(e.data); };
      return pc;
    }
    get paperOpen() { return !!this.paperCh && this.paperCh.readyState === 'open'; }
    sendPaper(m) {
      if (!this.paperOpen) return false;
      const s = JSON.stringify(m);
      try {
        if (s.length <= PART) { this.paperCh.send(s); return true; }
        for (let i = 0; i < s.length; i += PART) this.paperCh.send((i + PART < s.length ? '+' : '.') + s.slice(i, i + PART));
        return true;
      } catch (e) { console.warn('paper send failed', e.message); return false; }
    }
    // Pointer and half-finished lines: skipped when the connection is busy, because a newer one follows.
    sendLive(m) { if (this.paperOpen && this.paperCh.bufferedAmount < 64 * 1024) this.sendPaper(m); }

    // ── Files ──
    ask(hash) {
      if (this.asked.has(hash)) return;
      this.asked.add(hash);
      if (this.fileCh && this.fileCh.readyState === 'open') this.fileCh.send(JSON.stringify({ need: hash }));
    }
    async onFile(d) {
      if (typeof d !== 'string') {
        const g = this.getting; if (!g) return;
        g.parts.push(d); g.got += d.byteLength;
        if (g.got > g.size) { this.getting = null; return; }
        const pct = Math.floor(g.got / g.size * 100); if (pct >= g.pct + 5) { g.pct = pct; this.paperHooks.progress(g.hash, pct); }
        return;
      }
      let m; try { m = JSON.parse(d); } catch (e) { return; }
      if (typeof m.need === 'string') { if (this.toSend.length < 200 && !this.toSend.includes(m.need)) { this.toSend.push(m.need); this.pump(); } }
      else if (typeof m.file === 'string') this.getting = this.asked.has(m.file) && m.size > 0 && m.size <= MAX ? { hash: m.file, size: m.size, name: String(m.name || '').slice(0, 200), parts: [], got: 0, pct: 0 } : null;
      else if (typeof m.end === 'string' && this.getting && this.getting.hash === m.end) {
        const g = this.getting; this.getting = null;
        const bytes = new Uint8Array(await new Blob(g.parts).arrayBuffer());
        this.asked.delete(g.hash);
        if (await sha(bytes) !== g.hash) { console.warn('file did not arrive intact'); this.ask(g.hash); return; }
        this.paperHooks.file(g.hash, bytes, g.name);
      } else if (typeof m.none === 'string') { this.asked.delete(m.none); this.paperHooks.missing(m.none); }
    }
    async pump() {
      if (this.sending) return; this.sending = true; const fc = this.fileCh;
      try {
        while (this.toSend.length && fc === this.fileCh && fc.readyState === 'open') {
          const hash = this.toSend.shift(), f = await this.paperHooks.bytes(hash);
          if (!f) { fc.send(JSON.stringify({ none: hash })); continue; }
          fc.send(JSON.stringify({ file: hash, size: f.bytes.byteLength, name: f.name }));
          for (let o = 0; o < f.bytes.byteLength; o += CHUNK) {
            if (fc.readyState !== 'open') return;
            if (fc.bufferedAmount > 128 * 1024) await new Promise((ok) => { const h = () => { fc.removeEventListener('bufferedamountlow', h); fc.removeEventListener('close', h); ok(); }; fc.addEventListener('bufferedamountlow', h); fc.addEventListener('close', h); });
            if (fc.readyState !== 'open') return;
            fc.send(f.bytes.slice(o, o + CHUNK));
          }
          fc.send(JSON.stringify({ end: hash }));
        }
      } catch (e) { console.warn('file send stopped', e.message); }
      finally { if (fc === this.fileCh) this.sending = false; }
    }
  }

  // ── A copy on this device, so a reload loses nothing. Copies older than 14 days are removed. ──
  function deviceStore(who) {
    const open = new Promise((ok, no) => {
      const r = indexedDB.open('us-paper', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('files'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(Error('blocked'));
    });
    open.catch(() => {});
    const run = async (s, mode, f) => { const db = await open; return new Promise((ok, no) => { const t = db.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
    const safe = (p) => p.catch((e) => { console.warn('device copy:', e && e.message); return null; });
    const tidy = (s) => run(s, 'readwrite', (o) => { const c = o.openCursor(); c.onsuccess = () => { const x = c.result; if (!x) return; if (Date.now() - (x.value.at || 0) > 14 * 864e5) x.delete(); x.continue(); }; });
    safe(tidy('docs')); safe(tidy('files'));
    return {
      load: () => safe(run('docs', 'readonly', (o) => o.get(who))),
      save: (d) => safe(run('docs', 'readwrite', (o) => o.put({ ...d, at: Date.now() }, who))),
      getFile: (h) => safe(run('files', 'readonly', (o) => o.get(who + ':' + h))),
      putFile: (h, bytes, name) => safe(run('files', 'readwrite', (o) => o.put({ bytes, name, at: Date.now() }, who + ':' + h))),
    };
  }

  // ── The copy kept with the lesson (needs the classroom_papers migration; without it, this stays off) ──
  function supabaseStore(sb, lesson) {
    const bucket = () => sb.storage.from('classroom-files');
    return {
      async load() { const { data, error } = await sb.from('classroom_papers').select('rev, doc').eq('session_id', lesson).maybeSingle(); if (error) throw error; return data; },
      // Returns the new revision, or null when the other person saved in between.
      async save(rev, doc) { const { data, error } = await sb.rpc('classroom_paper_save', { p_session_id: lesson, p_rev: rev, p_doc: doc }); if (error) throw error; return data; },
      async getFile(h) { const { data, error } = await bucket().download(lesson + '/' + h); if (error) return null; return new Uint8Array(await data.arrayBuffer()); },
      async putFile(h, bytes, type) { const { error } = await bucket().upload(lesson + '/' + h, new Blob([bytes], { type }), { contentType: type, upsert: false }); if (error && !/exist|duplicate/i.test(error.message)) throw error; },
    };
  }

  window.PaperLink = { PaperRoom, deviceStore, supabaseStore, sha };
})();
