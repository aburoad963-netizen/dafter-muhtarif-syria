const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { readSqliteTables, mapOriginalToApp, parseColumns } = require('../original-import.js');

const TABLES = ['gategory_tbl', 'Currency_tbl', 'accounts_tbl', 'account_limit_tbl', 'details_tbl'];

/* ينشئ ملف SQLite حقيقياً بمخطط "مدونة الحسابات" ويعيد بايتاته. */
function buildDbBytes() {
  const file = path.join(os.tmpdir(), `orig-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE gategory_tbl (ctgry_no INTEGER PRIMARY KEY AUTOINCREMENT, ctgry_name VARCHAR UNIQUE, is_enabled INTEGER DEFAULT 1);
    CREATE TABLE Currency_tbl (c_id INTEGER PRIMARY KEY AUTOINCREMENT, c_name VARCHAR UNIQUE NOT NULL);
    CREATE TABLE accounts_tbl (account_name VARCHAR, ctgry_no INTEGER, total_balance NUMERIC DEFAULT 0, trans_date DATETIME, account_no INTEGER UNIQUE, mobile TEXT, alarm_date TEXT, alram_req_id INTEGER, alarm_status INTEGER DEFAULT 0, PRIMARY KEY(account_name, ctgry_no, account_no));
    CREATE TABLE account_limit_tbl (l_trans_id INTEGER PRIMARY KEY AUTOINCREMENT, c_id INTEGER, account_no INTEGER, account_name VARCHAR, credit_limit_enbled TEXT DEFAULT 'false', debit_limit_enbled TEXT DEFAULT 'false', credit_limit NUMERIC, debit_limit NUMERIC);
    CREATE TABLE details_tbl (account_no INTEGER, amount NUMERIC, trans_date DATETIME, details TEXT, trans_id INTEGER PRIMARY KEY AUTOINCREMENT, total_balance NUMERIC, transfer_id INTEGER, tranfer_account_no INTEGER, img_path TEXT, c_id INTEGER DEFAULT 1);
  `);
  db.exec("INSERT INTO Currency_tbl (c_id, c_name) VALUES (1,'محلي'),(2,'أجنبي');");
  db.exec("INSERT INTO gategory_tbl (ctgry_no, ctgry_name, is_enabled) VALUES (1,'عام',1),(2,'حسابات العالية',1),(3,'قديم',0);");
  db.exec("INSERT INTO accounts_tbl (account_name, ctgry_no, account_no, mobile) VALUES ('أحمد علي',2,101,'0955111222'),('سمير',1,102,'');");
  db.exec("INSERT INTO account_limit_tbl (c_id, account_no, account_name, credit_limit_enbled, debit_limit_enbled, credit_limit, debit_limit) VALUES (1,101,'أحمد علي','true','false',500000,0);");
  db.exec(`INSERT INTO details_tbl (account_no, amount, trans_date, details, c_id) VALUES
    (101, 5000, '2026-01-02 10:30:00', 'فاتورة', 1),
    (101, -3000, '2026-01-03 11:00:00', 'دفعة', 1),
    (102, -1200, '2026-02-01 09:00:00', 'رصيد', 2),
    (101, -2000, '2026-02-05 08:00:00', 'تحويل', 1);`);
  db.exec("UPDATE details_tbl SET transfer_id = 7, tranfer_account_no = 102 WHERE details = 'تحويل';");
  db.close();
  const bytes = fs.readFileSync(file);
  fs.unlinkSync(file);
  return bytes;
}

test('readSqliteTables يقرأ جداول قاعدة البيانات الأصلية', () => {
  const tables = readSqliteTables(buildDbBytes(), TABLES);
  assert.equal(tables.gategory_tbl.length, 3);
  assert.equal(tables.Currency_tbl.length, 2);
  assert.equal(tables.accounts_tbl.length, 2);
  assert.equal(tables.details_tbl.length, 4);
  assert.equal(tables.account_limit_tbl.length, 1);
  const cat = tables.gategory_tbl.find(c => Number(c.ctgry_no) === 2);
  assert.equal(cat.ctgry_name, 'حسابات العالية');
  assert.equal(Number(cat.is_enabled), 1);
  const ahmed = tables.accounts_tbl.find(a => Number(a.account_no) === 101);
  assert.equal(ahmed.account_name, 'أحمد علي');
  assert.equal(ahmed.mobile, '0955111222');
});

test('readSqliteTables يعيد مصفوفات فارغة لجداول غير موجودة', () => {
  const tables = readSqliteTables(buildDbBytes(), ['alarm_tbl']);
  assert.deepEqual(tables.alarm_tbl, []);
});

test('readSqliteTables يرفض ملفاً غير صالح', () => {
  assert.throws(() => readSqliteTables(new Uint8Array([1, 2, 3, 4]), TABLES));
});

test('mapOriginalToApp يحوّل الحسابات والتصنيفات والعملات والسقوف', () => {
  const mapped = mapOriginalToApp(readSqliteTables(buildDbBytes(), TABLES));
  assert.equal(mapped.persons.length, 2);
  assert.equal(mapped.categories.length, 3);
  assert.equal(mapped.currencies.length, 2);

  const ahmed = mapped.persons.find(p => p.name === 'أحمد علي');
  assert.equal(ahmed.category, 'حسابات العالية');
  assert.equal(ahmed.phone, '0955111222');
  assert.equal(ahmed.creditCeiling, 500000);
  assert.equal(ahmed.debitCeiling, undefined);
  assert.equal(ahmed.importedAccountNo, 101);

  const disabled = mapped.categories.find(c => c.name === 'قديم');
  assert.equal(disabled.enabled, false);
  const general = mapped.categories.find(c => c.name === 'عام');
  assert.equal(general.enabled, true);
});

test('mapOriginalToApp يعكس إشارة المبلغ: موجب=عليه، سالب=له', () => {
  const mapped = mapOriginalToApp(readSqliteTables(buildDbBytes(), TABLES));
  const pos = mapped.transactions.find(t => t.details === 'فاتورة');
  assert.equal(pos.direction, 'ALAYNA');
  assert.equal(pos.amount, 5000);
  const neg = mapped.transactions.find(t => t.details === 'دفعة');
  assert.equal(neg.direction, 'LANA');
  assert.equal(neg.amount, 3000);
});

test('mapOriginalToApp يستخرج التاريخ والوقت والعملة والتحويل', () => {
  const mapped = mapOriginalToApp(readSqliteTables(buildDbBytes(), TABLES));
  const pos = mapped.transactions.find(t => t.details === 'فاتورة');
  assert.equal(pos.date, '2026-01-02');
  assert.equal(pos.time, '10:30');
  assert.equal(pos.currency, 'محلي');
  assert.equal(pos.personId, 'imp-101');

  const foreign = mapped.transactions.find(t => t.details === 'رصيد');
  assert.equal(foreign.currency, 'أجنبي');

  const transfer = mapped.transactions.find(t => t.details === 'تحويل');
  assert.equal(transfer.transferId, 'imp-tr-7');
  assert.equal(transfer.transferPeerAccountNo, 102);
});

test('parseColumns يتجاهل القيود', () => {
  const cols = parseColumns('CREATE TABLE t (a INTEGER, b TEXT, PRIMARY KEY(a), FOREIGN KEY(b) REFERENCES x(y))');
  assert.deepEqual(cols, ['a', 'b']);
});
