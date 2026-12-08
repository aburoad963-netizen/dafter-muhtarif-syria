/* original-import.js — نقل بيانات البرنامج الأصلي "مدونة الحسابات" (SQLite) إلى دفتر محترف سوريا.
   يقرأ ملف .db محلياً عبر قارئ SQLite مصغّر (بدون مكتبات خارجية)، ثم يحوّل الجداول إلى نموذج بيانات التطبيق.
   البنية: readSqliteTables() و mapOriginalToApp() قابلان للـ require من Node (اختبارات)،
   أما ربط الواجهة (رفع الملف) فلا يعمل إلا داخل المتصفح. */
(function (root) {
  'use strict';

  const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: false }) : null;

  function utf8(bytes) {
    if (decoder) return decoder.decode(bytes);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function readVarint(u8, offset) {
    let value = 0;
    let pos = offset;
    for (let i = 0; i < 9; i++) {
      const b = u8[pos++];
      if (i === 8) { value = value * 256 + b; break; }
      value = value * 128 + (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return { value, length: pos - offset };
  }

  function readInt(u8, off, size) {
    if (size === 8) {
      let b = 0n;
      for (let i = 0; i < 8; i++) b = (b << 8n) | BigInt(u8[off + i]);
      if (b >= 0x8000000000000000n) b -= 0x10000000000000000n;
      return Number(b);
    }
    let v = 0;
    for (let i = 0; i < size; i++) v = v * 256 + u8[off + i];
    if (u8[off] & 0x80) v -= Math.pow(2, size * 8);
    return v;
  }

  /* يقسّم محتوى CREATE TABLE إلى أجزاء (أعمدة/قيود) على الفواصل الطوب-المستوى. */
  function splitTopLevel(createSql) {
    const parts = [];
    if (!createSql) return parts;
    const open = createSql.indexOf('(');
    if (open === -1) return parts;
    let depth = 0, end = -1;
    for (let i = open; i < createSql.length; i++) {
      const ch = createSql[i];
      if (ch === '(') depth++;
      else if (ch === ')') { depth--; if (depth === 0) { end = i; break; } }
    }
    const inner = createSql.slice(open + 1, end === -1 ? createSql.length : end);
    let cur = '', d = 0, quote = null;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (quote) { cur += ch; if (ch === quote) quote = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; cur += ch; continue; }
      if (ch === '(') d++;
      if (ch === ')') d--;
      if (ch === ',' && d === 0) { parts.push(cur); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) parts.push(cur);
    return parts;
  }

  const COL_SKIP = /^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT|KEY)\b/i;

  /* يستخرج أسماء الأعمدة من جملة CREATE TABLE (يتجاهل القيود). */
  function parseColumns(createSql) {
    const cols = [];
    for (const part of splitTopLevel(createSql)) {
      const t = part.trim();
      if (!t || COL_SKIP.test(t)) continue;
      const name = t.split(/\s+/)[0].replace(/^[`"'\[]+|[`"'\]]+$/g, '');
      if (name) cols.push(name);
    }
    return cols;
  }

  /* يحدد عمود INTEGER PRIMARY KEY (alias للـ rowid) — قيمته تُخزَّن NULL في السجل. */
  function findRowidAlias(createSql) {
    for (const part of splitTopLevel(createSql)) {
      const t = part.trim();
      if (!t || COL_SKIP.test(t)) continue;
      const m = t.match(/^[`"'\[]?([A-Za-z0-9_]+)[`"'\]]?\s+INTEGER\s+PRIMARY\s+KEY\b/i);
      if (m) return m[1];
    }
    return null;
  }

  /* يقرأ صفوف الجداول المطلوبة من ملف SQLite ويعيد { tableName: [ {col: val} ] }. */
  function readSqliteTables(bytes, tableNames) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const magic = 'SQLite format 3\0';
    if (u8.length < 100) throw new Error('ملف غير صالح');
    for (let i = 0; i < magic.length; i++) {
      if (u8[i] !== magic.charCodeAt(i)) throw new Error('الملف ليس قاعدة بيانات SQLite صالحة');
    }
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let pageSize = dv.getUint16(16, false);
    if (pageSize === 1) pageSize = 65536;
    const reserved = u8[20];
    const usable = pageSize - reserved;
    const pageOffset = (n) => (n - 1) * pageSize;

    function readPayload(pageNo, cellOffset, payloadSize) {
      const base = pageOffset(pageNo);
      const maxLocal = usable - 35;
      let localLen = payloadSize;
      let overflowPage = 0;
      if (payloadSize > maxLocal) {
        localLen = maxLocal;
        overflowPage = dv.getUint32(base + cellOffset + localLen, false);
      }
      const out = new Uint8Array(payloadSize);
      out.set(u8.subarray(base + cellOffset, base + cellOffset + localLen), 0);
      let written = localLen;
      let page = overflowPage;
      let guard = 0;
      while (page !== 0 && written < payloadSize && guard++ < 1000000) {
        const ob = pageOffset(page);
        const next = dv.getUint32(ob, false);
        const chunk = Math.min(usable - 4, payloadSize - written);
        out.set(u8.subarray(ob + 4, ob + 4 + chunk), written);
        written += chunk;
        page = next;
      }
      return out;
    }

    function decodeRecord(payload) {
      const hdr = readVarint(payload, 0);
      const serials = [];
      let off = hdr.length;
      while (off < hdr.value) {
        const v = readVarint(payload, off);
        serials.push(v.value);
        off += v.length;
      }
      const values = [];
      let body = hdr.value;
      for (const st of serials) {
        let size = 0;
        let val = null;
        if (st === 0 || st === 10 || st === 11) { val = null; }
        else if (st >= 1 && st <= 6) { size = [0, 1, 2, 3, 4, 6, 8][st]; val = readInt(payload, body, size); }
        else if (st === 7) { size = 8; val = new DataView(payload.buffer, payload.byteOffset + body, 8).getFloat64(0, false); }
        else if (st === 8) { val = 0; }
        else if (st === 9) { val = 1; }
        else if (st >= 12 && st % 2 === 0) { size = (st - 12) / 2; val = payload.subarray(body, body + size); }
        else { size = (st - 13) / 2; val = utf8(payload.subarray(body, body + size)); }
        values.push(val);
        body += size;
      }
      return values;
    }

    function walk(pageNo, rows, rowidColIndex) {
      const base = pageOffset(pageNo);
      const headerOffset = base + (pageNo === 1 ? 100 : 0);
      const type = u8[headerOffset];
      if (type !== 0x0d && type !== 0x05) return;
      const numCells = dv.getUint16(headerOffset + 3, false);
      const isInterior = type === 0x05;
      const cellArray = headerOffset + (isInterior ? 12 : 8);
      if (isInterior) {
        for (let i = 0; i < numCells; i++) {
          const cellOffset = base + dv.getUint16(cellArray + 2 * i, false);
          walk(dv.getUint32(cellOffset, false), rows, rowidColIndex);
        }
        walk(dv.getUint32(headerOffset + 8, false), rows, rowidColIndex);
      } else {
        for (let i = 0; i < numCells; i++) {
          const cellOffset = base + dv.getUint16(cellArray + 2 * i, false);
          const ps = readVarint(u8, cellOffset);
          const rowid = readVarint(u8, cellOffset + ps.length);
          const payloadOff = cellOffset + ps.length + rowid.length;
          const vals = decodeRecord(readPayload(pageNo, payloadOff - base, ps.value));
          /* عمود INTEGER PRIMARY KEY يُخزَّن NULL ويأخذ قيمة الـ rowid. */
          if (rowidColIndex >= 0 && vals[rowidColIndex] == null) vals[rowidColIndex] = rowid.value;
          rows.push(vals);
        }
      }
    }

    const schemaRows = [];
    walk(1, schemaRows, -1);
    const meta = {};
    const wanted = new Set(tableNames);
    for (const r of schemaRows) {
      if (r[0] === 'table' && wanted.has(r[1])) {
        meta[r[1]] = { rootpage: Number(r[3]), columns: parseColumns(r[4]), rowidAlias: findRowidAlias(r[4]) };
      }
    }
    const out = {};
    for (const name of tableNames) {
      out[name] = [];
      const m = meta[name];
      if (!m || !m.columns.length || !Number.isFinite(m.rootpage)) continue;
      const rowidColIndex = m.rowidAlias ? m.columns.indexOf(m.rowidAlias) : -1;
      const rows = [];
      walk(m.rootpage, rows, rowidColIndex);
      out[name] = rows.map(vals => {
        const obj = {};
        m.columns.forEach((c, i) => { obj[c] = vals[i] === undefined ? null : vals[i]; });
        return obj;
      });
    }
    return out;
  }

  function parseDateTime(v) {
    const s = v == null ? '' : String(v).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!m) return { date: new Date().toISOString().slice(0, 10), time: '00:00' };
    return { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] ? `${m[4]}:${m[5]}` : '00:00' };
  }

  function currencySymbolFor(name) {
    if (name === 'محلي') return 'محلي';
    if (name === 'أجنبي') return '$';
    return name;
  }

  /* يحوّل جداول البرنامج الأصلي إلى نموذج بيانات دفتر محترف سوريا. */
  function mapOriginalToApp(tables) {
    const out = { categories: [], currencies: [], persons: [], transactions: [] };

    const currById = {};
    (tables.Currency_tbl || []).forEach(c => {
      const name = c.c_name == null ? '' : String(c.c_name).trim();
      if (!name) return;
      currById[Number(c.c_id)] = name;
      if (!out.currencies.some(x => x.name === name)) out.currencies.push({ name, symbol: currencySymbolFor(name) });
    });

    const catByNo = {};
    (tables.gategory_tbl || []).forEach(c => {
      const name = c.ctgry_name == null ? '' : String(c.ctgry_name).trim();
      if (!name) return;
      catByNo[Number(c.ctgry_no)] = name;
      if (!out.categories.some(x => x.name === name)) {
        out.categories.push({ name, enabled: c.is_enabled === null ? true : Number(c.is_enabled) !== 0 });
      }
    });

    const limitByAccount = {};
    (tables.account_limit_tbl || []).forEach(l => {
      const no = Number(l.account_no);
      if (!Number.isFinite(no)) return;
      const prev = limitByAccount[no] || { creditCeiling: 0, debitCeiling: 0 };
      const creditOn = String(l.credit_limit_enbled).toLowerCase() === 'true' || Number(l.credit_limit_enbled) === 1;
      const debitOn = String(l.debit_limit_enbled).toLowerCase() === 'true' || Number(l.debit_limit_enbled) === 1;
      if (creditOn) prev.creditCeiling = Math.max(prev.creditCeiling, Math.abs(Number(l.credit_limit) || 0));
      if (debitOn) prev.debitCeiling = Math.max(prev.debitCeiling, Math.abs(Number(l.debit_limit) || 0));
      limitByAccount[no] = prev;
    });

    const personByAccountNo = {};
    (tables.accounts_tbl || []).forEach(a => {
      const no = Number(a.account_no);
      if (!Number.isFinite(no)) return;
      const name = a.account_name == null ? '' : String(a.account_name).trim();
      if (!name) return;
      const fallbackCat = out.categories[0]?.name || 'عام';
      const person = {
        id: 'imp-' + no,
        name,
        category: catByNo[Number(a.ctgry_no)] || fallbackCat,
        phone: a.mobile == null ? '' : String(a.mobile).trim(),
        importedAccountNo: no
      };
      const limit = limitByAccount[no];
      if (limit) {
        if (limit.creditCeiling > 0) person.creditCeiling = limit.creditCeiling;
        if (limit.debitCeiling > 0) person.debitCeiling = limit.debitCeiling;
        if (limit.creditCeiling > 0 || limit.debitCeiling > 0) person.ceiling = Math.max(limit.creditCeiling, limit.debitCeiling);
      }
      personByAccountNo[no] = person;
      out.persons.push(person);
    });

    const fallbackCur = out.currencies[0]?.name || 'محلي';
    (tables.details_tbl || []).forEach(d => {
      const no = Number(d.account_no);
      const person = personByAccountNo[no];
      if (!person) return;
      const amt = Number(d.amount) || 0;
      if (amt === 0) return;
      const { date, time } = parseDateTime(d.trans_date);
      const cur = currById[Number(d.c_id)] || fallbackCur;
      const tx = {
        id: 'imp-tx-' + (d.trans_id != null ? d.trans_id : `${no}-${out.transactions.length}`),
        personId: person.id,
        direction: amt > 0 ? 'ALAYNA' : 'LANA',
        currency: cur,
        amount: Math.abs(amt),
        date,
        time,
        details: d.details == null ? '' : String(d.details)
      };
      if (d.transfer_id != null && Number(d.transfer_id) > 0) {
        tx.transferId = 'imp-tr-' + Number(d.transfer_id);
        if (d.tranfer_account_no != null) tx.transferPeerAccountNo = Number(d.tranfer_account_no);
      }
      out.transactions.push(tx);
    });

    if (!out.categories.length) out.categories.push({ name: 'عام', enabled: true });
    if (!out.currencies.length) {
      out.currencies.push({ name: 'محلي', symbol: 'محلي' }, { name: 'أجنبي', symbol: '$' });
    }
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { readSqliteTables, mapOriginalToApp, parseColumns };
  }

  if (typeof document === 'undefined') return; /* بيئة Node: لا ربط واجهة */

  root.triggerOriginalDbImport = function () {
    const input = document.getElementById('sqlite-import-file');
    if (input) input.click();
  };

  root.handleOriginalDbImport = async function (event) {
    const file = event?.target?.files?.[0];
    if (event?.target) event.target.value = '';
    if (!file) return;
    try {
      if (typeof showToast === 'function') showToast('جارٍ قراءة قاعدة البيانات...');
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const tables = readSqliteTables(bytes, [
        'gategory_tbl', 'Currency_tbl', 'accounts_tbl', 'account_limit_tbl', 'details_tbl'
      ]);
      const mapped = mapOriginalToApp(tables);

      let addedPersons = 0, addedTx = 0, addedCats = 0, addedCur = 0;

      (mapped.categories || []).forEach(c => {
        if (!db.categories.some(x => x.name === c.name)) { db.categories.push(c); addedCats++; }
      });
      (mapped.currencies || []).forEach(c => {
        if (!db.currencies.some(x => x.name === c.name)) { db.currencies.push(c); addedCur++; }
      });

      const idMap = {};
      (mapped.persons || []).forEach(p => {
        const existing = db.persons.find(x => x.name === p.name && x.category === p.category);
        if (existing) { idMap[p.id] = existing.id; return; }
        db.persons.push(p);
        idMap[p.id] = p.id;
        addedPersons++;
      });

      (mapped.transactions || []).forEach(t => {
        const personId = idMap[t.personId];
        if (!personId) return;
        t.personId = personId;
        if (db.transactions.some(x => x.id === t.id)) return;
        db.transactions.push(t);
        addedTx++;
      });

      saveDB();
      if (typeof renderAccountsList === 'function') renderAccountsList();
      if (typeof renderCategoryStrip === 'function') renderCategoryStrip();
      if (typeof renderCurrencyFilterBar === 'function') renderCurrencyFilterBar();
      if (activeLedgerPersonId && typeof renderLedgerScreen === 'function') renderLedgerScreen(activeLedgerPersonId);
      if (typeof updateDrawerBadges === 'function') updateDrawerBadges();
      if (typeof syncNativeReminders === 'function') syncNativeReminders();
      const msg = `تم نقل البيانات: ${addedPersons} حساب، ${addedTx} عملية، ${addedCats} تصنيف، ${addedCur} عملة`;
      if (typeof showToast === 'function') showToast(msg);
    } catch (e) {
      if (typeof showToast === 'function') showToast(e?.message || 'تعذر قراءة ملف قاعدة البيانات', true);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
