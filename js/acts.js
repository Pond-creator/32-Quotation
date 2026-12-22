// ============================================================
//  งานเซลล์ — นัดเข้าพบ / มอบของขวัญ / นำเสนอ / โทรติดตาม · นับต่อหัวข้อ ต่อเซลล์
//  เซลล์เห็นเฉพาะของตัวเอง (ตัดที่หลังบ้าน)
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view', 'manager']);
  if (!user) return;
  const $ = id => document.getElementById(id);
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const T = ActForm.TYPES, KEYS = Object.keys(T);
  let D = null, names = [], onlyPlan = false;   // onlyPlan = กดการ์ดเลยกำหนด → ดูเฉพาะนัดที่ยังไม่ได้ไป

  MONTHS.forEach((m, i) => $('f-month').insertAdjacentHTML('beforeend', `<option value="${i + 1}">${m}</option>`));
  KEYS.forEach(k => $('f-type').insertAdjacentHTML('beforeend', `<option value="${k}">${T[k]}</option>`));
  if (user.role === 'sales') $('f-code').style.display = 'none';
  if (Auth.ro(user)) $('b-add').style.display = 'none';
  const qp = new URLSearchParams(location.search).get('q');
  if (qp) $('f-q').value = qp;

  async function load() {
    apply(await Api.call('listActs', {}, { label: 'กำลังโหลดนัดหมาย...', cache: true, onFresh: apply }));
  }
  function apply(r) {
    if (!r.success) { $('panel').innerHTML = `<div class="empty">${esc(r.message)}</div>`; return; }
    D = r;
    const cur = new Date().getFullYear();
    const years = [...new Set([cur, cur + 1, ...D.acts.map(a => +String(a.done_date || a.plan_date).slice(0, 4))].filter(Boolean))].sort((a, b) => b - a);
    const ys = $('f-year'), keep = ys.value;
    ys.innerHTML = years.map(y => `<option value="${y}">ปี ${y}</option>`).join('') + '<option value="0">ทุกปี</option>';
    ys.value = keep || cur;
    const codes = [...new Set(D.acts.map(a => a.sale_code).filter(Boolean))].sort();
    const fc = $('f-code'), kc = fc.value;
    fc.innerHTML = '<option value="">เซลล์ทุกคน</option>' + codes.map(c => `<option value="${c}">${c} · ${esc(D.names[c] || '')}</option>`).join('');
    fc.value = kc;
    names = [...new Set(D.acts.map(a => a.customer_name))];
    draw();
  }
  // ดึงชื่อลูกค้าทั้งหมดไว้ให้เลือก (ครั้งแรกที่กดเพิ่มนัด)
  async function allNames() {
    if (allNames.v) return allNames.v;
    const r = await Api.call('customers360', {}, { label: 'กำลังโหลดรายชื่อลูกค้า...', timeout: 120000, cache: true });
    allNames.v = r.success ? [...new Set(r.customers.map(c => c.name).concat(names))] : names;
    return allNames.v;
  }

  const dateOf = a => a.status === 'done' ? (a.done_date || a.plan_date) : a.plan_date;
  function filtered(allTypes) {   // allTypes = ไม่กรองหัวข้อ (ใช้นับตัวเลขบนการ์ด ให้การ์ดอื่นไม่กลายเป็น 0)
    const y = +$('f-year').value, m = +$('f-month').value, c = $('f-code').value, t = $('f-type').value;
    const words = $('f-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return D.acts.filter(a => {
      const d = dateOf(a);
      if (y && +d.slice(0, 4) !== y) return false;
      if (m && +d.slice(5, 7) !== m) return false;
      if (c && a.sale_code !== c) return false;
      if (t && !allTypes && a.type !== t) return false;
      if (words.length) { const hay = [a.customer_name, a.contact, a.note, a.result, a.owner_name].join(' ').toLowerCase(); if (!words.every(w => hay.includes(w))) return false; }
      return true;
    });
  }

  const daysDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
  // ใต้วันที่: เลยมากี่วัน · เลื่อนมากี่ครั้ง · ผิดนัดกี่ครั้ง · ทำช้ากว่านัดกี่วัน
  function dateInfo(a) {
    const t = [];
    if (a.status === 'plan' && a.plan_date < D.today) t.push(`<span class="tag tag-warn">เลยมา ${daysDiff(a.plan_date, D.today)} วัน</span>`);
    if (a.status === 'done' && a.done_date && a.done_date > a.plan_date) t.push(`<span class="tag tag-warn">ช้ากว่านัด ${daysDiff(a.plan_date, a.done_date)} วัน</span>`);
    if (a.resched_count) t.push(`<span class="tag tag-click" data-hist="${esc(a.id)}" title="ดูประวัติเลื่อนนัด">🔁 เลื่อน ${a.resched_count} ครั้ง</span>`);
    if (a.missed_count) t.push(`<span class="tag tag-bad">🚫 ผิดนัด ${a.missed_count}</span>`);
    return t.length ? `<div class="tags">${t.join('')}</div>` : '';
  }
  const WHY = { cust: 'ลูกค้าขอเลื่อน', sales: 'เซลล์ขอเลื่อน', missed: 'ผิดนัด (ไม่ได้เจอ)', edit: 'แก้วันนัด' };
  function showHist(a) {
    UI.modal(`<h3>🔁 ประวัติเลื่อนนัด · ${esc(a.customer_name)}</h3>
      <p class="mut">นัดครั้งแรก ${Doc.dmy(a.first_date || a.plan_date)} → ตอนนี้ ${Doc.dmy(a.plan_date)} · เลื่อน ${a.resched_count} ครั้ง · ผิดนัด ${a.missed_count || 0} ครั้ง</p>
      <table class="grid"><thead><tr><th>ครั้งที่</th><th>จาก</th><th>เป็น</th><th>เหตุผล</th><th>บันทึกโดย</th></tr></thead><tbody>
      ${(a.resched_log || []).map((x, i) => `<tr><td>${i + 1}</td><td class="nowrap">${Doc.dmy(x.from)}</td><td class="nowrap">${Doc.dmy(x.to)}</td>
        <td>${esc(WHY[x.why] || x.why)}${x.note ? `<div class="mut">${esc(x.note)}</div>` : ''}</td><td class="nowrap mut">${esc(x.by)} ${esc(String(x.at || '').slice(0, 16))}</td></tr>`).join('')}</tbody></table>
      <div class="modal-actions"><button class="btn btn-primary" onclick="this.closest('.modal-back').remove()">ปิด</button></div>`, { cls: 'wide' });
  }
  function resched(a) {
    const m = UI.modal(`<h3>📅 เลื่อนนัด · ${esc(a.customer_name)}</h3>
      <p class="mut">นัดเดิม ${Doc.dmy(a.plan_date)}${a.resched_count ? ` · เลื่อนมาแล้ว ${a.resched_count} ครั้ง` : ''}</p>
      <label>วันนัดใหม่ (วว/ดด/ปปปป)<input id="r-date" placeholder="เช่น 25/12/2026"></label>
      <label>เหตุผล<select id="r-why"><option value="cust">ลูกค้าขอเลื่อน</option><option value="sales">เซลล์ขอเลื่อน</option><option value="missed">ผิดนัด (ไปแล้วไม่ได้เจอ / ลูกค้าไม่อยู่)</option></select></label>
      <label>หมายเหตุ<input id="r-note" maxlength="300" placeholder="ไม่บังคับ"></label>
      <div class="modal-actions"><button class="btn" data-x>ปิด</button><button class="btn btn-primary" data-ok>บันทึกเลื่อนนัด</button></div>`, { sticky: true });
    m.el.querySelector('[data-x]').onclick = m.close;
    ActForm.datePick(m.el.querySelector('#r-date'));
    m.el.querySelector('[data-ok]').onclick = async () => {
      const d = ActForm.parseDate(m.el.querySelector('#r-date').value);
      if (!d) return UI.alert('ใส่วันนัดใหม่ให้ถูกต้อง (วว/ดด/ปปปป)');
      const r = await Api.call('reschedAct', { id: a.id, new_date: d, reason: m.el.querySelector('#r-why').value, note: m.el.querySelector('#r-note').value }, { label: 'กำลังบันทึก...' });
      if (!r.success) return UI.alert(r.message);
      m.close(); UI.toast('เลื่อนนัดเป็น ' + Doc.dmy(d) + ' แล้ว'); load();
    };
  }

  function draw() {
    const rows = filtered(), today = D.today;
    const done = rows.filter(a => a.status === 'done');
    const late = rows.filter(a => a.status === 'plan' && a.plan_date < today).sort((a, b) => a.plan_date.localeCompare(b.plan_date));
    const next = rows.filter(a => a.status === 'plan' && a.plan_date >= today).sort((a, b) => a.plan_date.localeCompare(b.plan_date));
    const all = filtered(true);
    const lateN = all.filter(a => a.status === 'plan' && a.plan_date < today).length, nextN = all.filter(a => a.status === 'plan' && a.plan_date >= today).length;
    const cnt = (st, k) => all.filter(a => a.type === k && (st === 'done' ? a.status === 'done' : a.status === 'plan')).length;
    const ft = $('f-type').value;
    $('cards').innerHTML = ['visit', 'gift', 'present'].map(k => `<div class="card pick${ft === k ? ' on' : ''}" data-g="${k}" title="กดเพื่อดูเฉพาะหัวข้อนี้ (กดอีกครั้ง = ทั้งหมด)"><div class="k">${T[k]} (ไปมาแล้ว)</div><div class="v">${cnt('done', k)}</div><div class="s">นัดไว้ ${cnt('plan', k)}</div></div>`).join('')
      + `<div class="card pick${onlyPlan ? ' on' : ''}" data-g="plan" title="กดเพื่อดูเฉพาะนัดที่ยังไม่ได้ไป (กดอีกครั้ง = ทั้งหมด)"><div class="k">⏰ เลยกำหนด ยังไม่บันทึกผล</div><div class="v" style="color:${lateN ? 'var(--warn)' : 'inherit'}">${lateN}</div><div class="s">📅 นัดที่จะถึง ${nextN}</div></div>`;

    // สรุปต่อเซลล์ × หัวข้อ
    const g = {};
    rows.forEach(a => {
      const c = a.sale_code || a.owner_name || '-';
      const o = g[c] || (g[c] = { code: a.sale_code, name: a.sale_code ? (D.names[a.sale_code] || a.owner_name) : a.owner_name, plan: 0, rs: 0, ms: 0, late: 0 });
      if (a.status === 'done') o[a.type] = (o[a.type] || 0) + 1; else o.plan++;
      o.rs += a.resched_count || 0; o.ms += a.missed_count || 0;
      if (a.status === 'plan' && a.plan_date < today) o.late++;
    });
    const codes = Object.keys(g).sort();
    const z = v => v || '-';
    let h = `<h3 class="sec">สรุปต่อเซลล์ <span class="mut">(นับครั้งที่ไปมาแล้วในช่วงที่เลือก)</span></h3>
      <table class="grid"><thead><tr><th>เซลล์</th>${KEYS.map(k => `<th class="r">${T[k]}</th>`).join('')}<th class="r">รวมไปมาแล้ว</th><th class="r">นัดไว้</th>
        <th class="r" title="จำนวนครั้งที่เลื่อนนัดทั้งหมด">🔁 เลื่อนนัด</th><th class="r" title="ไปแล้วไม่ได้เจอลูกค้า">🚫 ผิดนัด</th><th class="r" title="เลยวันนัดแล้วยังไม่บันทึกผล/ไม่ได้เลื่อน">⏰ เลยกำหนด</th></tr></thead><tbody>
      ${codes.map(c => { const o = g[c], tot = KEYS.reduce((s, k) => s + (o[k] || 0), 0); return `<tr><td>${o.code ? `<b>${esc(o.code)}</b> · ` : ''}${esc(o.name || '')}</td>${KEYS.map(k => `<td class="r">${z(o[k])}</td>`).join('')}<td class="r"><b>${tot}</b></td><td class="r">${z(o.plan)}</td>
        <td class="r">${z(o.rs)}</td><td class="r"${o.ms ? ' style="color:var(--bad)"' : ''}>${z(o.ms)}</td><td class="r"${o.late ? ' style="color:var(--warn)"' : ''}>${z(o.late)}</td></tr>`; }).join('') || `<tr><td colspan="${KEYS.length + 6}" class="mut">ยังไม่มีรายการ — กด ➕ เพิ่มนัด หรือไปที่หน้า 🏢 ลูกค้า แล้วกด ➕ นัด ที่ลูกค้า</td></tr>`}
      </tbody></table>`;

    const canEdit = a => user.role === 'admin' || (user.role === 'sales' && String(a.owner_id) === String(user.id));
    const table = (arr, showRes) => `<table class="grid"><thead><tr><th>วันที่</th><th>หัวข้อ</th><th>ลูกค้า</th><th>${showRes ? 'ผลที่ได้ / ปัญหาลูกค้า' : 'รายละเอียด'}</th><th>เซลล์</th><th></th></tr></thead><tbody>
      ${arr.map(a => `<tr><td class="nowrap">${Doc.dmy(dateOf(a))}${a.plan_time && a.status !== 'done' ? ` <b>${esc(a.plan_time)}</b>` : ''}${dateInfo(a)}</td><td class="nowrap">${T[a.type] || a.type}</td>
        <td>${esc(a.customer_name)}${a.contact || a.phone ? `<div class="mut">${esc(a.contact || '')}${a.contact && a.phone ? ' · ' : ''}${a.phone ? `<a href="tel:${esc(String(a.phone).replace(/[^\d+]/g, ''))}">📞 ${esc(a.phone)}</a>` : ''}</div>` : ''}</td>
        <td class="pre-wrap">${esc(showRes ? (a.result || a.note) : a.note)}</td><td class="nowrap">${a.sale_code ? `<b>${esc(a.sale_code)}</b> · ` : ''}${esc(a.owner_name)}</td>
        <td class="nowrap">${canEdit(a) ? (a.status === 'plan' ? `<button class="btn btn-sm btn-primary" data-done="${esc(a.id)}">✓ บันทึกผล</button> <button class="btn btn-sm" data-resched="${esc(a.id)}">📅 เลื่อนนัด</button> ` : '') + `<button class="btn btn-sm" data-edit="${esc(a.id)}">แก้ไข</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
    if (late.length) h += `<h3 class="sec">⏰ เลยวันนัดแล้ว ยังไม่บันทึกผล (${late.length})</h3>` + table(late);
    if (next.length) h += `<h3 class="sec">📅 นัดที่จะถึง (${next.length})</h3>` + table(next);
    if (onlyPlan && !late.length && !next.length) h += '<div class="empty">ไม่มีนัดที่ยังไม่ได้ไป 👍</div>';
    if (done.length && !onlyPlan) h += `<h3 class="sec">✅ ไปมาแล้ว (${done.length})</h3>` + table(done.sort((a, b) => dateOf(b).localeCompare(dateOf(a))), true);
    $('panel').innerHTML = h;
  }

  $('panel').addEventListener('click', async e => {
    const b = e.target.closest('[data-edit],[data-done],[data-resched],[data-hist]');
    if (!b) return;
    const a = D.acts.find(x => String(x.id) === (b.dataset.edit || b.dataset.done || b.dataset.resched || b.dataset.hist));
    if (b.dataset.resched) return resched(a);
    if (b.dataset.hist) return showHist(a);
    ActForm.open(b.dataset.done ? Object.assign({}, a, { status: 'done', done_date: a.plan_date }) : a, load, await allNames());
  });
  // การ์ดด้านบน = ปุ่มกรอง (หัวข้อ / เฉพาะนัดที่ยังไม่ได้ไป) · กดซ้ำ = ยกเลิก
  $('cards').addEventListener('click', e => {
    const c = e.target.closest('.card.pick');
    if (!c || !D) return;
    const g = c.dataset.g;
    if (g === 'plan') onlyPlan = !onlyPlan;
    else $('f-type').value = $('f-type').value === g ? '' : g;
    draw();
  });
  $('b-add').onclick = async () => ActForm.open({}, load, await allNames());
  ['f-year', 'f-month', 'f-code', 'f-type'].forEach(id => $(id).addEventListener('change', draw));
  $('f-q').addEventListener('input', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });
  load();
})();
