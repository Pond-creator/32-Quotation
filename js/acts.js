// ============================================================
//  งานเซลล์ — นัดเข้าพบ / มอบของขวัญ / นำเสนอ / โทรติดตาม · นับต่อหัวข้อ ต่อเซลล์
//  เซลล์เห็นเฉพาะของตัวเอง (ตัดที่หลังบ้าน)
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view']);
  if (!user) return;
  const $ = id => document.getElementById(id);
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const T = ActForm.TYPES, KEYS = Object.keys(T);
  let D = null, names = [];

  MONTHS.forEach((m, i) => $('f-month').insertAdjacentHTML('beforeend', `<option value="${i + 1}">${m}</option>`));
  KEYS.forEach(k => $('f-type').insertAdjacentHTML('beforeend', `<option value="${k}">${T[k]}</option>`));
  if (user.role === 'sales') $('f-code').style.display = 'none';
  if (user.role === 'view') $('b-add').style.display = 'none';
  const qp = new URLSearchParams(location.search).get('q');
  if (qp) $('f-q').value = qp;

  async function load() {
    const r = await Api.call('listActs', {}, { label: 'กำลังโหลดงานเซลล์...' });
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
    const r = await Api.call('customers360', {}, { label: 'กำลังโหลดรายชื่อลูกค้า...', timeout: 120000 });
    allNames.v = r.success ? [...new Set(r.customers.map(c => c.name).concat(names))] : names;
    return allNames.v;
  }

  const dateOf = a => a.status === 'done' ? (a.done_date || a.plan_date) : a.plan_date;
  function filtered() {
    const y = +$('f-year').value, m = +$('f-month').value, c = $('f-code').value, t = $('f-type').value;
    const words = $('f-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return D.acts.filter(a => {
      const d = dateOf(a);
      if (y && +d.slice(0, 4) !== y) return false;
      if (m && +d.slice(5, 7) !== m) return false;
      if (c && a.sale_code !== c) return false;
      if (t && a.type !== t) return false;
      if (words.length) { const hay = [a.customer_name, a.contact, a.note, a.result, a.owner_name].join(' ').toLowerCase(); if (!words.every(w => hay.includes(w))) return false; }
      return true;
    });
  }

  function draw() {
    const rows = filtered(), today = D.today;
    const done = rows.filter(a => a.status === 'done');
    const late = rows.filter(a => a.status === 'plan' && a.plan_date < today).sort((a, b) => a.plan_date.localeCompare(b.plan_date));
    const next = rows.filter(a => a.status === 'plan' && a.plan_date >= today).sort((a, b) => a.plan_date.localeCompare(b.plan_date));
    const cnt = (arr, k) => arr.filter(a => a.type === k).length;
    $('cards').innerHTML = ['visit', 'gift', 'present'].map(k => `<div class="card"><div class="k">${T[k]} (ไปมาแล้ว)</div><div class="v">${cnt(done, k)}</div><div class="s">นัดไว้ ${cnt(next, k) + cnt(late, k)}</div></div>`).join('')
      + `<div class="card"><div class="k">⏰ เลยกำหนด ยังไม่บันทึกผล</div><div class="v" style="color:${late.length ? 'var(--warn)' : 'inherit'}">${late.length}</div><div class="s">📅 นัดที่จะถึง ${next.length}</div></div>`;

    // สรุปต่อเซลล์ × หัวข้อ
    const g = {};
    rows.forEach(a => { const c = a.sale_code || '-'; const o = g[c] || (g[c] = { plan: 0 }); if (a.status === 'done') o[a.type] = (o[a.type] || 0) + 1; else o.plan++; });
    const codes = Object.keys(g).sort();
    let h = `<h3 class="sec">สรุปต่อเซลล์ <span class="mut">(นับครั้งที่ไปมาแล้วในช่วงที่เลือก)</span></h3>
      <table class="grid"><thead><tr><th>เซลล์</th>${KEYS.map(k => `<th class="r">${T[k]}</th>`).join('')}<th class="r">รวมไปมาแล้ว</th><th class="r">นัดไว้</th></tr></thead><tbody>
      ${codes.map(c => { const o = g[c], tot = KEYS.reduce((s, k) => s + (o[k] || 0), 0); return `<tr><td><b>${esc(c)}</b> · ${esc(D.names[c] || '')}</td>${KEYS.map(k => `<td class="r">${o[k] || '-'}</td>`).join('')}<td class="r"><b>${tot}</b></td><td class="r">${o.plan || '-'}</td></tr>`; }).join('') || `<tr><td colspan="${KEYS.length + 3}" class="mut">ยังไม่มีรายการ — กด ➕ เพิ่มนัด หรือไปที่หน้า 🏢 ลูกค้า แล้วกด ➕ นัด ที่ลูกค้า</td></tr>`}
      </tbody></table>`;

    const canEdit = a => user.role === 'admin' || (user.role === 'sales' && String(a.owner_id) === String(user.id));
    const table = (arr, showRes) => `<table class="grid"><thead><tr><th>วันที่</th><th>หัวข้อ</th><th>ลูกค้า</th><th>${showRes ? 'ผลที่ได้ / ปัญหาลูกค้า' : 'รายละเอียด'}</th><th>เซลล์</th><th></th></tr></thead><tbody>
      ${arr.map(a => `<tr><td class="nowrap">${Doc.dmy(dateOf(a))}</td><td class="nowrap">${T[a.type] || a.type}</td>
        <td>${esc(a.customer_name)}${a.contact ? `<div class="mut">${esc(a.contact)}</div>` : ''}</td>
        <td class="pre-wrap">${esc(showRes ? (a.result || a.note) : a.note)}</td><td class="nowrap">${a.sale_code ? `<b>${esc(a.sale_code)}</b> · ` : ''}${esc(a.owner_name)}</td>
        <td class="nowrap">${canEdit(a) ? (a.status === 'plan' ? `<button class="btn btn-sm btn-primary" data-done="${esc(a.id)}">✓ บันทึกผล</button> ` : '') + `<button class="btn btn-sm" data-edit="${esc(a.id)}">แก้ไข</button>` : ''}</td></tr>`).join('')}</tbody></table>`;
    if (late.length) h += `<h3 class="sec">⏰ เลยวันนัดแล้ว ยังไม่บันทึกผล (${late.length})</h3>` + table(late);
    if (next.length) h += `<h3 class="sec">📅 นัดที่จะถึง (${next.length})</h3>` + table(next);
    if (done.length) h += `<h3 class="sec">✅ ไปมาแล้ว (${done.length})</h3>` + table(done.sort((a, b) => dateOf(b).localeCompare(dateOf(a))), true);
    $('panel').innerHTML = h;
  }

  $('panel').addEventListener('click', async e => {
    const b = e.target.closest('[data-edit],[data-done]');
    if (!b) return;
    const a = D.acts.find(x => String(x.id) === (b.dataset.edit || b.dataset.done));
    ActForm.open(b.dataset.done ? Object.assign({}, a, { status: 'done', done_date: a.plan_date }) : a, load, await allNames());
  });
  $('b-add').onclick = async () => ActForm.open({}, load, await allNames());
  ['f-year', 'f-month', 'f-code', 'f-type'].forEach(id => $(id).addEventListener('change', draw));
  $('f-q').addEventListener('input', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });
  load();
})();
