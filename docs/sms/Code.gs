// قواعد الرسائل: نفس الملف يستخدمه الموقع وخدمة الإرسال (docs/sms/Code.gs)، عشان القائمة اللي يشوفها المدير هي نفسها اللي تنرسل
var KINDS = {
  otp: { n: 'رمز الدخول', a: ['الرمز'], x: 'رمز الدخول لإدارة الأملاك هو {1} ولا تشاركه مع أحد', eg: ['482913'] },
  bef: { n: 'تذكير قبل الموعد', a: ['الوحدة', 'المبلغ', 'التاريخ'], x: 'غسان القابضة: إيجار الوحدة {1} بمبلغ {2} ريال يستحق {3} وشكرا', eg: ['12', '6000', '2027/01/07'] },
  day: { n: 'يستحق اليوم', a: ['الوحدة', 'المبلغ'], x: 'غسان القابضة: إيجار الوحدة {1} بمبلغ {2} ريال يستحق اليوم وشكرا', eg: ['12', '6000'] },
  late: { n: 'دفعة متأخرة', a: ['الوحدة', 'المبلغ'], x: 'غسان القابضة: إيجار الوحدة {1} بمبلغ {2} ريال متأخر ونأمل السداد', eg: ['12', '6000'] },
  got: { n: 'استلام دفعة', a: ['المبلغ', 'الوحدة'], x: 'غسان القابضة: استلمنا {1} ريال من إيجار الوحدة {2} وشكرا لكم', eg: ['6000', '12'] },
  end: { n: 'قرب نهاية العقد', a: ['الوحدة', 'التاريخ'], x: 'غسان القابضة: عقد الوحدة {1} ينتهي في {2} ونأمل التواصل للتجديد', eg: ['12', '2027/01/30'] },
  cut: { n: 'قطع خدمة أو صيانة', a: ['الخدمة', 'اليوم', 'من', 'إلى'], x: 'غسان القابضة: سيتم قطع {1} يوم {2} من {3} إلى {4} ونعتذر', eg: ['الماء', 'الأحد', '9 ص', '12 م'], hand: 1 },
  call: { n: 'طلب تواصل', a: ['الوحدة'], x: 'غسان القابضة: نأمل تواصلكم مع الإدارة بخصوص الوحدة {1} وشكرا', eg: ['12'], hand: 1, own: 1 },
  elec: { n: 'رقم حساب الكهرباء', a: ['اسم المستأجر', 'رقم الحساب'], x: 'مرحبا {1} رقم عداد الكهرباء الخاص بوحدتك هو {2}', eg: ['راكان', '30012345678'], hand: 1, own: 1, ea: 1 },
  etr: { n: 'نقل حساب الكهرباء', a: ['رقم الحساب', 'الوحدة'], x: 'غسان القابضة: نأمل نقل حساب الكهرباء {1} للوحدة {2} باسمكم', eg: ['30012345678', '12'], hand: 1, own: 1, ea: 1 },
  ebill: { n: 'سداد فاتورة الكهرباء', a: ['رقم الحساب'], x: 'غسان القابضة: نأمل سداد فاتورة الكهرباء للحساب {1} وشكرا', eg: ['30012345678'], hand: 1, own: 1, ea: 1 }
};
// خانات تنسحب من عقد المستأجر نفسه، ما يكتبها المدير. الاسم مقصوص على 25 حرف مثل القالب المسجل
const nick = s => { const w = String(s || '').replace(/\s+/g, ' ').trim().split(' '); let o = w.shift().slice(0, 25); while (w.length && (o + ' ' + w[0]).length <= 25) o += ' ' + w.shift(); return o; };
var ownVals = (k, c) => ({ call: [c.un], elec: [nick(c.tn), c.ea], etr: [c.ea, c.un], ebill: [c.ea] })[k];
var conf = c => ({ mode: 'off', before: 7, late: 3, again: 7, end: 30, texts: {}, stop: {}, mgr: {}, ...(c || {}) });
var textOf = (cfg, k) => (cfg.texts && cfg.texts[k]) || KINDS[k].x;
var fill = (t, v) => t.replace(/\{(\d)\}/g, (_, i) => v[i - 1] ?? '');
// عدد الرسائل اللي تنحسب: العربي 70 حرف، والأطول كل 67
var parts = t => t.length <= 70 ? 1 : Math.ceil(t.length / 67);
var badText = (k, t) => {
  const n = KINDS[k].a.length, f = (t.match(/\{\d\}/g) || []).sort().join();
  if (f !== Array.from({ length: n }, (_, i) => `{${i + 1}}`).join()) return `لازم تكون فيه الخانات ${Array.from({ length: n }, (_, i) => `{${i + 1}}`).join(' و ')}، كل وحدة مرة.`;
  if (/^\s*\{\d\}/.test(t)) return 'ما ينفع النص يبدأ بخانة.'; if (/\}\s*\{/.test(t)) return 'لازم يكون بين كل خانتين كلام.';
  return /[\r\n]/.test(t) ? 'اكتبه في سطر واحد.' : '';
};
var okPhone = p => /^05\d{8}$/.test(p || '');
const gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5), slash = d => d.replace(/-/g, '/'), isD = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
const flat = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(), money = n => String(Math.round(n * 100) / 100);
// أسباب توقف الرسالة لين يراجعها المدير
var WHY = { phone: 'الجوال ناقص أو غير صحيح', dup: 'نفس الجوال مكتوب لأكثر من اسم', unit: 'رقم الوحدة ناقص', ended: 'مدة العقد منتهية والعقد ما تقفل', stop: 'موقّف عنه الرسائل', ea: 'رقم حساب الكهرباء ناقص', gone: 'بيانات المستأجر ناقصة', old: 'من عقد سابق، تأكد إنها باقية عليه' };
// موقوفة يقدر المدير يرسلها بعد ما يتأكد
var CANF = { dup: 1, old: 1 };
// D = {cons, fin, sent, people, msgs} كل وحدة {id: بيانات}، و msgs الرسائل السابقة عشان تكرار المتأخر. يرجع من تتوقف رسالته ولماذا
var block = (D, id, cfg) => {
  const c = D.cons[id], p = c && D.people[c.t]; if (!c || !p) return 'gone';
  if (cfg.stop[c.t]) return 'stop'; if (!okPhone(p.phone)) return 'phone'; if (!String(c.un || '').trim() || c.un === 'بدون رقم' || String(c.un).length > 30) return 'unit';
  for (const j in D.cons) { const o = D.cons[j], q = D.people[o.t]; if (o.cur && q && q.phone === p.phone && (o.t !== c.t || flat(o.tn) !== flat(c.tn))) return 'dup'; }
  for (const t in D.people) if (t !== c.t && D.people[t].kind === 'tenant' && D.people[t].phone === p.phone) return 'dup';
  return '';
};
// رسالة واحدة: الاسم والجوال والوحدة من نفس العقد دائما
var one = (D, id, k, v, cfg, key) => { const c = D.cons[id], p = D.people[c.t] || {}; return { id: key, c: id, k, t: c.t, tn: c.tn || p.name || '', p: c.p, pn: c.pn || '', un: c.un || '', ph: p.phone || '', x: fill(textOf(cfg, k), v), no: block(D, id, cfg) || (KINDS[k].ea && !/^\d{5,20}$/.test(String(c.ea || '')) ? 'ea' : '') }; };
var due = (D, cfg, today) => {
  const out = [], was = {};
  for (const i in D.msgs || {}) { const m = D.msgs[i]; if (m.k === 'late' && m.st !== 'err') { const w = was[m.c] || (was[m.c] = { n: 0, at: 0 }); w.n++; w.at = Math.max(w.at, m.at || 0); } }
  for (const id in D.cons) {
    const c = D.cons[id], f = D.fin[id]; if (!f) continue;
    const add = (k, v, d) => { const m = one(D, id, k, v, cfg, `${id}_${d}_${k}`); if (!m.no && !c.cur) m.no = 'old'; if (!m.no && isD(c.e) && c.e < today) m.no = 'ended'; m.d = d; out.push(m); };
    let old = 0, last = '', un = c.un;
    (f.pays || []).forEach((x, i) => {
      if (x.dp || x.void || !isD(x.d)) return;
      if (x.paid) { if (c.cur && !x.to && isD(x.pd) && gap(today, x.pd) >= 0 && gap(today, x.pd) <= 3) add('got', [money(x.a), un], `${x.d}_${i}`); return; }
      if (D.sent[`${id}_${i}`]) return; // أرسل إيصاله وينتظر التأكيد
      const n = gap(x.d, today);
      if (!c.cur) { if (n < 0 && -n >= cfg.late) { old += x.a; if (x.d > last) last = x.d; } return; }
      if (n > 0 && n <= cfg.before) add('bef', [un, money(x.a), slash(x.d)], `${x.d}_${i}`);
      else if (n === 0) add('day', [un, money(x.a)], `${x.d}_${i}`);
      else if (n < 0 && -n >= cfg.late) { old += x.a; if (x.d > last) last = x.d; }
    });
    // كل المتأخر على العقد في رسالة وحدة بالمجموع. وتتكرر كل cfg.again يوم لين ينسدد (صفر = بدون تكرار)
    const w = was[id];
    if (old && (!w || !D.msgs[`${id}_${last}_late`] || D.msgs[`${id}_${last}_late`].st === 'err')) add('late', [un, money(old)], last);
    else if (old && cfg.again > 0 && gap(today, new Date(w.at + 108e5).toISOString().slice(0, 10)) >= cfg.again) { add('late', [un, money(old)], last); out[out.length - 1].id += '_r' + w.n; }
    if (c.cur && isD(c.e) && gap(c.e, today) >= 0 && gap(c.e, today) <= cfg.end) add('end', [un, slash(c.e)], c.e);
  }
  return out.sort((a, b) => a.tn < b.tn ? -1 : a.tn > b.tn ? 1 : 0);
};
// التلقائي ما يرسل متأخرات قديمة (أكثر من 30 يوم)، تبقى للمدير
var autoOk = (m, today) => !m.no && !(m.k === 'late' && gap(today, m.d) > 30);
// خدمة رسائل إدارة الأملاك. تشتغل في Google Apps Script، ومنفصلة عن منبه الإشعارات.
// المفاتيح تنحفظ في "خصائص النص البرمجي" ولا تنكتب هنا أبدا:
//   J_KEY و J_SECRET من فورجوالي، و SENDER اسم المرسل، و SA مفتاح خدمة Firebase لمشروع amlak-f4261
var PROJ = 'amlak-f4261', WEB = 'AIzaSyA82aMmqzj3v3MnJ-eUbgKaHRLDIDl6-GY', J = 'https://api-sms.4jawaly.com/api/v1/account/area/';
var FS = 'https://firestore.googleapis.com/v1/projects/' + PROJ + '/databases/(default)/documents';
function prop_(k) { return (PropertiesService.getScriptProperties().getProperty(k) || '').trim(); }
function today_() { return new Date(Date.now() + 108e5).toISOString().slice(0, 10); }
function b64_(x) { return Utilities.base64EncodeWebSafe(x, Utilities.Charset.UTF_8).replace(/=+$/, ''); }
function jwt_(claims) {
  var sa = JSON.parse(prop_('SA')), now = Math.floor(Date.now() / 1000), s = b64_(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64_(JSON.stringify(Object.assign({ iss: sa.client_email, iat: now, exp: now + 3600 }, claims(sa))));
  return s + '.' + Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(s, sa.private_key)).replace(/=+$/, '');
}
function access_() {
  var c = CacheService.getScriptCache(), t = c.get('at'); if (t) return t;
  var r = JSON.parse(UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt_(function () { return { aud: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/datastore' }; }) } }).getContentText());
  c.put('at', r.access_token, 3000); return r.access_token;
}
// ===== قاعدة البيانات =====
function dec_(v) { if ('mapValue' in v) return doc_(v.mapValue); if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec_); if ('integerValue' in v) return Number(v.integerValue); if ('nullValue' in v) return null; return v[Object.keys(v)[0]]; }
function doc_(d) { var o = {}; for (var k in d.fields || {}) o[k] = dec_(d.fields[k]); return o; }
function enc_(v) { return v == null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { doubleValue: v } : { stringValue: String(v) }; }
function fs_(method, url, body) {
  var o = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + access_() } }; if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(FS + url, o), c = r.getResponseCode(); return { c: c, d: c < 300 ? JSON.parse(r.getContentText() || '{}') : null };
}
function get_(path) { var r = fs_('get', '/' + path); if (r.c === 404) return null; if (r.c >= 300) throw new Error('db ' + r.c); return doc_(r.d); }
function find_(col, f, v) {
  var q = { from: [{ collectionId: col }] }; if (f) q.where = { fieldFilter: { field: { fieldPath: f }, op: 'EQUAL', value: enc_(v) } };
  var r = fs_('post', ':runQuery', { structuredQuery: q }); if (r.c >= 300) throw new Error('db ' + r.c);
  var o = {}; r.d.forEach(function (x) { if (x.document) o[x.document.name.split('/').pop()] = doc_(x.document); }); return o;
}
function fields_(d) { var f = {}; for (var k in d) f[k] = enc_(d[k]); return { fields: f }; }
function patch_(path, d) { var r = fs_('patch', '/' + path + '?' + Object.keys(d).map(function (k) { return 'updateMask.fieldPaths=' + k; }).join('&'), fields_(d)); if (r.c >= 300) throw new Error('db ' + r.c); }
// يحجز الرسالة قبل الإرسال، فما تنرسل مرتين حتى لو ضغط اثنان مع بعض
function claim_(id, d) {
  var r = fs_('post', '/sms?documentId=' + encodeURIComponent(id), fields_(d)); if (r.c < 300) return true; if (r.c !== 409) throw new Error('db ' + r.c);
  var old = get_('sms/' + id); if (!old || old.st !== 'err') return false; patch_('sms/' + id, d); return true;
}
// ===== فورجوالي =====
function j_(method, path, body) {
  var o = { method: method, muteHttpExceptions: true, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Basic ' + Utilities.base64Encode(prop_('J_KEY') + ':' + prop_('J_SECRET')) } }; if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(J + path, o), d = null; try { d = JSON.parse(r.getContentText()); } catch (e) {} return { c: r.getResponseCode(), d: d };
}
// ok وصلت لفورجوالي، err رفضوها، unk ما ندري (انقطع الرد) فما تنعاد لحالها
function sms_(ph, text) {
  var r; try { r = j_('post', 'sms/send', { messages: [{ text: text, numbers: ['966' + ph.slice(1)], sender: prop_('SENDER') }] }); } catch (e) { return { st: 'unk', err: 'انقطع الاتصال مع فورجوالي' }; }
  var d = r.d || {}, m = (d.messages || [])[0] || {}, bad = m.err_text || ((m.error_numbers || [])[0] || {}).error;
  if (r.c >= 500) return { st: 'unk', err: 'فورجوالي ما ردت' };
  if (r.c !== 200 || bad || (d.code && d.code !== 200)) return { st: 'err', err: String(bad || d.message || 'رفض ' + r.c).slice(0, 200) };
  return { st: 'ok', err: '' };
}
function state_() {
  var s = { at: Date.now(), bal: null, err: '' };
  try { var r = j_('get', 'me/packages?is_active=1&order_by=id&order_by_type=desc&page=1&page_size=10&return_collection=0'); if (r.c === 200 && r.d && r.d.total_balance != null) s.bal = Number(r.d.total_balance); else s.err = 'فورجوالي رفضت: ' + ((r.d && r.d.message) || r.c); } catch (e) { s.err = 'ما قدرت أتصل بفورجوالي'; }
  patch_('cfg/state', s); return s;
}
// ===== الإرسال =====
function load_() { return { cons: find_('cons'), msgs: find_('sms', 'k', 'late'), fin: find_('fin'), sent: find_('sent'), people: find_('people', 'kind', 'tenant') }; }
function push_(m, who) {
  var d = { k: m.k, c: m.c || '', t: m.t || '', tn: m.tn || '', p: m.p || '', pn: m.pn || '', un: m.un || '', ph: m.ph, x: m.x, at: Date.now(), by: who, st: 'try', err: '' };
  if (!claim_(m.id, d)) return 'was'; var r = sms_(m.ph, m.x); patch_('sms/' + m.id, r); return r.st;
}
function batch_(l, who) { var t0 = Date.now(), n = { ok: 0, err: 0, unk: 0, was: 0, left: 0 }; l.forEach(function (m) { if (Date.now() - t0 > 24e4) n.left++; else n[push_(m, who)]++; }); if (n.ok || n.err) state_(); return n; }
// المدير الرئيسي، أو مدير سمح له
function user_(tk, cfg) {
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + WEB, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ idToken: String(tk || '') }) });
  if (r.getResponseCode() !== 200) return null; var id = (JSON.parse(r.getContentText()).users || [{}])[0].localId, u = id && get_('users/' + id);
  if (!u || !u.active || u.temp) return null; return u.role === 'main' || (u.role === 'mgr' && cfg.mgr[u.ref]) ? u : null;
}
function hash_(s) { return Utilities.base64Encode(Utilities.computeHmacSha256Signature(s, prop_('J_SECRET') + 'otp')); }
function count_(k, max, sec) { var c = CacheService.getScriptCache(), n = Number(c.get(k) || 0); if (n >= max) return false; c.put(k, String(n + 1), sec); return true; }
// صاحب الجوال: حسابه الموجود، أو مستأجر عليه عقد ساري وما له حساب. المدراء والموقوفين ما يدخلون بالرمز
function who_(ph) {
  var l = get_('logins/' + ph), us, id, u; if (l && l.k !== 'x') return null;
  if (l && l.e) { us = find_('users', 'e', l.e); id = Object.keys(us)[0]; u = us[id]; if (u) return u.active && ['owner', 'tenant', 'emp'].indexOf(u.role) >= 0 ? { id: id, ref: u.ref, role: u.role, temp: !!u.temp } : null; }
  var all = find_('people', 'phone', ph), ids = Object.keys(all).filter(function (t) { if (all[t].kind !== 'tenant') return false; var cs = find_('cons', 't', t); return Object.keys(cs).some(function (i) { return cs[i].cur; }); });
  if (ids.length !== 1) return null; // رقم على أكثر من مستأجر ساري: ما نخمن
  var t = ids[0];
  us = find_('users', 'ref', t); id = Object.keys(us)[0]; if (id) return us[id].active ? { id: id, ref: t, role: 'tenant', temp: !!us[id].temp, e: us[id].e } : null;
  return { id: '', ref: t, role: 'tenant' };
}
// بعد ما يتأكد الرمز: يفتح حساب المستأجر لحاله أول مرة، ويدخل على طول بدون رقم سري
function uid_(ph, w) {
  if (!w.id) { var id = 't' + Utilities.getUuid().replace(/-/g, ''), e = id + '@' + PROJ + '.firebaseapp.com'; patch_('users/' + id, { role: 'tenant', ref: w.ref, active: true, temp: false, e: e, otp: true }); patch_('logins/' + ph, { e: e, k: 'x' }); return id; }
  if (w.e) patch_('logins/' + ph, { e: w.e, k: 'x' });
  if (w.role === 'tenant' && w.temp) patch_('users/' + w.id, { temp: false, otp: true });
  return w.id;
}
var API = {
  // رمز الدخول: للملاك والمستأجرين والموظفين. المدراء دخولهم بالرقم السري فقط
  otp: function (q) {
    var ph = String(q.ph || ''), c = CacheService.getScriptCache(), pub = get_('cfg/pub'); if (!okPhone(ph)) return { e: 'اكتب رقم الجوال: 10 أرقام تبدأ بـ 05.' }; if (!pub || !pub.otp) return { e: 'الدخول بالرمز مقفل الحين. ادخل بالرقم السري.' };
    if (c.get('w' + ph)) return { e: 'أرسلنا لك رمز قبل شوي. انتظر دقيقة واطلب غيره.' };
    var hr = Math.floor(Date.now() / 36e5), w = who_(ph); c.put('w' + ph, '1', 60);
    // نفس الرد للمسجل وغير المسجل. والحد ينحسب على الأرقام المسجلة فقط، عشان ما يوقف أحد الدخول على الكل بأرقام وهمية
    if (!w) return { ok: 1 };
    if (!count_('h' + ph + hr, 5, 3700) || !count_('g' + hr, 100, 3700)) return { e: 'طلبات كثيرة. ادخل بالرقم السري أو جرب بعد ساعة.' };
    var code = String(100000 + parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 8), 16) % 900000), cfg = conf(get_('cfg/sms'));
    c.put('o' + ph, JSON.stringify({ h: hash_(ph + code), n: 0 }), 600);
    var r = sms_(ph, fill(textOf(cfg, 'otp'), [code]));
    fs_('post', '/sms?documentId=otp_' + Utilities.getUuid(), fields_({ k: 'otp', t: w.ref, tn: '', ph: ph, x: 'رمز دخول', at: Date.now(), by: '', st: r.st, err: r.err }));
    return r.st === 'err' ? { e: 'ما قدرنا نرسل الرمز. ادخل بالرقم السري.' } : { ok: 1 };
  },
  chk: function (q) {
    var ph = String(q.ph || ''), c = CacheService.getScriptCache(), no = { e: 'الرمز غير صحيح أو انتهى وقته.' }, o = JSON.parse(c.get('o' + ph) || 'null'); if (!o) return no;
    if (o.n >= 5) { c.remove('o' + ph); return { e: 'محاولات كثيرة. اطلب رمز جديد.' }; }
    if (hash_(ph + String(q.code || '')) !== o.h) { o.n++; c.put('o' + ph, JSON.stringify(o), 300); return no; }
    c.remove('o' + ph); var w = who_(ph), uid = w && uid_(ph, w); if (!uid) return no; return { tk: jwt_(function (sa) { return { sub: sa.client_email, aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', uid: uid }; }) };
  },
  // قائمة اليوم: نحسبها من جديد هنا، ونرسل فقط اللي طابق اللي شافه المدير بالضبط
  send: function (q, u, cfg) {
    var all = {}, D = load_(), ch = 0; due(D, cfg, today_()).forEach(function (m) { all[m.id] = m; });
    var l = (q.l || []).slice(0, 200).map(function (i) { var m = all[i.id]; if (!m || m.x !== i.x || m.ph !== i.ph || (m.no && !(CANF[m.no] && i.f))) { ch++; return null; } return m; }).filter(Boolean);
    var n = batch_(l, u.ref); n.ch = ch; return { n: n };
  },
  // رسالة يختارها المدير لعقود محددة
  hand: function (q, u, cfg) {
    if (!KINDS[q.k] || !KINDS[q.k].hand) return { e: 'نوع الرسالة غير معروف.' }; var D = load_(), ch = 0, seen = {}, v = (q.v || []).map(function (x) { return String(x).replace(/\s+/g, ' ').trim().slice(0, 30); });
    var l = (q.l || []).slice(0, 200).map(function (i) { if (!D.cons[i.c] || !D.cons[i.c].cur) { ch++; return null; } var m = one(D, i.c, q.k, KINDS[q.k].own ? ownVals(q.k, D.cons[i.c]) : v, cfg, String(q.id).replace(/\W/g, '').slice(0, 40) + '_' + i.c); if (m.x !== i.x || m.ph !== i.ph || (m.no && !(CANF[m.no] && i.f))) { ch++; return null; } var key = m.ph + m.x; if (seen[key]) return null; seen[key] = 1; return m; }).filter(Boolean);
    var n = batch_(l, u.ref); n.ch = ch; return { n: n };
  },
  test: function (q, u, cfg) { if (u.role !== 'main') return { e: 'التجربة للمدير الرئيسي فقط.' }; if (!okPhone(q.ph) || !KINDS[q.k]) return { e: 'رقم الجوال غير صحيح.' }; var st = push_({ id: 'test_' + Utilities.getUuid(), k: q.k, tn: 'تجربة', ph: q.ph, x: fill(textOf(cfg, q.k), KINDS[q.k].eg) }, u.ref); state_(); return { st: st }; },
  state: function () { return state_(); }
};
function doPost(e) {
  var r, lock = null;
  try {
    var q = JSON.parse(e.postData.contents), open = q.a === 'otp' || q.a === 'chk'; if (!Object.prototype.hasOwnProperty.call(API, q.a)) throw new Error('a');
    if (open) { lock = LockService.getScriptLock(); lock.waitLock(20000); r = API[q.a](q); }
    else { var cfg = conf(get_('cfg/sms')), u = user_(q.tk, cfg); r = u ? API[q.a](q, u, cfg) : { e: 'ما عندك صلاحية للرسائل.' }; }
  } catch (x) { console.error(String(x)); r = { e: 'خدمة الرسائل ما ردت. جرب بعد شوي.' }; }
  if (lock) lock.releaseLock(); return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
// كل يوم الساعة 10 تقريبا. يرسل فقط إذا اختار المدير "تلقائي"
function daily() { var cfg = conf(get_('cfg/sms')), t = today_(); if (cfg.mode === 'auto') batch_(due(load_(), cfg, t).filter(function (m) { return autoOk(m, t); }), 'auto'); state_(); }
// يشتغل مرة وحدة: يركب المؤقت ويتأكد من المفاتيح بدون ما يرسل أي رسالة
function setup() {
  var miss = ['J_KEY', 'J_SECRET', 'SENDER', 'SA'].filter(function (k) { return !prop_(k); }); if (miss.length) throw new Error('ناقص: ' + miss.join('، '));
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); }); ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(10).inTimezone('Asia/Riyadh').create();
  var s = state_(); Logger.log(s.err || 'تمام. رصيد الرسائل: ' + s.bal);
}
