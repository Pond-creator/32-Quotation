// ============================================================
//  🔔 กระดิ่งแจ้งเตือน (หน้ารายการ)
//  ใช้ข้อมูลที่หน้ารายการโหลดมาอยู่แล้ว → ไม่เรียกหลังบ้านเพิ่ม (ยกเว้น ม.ค.-ก.พ. ดึงปีก่อน 1 ครั้ง ดู list.js)
//  Manager/ผู้ดูแล: ใบที่ต้องอนุมัติ + งานที่เซลล์แก้/อัปเดต · เซลล์: ความเคลื่อนไหวใบของตัวเอง
//  ดูแล้วหาย: กดรายการไหน รายการนั้นหาย · ปิดหน้าต่าง = อ่านหมดแล้ว · ใบรออนุมัติอยู่ในรายการจนกว่าจะอนุมัติ (แต่เลขแดงหาย)
//  ไม่มีอะไรเหลือ = ซ่อนกระดิ่ง · ลากขึ้นลงได้ · ที่อ่านแล้ว/ตำแหน่ง จำแยกแต่ละเครื่อง
// ============================================================
const Bell = (() => {
  const DAYS = 7, MAX = 30, MAX_BOSS = 5, DAY = 864e5;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ms = v => { const t = v ? new Date(String(v).replace(' ', 'T')).getTime() : 0; return t || 0; };
  const ago = t => {
    const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
    return m < 1 ? 'เมื่อกี้' : m < 60 ? `${m} นาทีที่แล้ว` : m < 1440 ? `${Math.floor(m / 60)} ชม.ที่แล้ว` : `${Math.floor(m / 1440)} วันที่แล้ว`;
  };
  const ST = { won: ['🎉', 'ได้งาน'], lost: ['📉', 'ไม่ได้งาน'], cancel: ['🚫', 'ยกเลิกใบ'], open: ['🔄', 'อัปเดตสถานะ'] };
  let user, boss, quotes = [], el, pop, bg;

  const key = () => 'qt_bell_' + user.id;
  const seen = () => Number(localStorage.getItem(key())) || Date.now() - DAY;      // เครื่องใหม่: นับเฉพาะ 24 ชม.ล่าสุด
  const kid = (q, icon, t) => `${q.doc_no}|${icon}|${t}`;
  const hits = () => { try { return JSON.parse(localStorage.getItem(key() + '_x')) || []; } catch (e) { return []; } };      // รายการที่กดดูแล้วทีละอัน
  const isNew = (q, icon, t, h) => t > seen() && !h.includes(kid(q, icon, t));
  const waits = () => quotes.filter(q => q.appr === 'wait' && q.status !== 'cancel')
    .map(q => ({ q, t: ms(q.saved_at) || ms(q.updated_at) || ms(q.created_at) })).sort((a, b) => a.t - b.t);      // รอนานสุดอยู่บน

  function events() {
    const out = [], from = Date.now() - DAYS * DAY;
    quotes.forEach(q => {
      const add = (t, icon, text, mine) => { if (t > from) out.push({ q, t, icon, text, mine }); };
      const made = ms(q.created_at), saved = ms(q.saved_at), appr = q.appr === 'ok' ? ms(q.approved_at) : 0, upd = ms(q.updated_at);
      const by = String(q.updated_by || ''), mine = by === String(user.username), imp = by.indexOf('import:') === 0;
      const edited = saved > made + 5000;
      if (boss && q.appr === 'wait' && q.status !== 'cancel') return;      // อยู่ในหัวข้อ ต้องอนุมัติ แล้ว ไม่ขึ้นซ้ำ
      if (!imp && q.appr !== 'pre') add(made, '📄', 'ออกใบใหม่', String(q.owner_id) === String(user.id));
      if (edited) add(saved, '✏️', q.appr === 'wait' ? (Number(q.rev_no) ? `แก้หลังจบงาน ออกเป็น rev.${String(q.rev_no).padStart(2, '0')}` : 'แก้ใบ รออนุมัติ') : appr && saved > appr ? 'แก้หลังอนุมัติ' : 'แก้ใบ', mine);
      if (appr && !(boss && q.approved_by === user.name)) add(appr, '🟢', 'Manager อนุมัติแล้ว', false);      // ที่ตัวเองเพิ่งอนุมัติ ไม่ต้องเตือนตัวเอง
      const sg = (q.signed || []).reduce((a, f) => ms(f.at) > ms((a || {}).at) ? f : a, null);
      if (sg) add(ms(sg.at), '📎', 'แนบใบลูกค้าเซ็น', String(sg.by) === String(user.username));
      if (!imp && upd > Math.max(made, saved) + 5000) { const s = ST[q.status] || ST.open; add(upd, s[0], s[1], mine); }
    });
    return out.sort((a, b) => b.t - a.t);
  }

  const row = (q, t, icon, text, neu, pv) => `<a class="bl-i${neu ? ' new' : ''}" data-k="${esc(kid(q, icon, t))}" href="quote.html?doc=${encodeURIComponent(q.doc_no)}${pv ? '&pv=1' : ''}">
      <span class="ic">${icon}</span><span class="tx"><b>${esc(q.doc_no)}</b> ${esc(text)}<small>${esc(q.customer_name)}${boss ? ` · ${esc(q.sale_code || q.owner_name)}` : ''}</small></span><span class="tm">${ago(t)}</span></a>`;
  const redo = q => Number(q.rev_no) ? ` · rev.${String(q.rev_no).padStart(2, '0')}` : ms(q.saved_at) > ms(q.created_at) + 5000 ? ' · แก้ใบ' : '';

  function paint() {
    const h = hits(), w = boss ? waits() : [], ev = events().filter(e => isNew(e.q, e.icon, e.t, h));
    const wn = w.filter(x => isNew(x.q, '🟠', x.t, h)).length, news = ev.filter(e => !e.mine).length;
    const n = wn || (boss ? Math.min(news, MAX_BOSS) : news), show = pop.classList.contains('show');
    el.className = 'bell' + (wn ? ' hot' : news ? ' new' : '') + (w.length || ev.length || show ? '' : ' off');
    el.querySelector('.n').textContent = n > 99 ? '99+' : n;
    el.title = (w.length ? `ต้องอนุมัติ ${w.length} ใบ` : news ? `มีอัปเดตใหม่ ${news} รายการ` : 'แจ้งเตือน') + ' · ลากขึ้นลงได้';
    if (!show) return;
    const top = pop.scrollTop, max = boss ? MAX_BOSS : MAX, money = v => (Number(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
    pop.innerHTML = `<div class="bl-h"><b>🔔 แจ้งเตือน</b><button class="bl-x" title="ปิด">✕</button></div>
      ${boss ? `<div class="bl-g${w.length ? ' hot' : ''}">🟠 ต้องอนุมัติ ${w.length ? w.length + ' ใบ' : ''}</div>${w.length ? w.map(x => row(x.q, x.t, '🟠', `${money(x.q.total)} บาท${redo(x.q)}`, isNew(x.q, '🟠', x.t, h))).join('') : '<div class="bl-e">ไม่มีใบค้างอนุมัติ 👍</div>'}` : ''}
      <div class="bl-g">${boss ? `✏️ เซลล์แก้ไข / อัปเดต <small>${MAX_BOSS} รายการล่าสุด</small>` : '✏️ งานของฉัน อัปเดตล่าสุด'}</div>
      ${ev.length ? ev.slice(0, max).map(e => row(e.q, e.t, e.icon, e.text, !e.mine, e.icon === '🟢')).join('') : '<div class="bl-e">ไม่มีรายการใหม่</div>'}
      ${!boss && ev.length > max ? `<div class="bl-e">แสดง ${max} รายการล่าสุด จาก ${ev.length}</div>` : ''}`;
    pop.querySelector('.bl-x').onclick = close;
    pop.scrollTop = top; place();
  }
  function open() { pop.classList.add('show'); bg.classList.add('show'); pop.scrollTop = 0; paint(); }
  function close() {
    localStorage.setItem(key(), Math.max(seen(), ...events().map(e => e.t), ...(boss ? waits().map(x => x.t) : [])));      // ใช้เวลาของรายการ ไม่ใช่นาฬิกาเครื่อง
    localStorage.removeItem(key() + '_x');
    pop.classList.remove('show'); bg.classList.remove('show'); paint();
  }

  // ---------- ตำแหน่ง (ลากขึ้นลง) ----------
  const YK = 'qt_bell_y';      // เก็บเป็นสัดส่วนความสูงจอ
  function place() {
    const f = parseFloat(localStorage.getItem(YK)), H = window.innerHeight;
    if (!isNaN(f)) Object.assign(el.style, { top: Math.min(H - 62, Math.max(62, f * H - 25)) + 'px', bottom: 'auto', transform: 'none' });
    if (!pop.classList.contains('show')) return;
    if (window.innerWidth <= 560) { pop.style.cssText = ''; return; }
    const r = el.getBoundingClientRect(), ph = pop.offsetHeight;
    Object.assign(pop.style, { top: Math.max(10, Math.min(H - ph - 10, r.top + 25 - ph / 2)) + 'px', bottom: 'auto', transform: 'none' });
  }
  function dragging() {
    let y0 = null, moved = false;
    el.addEventListener('pointerdown', e => { if (e.button) return; y0 = e.clientY; moved = false; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', e => {
      if (y0 === null || (!moved && Math.abs(e.clientY - y0) < 6)) return;
      moved = true; el.classList.add('drag');
      localStorage.setItem(YK, Math.min(1, Math.max(0, e.clientY / window.innerHeight))); place();
    });
    const end = () => { y0 = null; el.classList.remove('drag'); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.onclick = () => { if (moved) { moved = false; return; } pop.classList.contains('show') ? close() : open(); };      // ลากเสร็จ ไม่นับเป็นกด
    window.addEventListener('resize', place);
  }

  function init(u) {
    user = u; boss = Auth.approver(u);
    document.body.insertAdjacentHTML('beforeend', '<div class="bl-bg"></div><button class="bell" type="button" aria-label="แจ้งเตือน"><span>🔔</span><span class="n"></span></button><div class="bl-pop" role="dialog" aria-label="แจ้งเตือน"></div>');
    el = document.querySelector('.bell'); pop = document.querySelector('.bl-pop'); bg = document.querySelector('.bl-bg');
    dragging(); place();
    pop.addEventListener('click', e => {      // กดรายการไหน = อ่านรายการนั้นแล้ว
      const a = e.target.closest('.bl-i'); if (a) { localStorage.setItem(key() + '_x', JSON.stringify([...hits(), a.dataset.k].slice(-100))); if (e.ctrlKey || e.metaKey) setTimeout(paint); }
    });
    bg.onclick = close;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop.classList.contains('show')) close(); });
  }
  // เรียกทุกครั้งที่ข้อมูลบนหน้ารายการเปลี่ยน
  function set(u, list) { if (!el) init(u); quotes = list; paint(); }
  return { set };
})();
