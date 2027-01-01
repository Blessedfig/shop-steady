// "Download all your data" (Set up this location, owner). One zip with everything the store has saved: every record in
// the store's database (supabase/takeout.sql), photos and receipts as pictures, business papers and other uploads as
// files, plus this device's own copy. Before Dec 24 2026 it was only the device's copy, while the website said everything.
// It says what is left out and why, and names any part that would not download: never a quiet gap.
(function () {
  'use strict';
  // ---------- a zip writer (files stored as they are; photos and PDFs don't shrink anyway) ----------
  const TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = b => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const MAX = 3.5e9; // a plain zip ends at 4 GB
  function zip(now) {
    const parts = [],
      index = [],
      names = new Set(),
      enc = new TextEncoder();
    const d = now || new Date(),
      time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let at = 0;
    const header = (sig, size, set) => {
      const v = new DataView(new ArrayBuffer(size));
      v.setUint32(0, sig, true);
      set(v);
      return new Uint8Array(v.buffer);
    };
    const common = (v, o, crc, len, nameLen) => {
      v.setUint16(o, 20, true);
      v.setUint16(o + 2, 0x0800, true); // names are UTF-8
      v.setUint16(o + 6, time, true);
      v.setUint16(o + 8, day, true);
      v.setUint32(o + 10, crc, true);
      v.setUint32(o + 14, len, true);
      v.setUint32(o + 18, len, true);
      v.setUint16(o + 22, nameLen, true);
    };
    const safe = n =>
      String(n)
        .split('/')
        .map(x => x.replace(/[\\:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+$/, '_'))
        .filter(Boolean)
        .join('/');
    return {
      size: () => at,
      count: () => index.length,
      add(name, bytes) {
        const b = typeof bytes === 'string' ? enc.encode(bytes) : bytes;
        if (at + b.length > MAX || index.length >= 65000) throw new Error('too big for one file');
        let n = safe(name);
        const dot = n.lastIndexOf('.') > n.lastIndexOf('/') ? n.lastIndexOf('.') : n.length;
        for (let i = 2, was = n; names.has(n.toLowerCase()); i++) n = was.slice(0, dot) + '-' + i + was.slice(dot);
        names.add(n.toLowerCase());
        const nm = enc.encode(n),
          crc = crc32(b),
          off = at;
        parts.push(
          header(0x04034b50, 30, v => common(v, 4, crc, b.length, nm.length)),
          nm,
          new Blob([b]), // the browser can keep it out of memory
        );
        at += 30 + nm.length + b.length;
        index.push(
          header(0x02014b50, 46, v => {
            v.setUint16(4, 20, true);
            common(v, 6, crc, b.length, nm.length);
            v.setUint32(42, off, true);
          }),
          nm,
        );
        return n;
      },
      done() {
        const n = index.length / 2,
          size = index.reduce((s, x) => s + x.length, 0);
        return new Blob(
          [
            ...parts,
            ...index,
            header(0x06054b50, 22, v => {
              v.setUint16(8, n, true);
              v.setUint16(10, n, true);
              v.setUint32(12, size, true);
              v.setUint32(16, at, true);
            }),
          ],
          { type: 'application/zip' },
        );
      },
    };
  }
  // "data:image/jpeg;base64,..." -> {bytes, ext}
  function picture(url) {
    const m = /^data:image\/([a-z0-9.+-]+);base64,(.+)$/i.exec(String(url || ''));
    if (!m) return null;
    const raw = atob(m[2]),
      b = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
    return { bytes: b, ext: m[1].toLowerCase().replace('jpeg', 'jpg').replace('svg+xml', 'svg') };
  }

  const PICS = { app_photos: ['photos', 'id', 'data'], receipts: ['receipt-photos', 'exp_id', 'image'] };
  const BUCKETS = ['business-papers', 'book-intake', 'social-photos', 'vendor-feeds'];
  const BUCKET_TOPS = { 'book-intake': ['photos', 'reference'] };
  const page = t => (PICS[t] ? 5 : t === 'app_docs' ? 10 : 500);

  // Wave 11 (zv341, zv344): every area of this device's copy as its own spreadsheet file, so a part that did download
  // can be opened and kept even when the server part could not. Records are the objects in an area's lists.
  const cell = v => {
    let t = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (typeof v !== 'number' && /^[=+\-@\t]/.test(t)) t = "'" + t; // never a spreadsheet formula
    return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  function csvOf(d) {
    const rows = [],
      walk = (x, where, depth) => {
        if (!x || typeof x !== 'object' || depth > 4) return;
        if (Array.isArray(x) && x.length && x.every(r => r && typeof r === 'object' && !Array.isArray(r)))
          return x.forEach(r => rows.push([where, r]));
        Object.keys(x).forEach(k => walk(x[k], where ? where + '.' + k : Array.isArray(x) ? '' : k, depth + 1));
      };
    walk(d, '', 0);
    if (!rows.length) return null;
    const cols = [];
    rows.forEach(([, r]) => Object.keys(r).forEach(k => cols.length < 60 && !cols.includes(k) && cols.push(k)));
    const lines = [['part'].concat(cols).map(cell).join(',')].concat(
      rows.map(([w, r]) =>
        [w]
          .concat(cols.map(k => r[k]))
          .map(cell)
          .join(','),
      ),
    );
    return { n: rows.length, text: lines.join('\r\n') + '\r\n' };
  }
  // A missing server function (a setup file not run yet) is not a bad connection: trying again won't help.
  const notSetUp = e =>
    /could not find the function|schema cache|does not exist|PGRST202|42883/i.test(
      String((e && e.message) || e) + ' ' + ((e && e.code) || ''),
    );

  const readme = r =>
    [
      'Your store data from Downtown Stube',
      'Made ' + r.at + ' by ' + r.by,
      '',
      r.only ? 'PART FILE: only the parts that would not download last time. Keep it with the first file.\n' : '',
      r.missing.length
        ? 'NOT COMPLETE. These parts would not download, so try again before you rely on this file:\n' +
          r.missing.map(x => '  - ' + x).join('\n')
        : 'Every part downloaded.',
      '',
      "This is a copy to read and keep. The app can't load it back in, so it does not replace the store's backups.",
      '',
      "What's inside",
      ...(r.daily
        ? [
            '  daily-sales.csv     Every day with its sales, sales tax, refunds, cash and card. Opens in any spreadsheet.',
          ]
        : []),
      '  this-device.json    The app as this device had it, including changes not sent yet.',
      "  this-device/        Each area of this device's copy as a spreadsheet file (.csv).",
      '  records/            One file per kind of record (vendors, purchase_orders, team_voice, ok_items and so on).',
      '  photos/, receipt-photos/    Pictures, as ordinary image files.',
      '  files/              Business papers and other uploads, as you uploaded them.',
      '',
      'Counts',
      ...r.counts.map(([k, n]) => '  ' + k + ': ' + n),
      '',
      'Left out on purpose',
      '  - Passwords, PINs and the keys that connect Shopify, social media and other services. You connect those again.',
      '  - Door and alarm codes. Keep those written down somewhere safe.',
      '  - Who sent a team post with no name.',
      '  - Older saved versions of the same records, and counters the app keeps for itself.',
      '',
      'It holds staff and customer details and your business papers. Keep it somewhere private.',
      '',
    ].join('\n');

  // o: {sb, state (plain object), by, now, say(text), only} -> {blob, missing, counts, failed, noServer, device}. sb null (the demo): the device's
  // copy only. Wave 10 (zv335 #2): failed = {tables, buckets} names the parts that would not download, and
  // only = {tables, buckets} (from an earlier failed) downloads just those, for "Try that part again".
  async function build(o) {
    const only = o.only || null,
      failed = { tables: [], buckets: [] },
      fail = (k, x) => failed[k].includes(x) || failed[k].push(x);
    const z = zip(o.now),
      missing = [],
      counts = [],
      say = o.say || (() => {}),
      why = e => String((e && e.message) || e || 'no answer').slice(0, 120);
    const at = (o.now || new Date()).toISOString();
    let noServer = false;
    const device = [];
    if (!only) {
      z.add(
        'this-device.json',
        JSON.stringify({ app: 'Downtown Stube', exported: at, by: o.by, data: o.state }, null, 1),
      );
      Object.keys(o.state || {})
        .sort()
        .forEach(k => {
          const c = csvOf(o.state[k]);
          if (!c) return;
          z.add('this-device/' + k + '.csv', c.text);
          device.push([k, c.n]);
        });
      device.forEach(([k, n]) => counts.push(['this device: ' + k, n]));
      if (o.daily) z.add('daily-sales.csv', o.daily);
      else if (o.daily === null) missing.push('daily-sales.csv: the numbers would not load');
    }
    if (o.sb) {
      say('Asking what there is…');
      const list = await o.sb.rpc('takeout_parts');
      if (list.error) {
        noServer = notSetUp(list.error);
        missing.push(
          'Records on the server: ' +
            (noServer ? 'this part is not set up on the server yet (supabase/takeout.sql)' : why(list.error)),
        );
        failed.tables.push('*');
      }
      const all = (only && only.tables) || [],
        tables = (list.error ? [] : list.data || []).filter(x => !only || all.includes('*') || all.includes(x.t));
      for (let i = 0; i < tables.length; i++) {
        const { t } = tables[i],
          size = page(t),
          pic = PICS[t];
        let rows = [],
          pics = 0,
          got = 0;
        say('Records ' + (i + 1) + ' of ' + tables.length + '…');
        try {
          for (let from = 0; ; from += size) {
            const r = await o.sb.rpc('takeout_rows', { p_table: t, p_from: from, p_n: size });
            if (r.error) throw r.error;
            const b = r.data || [];
            got += b.length;
            if (pic)
              b.forEach(x => {
                const p = picture(x[pic[2]]);
                if (p) {
                  x[pic[2]] = z.add(pic[0] + '/' + String(x[pic[1]]).replace(/\//g, '_') + '.' + p.ext, p.bytes);
                  pics++;
                }
              });
            rows = rows.concat(b);
            if (b.length < size) break;
          }
        } catch (e) {
          missing.push(t + ' (' + got + ' of ' + tables[i].n + ' downloaded): ' + why(e));
          fail('tables', t);
        }
        try {
          if (rows.length) {
            z.add('records/' + t + '.json', JSON.stringify(rows, null, 1));
            z.add('records/' + t + '.csv', csvOf(rows).text);
          }
          counts.push([t, rows.length + (pic ? ' (' + pics + ' pictures)' : '')]);
        } catch (e) {
          missing.push(t + ': ' + why(e));
          fail('tables', t);
        }
      }
      // uploads, folder by folder
      for (const b of BUCKETS.filter(x => !only || (only.buckets || []).includes(x))) {
        const store = o.sb.storage.from(b);
        let n = 0;
        const walk = async dir => {
          for (let offset = 0; ; offset += 100) {
            const l = await store.list(dir, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
            if (l.error) {
              if (!/not found/i.test(why(l.error))) {
                missing.push('files/' + b + '/' + dir + ': ' + why(l.error));
                fail('buckets', b);
              }
              return;
            }
            for (const x of l.data || []) {
              const p = dir ? dir + '/' + x.name : x.name;
              if (!x.id) {
                await walk(p);
                continue;
              }
              if (x.name === '.emptyFolderPlaceholder') continue;
              say('Files: ' + b.replace('-', ' ') + ', ' + (n + 1) + '…');
              try {
                const f = await store.download(p);
                if (f.error) throw f.error;
                z.add('files/' + b + '/' + p, new Uint8Array(await f.data.arrayBuffer()));
                n++;
              } catch (e) {
                missing.push('files/' + b + '/' + p + ': ' + why(e));
                fail('buckets', b);
              }
            }
            if ((l.data || []).length < 100) return;
          }
        };
        try {
          for (const top of BUCKET_TOPS[b] || ['']) await walk(top);
        } catch (e) {
          missing.push('files/' + b + ': ' + why(e));
          fail('buckets', b);
        }
        counts.push(['files/' + b, n]);
      }
    }
    z.add('READ-ME.txt', readme({ at, by: o.by, missing, counts, only, daily: !only && !!o.daily }));
    return { blob: z.done(), missing, counts, failed, noServer, device };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { zip, picture, crc32, build, csvOf };
  if (typeof window !== 'undefined') window.SSTakeout = { zip, picture, crc32, build };
})();
