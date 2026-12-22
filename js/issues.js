// ============================================================
//  ใบแจ้งปัญหา — เซลล์เปิดใบของตัวเอง · ผู้ดูแล / ผู้ดู / Support เห็นทั้งหมด
//  ผู้ดูแล + ฝ่าย Support กด "แก้ปัญหา" พร้อมอธิบายวิธีแก้ได้
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view', 'manager']);
  if (!user) return;
  const $ = id => document.getElementById(id);
  const SIDE = { cust: '👤 ฝั่งลูกค้า', internal: '🏭 ฝั่งภายใน' };
  let D = null;
  if (user.role === 'sales') $('f-code').style.display = 'none';
  const canOpen = ['admin', 'sales'].includes(user.role) || !!user.support;   // เซลล์ / ผู้ดูแล / ฝ่าย Support เปิดใบได้
  if (!canOpen) $('b-add').style.display = 'none';

  async function load() {
    apply(await Api.call('listIssues', {}, { label: 'กำลังโหลดใบแจ้งปัญหา...', cache: true, onFresh: apply }));
  }
  function apply(r) {
    if (!r.success) { $('panel').innerHTML = `<div class="empty">${esc(r.message)}</div>`; return; }
    D = r;
    const codes = [...new Set(D.issues.map(i => i.sale_code).filter(Boolean))].sort();
    const fc = $('f-code'), kc = fc.value;
    fc.innerHTML = '<option value="">เซลล์ทุกคน</option>' + codes.map(c => `<option value="${c}">${c} · ${esc(D.names[c] || '')}</option>`).join('');
    fc.value = kc;
    draw();
  }

  function filtered(ignoreCards) {
    const st = $('f-st').value, side = $('f-side').value, c = $('f-code').value;
    const words = $('f-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return D.issues.filter(i => {
      if (!ignoreCards && st && i.status !== st) return false;
      if (!ignoreCards && side && i.side !== side) return false;
      if (c && i.sale_code !== c) return false;
      if (words.length) { const hay = [i.customer_name, i.problem, i.cause, i.suggest, i.dept, i.resolution, i.owner_name].join(' ').toLowerCase(); if (!words.every(w => hay.includes(w))) return false; }
      return true;
    });
  }

  function draw() {
    const all = filtered(true), rows = filtered();
    const n = f => all.filter(f).length;
    const st = $('f-st').value, side = $('f-side').value;
    const card = (k, v, label, val, sub, color) => `<div class="card pick${(k === 'st' ? st : side) === v ? ' on' : ''}" data-k="${k}" data-v="${v}" title="กดเพื่อกรอง (กดอีกครั้ง = ทั้งหมด)">
      <div class="k">${label}</div><div class="v"${color ? ` style="color:${color}"` : ''}>${val}</div><div class="s">${sub}</div></div>`;
    $('cards').innerHTML = card('st', 'open', '🔴 ยังไม่แก้', n(i => i.status !== 'done'), 'รอ Support ช่วยแก้', n(i => i.status !== 'done') ? 'var(--bad)' : '')
      + card('st', 'done', '✅ แก้แล้ว', n(i => i.status === 'done'), 'มีคำอธิบายวิธีแก้', 'var(--ok)')
      + card('side', 'cust', '👤 ฝั่งลูกค้า', n(i => i.side === 'cust'), 'ปัญหาจากลูกค้า')
      + card('side', 'internal', '🏭 ฝั่งภายใน', n(i => i.side === 'internal'), 'การผลิต / แผนกภายใน');

    if (!rows.length) { $('panel').innerHTML = `<div class="empty">${D.issues.length ? 'ไม่มีใบแจ้งปัญหาตามเงื่อนไขนี้' : 'ยังไม่มีใบแจ้งปัญหา' + (canOpen ? ' — กด ➕ แจ้งปัญหา' : '')}</div>`; return; }
    const canEdit = i => i.status !== 'done' && (user.role === 'admin' || String(i.owner_id) === String(user.id));
    $('panel').innerHTML = `<table class="grid"><thead><tr><th>วันที่</th><th>ลูกค้า</th><th>ปัญหาที่พบ</th><th>สาเหตุ</th><th>เกี่ยวข้องกับ</th><th>วิธีแก้ที่เสนอ</th><th>เซลล์</th><th>สถานะ / วิธีแก้</th><th></th></tr></thead><tbody>
      ${rows.map(i => `<tr>
        <td class="nowrap">${Doc.dmy(String(i.created_at).slice(0, 10))}</td>
        <td>${esc(i.customer_name || '-')}</td>
        <td class="pre-wrap">${esc(i.problem)}</td>
        <td class="pre-wrap">${esc(i.cause || '-')}</td>
        <td class="nowrap">${SIDE[i.side] || '-'}${i.dept ? `<div class="mut">${esc(i.dept)}</div>` : ''}</td>
        <td class="pre-wrap">${esc(i.suggest || '-')}</td>
        <td class="nowrap">${i.sale_code ? `<b>${esc(i.sale_code)}</b> · ` : ''}${esc(i.owner_name || '')}</td>
        <td class="pre-wrap">${i.status === 'done' ? `<span class="tag" style="color:var(--ok)">✅ แก้แล้ว</span><div>${esc(i.resolution || '')}</div><div class="mut">${esc(i.resolved_by || '')} ${Doc.dmy(String(i.resolved_at).slice(0, 10))}</div>` : '<span class="tag tag-bad">🔴 ยังไม่แก้</span>'}</td>
        <td class="nowrap">${D.can_fix || String(i.owner_id) === String(user.id) ? `<button class="btn btn-sm${i.status === 'done' ? '' : ' btn-primary'}" data-fix="${esc(i.id)}">🛠️ ${i.status === 'done' ? 'ดู/แก้คำตอบ' : 'แก้ปัญหา'}</button> ` : ''}${canEdit(i) ? `<button class="btn btn-sm" data-edit="${esc(i.id)}">แก้ไข</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>`;
  }

  // รายชื่อลูกค้าให้เลือก (โหลดครั้งแรกที่เปิดฟอร์ม · พิมพ์เองได้)
  async function custNames() {
    if (custNames.v) return custNames.v;
    const r = await Api.call('customers360', {}, { label: 'กำลังโหลดรายชื่อลูกค้า...', timeout: 120000, cache: true });
    custNames.v = [...new Set((r.success ? r.customers.map(c => c.name) : []).concat(D.issues.map(i => i.customer_name).filter(Boolean)))];
    return custNames.v;
  }

  async function form(x) {
    x = x || {};
    const names = await custNames();
    const depts = D.depts || [];
    const otherDept = x.dept && !depts.includes(x.dept);
    const m = UI.modal(`<h3>${x.id ? 'แก้ไขใบแจ้งปัญหา' : '🛠️ แจ้งปัญหา'}</h3>
      <div class="form-grid">
        <label class="full">ลูกค้า (เลือกจากรายชื่อ หรือพิมพ์เอง · ไม่ระบุก็ได้)<input id="i-cust" list="i-custs" value="${esc(x.customer_name || '')}" placeholder="ชื่อบริษัท / ลูกค้า" autocomplete="off"></label>
        <datalist id="i-custs">${names.slice(0, 3000).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <label class="full">ปัญหาที่พบ *<textarea id="i-prob" rows="3" placeholder="เช่น ลูกค้าแจ้งว่าโลโก้สีเพี้ยนจากตัวอย่าง">${esc(x.problem || '')}</textarea></label>
        <label class="full">ปัญหาเกิดจาก<textarea id="i-cause" rows="2" placeholder="เช่น ไฟล์โลโก้ที่ส่งโรงงานเป็นคนละเวอร์ชัน">${esc(x.cause || '')}</textarea></label>
        <label>เกี่ยวข้องกับ<select id="i-side"><option value="cust"${x.side !== 'internal' ? ' selected' : ''}>👤 ฝั่งลูกค้า</option><option value="internal"${x.side === 'internal' ? ' selected' : ''}>🏭 ฝั่งภายใน (การผลิต / แผนก)</option></select></label>
        <label id="i-dept-w">แผนก<select id="i-dept">${depts.map(d => `<option${x.dept === d ? ' selected' : ''}>${esc(d)}</option>`).join('')}<option value="__other"${otherDept ? ' selected' : ''}>อื่นๆ (ระบุเอง)</option></select></label>
        <label class="full" id="i-other-w">ระบุแผนก<input id="i-other" value="${otherDept ? esc(x.dept) : ''}" placeholder="เช่น ฝ่ายบุคคล"></label>
        <label class="full">วิธีแก้ที่อยากเสนอ<textarea id="i-sug" rows="2" placeholder="เช่น ขอให้ตรวจไฟล์ก่อนส่งผลิตทุกครั้ง">${esc(x.suggest || '')}</textarea></label>
      </div>
      <p class="err" id="i-err"></p>
      <div class="modal-actions"><button class="btn" id="i-cancel">ปิด</button><button class="btn btn-primary" id="i-ok">บันทึก</button></div>`, { cls: 'wide', sticky: true });
    const q = id => m.el.querySelector('#' + id);
    const sync = () => {
      const inside = q('i-side').value === 'internal';
      q('i-dept-w').style.display = inside ? '' : 'none';
      q('i-other-w').style.display = inside && q('i-dept').value === '__other' ? '' : 'none';
    };
    q('i-side').onchange = sync; q('i-dept').onchange = sync; sync();
    q('i-cancel').onclick = m.close;
    q('i-ok').onclick = async () => {
      if (!q('i-prob').value.trim()) { q('i-err').textContent = 'กรอกปัญหาที่พบ'; return; }
      const dept = q('i-dept').value === '__other' ? q('i-other').value.trim() : q('i-dept').value;
      if (q('i-side').value === 'internal' && !dept) { q('i-err').textContent = 'ระบุแผนก'; return; }
      const r = await Api.call('saveIssue', { issue: { id: x.id || '', customer_name: q('i-cust').value.trim(), problem: q('i-prob').value, cause: q('i-cause').value,
        side: q('i-side').value, dept: dept, suggest: q('i-sug').value } }, { label: 'กำลังบันทึก...' });
      if (!r.success) { q('i-err').textContent = r.message; return; }
      m.close(); UI.toast('บันทึกใบแจ้งปัญหาแล้ว'); load();
    };
  }

  function fix(x) {
    const m = UI.modal(`<h3>🛠️ แก้ปัญหา · ${esc(x.customer_name || 'ไม่ระบุลูกค้า')}</h3>
      <p><b>ปัญหา:</b> ${esc(x.problem)}</p>
      ${x.cause ? `<p><b>สาเหตุ:</b> ${esc(x.cause)}</p>` : ''}
      <p class="mut">${SIDE[x.side] || ''}${x.dept ? ' · ' + esc(x.dept) : ''} · แจ้งโดย ${esc(x.owner_name || '')} ${Doc.dmy(String(x.created_at).slice(0, 10))}</p>
      ${x.suggest ? `<p><b>เซลล์เสนอ:</b> ${esc(x.suggest)}</p>` : ''}
      <label>อธิบายวิธีแก้ปัญหา *<textarea id="f-res" rows="4" placeholder="เช่น ประสานโรงงานผลิตใหม่ 50 ใบ ส่งลูกค้า 25/12 · ต่อไปให้กราฟิกเช็กไฟล์ก่อนส่ง">${esc(x.resolution || '')}</textarea></label>
      <p class="err" id="f-err"></p>
      <div class="modal-actions">${x.status === 'done' ? '<button class="btn" id="f-reopen" style="margin-right:auto">↩️ เปิดใหม่ (ยังไม่แก้)</button>' : ''}<button class="btn" id="f-cancel">ปิด</button><button class="btn btn-primary" id="f-ok">✅ แก้ปัญหาแล้ว</button></div>`, { cls: 'wide', sticky: true });
    const q = id => m.el.querySelector('#' + id);
    const send = async status => {
      const r = await Api.call('resolveIssue', { id: x.id, status, resolution: q('f-res').value }, { label: 'กำลังบันทึก...' });
      if (!r.success) { q('f-err').textContent = r.message; return; }
      m.close(); UI.toast(status === 'done' ? 'บันทึกว่าแก้ปัญหาแล้ว' : 'เปิดใบปัญหาใหม่แล้ว'); load();
    };
    q('f-cancel').onclick = m.close;
    q('f-ok').onclick = () => { if (!q('f-res').value.trim()) { q('f-err').textContent = 'อธิบายวิธีแก้ปัญหาก่อน'; return; } send('done'); };
    if (q('f-reopen')) q('f-reopen').onclick = () => send('open');
  }

  $('cards').addEventListener('click', e => {
    const c = e.target.closest('.card.pick');
    if (!c || !D) return;
    const sel = $(c.dataset.k === 'st' ? 'f-st' : 'f-side');
    sel.value = sel.value === c.dataset.v ? '' : c.dataset.v;
    draw();
  });
  $('panel').addEventListener('click', e => {
    const b = e.target.closest('[data-edit],[data-fix]');
    if (!b) return;
    const x = D.issues.find(i => String(i.id) === (b.dataset.edit || b.dataset.fix));
    if (b.dataset.fix) fix(x); else form(x);
  });
  $('b-add').onclick = () => form();
  ['f-st', 'f-side', 'f-code'].forEach(id => $(id).addEventListener('change', draw));
  $('f-q').addEventListener('input', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });
  load();
})();
