// قواعد الرسائل: نفس الملف يستخدمه الموقع وخدمة الإرسال (docs/sms/Code.gs)، عشان القائمة اللي يشوفها المدير هي نفسها اللي تنرسل
export const KINDS = {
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
export const ownVals = (k, c) => ({ call: [c.un], elec: [nick(c.tn), c.ea], etr: [c.ea, c.un], ebill: [c.ea] })[k];
export const conf = c => ({ mode: 'off', before: 7, late: 3, again: 7, end: 30, texts: {}, stop: {}, mgr: {}, ...(c || {}) });
export const textOf = (cfg, k) => (cfg.texts && cfg.texts[k]) || KINDS[k].x;
export const fill = (t, v) => t.replace(/\{(\d)\}/g, (_, i) => v[i - 1] ?? '');
// عدد الرسائل اللي تنحسب: العربي 70 حرف، والأطول كل 67
export const parts = t => t.length <= 70 ? 1 : Math.ceil(t.length / 67);
export const badText = (k, t) => {
  const n = KINDS[k].a.length, f = (t.match(/\{\d\}/g) || []).sort().join();
  if (f !== Array.from({ length: n }, (_, i) => `{${i + 1}}`).join()) return `لازم تكون فيه الخانات ${Array.from({ length: n }, (_, i) => `{${i + 1}}`).join(' و ')}، كل وحدة مرة.`;
  if (/^\s*\{\d\}/.test(t)) return 'ما ينفع النص يبدأ بخانة.'; if (/\}\s*\{/.test(t)) return 'لازم يكون بين كل خانتين كلام.';
  return /[\r\n]/.test(t) ? 'اكتبه في سطر واحد.' : '';
};
export const okPhone = p => /^05\d{8}$/.test(p || '');
const gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5), slash = d => d.replace(/-/g, '/'), isD = d => /^\d{4}-\d\d-\d\d$/.test(d || '');
const flat = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(), money = n => String(Math.round(n * 100) / 100);
// أسباب توقف الرسالة لين يراجعها المدير
export const WHY = { phone: 'الجوال ناقص أو غير صحيح', dup: 'نفس الجوال مكتوب لأكثر من اسم', unit: 'رقم الوحدة ناقص', ended: 'مدة العقد منتهية والعقد ما تقفل', stop: 'موقّف عنه الرسائل', ea: 'رقم حساب الكهرباء ناقص', gone: 'بيانات المستأجر ناقصة', old: 'من عقد سابق، تأكد إنها باقية عليه' };
// موقوفة يقدر المدير يرسلها بعد ما يتأكد
export const CANF = { dup: 1, old: 1 };
// D = {cons, fin, sent, people, msgs} كل وحدة {id: بيانات}، و msgs الرسائل السابقة عشان تكرار المتأخر. يرجع من تتوقف رسالته ولماذا
export const block = (D, id, cfg) => {
  const c = D.cons[id], p = c && D.people[c.t]; if (!c || !p) return 'gone';
  if (cfg.stop[c.t]) return 'stop'; if (!okPhone(p.phone)) return 'phone'; if (!String(c.un || '').trim() || c.un === 'بدون رقم' || String(c.un).length > 30) return 'unit';
  for (const j in D.cons) { const o = D.cons[j], q = D.people[o.t]; if (o.cur && q && q.phone === p.phone && (o.t !== c.t || flat(o.tn) !== flat(c.tn))) return 'dup'; }
  for (const t in D.people) if (t !== c.t && D.people[t].kind === 'tenant' && D.people[t].phone === p.phone) return 'dup';
  return '';
};
// رسالة واحدة: الاسم والجوال والوحدة من نفس العقد دائما
export const one = (D, id, k, v, cfg, key) => { const c = D.cons[id], p = D.people[c.t] || {}; return { id: key, c: id, k, t: c.t, tn: c.tn || p.name || '', p: c.p, pn: c.pn || '', un: c.un || '', ph: p.phone || '', x: fill(textOf(cfg, k), v), no: block(D, id, cfg) || (KINDS[k].ea && !/^\d{5,20}$/.test(String(c.ea || '')) ? 'ea' : '') }; };
export const due = (D, cfg, today) => {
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
export const autoOk = (m, today) => !m.no && !(m.k === 'late' && gap(today, m.d) > 30);
