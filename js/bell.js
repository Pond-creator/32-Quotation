// ============================================================
//  🔔 กระดิ่งแจ้งเตือน (หน้ารายการ)
//  ใช้ข้อมูลที่หน้ารายการโหลดมาอยู่แล้ว → ไม่เรียกหลังบ้านเพิ่ม (ยกเว้น ม.ค.-ก.พ. ดึงปีก่อน 1 ครั้ง ดู list.js)
//  Manager/ผู้ดูแล: ใบที่ต้องอนุมัติ + งานที่เซลล์แก้/อัปเดต · เซลล์: ความเคลื่อนไหวใบของตัวเอง
//  "อ่านแล้ว" จำไว้ในเครื่องของแต่ละคน
// ============================================================
const Bell = (() => {
  const DAYS = 7, MAX = 30, DAY = 864e5;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ms = v => { const t = v ? new Date(String(v).replace(' ', 'T')).getTime() : 0; return t || 0; };
  const ago = t => {
    const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
    return m < 1 ? 'เมื่อกี้' : m < 60 ? `${m} นาทีที่แล้ว` : m < 1440 ? `${Math.floor(m / 60)} ชม.ที่แล้ว` : `${Math.floor(m / 1440)} วันที่แล้ว`;
  };
  const ST = { won: ['🎉', 'ได้งาน'], lost: ['📉', 'ไม่ได้งาน'], cancel: ['🚫', 'ยกเลิกใบ'], open: ['🔄', 'อัปเดตสถานะ'] };
  let user, boss, quotes = [], el, pop, bg, fresh = 0;      // fresh = เวลาที่อ่านครั้งก่อน ใช้ขีดจุด "ใหม่" ตอนเปิดดู

  const key = () => 'qt_bell_' + user.id;
  const seen = () => Number(localStorage.getItem(key())) || Date.now() - DAY;      // เครื่องใหม่: นับเฉพาะ 24 ชม.ล่าสุด
  const waits = () => quotes.filter(q => q.appr === 'wait' && q.status !== 'cancel')
    .map(q => ({ q, t: ms(q.saved_at) || ms(q.updated_at) || ms(q.created_at) })).sort((a, b) => a.t - b.t);      // รอนานสุดอยู่บน

  function events() {
    const out = [], from = Date.now() - DAYS * DAY;
    quotes.forEach(q => {
      const add = (t, icon, text, mine) => { if (t > from) out.push({ q, t, icon, text, mine }); };
      const made = ms(q.created_at), saved = ms(q.saved_at), appr = q.appr === 'ok' ? ms(q.approved_at) : 0, upd = ms(q.updated_at);
      const by = String(q.updated_by || ''), mine = by === String(user.username), imp = by.indexOf('import:') === 0;
      const edited = saved > made + 5000;
      if (!imp && q.appr !== 'pre' && !(boss && q.appr === 'wait' && q.status !== 'cancel')) add(made, '📄', 'ออกใบใหม่', String(q.owner_id) === String(user.id));
      if (edited) add(saved, '✏️', q.appr === 'wait' ? (Number(q.rev_no) ? `แก้หลังจบงาน ออกเป็น rev.${String(q.rev_no).padStart(2, '0')}` : 'แก้ใบ รออนุมัติ') : appr && saved > appr ? 'แก้หลังอนุมัติ' : 'แก้ใบ', mine);
      if (appr && !(boss && q.approved_by === user.name)) add(appr, '🟢', 'Manager อนุมัติแล้ว', false);      // ที่ตัวเองเพิ่งอนุมัติ ไม่ต้องเตือนตัวเอง
      const sg = (q.signed || []).reduce((a, f) => ms(f.at) > ms((a || {}).at) ? f : a, null);
      if (sg) add(ms(sg.at), '📎', 'แนบใบลูกค้าเซ็น', String(sg.by) === String(user.username));
      if (!imp && upd > Math.max(made, saved) + 5000) { const s = ST[q.status] || ST.open; add(upd, s[0], s[1], mine); }
    });
    return out.sort((a, b) => b.t - a.t);
  }

  const row = (q, t, icon, text, isNew, pv) => `<a class="bl-i${isNew ? ' new' : ''}" href="quote.html?doc=${encodeURIComponent(q.doc_no)}${pv ? '&pv=1' : ''}">
      <span class="ic">${icon}</span><span class="tx"><b>${esc(q.doc_no)}</b> ${esc(text)}<small>${esc(q.customer_name)}${boss ? ` · ${esc(q.sale_code || q.owner_name)}` : ''}</small></span><span class="tm">${ago(t)}</span></a>`;

  function paint() {
    const w = boss ? waits() : [], ev = events(), news = ev.filter(e => !e.mine && e.t > seen()).length;
    const n = w.length || news;
    el.className = 'bell' + (w.length ? ' hot' : news ? ' new' : '');
    el.querySelector('.n').textContent = n > 99 ? '99+' : n;
    el.title = w.length ? `ต้องอนุมัติ ${w.length} ใบ` : news ? `มีอัปเดตใหม่ ${news} รายการ` : 'ไม่มีแจ้งเตือนใหม่';
    if (!pop.classList.contains('show')) return;
    const top = pop.scrollTop, money = v => (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
    pop.innerHTML = `<div class="bl-h"><b>🔔 แจ้งเตือน</b><button class="bl-x" title="ปิด">✕</button></div>
      ${boss ? `<div class="bl-g${w.length ? ' hot' : ''}">🟠 ต้องอนุมัติ ${w.length ? w.length + ' ใบ' : ''}</div>${w.length ? w.map(x => row(x.q, x.t, '🟠', `${money(x.q.total)} บาท`)).join('') : '<div class="bl-e">ไม่มีใบค้างอนุมัติ 👍</div>'}` : ''}
      <div class="bl-g">${boss ? '✏️ เซลล์แก้ไข / อัปเดตล่าสุด' : '✏️ งานของฉัน อัปเดตล่าสุด'} <small>${DAYS} วัน</small></div>
      ${ev.length ? ev.slice(0, MAX).map(e => row(e.q, e.t, e.icon, e.text, !e.mine && e.t > fresh, e.icon === '🟢')).join('') : '<div class="bl-e">ยังไม่มีความเคลื่อนไหว</div>'}
      ${ev.length > MAX ? `<div class="bl-e">แสดง ${MAX} รายการล่าสุด จาก ${ev.length}</div>` : ''}`;
    pop.querySelector('.bl-x').onclick = close;
    pop.scrollTop = top;
  }
  function open() {
    fresh = seen();
    pop.classList.add('show'); bg.classList.add('show'); pop.scrollTop = 0; paint();
    localStorage.setItem(key(), Math.max(fresh, ...events().map(e => e.t)));      // ใช้เวลาของรายการ ไม่ใช่นาฬิกาเครื่อง
  }
  function close() { pop.classList.remove('show'); bg.classList.remove('show'); paint(); }

  function init(u) {
    user = u; boss = Auth.approver(u);
    document.body.insertAdjacentHTML('beforeend', '<div class="bl-bg"></div><button class="bell" type="button" aria-label="แจ้งเตือน"><span>🔔</span><span class="n"></span></button><div class="bl-pop" role="dialog" aria-label="แจ้งเตือน"></div>');
    el = document.querySelector('.bell'); pop = document.querySelector('.bl-pop'); bg = document.querySelector('.bl-bg');
    el.onclick = () => pop.classList.contains('show') ? close() : open();
    bg.onclick = close;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop.classList.contains('show')) close(); });
  }
  // เรียกทุกครั้งที่ข้อมูลบนหน้ารายการเปลี่ยน
  function set(u, list) { if (!el) init(u); quotes = list; paint(); }
  return { set };
})();
