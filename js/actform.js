// ============================================================
//  ฟอร์มนัดหมาย / บันทึกงานเซลล์ (ใช้ร่วมหน้าลูกค้า + หน้างานเซลล์)
// ============================================================
const ActForm = (function () {
  const TYPES = { visit: '🤝 นัดเข้าพบ', gift: '🎁 นัดมอบของขวัญ', present: '📊 นัดนำเสนอ', call: '📞 โทรติดตาม', other: '📝 อื่นๆ' };
  const ST = { plan: 'นัดไว้', done: 'ทำแล้ว', cancel: 'ยกเลิก' };
  const TIMES = ['', ...Array.from({ length: 29 }, (_, i) => String(7 + Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'))];   // 07:00 - 21:00 ทุก 30 นาที
  // ข้อความสถานะตามหัวข้อ ให้อ่านแล้วเข้าใจทันที
  const DONE_TXT = { visit: '✅ เข้าพบแล้ว', gift: '✅ มอบของขวัญแล้ว', present: '✅ นำเสนอแล้ว', call: '✅ โทรแล้ว', other: '✅ ทำเสร็จแล้ว' };
  const stText = (k, type) => k === 'done' ? DONE_TXT[type] || DONE_TXT.other : k === 'plan' ? '📅 นัดไว้ (ยังไม่ได้ไป)' : '❌ ยกเลิกนัด';

  // วว/ดด/ปปปป (ค.ศ. หรือ พ.ศ.) → yyyy-mm-dd
  function parseDate(s) {
    const m = String(s || '').trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (!m) return '';
    let d = +m[1], mo = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    if (y > 2400) y -= 543;
    const dt = new Date(y, mo - 1, d);
    if (dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function today() {
    const t = new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  }

  // ช่องวันที่ วว/ดด/ปปปป + ปุ่ม 📅 เปิดปฏิทินให้กดเลือก (พิมพ์เองก็ยังได้)
  function datePick(inp) {
    if (!inp) return;
    const w = document.createElement('div'); w.className = 'dp';
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn dp-btn'; b.textContent = '📅'; b.title = 'เลือกจากปฏิทิน';
    const h = document.createElement('input'); h.type = 'date'; h.className = 'dp-h'; h.tabIndex = -1;
    w.append(b, h);
    b.onclick = () => { h.value = parseDate(inp.value) || today(); try { h.showPicker(); } catch (e) { h.focus(); h.click(); } };
    h.onchange = () => { if (h.value) { inp.value = Doc.dmy(h.value); inp.dispatchEvent(new Event('input', { bubbles: true })); } };
  }

  // a = รายการเดิม (แก้ไข) หรือ { customer_name, contact } (สร้างใหม่) · names = รายชื่อลูกค้าให้เลือก
  // ผู้ดูแล: เลือกได้ว่านัดนี้อยู่ในแผนของเซลล์คนไหน (รายชื่อเซลล์โหลดครั้งเดียว)
  async function salesList() {
    if (salesList.v) return salesList.v;
    const r = await Api.call('listUsers', {}, { silent: true });
    salesList.v = r.success ? r.users.filter(u => u.active && u.sale_code) : [];
    return salesList.v;
  }
  async function open(a, onSaved, names) {
    a = a || {};
    const me = Auth.user() || {};
    const sellers = me.role === 'admin' ? await salesList() : [];
    const curCode = String(a.sale_code || '').toUpperCase();
    const curOwner = a.owner_id ? String(a.owner_id) : (sellers.find(u => String(u.sale_code).toUpperCase() === curCode) || {}).id || '';
    const isNew = !a.id;
    const st = a.status || 'plan';
    const m = UI.modal(`<h3>${isNew ? 'เพิ่มนัดหมาย' : 'แก้ไขนัด'}</h3>
      <div class="form-grid">
        <label class="full">ลูกค้า<input id="a-cust" list="a-custs" value="${esc(a.customer_name || '')}" placeholder="ชื่อบริษัท / ลูกค้า" autocomplete="off"></label>
        <datalist id="a-custs">${(names || []).slice(0, 3000).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        ${sellers.length ? `<label class="full">เซลล์ผู้รับผิดชอบ (นัดจะไปอยู่ในแผนของคนนี้)<select id="a-owner">
          <option value="${esc(me.id)}"${!curOwner || String(curOwner) === String(me.id) ? ' selected' : ''}>ตัวเอง (${esc(me.name || '')})</option>
          ${sellers.filter(u => String(u.id) !== String(me.id)).map(u => `<option value="${esc(u.id)}"${String(curOwner) === String(u.id) ? ' selected' : ''}>${esc(u.sale_code)} · ${esc(u.name)}</option>`).join('')}</select></label>` : ''}
        <label>หัวข้อ<select id="a-type">${Object.keys(TYPES).map(k => `<option value="${k}"${(a.type || 'visit') === k ? ' selected' : ''}>${TYPES[k]}</option>`).join('')}</select></label>
        <label>ผู้ติดต่อ<input id="a-contact" value="${esc(a.contact || '')}" placeholder="ชื่อผู้ติดต่อ"></label>
        <label>เบอร์โทรผู้ติดต่อ<input id="a-phone" value="${esc(a.phone || '')}" placeholder="เช่น 081-234-5678" inputmode="tel"></label>
        <label>เวลานัด<select id="a-time">${TIMES.map(t => `<option value="${t}"${String(a.plan_time || '') === t ? ' selected' : ''}>${t || 'ไม่ระบุเวลา (ทั้งวัน)'}</option>`).join('')}${a.plan_time && !TIMES.includes(a.plan_time) ? `<option selected>${esc(a.plan_time)}</option>` : ''}</select></label>
        <label>วันที่นัด (วว/ดด/ปปปป)<input id="a-plan" value="${Doc.dmy(a.plan_date || today())}"></label>
        <label>ไปมาแล้วหรือยัง<select id="a-st">${Object.keys(ST).filter(k => !isNew || k !== 'cancel').map(k => `<option value="${k}"${st === k ? ' selected' : ''}>${stText(k, a.type || 'visit')}</option>`).join('')}</select></label>
        <label class="full">รายละเอียด / สิ่งที่จะคุย<textarea id="a-note" rows="2">${esc(a.note || '')}</textarea></label>
        <label class="full" id="a-res-w">ผลที่ได้ / ปัญหาที่ลูกค้าแจ้ง<textarea id="a-res" rows="2" placeholder="เช่น ลูกค้าสนใจกระบอกน้ำ 300 ใบ / แจ้งว่าของรอบก่อนสีเพี้ยน">${esc(a.result || '')}</textarea></label>
        <label id="a-done-w">วันที่ทำจริง (วว/ดด/ปปปป)<input id="a-done" value="${a.done_date ? Doc.dmy(a.done_date) : ''}" placeholder="ว่าง = ตามวันนัด"></label>
      </div>
      <p class="err" id="a-err"></p>
      <div class="modal-actions">${!isNew && me.role === 'admin' ? '<button class="btn btn-danger" id="a-del" style="margin-right:auto">🗑️ ลบ</button>' : ''}<button class="btn" id="a-cancel">ปิด</button><button class="btn btn-primary" id="a-ok">บันทึก</button></div>`, { cls: 'wide', sticky: true });
    const $ = id => m.el.querySelector('#' + id);
    const sync = () => {
      const done = $('a-st').value === 'done';
      $('a-done-w').style.display = done ? '' : 'none';
      $('a-res-w').style.display = done ? '' : 'none';
      [...$('a-st').options].forEach(o => o.textContent = stText(o.value, $('a-type').value));
    };
    $('a-st').onchange = sync; $('a-type').onchange = sync; sync();
    datePick($('a-plan')); datePick($('a-done'));
    $('a-cancel').onclick = m.close;
    if ($('a-del')) $('a-del').onclick = async () => {
      if (!(await UI.confirm(`ลบนัด "${a.customer_name || ''}" ทิ้งเลย?\n(ใช้กรณีลงผิด · นัดจะหายจากทุกรายการและสถิติ ถ้าแค่ไม่ได้ไปให้เลือก "ยกเลิกนัด" แทน)`, '🗑️ ลบเลย', 'ไม่ลบ'))) return;
      const r = await Api.call('deleteAct', { id: a.id }, { label: 'กำลังลบ...' });
      if (!r.success) { $('a-err').textContent = r.message; return; }
      m.close();
      UI.toast('ลบนัดแล้ว');
      if (onSaved) onSaved();
    };
    $('a-ok').onclick = async () => {
      const plan = parseDate($('a-plan').value);
      const done = $('a-done').value.trim() ? parseDate($('a-done').value) : '';
      if (!$('a-cust').value.trim()) { $('a-err').textContent = 'กรอกชื่อลูกค้า'; return; }
      if (!plan) { $('a-err').textContent = 'วันที่นัดไม่ถูกต้อง ใช้แบบ วว/ดด/ปปปป เช่น 05/01/2027'; return; }
      if ($('a-done').value.trim() && !done) { $('a-err').textContent = 'วันที่ทำจริงไม่ถูกต้อง'; return; }
      if ($('a-st').value === 'cancel' && !(await UI.confirm('ยกเลิกนัดนี้? (จะหายจากรายการ)'))) return;
      const r = await Api.call('saveAct', { act: { id: a.id || '', type: $('a-type').value, customer_name: $('a-cust').value.trim(),
        contact: $('a-contact').value, phone: $('a-phone').value, plan_time: $('a-time').value, plan_date: plan, done_date: done, status: $('a-st').value,
        note: $('a-note').value, result: $('a-res').value, assign_id: $('a-owner') ? $('a-owner').value : '' } }, { label: 'กำลังบันทึก...' });
      if (!r.success) { $('a-err').textContent = r.message; return; }
      m.close();
      UI.toast('บันทึกแล้ว');
      if (onSaved) onSaved();
    };
  }
  return { TYPES, ST, open, parseDate, today, datePick };
})();
