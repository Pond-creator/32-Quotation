// ============================================================
//  รายการใบเสนอราคา + รายงาน (ลูกค้า / เซลล์ / รายเดือน)
//  เซลล์เห็นเฉพาะใบของตัวเอง · ผู้ดูแลและผู้ดูเห็นทั้งหมด (ตัดสิทธิ์ที่หลังบ้าน)
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view']);
  if (!user) return;

  const $ = id => document.getElementById(id);
  const ST = { open: 'รอผล', won: 'ได้งาน', lost: 'ไม่ได้งาน', cancel: 'ยกเลิก' };
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const money = Doc.money;
  const money0 = n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  let all = [], tab = 'list', sort = { list: ['doc_no', -1], cust: ['value', -1], sales: ['value', -1], month: ['key', 1] };

  MONTHS.forEach((m, i) => $('f-month').insertAdjacentHTML('beforeend', `<option value="${i + 1}">${m}</option>`));
  if (user.role === 'sales') $('f-owner').style.display = 'none';
  const savedTab = sessionStorage.getItem('qt_tab');
  if (savedTab) setTab(savedTab, true);

  async function load(year) {
    const r = await Api.call('listQuotes', { year: year || '' }, { label: 'กำลังโหลดรายการ...' });
    if (!r.success) { $('panel').innerHTML = `<div class="empty">${esc(r.message)}</div>`; return; }
    all = r.quotes;
    const sel = $('f-year');
    const cur = new Date().getFullYear();
    const years = [...new Set([cur, ...r.years])].sort((a, b) => b - a);
    if (!sel.options.length) {
      sel.innerHTML = years.map(y => `<option value="${y}">ปี ${y}</option>`).join('') + '<option value="0">ทุกปี</option>';
      sel.value = year || cur;
    }
    const owners = [...new Set(all.map(q => q.owner_name))].sort();
    const fo = $('f-owner'), keep = fo.value;
    fo.innerHTML = '<option value="">เซลล์ทุกคน</option>' + owners.map(o => `<option>${esc(o)}</option>`).join('');
    fo.value = owners.includes(keep) ? keep : '';
    draw();
  }

  function filtered() {
    const m = $('f-month').value, o = $('f-owner').value, s = $('f-status').value;
    const words = $('f-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(q => {
      if (s ? q.status !== s : q.status === 'cancel') return false;
      if (m && Number(String(q.doc_date).slice(5, 7)) !== Number(m)) return false;
      if (o && q.owner_name !== o) return false;
      if (words.length) {
        const hay = [q.doc_no, q.customer_name, q.tax_id, q.contact, q.items_text, q.owner_name].join(' ').toLowerCase();
        if (!words.every(w => hay.includes(w))) return false;
      }
      return true;
    });
  }

  function draw() {
    const rows = filtered();
    // การ์ดสรุป
    const sum = (arr, k) => arr.reduce((s, q) => s + (Number(q[k]) || 0), 0);
    const won = rows.filter(q => q.status === 'won'), lost = rows.filter(q => q.status === 'lost');
    const decided = won.length + lost.length;
    const custs = new Set(rows.map(q => (q.tax_id || q.customer_name).trim()));
    $('cards').innerHTML = `
      <div class="card"><div class="k">ใบเสนอราคา</div><div class="v">${rows.length.toLocaleString()} ใบ</div><div class="s">${custs.size} ลูกค้า</div></div>
      <div class="card"><div class="k">มูลค่าที่เสนอ (ก่อน VAT)</div><div class="v">${money0(sum(rows, 'subtotal'))}</div><div class="s">รวม VAT ${money0(sum(rows, 'total'))} บาท</div></div>
      <div class="card"><div class="k">ได้งาน</div><div class="v" style="color:var(--ok)">${money0(sum(won, 'subtotal'))}</div><div class="s">${won.length} ใบ (ก่อน VAT)</div></div>
      <div class="card"><div class="k">อัตราได้งาน</div><div class="v">${decided ? Math.round(won.length * 100 / decided) + '%' : '-'}</div><div class="s">จากที่ทราบผลแล้ว ${decided} ใบ · รอผล ${rows.filter(q => q.status === 'open').length}</div></div>`;

    if (tab === 'list') drawList(rows);
    if (tab === 'cust') drawGroup(rows, q => (q.tax_id || q.customer_name).trim(), 'ลูกค้า', q => q.customer_name, true);
    if (tab === 'sales') drawGroup(rows, q => q.owner_name, 'เซลล์', q => q.owner_name, false);
    if (tab === 'month') drawMonth(rows);
  }

  function sortRows(arr, key) {
    const [k, dir] = sort[key];
    return arr.sort((a, b) => {
      const x = a[k], y = b[k];
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'th')) * dir;
    });
  }
  function th(key, k, label, cls = '') {
    const s = sort[key][0] === k ? (sort[key][1] > 0 ? ' ▲' : ' ▼') : '';
    return `<th class="${cls}" data-sort="${k}">${label}${s}</th>`;
  }

  function drawList(rows) {
    if (!rows.length) { $('panel').innerHTML = '<div class="empty">ไม่มีใบเสนอราคาตามเงื่อนไขนี้</div>'; return; }
    sortRows(rows, 'list');
    const canEdit = q => user.role === 'admin' || (user.role === 'sales' && String(q.owner_id) === String(user.id));
    $('panel').innerHTML = `<table class="grid"><thead><tr>
        ${th('list', 'doc_no', 'เลขที่')}${th('list', 'doc_date', 'วันที่')}${th('list', 'customer_name', 'ลูกค้า')}
        <th>รายการ</th>${th('list', 'owner_name', 'เซลล์')}${th('list', 'subtotal', 'ก่อน VAT', 'r')}${th('list', 'total', 'รวม VAT', 'r')}
        ${th('list', 'status', 'สถานะ')}<th></th></tr></thead><tbody>
      ${rows.map(q => `<tr>
        <td class="nowrap"><a href="quote.html?doc=${encodeURIComponent(q.doc_no)}"><b>${esc(q.doc_no)}</b></a></td>
        <td class="nowrap">${Doc.dmy(q.doc_date)}</td>
        <td>${esc(q.customer_name)}${q.tax_id ? `<div class="mut">${esc(q.tax_id)}</div>` : ''}</td>
        <td class="mut">${esc(q.items_text)}${q.item_count > 1 ? ` <span class="pill" style="background:#eef">${q.item_count} รายการ</span>` : ''}</td>
        <td class="nowrap">${q.sale_code ? `<b>${esc(q.sale_code)}</b> · ` : ''}${esc(q.owner_name)}</td>
        <td class="r">${money(q.subtotal)}</td><td class="r">${money(q.total)}</td>
        <td>${canEdit(q)
          ? `<select class="st st-${q.status}" data-doc="${esc(q.doc_no)}">${Object.keys(ST).map(k => `<option value="${k}"${k === q.status ? ' selected' : ''}>${ST[k]}</option>`).join('')}</select>`
          : `<span class="st st-${q.status}">${ST[q.status] || q.status}</span>`}</td>
        <td class="nowrap">${user.role !== 'view' ? `<a class="btn btn-sm" href="quote.html?copy=${encodeURIComponent(q.doc_no)}" title="คัดลอกเป็นใบใหม่">📄</a>` : ''}</td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5">รวม ${rows.length} ใบ</td><td class="r">${money(rows.reduce((s, q) => s + q.subtotal, 0))}</td><td class="r">${money(rows.reduce((s, q) => s + q.total, 0))}</td><td colspan="2"></td></tr></tfoot></table>`;
  }

  function drawGroup(rows, keyFn, label, nameFn, isCust) {
    const g = {};
    rows.forEach(q => {
      const k = keyFn(q) || '-';
      const o = g[k] || (g[k] = { name: nameFn(q), tax: q.tax_id || '', count: 0, value: 0, won: 0, wonN: 0, lostN: 0, last: '', who: new Set(), custs: new Set() });
      o.count++; o.value += q.subtotal;
      if (q.status === 'won') { o.won += q.subtotal; o.wonN++; }
      if (q.status === 'lost') o.lostN++;
      if (q.doc_date > o.last) { o.last = q.doc_date; o.name = nameFn(q); }
      o.who.add(q.owner_name); o.custs.add((q.tax_id || q.customer_name).trim());
    });
    let arr = Object.values(g).map(o => Object.assign(o, { rate: (o.wonN + o.lostN) ? o.wonN / (o.wonN + o.lostN) : -1, who: [...o.who].join(', '), nc: o.custs.size }));
    if (!arr.length) { $('panel').innerHTML = '<div class="empty">ไม่มีข้อมูล</div>'; return; }
    const key = isCust ? 'cust' : 'sales';
    sortRows(arr, key);
    const max = Math.max(...arr.map(o => o.value)) || 1;
    $('panel').innerHTML = `<table class="grid"><thead><tr>
      ${th(key, 'name', label)}${th(key, 'count', 'จำนวนใบ', 'r')}${th(key, 'value', 'มูลค่าเสนอ (ก่อน VAT)', 'r')}<th></th>
      ${th(key, 'won', 'ได้งาน (บาท)', 'r')}${th(key, 'rate', 'อัตราได้งาน', 'r')}
      ${isCust ? th(key, 'who', 'เซลล์ที่ดูแล') : th(key, 'nc', 'จำนวนลูกค้า', 'r')}${th(key, 'last', 'ใบล่าสุด')}</tr></thead><tbody>
      ${arr.map(o => `<tr>
        <td>${isCust ? `<a href="#" data-search="${esc(o.tax || o.name)}">${esc(o.name)}</a>` : esc(o.name)}${o.tax && isCust ? `<div class="mut">${esc(o.tax)}</div>` : ''}</td>
        <td class="r">${o.count}</td><td class="r">${money(o.value)}</td>
        <td><div class="bar-mini"><i style="width:${(o.value / max * 100).toFixed(1)}%"></i></div></td>
        <td class="r">${o.won ? money(o.won) : '-'}</td><td class="r">${o.rate < 0 ? '-' : Math.round(o.rate * 100) + '%'}</td>
        <td${isCust ? '' : ' class="r"'}>${isCust ? esc(o.who) : o.nc}</td><td class="nowrap">${Doc.dmy(o.last)}</td></tr>`).join('')}
      </tbody></table>`;
  }

  function drawMonth(rows) {
    const g = {};
    rows.forEach(q => {
      const k = String(q.doc_date).slice(0, 7);
      const o = g[k] || (g[k] = { key: k, count: 0, value: 0, won: 0 });
      o.count++; o.value += q.subtotal; if (q.status === 'won') o.won += q.subtotal;
    });
    const arr = sortRows(Object.values(g), 'month');
    if (!arr.length) { $('panel').innerHTML = '<div class="empty">ไม่มีข้อมูล</div>'; return; }
    const max = Math.max(...arr.map(o => o.value)) || 1;
    $('panel').innerHTML = `<table class="grid"><thead><tr>${th('month', 'key', 'เดือน')}${th('month', 'count', 'จำนวนใบ', 'r')}
      ${th('month', 'value', 'มูลค่าเสนอ (ก่อน VAT)', 'r')}<th style="width:35%"></th>${th('month', 'won', 'ได้งาน', 'r')}</tr></thead><tbody>
      ${arr.map(o => `<tr><td>${MONTHS[+o.key.slice(5) - 1]} ${o.key.slice(0, 4)}</td><td class="r">${o.count}</td><td class="r">${money(o.value)}</td>
        <td><div class="bar-mini"><i style="width:${(o.value / max * 100).toFixed(1)}%"></i></div></td><td class="r">${o.won ? money(o.won) : '-'}</td></tr>`).join('')}
      </tbody></table>`;
  }

  function setTab(t, silent) {
    tab = t;
    sessionStorage.setItem('qt_tab', t);
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    if (!silent) draw();
  }

  // ---------- events ----------
  $('tabs').addEventListener('click', e => { if (e.target.dataset.t) setTab(e.target.dataset.t); });
  ['f-month', 'f-owner', 'f-status'].forEach(id => $(id).addEventListener('change', draw));
  $('f-q').addEventListener('input', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });
  $('f-year').addEventListener('change', () => load(Number($('f-year').value)));
  $('b-reload').onclick = () => load(Number($('f-year').value));

  $('panel').addEventListener('click', e => {
    const h = e.target.closest('th[data-sort]');
    if (h) {
      const s = sort[tab];
      sort[tab] = [h.dataset.sort, s[0] === h.dataset.sort ? -s[1] : (['doc_no', 'doc_date', 'name', 'customer_name', 'owner_name', 'who', 'key', 'status'].includes(h.dataset.sort) ? 1 : -1)];
      draw(); return;
    }
    const a = e.target.closest('[data-search]');
    if (a) { e.preventDefault(); $('f-q').value = a.dataset.search; setTab('list'); }
  });

  $('panel').addEventListener('change', async e => {
    const s = e.target.closest('select.st');
    if (!s) return;
    const q = all.find(x => x.doc_no === s.dataset.doc);
    const prev = q.status;
    const r = await Api.call('setStatus', { doc_no: q.doc_no, status: s.value }, { label: 'กำลังบันทึกสถานะ...' });
    if (!r.success) { s.value = prev; UI.alert(r.message); return; }
    q.status = s.value; s.className = 'st st-' + s.value;
    UI.toast(`${q.doc_no} → ${ST[q.status]}`);
    draw();
  });

  load(new Date().getFullYear());
})();
