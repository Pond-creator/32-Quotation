// ============================================================
//  รายการใบเสนอราคา + รายงาน (ลูกค้า / เซลล์ / รายเดือน)
//  เซลล์เห็นเฉพาะใบของตัวเอง · ผู้ดูแลและผู้ดูเห็นทั้งหมด (ตัดสิทธิ์ที่หลังบ้าน)
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view', 'manager']);
  if (!user) return;

  const $ = id => document.getElementById(id);
  const ST = { open: 'รอลูกค้าตอบ', won: 'ได้งาน', lost: 'ไม่ได้งาน', cancel: 'ยกเลิก' };
  const pool = {};           // ข้อมูลที่โหลดแล้วแยกตามปี (ใช้กับกระดิ่ง)
  let prevAsked = false;
  const stTxt = (q, k) => k === 'open' && q.appr === 'wait' ? 'รอ Manager' : ST[k] || k;      // ยังไม่อนุมัติ = ยังไม่ถึงมือลูกค้า
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const money = Doc.money;
  const money0 = n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  // ---------- กราฟ (SVG ล้วน ไม่โหลดไลบรารี) ----------
  const NONE = '(ยังไม่ระบุ)';
  const PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'], OTHER = '#9aa5b5', TOP = 6;
  const pct = (v, t) => t ? (v / t * 100) : 0;
  const pctTxt = p => (p >= 10 || p === 0 ? Math.round(p) : p.toFixed(1)) + '%';
  const short = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(Math.round(n));
  // สีติดตัวกลุ่ม (เรียงจากยอดทั้งปีที่โหลดมา ไม่ใช่ตามตัวกรอง) → เปลี่ยนเดือน/สถานะ สีไม่สลับ
  function colorMap(keyFn) {
    const g = {};
    all.filter(q => q.status !== 'cancel').forEach(q => { const k = keyFn(q) || '-'; g[k] = (g[k] || 0) + q.subtotal; });
    const m = {};
    let i = 0;
    Object.keys(g).sort((a, b) => g[b] - g[a]).forEach(k => m[k] = k === NONE ? '#c3cad5' : i < TOP ? PAL[i++] : OTHER);   // ยังไม่ระบุ = เทา ไม่กินสี
    return m;
  }
  // โดนัทสัดส่วนมูลค่าเสนอ · 6 อันดับแรก + อื่นๆ
  // o (ไม่บังคับ): fixed = เรียงตามที่ส่งมา · sub/unit = คำอธิบาย/หน่วย · center = ตัวเลขกลางวง
  function donut(arr, colors, title, o = {}) {
    const total = arr.reduce((s, o) => s + o.value, 0);
    if (!total) return '';
    const sorted = o.fixed ? arr.filter(x => x.value) : [...arr].sort((a, b) => b.value - a.value);
    const val = sg => o.unit ? `${money0(sg.value)} ${o.unit}` : `${money0(sg.value)} บาท · ${sg.count} ใบ`;
    const top = sorted.filter(o => colors[o.key] && colors[o.key] !== OTHER).slice(0, TOP);
    const rest = sorted.filter(o => !top.includes(o));
    const segs = top.map(o => ({ name: o.name, value: o.value, count: o.count, color: colors[o.key] }));
    if (rest.length) segs.push({ name: `อื่นๆ (${rest.length})`, value: rest.reduce((s, o) => s + o.value, 0), count: rest.reduce((s, o) => s + o.count, 0), color: OTHER });
    const R = 80, r = 50, C = 100;
    let a0 = -Math.PI / 2;
    const pt = (a, rad) => [(C + rad * Math.cos(a)).toFixed(2), (C + rad * Math.sin(a)).toFixed(2)];
    const paths = segs.map(sg => {
      const f = sg.value / total, a1 = a0 + f * Math.PI * 2, big = f > 0.5 ? 1 : 0, mid = (a0 + a1) / 2;
      const d = f >= 0.9999
        ? `M${C} ${C - R}A${R} ${R} 0 1 1 ${C - 0.01} ${C - R}L${C - 0.01} ${C - r}A${r} ${r} 0 1 0 ${C} ${C - r}Z`
        : `M${pt(a0, R)}A${R} ${R} 0 ${big} 1 ${pt(a1, R)}L${pt(a1, r)}A${r} ${r} 0 ${big} 0 ${pt(a0, r)}Z`;
      const lp = pt(mid, (R + r) / 2), p = f * 100;
      const tip = `${esc(sg.name)}<br><b>${pctTxt(p)}</b> · ${val(sg)}`;
      a0 = a1;
      return `<path d="${d}" fill="${sg.color}" stroke="#fff" stroke-width="2" data-tip="${tip}"/>` +
        (p >= 6 ? `<text x="${lp[0]}" y="${lp[1]}" class="dl">${pctTxt(p)}</text>` : '');
    }).join('');
    return `<div class="viz"><div class="viz-h">🍩 ${title} <span class="mut">· ${o.sub || 'สัดส่วนมูลค่าเสนอ (ก่อน VAT)'}</span></div><div class="viz-b">
      <svg viewBox="0 0 200 200" class="donut" role="img" aria-label="${title}">${paths}
        <text x="100" y="96" class="c1">${o.unit ? money0(total) : short(total)}</text><text x="100" y="114" class="c2">${o.unit || 'บาท'}</text></svg>
      <ul class="lgd">${segs.map(sg => `<li data-tip="${esc(sg.name)}<br>${val(sg)}"><i style="background:${sg.color}"></i><span class="n">${esc(sg.name)}</span>${o.unit ? `<span class="mut">${val(sg)}</span>` : ''}<b>${pctTxt(pct(sg.value, total))}</b></li>`).join('')}</ul>
    </div></div>`;
  }
  // กราฟแท่งรายเดือน: แท่งอ่อน = มูลค่าเสนอ · ส่วนเข้ม = ได้งาน
  function monthBars(list) {
    if (!list.length) return '';
    const max = Math.max(...list.map(o => o.value)) || 1, W = 640, H = 210, top = 22, base = 180, n = list.length;
    const slot = W / n, bw = Math.min(44, slot * 0.62);
    const bars = list.map((o, i) => {
      const x = i * slot + (slot - bw) / 2, h = Math.max(o.value ? 2 : 0, (o.value / max) * (base - top)), hw = (o.won / max) * (base - top);
      const rr = Math.min(4, bw / 2, h / 2);
      const bar = (y, hh, cls) => hh > 0 ? `<path class="${cls}" d="M${x} ${base}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + bw - rr}Q${x + bw} ${y} ${x + bw} ${y + rr}V${base}Z"/>` : '';
      const tip = `${MONTHS[+o.key.slice(5) - 1]} ${o.key.slice(0, 4)}<br>เสนอ <b>${money0(o.value)}</b> บาท · ${o.count} ใบ<br>ได้งาน <b>${money0(o.won)}</b> บาท (${pctTxt(pct(o.won, o.value))})`;
      return `<g data-tip="${tip}"><rect x="${i * slot}" y="0" width="${slot}" height="${H}" fill="transparent"/>${bar(base - h, h, 'b-all')}${bar(base - hw, Math.min(hw, h), 'b-won')}
        ${o.value ? `<text x="${x + bw / 2}" y="${base - h - 5}" class="vl">${short(o.value)}</text>` : ''}
        <text x="${x + bw / 2}" y="${base + 16}" class="xl">${MONTHS[+o.key.slice(5) - 1]}${n > 12 ? o.key.slice(2, 4) : ''}</text></g>`;
    }).join('');
    return `<div class="viz"><div class="viz-h">📊 มูลค่าเสนอรายเดือน <span class="lgd-in"><i class="b-all"></i>เสนอทั้งหมด <i class="b-won"></i>ได้งาน</span></div>
      <svg viewBox="0 0 ${W} ${H}" class="mbars" role="img" aria-label="มูลค่าเสนอรายเดือน"><line x1="0" x2="${W}" y1="${base}" y2="${base}" class="ax"/>${bars}</svg></div>`;
  }
  const LATE = 7;            // อนุมัติแล้ว/ส่งลูกค้าแล้ว รอผลครบกี่วัน = ควรโทรตาม
  let why = null;            // รายการเหตุผลจากหลังบ้าน (v32+) · null = หลังบ้านยังไม่ Deploy → ไม่ถามเหตุผล
  const isLate = q => q.wd >= LATE;
  let all = [], pm = null, pmKey = null, tab = 'list', sort = { list: ['doc_no', -1], cust: ['value', -1], sales: ['value', -1], ind: ['value', -1], month: ['key', 1] };

  MONTHS.forEach((m, i) => $('f-month').insertAdjacentHTML('beforeend', `<option value="${i + 1}">${m}</option>`));
  if (user.role === 'sales') {     // เซลล์เห็นเฉพาะใบตัวเอง → ไม่ต้องมีตัวกรอง/สรุปตามเซลล์
    $('f-owner').style.display = 'none';
    document.querySelector('#tabs [data-t="sales"]').remove();
  }
  let savedTab = sessionStorage.getItem('qt_tab');
  if (savedTab && !document.querySelector(`#tabs [data-t="${savedTab}"]`)) savedTab = 'list';
  if (savedTab) setTab(savedTab, true);

  async function load(year, fresh) {
    const same = () => !$('f-year').options.length || (Number($('f-year').value) || 0) === (Number(year) || 0);   // เปลี่ยนปีไปแล้ว → ไม่เอาข้อมูลปีเก่ามาทับ
    applyList(await Api.call('listQuotes', { year: year || '' }, { label: 'กำลังโหลดรายการ...', cache: true, fresh, onFresh: r => { if (same()) applyList(r, year); } }), year);
  }
  // กดปุ่ม รออนุมัติ/อนุมัติแล้ว → กรองจากที่มีให้เห็นทันที แล้วดึงของล่าสุดจากระบบมาแทน
  let pullN = 0, pulling = false, pulledAt = '';
  async function pullAppr() {
    const n = ++pullN, y = Number($('f-year').value) || '';
    pulling = true; draw();
    const r = await Api.call('listQuotes', { year: y }, { silent: true, cache: true, fresh: true });
    if (n !== pullN) return;                                             // กดซ้ำ/กดอีกปุ่มแล้ว → ใช้ผลรอบล่าสุดเท่านั้น
    pulling = false;
    if (!r.success) { draw(); UI.toast('ดึงข้อมูลล่าสุดไม่ได้ — แสดงข้อมูลเดิมไปก่อน'); return; }
    if ((Number($('f-year').value) || '') !== y) { draw(); return; }     // เปลี่ยนปีไปแล้ว
    pulledAt = new Date().toTimeString().slice(0, 5).replace(':', '.');
    applyList(r, y);
  }
  function applyWd() {
    // wd = รอผลมากี่วัน: นับจากวันที่ Manager อนุมัติ (ใบก่อนขึ้นระบบ = วันที่ในใบ) · -1 = ไม่ได้รอผล/ยังไม่อนุมัติ
    all.forEach(q => {
      const t = new Date(String((q.appr === 'ok' && q.approved_at) || q.doc_date || '').replace(' ', 'T')).getTime();
      q.wd = q.status === 'open' && q.appr !== 'wait' && t ? Math.max(0, Math.floor((Date.now() - t) / 864e5)) : -1;
    });
  }
  function applyList(r, year) {
    if (!r.success) { $('panel').innerHTML = `<div class="empty">${esc(r.message)}</div>`; return; }
    all = r.quotes; why = r.why || null;
    const py = Number(year) || 0;
    if (py) delete pool[0];                      // ข้อมูลรายปีที่เพิ่งมาใหม่กว่าชุด "ทุกปี"
    pool[py] = all;
    all.forEach(q => q.act = String((q.appr === 'ok' && q.approved_at) || q.saved_at || q.updated_at || q.created_at || ''));   // เวลาล่าสุดของใบ
    applyWd();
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
    const inds = [...new Set(all.map(q => q.industry).filter(Boolean))].sort((a, b) => ((Doc.IND.indexOf(a) + 1 || 99) - (Doc.IND.indexOf(b) + 1 || 99)) || a.localeCompare(b, 'th'));
    const fi = $('f-ind'), keepI = fi.value;
    fi.innerHTML = '<option value="">ทุกประเภทธุรกิจ</option>' + inds.map(o => `<option>${esc(o)}</option>`).join('') + '<option value="-">(ยังไม่ระบุ)</option>';
    fi.value = inds.includes(keepI) || keepI === '-' ? keepI : '';
    draw();
  }

  function filtered(anyStatus) {
    const m = $('f-month').value, o = $('f-owner').value, s = anyStatus ? '' : $('f-status').value, ind = $('f-ind').value;
    const words = $('f-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter(q => {
      if (s === 'late' ? !isLate(q) : s === 'appr' || s === 'approk' ? (q.appr !== (s === 'appr' ? 'wait' : 'ok') || q.status === 'cancel') : s ? q.status !== s || (s === 'open' && q.appr === 'wait') : q.status === 'cancel') return false;
      if (m && Number(String(q.doc_date).slice(5, 7)) !== Number(m)) return false;
      if (o && q.owner_name !== o) return false;
      if (ind && (q.industry || '-') !== ind) return false;
      if (words.length) {
        const hay = [q.doc_no, q.customer_name, q.tax_id, q.contact, q.items_text, q.owner_name, q.industry].join(' ').toLowerCase();
        if (!words.every(w => hay.includes(w))) return false;
      }
      return true;
    });
  }

  // 🔔 กระดิ่ง: ใช้ปีปัจจุบันเสมอ แม้จอเลือกดูปีเก่า · ม.ค.-ก.พ. รวมใบปีก่อนที่อาจยังค้างอนุมัติ (ดึงเงียบๆ ครั้งเดียว)
  function bell() {
    if (user.role === 'view') return;
    const y = new Date().getFullYear(), list = pool[0] || [...(pool[y] || []), ...(pool[y - 1] || [])];
    if (pool[0] || pool[y]) Bell.set(user, list);
    if (!pool[0] && pool[y] && !pool[y - 1] && !prevAsked && new Date().getMonth() < 2) {
      prevAsked = true;
      Api.call('listQuotes', { year: y - 1 }, { silent: true, cache: true }).then(r => { if (r.success && !pool[y - 1]) { pool[y - 1] = r.quotes; bell(); } });
    }
  }

  function draw() {
    bell();
    const rows = filtered();
    // การ์ดสรุป
    const sum = (arr, k) => arr.reduce((s, q) => s + (Number(q[k]) || 0), 0);
    const won = rows.filter(q => q.status === 'won');
    const custs = new Set(rows.map(q => (q.tax_id || q.customer_name).trim()));
    // ตัวเลขอนุมัติ: ตามปี/เดือน/เซลล์ที่เลือก แต่ไม่ขึ้นกับช่องสถานะ → กดกรองแล้วเลขไม่เปลี่ยน
    const base = filtered(true), fs = $('f-status').value;
    const waitN = base.filter(q => q.appr === 'wait').length, okN = base.filter(q => q.appr === 'ok').length, preN = base.filter(q => q.appr === 'pre').length;
    const lateQ = base.filter(isLate), openN = base.filter(q => q.status === 'open' && q.appr !== 'wait').length;
    const on = k => fs === k ? ' on' : '';
    const revN = rows.reduce((t, q) => t + (Number(q.rev_no) || 0), 0);
    $('cards').innerHTML = `
      <div class="card${fs ? ' flt' : ''}"${fs ? ' data-f=""' : ''} title="${fs ? 'กดเพื่อดูทุกใบ · ' : ''}ใบที่แก้หลังจบงาน (rev) นับเป็นฉบับเพิ่ม"><div class="k">ใบเสนอราคา${fs ? '<b class="go">↩ ดูทั้งหมด</b>' : ''}</div><div class="v">${rows.length.toLocaleString()} ใบ</div><div class="s">รวม rev ${(rows.length + revN).toLocaleString()} ฉบับ · ${custs.size} ลูกค้า</div></div>
      <div class="card"><div class="k">มูลค่าที่เสนอ (ก่อน VAT)</div><div class="v">${money0(sum(rows, 'subtotal'))}</div><div class="s">รวม VAT ${money0(sum(rows, 'total'))} บาท</div></div>
      <div class="card flt${on('won')}" data-f="won" title="กดเพื่อดูเฉพาะใบที่ได้งาน · กดซ้ำ = ดูทั้งหมด"><div class="k">ได้งาน<b class="go">${fs === 'won' ? '✓ กำลังดู' : 'กดดู ›'}</b></div><div class="v" style="color:var(--ok)">${money0(sum(won, 'subtotal'))}</div><div class="s">${won.length} ใบ (ก่อน VAT)</div></div>
      <div class="card${waitN ? ' appr-card' : ''}"><div class="k">Manager อนุมัติ</div>
        <button class="num-pick${on('appr')}" data-f="appr" title="กดดูเฉพาะใบที่รออนุมัติ · กดซ้ำ = ดูทั้งหมด"><span>🟠 รออนุมัติ</span><b>${waitN}</b></button>
        <button class="num-pick ok${on('approk')}" data-f="approk" title="กดดูเฉพาะใบที่อนุมัติแล้ว · กดซ้ำ = ดูทั้งหมด"><span>🟢 อนุมัติแล้ว</span><b>${okN}</b></button><div class="s">${pulling ? '⏳ กำลังดึงข้อมูลล่าสุด...' : pulledAt && (fs === 'appr' || fs === 'approk') ? `✓ ข้อมูลล่าสุด ${pulledAt} น.` : waitN ? (Auth.approver(user) ? 'กดดูใบที่รอ แล้วเปิดเซ็นอนุมัติ' : 'อนุมัติแล้วถึงพิมพ์ส่งลูกค้าได้') : 'ไม่มีใบค้างอนุมัติ'}${preN ? ` · ก่อนขึ้นระบบ ${preN}` : ''}</div></div>
      <div class="card flt${lateQ.length ? ' late' : ''}${on('late')}" data-f="late" title="อนุมัติแล้ว แต่ลูกค้ายังไม่ตอบ ครบ ${LATE} วันขึ้นไป · กดดูว่าควรโทรตามใบไหน · กดซ้ำ = ดูทั้งหมด"><div class="k">⏰ รอลูกค้าตอบเกิน ${LATE} วัน<b class="go">${fs === 'late' ? '✓ ดูอยู่' : 'กดดู ›'}</b></div><div class="v">${lateQ.length} ใบ</div><div class="s">${lateQ.length ? `ควรโทรตาม · ${money0(sum(lateQ, 'subtotal'))} บาท` : 'ไม่มีใบค้างนาน 👍'} · รอลูกค้าตอบทั้งหมด ${openN}</div></div>`;

    // การ์ด = ปุ่มกรอง: กดเลือก · กดซ้ำหรือกด "ใบเสนอราคา" = กลับมาดูทั้งหมด
    $('cards').querySelectorAll('[data-f]').forEach(c => c.onclick = () => {
      const k = c.dataset.f === fs ? '' : c.dataset.f, ap = k === 'appr' || k === 'approk';
      $('f-status').value = k;
      if (ap) sort.list = ['act', -1];                                   // ใบที่เพิ่งบันทึก/เพิ่งอนุมัติ อยู่บนสุด
      else if (k === 'late') sort.list = ['wd', -1];                     // รอนานสุดอยู่บน
      else if (sort.list[0] === 'act' || sort.list[0] === 'wd') sort.list = ['doc_no', -1];
      setTab('list');
      if (ap) pullAppr();
    });
    if (tab === 'list') drawList(rows);
    if (tab === 'cust') drawGroup(rows, q => (q.tax_id || q.customer_name).trim(), 'ลูกค้า', q => q.customer_name, true);
    if (tab === 'sales') drawGroup(rows, q => q.owner_name, 'เซลล์', q => q.owner_name, false);
    if (tab === 'ind') drawGroup(rows, q => q.industry || '(ยังไม่ระบุ)', 'ประเภทธุรกิจ', q => q.industry || '(ยังไม่ระบุ)', false, 'ind');
    if (tab === 'month') drawMonth(rows);
    if (tab === 'why') drawWhy();
    if (tab === 'real') drawReal(rows);
  }

  // ---------- เทียบยอดขายจริง (ดึงจากชีต Premium UP แบบอ่านอย่างเดียว) ----------
  async function loadReal(refresh) {
    const y = Number($('f-year').value) || 0;
    const apply = r => { if ((Number($('f-year').value) || 0) !== y) return; pm = r; pmKey = y; if (tab === 'real') draw(); };
    apply(await Api.call('salesMatch', { year: y, refresh: !!refresh }, { label: 'กำลังดึงยอดขายจริงจาก Premium UP...', cache: true, onFresh: apply }));
  }

  // กราฟความสำเร็จต่อเซลล์: (1) % ปิดการขาย (2) ยอดขายจริงที่มาจากใบเสนอราคา เทียบยอดขายทั้งหมด
  function chartsHtml(arr, vtxt) {
    const xs = arr.filter(x => x.qn || x.sv);
    if (!xs.length) return '';
    const mil = v => v >= 1e6 ? (v / 1e6).toFixed(2) + ' ล้าน' : money0(v);
    const lab = x => `<div class="cb-lab"><b>${esc(x.code || '-')}</b> <span class="mut">${esc(x.name)}</span></div>`;
    const c1 = xs.slice().sort((a, b) => (b.qn ? b.mn / b.qn : -1) - (a.qn ? a.mn / a.qn : -1)).map(x => {
      const p = x.qn ? Math.round(x.mn * 100 / x.qn) : 0;
      return `<div class="cb-row" title="${esc(x.code)}: ขายได้ ${x.mn} จาก ${x.qn} ใบ">${lab(x)}
        <div class="cb-track"><div class="cb-fill" style="width:${Math.max(p, x.mn ? 1 : 0)}%"></div></div>
        <div class="cb-val"><b>${x.qn ? p + '%' : '-'}</b> <span class="mut">${x.mn}/${x.qn} ใบ</span></div></div>`;
    }).join('');
    const max = Math.max(...xs.map(x => x.sv), 1);
    const c2 = xs.slice().sort((a, b) => b.sv - a.sv).map(x => {
      const fq = x.mv + x.rv, w = x.sv / max * 100, wf = x.sv ? Math.min(fq / x.sv, 1) * w : 0;
      return `<div class="cb-row" title="${esc(x.code)}: จากใบเสนอราคา ${money0(fq)} / ยอดขายจริง ${money0(x.sv)} (${vtxt})">${lab(x)}
        <div class="cb-track cb-plain"><div class="cb-seg">${wf ? `<div class="cb-fill" style="width:${wf}%"></div>` : ''}${w - wf > 0.3 ? `<div class="cb-rest" style="width:${w - wf}%"></div>` : ''}</div></div>
        <div class="cb-val"><b>${x.sv ? Math.round(fq * 100 / x.sv) + '%' : '-'}</b> <span class="mut">${mil(fq)} / ${mil(x.sv)}</span></div></div>`;
    }).join('');
    return `<div class="charts">
      <div class="chart-card"><h4>🎯 % ปิดการขาย <span class="mut">ใบที่ขายได้ ÷ ใบที่เสนอ</span></h4>${c1}</div>
      <div class="chart-card"><h4>💰 ยอดขายจริงที่มาจากใบเสนอราคา <span class="mut">(${vtxt})</span></h4>${c2}
        <div class="cb-legend"><span><i class="cb-fill"></i> มาจากใบเสนอราคา (รวมสั่งซ้ำ)</span><span><i class="cb-rest"></i> ขายโดยไม่มีใบในระบบ</span></div></div>
    </div>`;
  }

  function drawReal(rows) {
    const y = Number($('f-year').value) || 0;
    if (pmKey !== y) { $('panel').innerHTML = '<div class="empty">กำลังโหลด...</div>'; loadReal(); return; }
    if (!pm.success) { $('panel').innerHTML = `<div class="empty">${esc(pm.message)}</div>`; return; }
    const m = $('f-month').value, o = $('f-owner').value;
    const nameOf = c => pm.names[c] || c || 'ไม่ระบุ';
    const sales = pm.sales.filter(s => (!m || Number(s.date.slice(5, 7)) === Number(m)) && (!o || nameOf(s.code) === o));
    const canEdit = q => user.role === 'admin' || (user.role === 'sales' && String(q.owner_id) === String(user.id));
    const pct = (a, b) => b ? Math.round(a * 100 / b) + '%' : '-';
    const matched = rows.filter(q => pm.matches[q.doc_no]);
    // สลับ ก่อน VAT / รวม VAT (จำค่าไว้)
    const vat = sessionStorage.getItem('qt_vat') === '1';
    const vtxt = vat ? 'รวม VAT' : 'ก่อน VAT';
    const QV = q => vat ? q.total : q.subtotal;
    const SV = s => vat ? (s.total || s.value * 1.07) : s.value;
    const bySo = {}; pm.sales.forEach(s => bySo[s.so] = s);
    const MV = mt => vat ? ((bySo[mt.so] && bySo[mt.so].total) || mt.value * 1.07) : mt.value;

    // 1) ตารางต่อเซลล์
    const g = {};
    const RP = pm.repeats || {};
    const RV = r => vat ? ((bySo[r.so] && bySo[r.so].total) || r.value * 1.07) : r.value;
    const G = c => g[c] || (g[c] = { code: c, name: nameOf(c), qn: 0, qv: 0, mn: 0, mv: 0, rn: 0, rv: 0, sn: 0, sv: 0 });
    rows.forEach(q => { const x = G(q.sale_code || ''); x.qn++; x.qv += QV(q); const mt = pm.matches[q.doc_no]; if (mt) { x.mn++; x.mv += MV(mt); }
      (RP[q.doc_no] || []).forEach(r => { x.rn++; x.rv += RV(r); }); });
    sales.forEach(s => { const x = G(s.code); x.sn++; x.sv += SV(s); });
    const arr = Object.values(g).sort((a, b) => b.sv - a.sv || b.qv - a.qv);
    const T = arr.reduce((t, x) => { ['qn', 'qv', 'mn', 'mv', 'rn', 'rv', 'sn', 'sv'].forEach(k => t[k] += x[k]); return t; }, { qn: 0, qv: 0, mn: 0, mv: 0, rn: 0, rv: 0, sn: 0, sv: 0 });
    let h = `<div class="vat-sw"><button class="btn btn-sm${vat ? '' : ' btn-primary'}" data-vat="0">ก่อน VAT</button><button class="btn btn-sm${vat ? ' btn-primary' : ''}" data-vat="1">รวม VAT</button></div>
      ${chartsHtml(arr, vtxt)}
      <h3 class="sec">สรุปต่อเซลล์ <span class="mut">(ยอด${vtxt} · ยอดขายจริงจากชีต Premium UP)</span></h3>
      <table class="grid"><thead><tr><th>เซลล์</th><th class="r">ใบเสนอราคา</th><th class="r">มูลค่าเสนอ</th>
      <th class="r">ใบที่ขายได้จริง</th><th class="r">% ปิดการขาย</th><th class="r">ยอดขายจากใบเสนอราคา</th><th class="r">+ สั่งซ้ำ</th><th class="r">รวมยอดจากลูกค้าที่มีใบ</th>
      <th class="r">ยอดขายจริงทั้งหมด</th><th class="r">ออเดอร์จริง</th></tr></thead><tbody>
      ${arr.map(x => `<tr><td>${x.code ? `<b>${esc(x.code)}</b> · ` : ''}${esc(x.name)}</td><td class="r">${x.qn}</td><td class="r">${money0(x.qv)}</td>
        <td class="r">${x.mn}</td><td class="r"><b>${pct(x.mn, x.qn)}</b></td><td class="r">${money0(x.mv)}</td><td class="r">${x.rn ? money0(x.rv) + ` <span class="mut">(${x.rn})</span>` : '-'}</td>
        <td class="r"><b>${money0(x.mv + x.rv)}</b> <span class="mut">${pct(x.mv + x.rv, x.sv)}</span></td>
        <td class="r" style="color:var(--ok)"><b>${money0(x.sv)}</b></td><td class="r">${x.sn}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>รวม</td><td class="r">${T.qn}</td><td class="r">${money0(T.qv)}</td><td class="r">${T.mn}</td>
      <td class="r">${pct(T.mn, T.qn)}</td><td class="r">${money0(T.mv)}</td><td class="r">${money0(T.rv)}</td><td class="r">${money0(T.mv + T.rv)} <span class="mut">${pct(T.mv + T.rv, T.sv)}</span></td><td class="r">${money0(T.sv)}</td><td class="r">${T.sn}</td></tr></tfoot></table>
      <p class="mut note">ยอดขายจริงทั้งหมด = ทุกออเดอร์ในชีตยอดขาย (รวมที่ไม่ได้ออกใบเสนอราคาในระบบนี้) · ใบที่ขายได้จริง = ใบที่จับคู่กับ SO ได้ (ยืนยันแล้ว + รอยืนยัน) · สั่งซ้ำ = SO อื่นของลูกค้า+เซลล์เดียวกัน ที่ขายภายใน 365 วันหลังออกใบ (นับเข้ากับใบล่าสุด) · 1 SO นับครั้งเดียว ไม่ซ้ำ</p>`;

    // 2) คู่ใบเสนอราคา ↔ ยอดขายจริง
    const wait = matched.filter(q => !pm.matches[q.doc_no].confirmed), ok = matched.filter(q => pm.matches[q.doc_no].confirmed);
    const pair = (q, confirmed) => {
      const mt = pm.matches[q.doc_no], qv = QV(q), mv = MV(mt), diff = qv ? (mv - qv) / qv * 100 : 0;
      const dcol = Math.abs(diff) < 1 ? 'var(--mut)' : diff < 0 ? 'var(--warn)' : 'var(--ok)';
      return `<tr><td class="nowrap"><a href="quote.html?doc=${encodeURIComponent(q.doc_no)}"><b>${esc(q.doc_no)}</b></a><div class="mut">${Doc.dmy(q.doc_date)}</div></td>
        <td>${esc(q.customer_name)}</td><td class="r">${money(qv)}</td>
        <td class="nowrap"><b>${esc(mt.so)}</b><div class="mut">${Doc.dmy(mt.date)}</div></td><td>${esc(mt.cust)}</td>
        <td class="r">${money(mv)}</td><td class="r" style="color:${dcol}">${diff > 0 ? '+' : ''}${diff.toFixed(1)}%</td>
        <td class="nowrap">${!canEdit(q) ? '' : confirmed
          ? `<button class="btn btn-sm" data-sale="unlink" data-doc="${esc(q.doc_no)}" title="ยกเลิกการจับคู่">↩︎</button>`
          : `<button class="btn btn-sm btn-primary" data-sale="ok" data-doc="${esc(q.doc_no)}" data-so="${esc(mt.so)}">✓ ใช่</button>
             <button class="btn btn-sm" data-sale="reject" data-doc="${esc(q.doc_no)}" data-so="${esc(mt.so)}">✗ ไม่ใช่</button>`}</td></tr>`;
    };
    const head = `<thead><tr><th>ใบเสนอราคา</th><th>ลูกค้า</th><th class="r">เสนอ (${vtxt})</th><th>SO</th><th>ลูกค้าในชีตยอดขาย</th>
      <th class="r">ขายจริง (${vtxt})</th><th class="r">ต่างจากที่เสนอ</th><th></th></tr></thead>`;
    const near = q => { const mt = pm.matches[q.doc_no]; return q.subtotal ? Math.abs(mt.value - q.subtotal) / q.subtotal <= 0.3 : false; };
    const nearN = wait.filter(near).length;
    if (wait.length) h += `<h3 class="sec">🔎 ระบบพบยอดขายที่น่าจะมาจากใบเสนอราคา — รอยืนยัน (${wait.length})
      ${user.role === 'admin' && nearN ? `<button class="btn btn-sm btn-primary" id="b-okall" style="margin-left:8px">✓ ยืนยันทั้งหมดที่ยอดใกล้เคียง (${nearN})</button>` : ''}</h3>
      <table class="grid">${head}<tbody>${wait.map(q => pair(q, false)).join('')}</tbody></table>
      <p class="mut note">จับคู่จาก: ชื่อลูกค้าตรงกัน + รหัสเซลล์ตรงกัน + ขายภายใน 180 วันหลังออกใบ · กด "ใช่" = ใบนี้เป็น "ได้งาน" และผูกกับ SO</p>`;
    const rq = rows.filter(q => RP[q.doc_no]);
    if (rq.length) h += `<h3 class="sec">🔁 ลูกค้าสั่งซ้ำ (${rq.reduce((n, q) => n + RP[q.doc_no].length, 0)} SO)</h3>
      <table class="grid"><thead><tr><th>ใบเสนอราคาล่าสุด</th><th>ลูกค้า</th><th>SO ที่สั่งซ้ำ</th><th class="r">ยอดรวม (${vtxt})</th></tr></thead><tbody>
      ${rq.map(q => `<tr><td class="nowrap"><a href="quote.html?doc=${encodeURIComponent(q.doc_no)}"><b>${esc(q.doc_no)}</b></a><div class="mut">${Doc.dmy(q.doc_date)}</div></td>
        <td>${esc(q.customer_name)}</td><td>${RP[q.doc_no].map(r => `${esc(r.so)} <span class="mut">${Doc.dmy(r.date)} · ${money0(RV(r))}</span>`).join('<br>')}</td>
        <td class="r"><b>${money0(RP[q.doc_no].reduce((t, r) => t + RV(r), 0))}</b></td></tr>`).join('')}</tbody></table>`;
    if (ok.length) h += `<h3 class="sec">✅ ยืนยันแล้ว (${ok.length})</h3><table class="grid">${head}<tbody>${ok.map(q => pair(q, true)).join('')}</tbody></table>`;

    // 3) ใบที่ยังไม่พบยอดขาย เกิน 30 วัน → ควรติดตาม
    const today = new Date().toISOString().slice(0, 10);
    const age = q => Math.round((new Date(today) - new Date(q.doc_date)) / 86400000);
    const follow = rows.filter(q => q.status === 'open' && !pm.matches[q.doc_no] && !RP[q.doc_no] && age(q) > 30).sort((a, b) => age(b) - age(a));
    if (follow.length) h += `<h3 class="sec">⏳ ยังไม่พบยอดขาย เกิน 30 วัน — ควรติดตาม (${follow.length})</h3>
      <table class="grid"><thead><tr><th>ใบเสนอราคา</th><th>ลูกค้า</th><th>ผู้ติดต่อ</th><th>เซลล์</th><th class="r">เสนอ (${vtxt})</th><th class="r">ผ่านมา</th><th></th></tr></thead><tbody>
      ${follow.map(q => `<tr><td class="nowrap"><a href="quote.html?doc=${encodeURIComponent(q.doc_no)}"><b>${esc(q.doc_no)}</b></a><div class="mut">${Doc.dmy(q.doc_date)}</div></td>
        <td>${esc(q.customer_name)}</td><td>${esc(q.contact || '')}${q.tel ? `<div class="mut">${esc(q.tel)}</div>` : ''}</td>
        <td class="nowrap">${q.sale_code ? `<b>${esc(q.sale_code)}</b> · ` : ''}${esc(q.owner_name)}</td><td class="r">${money(QV(q))}</td><td class="r">${age(q)} วัน</td>
        <td>${canEdit(q) ? `<button class="btn btn-sm" data-linkso="${esc(q.doc_no)}" data-code="${esc(q.sale_code || '')}">🔗 ใส่ SO</button>` : ''}</td></tr>`).join('')}
      </tbody></table>`;
    if (!rows.length && !sales.length) h = '<div class="empty">ไม่มีข้อมูลตามเงื่อนไขนี้</div>';
    $('panel').innerHTML = h;
    const okAll = $('b-okall');
    if (okAll) okAll.onclick = () => confirmAll(wait.filter(near), wait.length - nearN);
    $('panel').querySelectorAll('[data-linkso]').forEach(b => b.onclick = async () => {
      if (await UI.linkSO(b.dataset.linkso, '', b.dataset.code)) { await load(Number($('f-year').value)); await loadReal(); }
    });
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

  // ปุ่มใบลูกค้าเซ็น: นับเฉพาะไฟล์ของฉบับปัจจุบัน · มีแต่ของฉบับเก่า = ปุ่มแดง
  function signedBtn(q) {
    if (!q.signed || !q.signed.length) return '';
    const n = q.signed.filter(f => (Number(f.rev) || 0) === (Number(q.rev_no) || 0)).length;
    return n ? ` <button class="btn btn-sm att-btn" data-signed="${esc(q.doc_no)}" title="ดูใบที่ลูกค้าเซ็น · แนบเพิ่ม">📎 ใบลูกค้าเซ็น${n > 1 ? ` (${n})` : ''}</button>`
      : ` <button class="btn btn-sm att-btn old" data-signed="${esc(q.doc_no)}" title="ฉบับปัจจุบันลูกค้ายังไม่ได้เซ็น · กดดูใบเซ็นของฉบับเก่า">📎 ใบเซ็นฉบับเก่า</button>`;
  }
  // เหตุผลใต้สถานะ ไม่ได้งาน/ยกเลิก · เจ้าของใบกดเพื่อแก้/เติมได้
  function whyTag(q, can) {
    if (q.status !== 'lost' && q.status !== 'cancel') return '';
    if (!q.out_reason) return can && why ? `<div><button class="btn btn-sm why-miss" data-why="${esc(q.doc_no)}">⚠️ ใส่เหตุผล</button></div>` : '';
    const t = `${esc(q.out_reason)}${q.out_note ? ' 💬' : ''}`, tip = esc((q.out_note || q.out_reason) + (can ? ' · กดเพื่อแก้' : ''));
    return `<div>${can ? `<button class="tag why-tag" data-why="${esc(q.doc_no)}" title="${tip}">${t}</button>` : `<span class="tag why-tag" title="${tip}">${t}</span>`}</div>`;
  }
  // บันทึกสถานะที่ต้องมีเหตุผล · คืน true เมื่อบันทึกแล้ว
  async function saveReason(q, status) {
    let list = why, cur = q.status === status ? { reason: q.out_reason, note: q.out_note } : {};
    for (let i = 0; i < 3; i++) {
      let a = null;
      if (list) { a = await UI.askReason(Doc.docLabel(q), status, list[status], cur); if (!a) return false; }
      const r = await Api.call('setStatus', Object.assign({ doc_no: q.doc_no, status }, a || {}), { label: 'กำลังบันทึก...' });
      if (r.success) { q.status = status; q.wd = -1; q.out_reason = a ? a.reason : ''; q.out_note = a ? a.note : ''; UI.toast(`${q.doc_no} → ${ST[status]}${a ? ' · ' + a.reason : ''}`); return true; }
      if (r.code !== 'NEED_REASON' || !r.why) { UI.alert(r.message); return false; }
      list = why = r.why; cur = a || cur;                                // หลังบ้านเพิ่งอัปเดต → ถามเหตุผลแล้วบันทึกใหม่
    }
    return false;
  }
  // ---------- รายงาน: ทำไมไม่ได้งาน / ยกเลิก (ไม่ขึ้นกับช่องสถานะ ใช้ปี/เดือน/เซลล์/ประเภท/คำค้น) ----------
  function drawWhy() {
    const keep = $('f-status').value, pick = s => { $('f-status').value = s; const r = filtered(); $('f-status').value = keep; return r; };
    const lost = pick('lost'), can = pick('cancel');
    if (!lost.length && !can.length) { $('panel').innerHTML = '<div class="empty">ยังไม่มีใบที่ไม่ได้งานหรือยกเลิก ตามเงื่อนไขนี้</div>'; return; }
    const block = (rows, title, cls) => {
      const total = rows.reduce((s, q) => s + q.subtotal, 0);
      if (!rows.length) return `<h3 class="sec">${title} <span class="mut">— ไม่มี</span></h3>`;
      const g = {};
      rows.forEach(q => { const k = q.out_reason || ''; const o = g[k] || (g[k] = { k, n: 0, v: 0 }); o.n++; o.v += q.subtotal; });
      const arr = Object.values(g).sort((a, b) => !a.k - !b.k || b.n - a.n || b.v - a.v), max = Math.max(...arr.map(o => o.n));
      return `<h3 class="sec">${title} <span class="mut">${rows.length} ใบ · ${money0(total)} บาท (ก่อน VAT)</span></h3>
        <table class="grid"><thead><tr><th>เหตุผล</th><th class="r">จำนวนใบ</th><th class="r">สัดส่วน</th><th style="width:28%"></th><th class="r">มูลค่า (ก่อน VAT)</th></tr></thead><tbody>
        ${arr.map(o => `<tr${o.k ? '' : ' class="mut"'}><td>${o.k ? `<b>${esc(o.k)}</b>` : '(ยังไม่ใส่เหตุผล)'}</td><td class="r">${o.n}</td><td class="r"><b>${pctTxt(pct(o.n, rows.length))}</b></td>
          <td><div class="bar-mini ${cls}"><i style="width:${(o.n / max * 100).toFixed(1)}%"></i></div></td><td class="r">${money(o.v)}</td></tr>`).join('')}</tbody></table>`;
    };
    const rows = [...lost, ...can].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    $('panel').innerHTML = `<div class="why-rep">${block(lost, '📉 ไม่ได้งาน เพราะอะไร', 'bad')}${block(can, '🚫 ยกเลิก เพราะอะไร', 'gray')}
      <h3 class="sec">รายละเอียดทีละใบ <span class="mut">ล่าสุดอยู่บน</span></h3>
      <table class="grid"><thead><tr><th>เลขที่</th><th>ลูกค้า</th><th>เซลล์</th><th class="r">ก่อน VAT</th><th>สถานะ</th><th>เหตุผล</th><th>รายละเอียด</th></tr></thead><tbody>
      ${rows.map(q => `<tr><td class="nowrap"><a href="quote.html?doc=${encodeURIComponent(q.doc_no)}"><b>${esc(q.doc_no)}</b></a><div class="mut">${Doc.dmy(q.doc_date)}</div></td><td>${esc(q.customer_name)}</td>
        <td class="nowrap">${q.sale_code ? `<b>${esc(q.sale_code)}</b> · ` : ''}${esc(q.owner_name)}</td><td class="r">${money(q.subtotal)}</td><td class="nowrap"><span class="st st-${q.status}">${ST[q.status]}</span></td>
        <td>${whyTag(q, user.role === 'admin' || (user.role === 'sales' && String(q.owner_id) === String(user.id))) || '<span class="mut">-</span>'}</td><td>${esc(q.out_note || '')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  // ---------- ตารางรายการ: ปักหมุด + ซ่อนใบเก่า + แบ่งหน้า ----------
  // ปักบนเสมอ: รออนุมัติ → อนุมัติแล้วที่ยังรอลูกค้าตอบ → ที่เหลือ (อนุมัติแล้วแต่ปิดงานแล้ว = เรียงปกติ ไม่งั้นใบเก่าจะค้างบนทั้งหมด)
  // ซ่อนใบที่ไม่เคลื่อนไหวเกิน 30 วัน เฉพาะตอนดูปีปัจจุบันโดยไม่ได้เลือกเดือน/สถานะ/ค้นหา (เลือกเอง = อยากเห็นครบ) · การ์ดและรายงานนับครบทุกใบเหมือนเดิม
  const OLD_DAYS = 30, PER = 50;
  const pin = q => q.appr === 'wait' && q.status !== 'cancel' ? 0 : q.appr === 'ok' && q.status === 'open' ? 1 : 2;
  const lastMoveOf = q => Math.max(...(q.appr === 'pre' ? [q.doc_date] : [q.doc_date, q.saved_at, q.approved_at, q.updated_at]).map(v => v ? new Date(String(v).replace(' ', 'T')).getTime() || 0 : 0));
  const isOld = q => pin(q) === 2 && Date.now() - lastMoveOf(q) > OLD_DAYS * 864e5;
  function pagerHtml(page, pages) {
    if (pages < 2) return '';
    const show = [...new Set([1, page - 1, page, page + 1, pages])].filter(p => p >= 1 && p <= pages).sort((a, b) => a - b);
    return `<div class="pager"><button class="btn btn-sm" data-pg="${page - 1}"${page === 1 ? ' disabled' : ''}>‹ ก่อนหน้า</button>
      ${show.map((p, i) => `${i && p - show[i - 1] > 1 ? '<span class="mut">…</span>' : ''}<button class="btn btn-sm${p === page ? ' on' : ''}" data-pg="${p}"${p === page ? ' aria-current="page"' : ''}>${p}</button>`).join('')}
      <button class="btn btn-sm" data-pg="${page + 1}"${page === pages ? ' disabled' : ''}>ถัดไป ›</button></div>`;
  }
  let viewKey = '';
  const savePage = p => sessionStorage.setItem('qt_pg', JSON.stringify([viewKey, p]));      // กลับมาจากหน้าใบ = อยู่หน้าเดิม · เปลี่ยนตัวกรอง = กลับหน้า 1
  function drawList(found) {
    if (!found.length) { $('panel').innerHTML = '<div class="empty">ไม่มีใบเสนอราคาตามเงื่อนไขนี้</div>'; return; }
    const f = ['f-year', 'f-month', 'f-owner', 'f-ind', 'f-status', 'f-q'].map(k => $(k).value.trim());
    const canHide = Number(f[0]) === new Date().getFullYear() && !f[1] && !f[4] && !f[5];
    const showOld = sessionStorage.getItem('qt_old') === '1', oldN = canHide ? found.filter(isOld).length : 0;
    const list = oldN && !showOld ? found.filter(q => !isOld(q)) : found;
    sortRows(list, 'list');
    if (!f[4]) list.sort((a, b) => pin(a) - pin(b));      // ลำดับเดิมในกลุ่มไม่เปลี่ยน
    viewKey = JSON.stringify([f, sort.list, showOld]);
    let page = 1;
    try { const s = JSON.parse(sessionStorage.getItem('qt_pg')); if (s && s[0] === viewKey) page = s[1]; } catch (e) {}
    const pages = Math.max(1, Math.ceil(list.length / PER));
    page = Math.min(pages, Math.max(1, page));
    const rows = list.slice((page - 1) * PER, page * PER);
    const foot = `<div class="list-foot">${pagerHtml(page, pages)}${oldN ? `<button class="btn old-btn" data-old="${showOld ? 0 : 1}">${showOld ? `🔼 ซ่อนใบเก่าเกิน ${OLD_DAYS} วัน` : `🔽 ดูเพิ่มเติม · ใบเก่าเกิน ${OLD_DAYS} วัน อีก ${oldN.toLocaleString()} ใบ`}</button>` : ''}</div>`;
    if (!list.length) { $('panel').innerHTML = `<div class="empty">ไม่มีใบที่เคลื่อนไหวใน ${OLD_DAYS} วันนี้</div>${foot}`; return; }
    const canEdit = q => user.role === 'admin' || (user.role === 'sales' && String(q.owner_id) === String(user.id));
    $('panel').innerHTML = `<table class="grid"><thead><tr>
        ${th('list', 'doc_no', 'เลขที่')}${th('list', 'doc_date', 'วันที่')}${th('list', 'customer_name', 'ลูกค้า')}
        <th>รายการ</th>${th('list', 'owner_name', 'เซลล์')}${th('list', 'subtotal', 'ก่อน VAT', 'r')}${th('list', 'total', 'รวม VAT', 'r')}
        ${th('list', 'status', '🔥 สถานะ <small>(สำคัญ)</small>', 'st-hot').replace('<th ', `<th data-tip="สำคัญมาก! อัปเดตสถานะทุกใบให้ตรงความจริง (ได้งาน / ไม่ได้งาน / ยกเลิก) เพราะใช้วัดผลสิ่งที่เสนอไป ให้ตรงกับ SO จริง" `)}<th></th></tr></thead><tbody>
      ${rows.map(q => `<tr>
        <td class="nowrap"><a href="quote.html?doc=${encodeURIComponent(q.doc_no)}"><b>${esc(q.doc_no)}</b></a>${q.rev_no ? ` <span class="tag tag-rev" title="แก้หลังจบงาน (ลูกค้าเซ็น/ไม่ได้งานแล้ว) มา ${q.rev_no} ครั้ง">rev.${String(q.rev_no).padStart(2, '0')}</span>` : ''}
          <div>${q.appr === 'wait' ? '<span class="appr appr-wait" title="Manager ต้องเซ็นอนุมัติก่อน ถึงพิมพ์ส่งลูกค้าได้">🟠 รอ Manager อนุมัติ</span>'
            : q.appr === 'ok' ? `<span class="appr appr-ok" title="อนุมัติโดย ${esc(q.approved_by || '')}">🟢 อนุมัติแล้ว</span>${q.status === 'cancel' ? '' : ` <a class="appr pv-go" href="quote.html?doc=${encodeURIComponent(q.doc_no)}&pv=1" title="เปิดดูเอกสารฉบับล่าสุดที่อนุมัติแล้ว · พิมพ์ได้เลย">👁️ ดู/พิมพ์</a> <button class="appr pdf-go" data-pdf="${esc(q.doc_no)}" title="โหลดไฟล์ PDF ฉบับล่าสุดที่อนุมัติแล้ว ส่งลูกค้าได้เลย">⬇️ PDF</button>`}` : '<span class="appr appr-pre" title="ใบที่ออกก่อนขึ้นระบบจริง (ปี 2026) ถือว่าอนุมัติแล้ว">✓ ก่อนขึ้นระบบ</span>'}</div>
          ${q.hide_no || q.rev_count || q.no_vat ? `<div>${q.hide_no ? '<span class="tag" title="ใบพิมพ์ไม่แสดงเลขที่/วันที่ (ราชการ/ไม่ระบุ)">🏛️</span> ' : ''}${q.no_vat ? '<span class="tag" title="ใบนี้ไม่คิด VAT">🌏 ไม่มี VAT</span> ' : ''}${q.rev_count ? `<span class="tag" title="แก้ไขมาแล้ว ${q.rev_count} ครั้ง">แก้ ${q.rev_count}</span>` : ''}</div>` : ''}</td>
        <td class="nowrap">${Doc.dmy(q.doc_date)}</td>
        <td>${esc(q.customer_name)}${q.tax_id ? `<div class="mut">${esc(q.tax_id)}</div>` : ''}${isLate(q) && (q.contact || q.tel) ? `<div class="late-tel">📞 ${esc([q.contact, q.tel].filter(Boolean).join(' · '))}</div>` : ''}</td>
        <td class="mut">${esc(q.items_text)}${q.item_count > 1 ? ` <span class="pill" style="background:#eef">${q.item_count} รายการ</span>` : ''}</td>
        <td class="nowrap">${q.sale_code ? `<b>${esc(q.sale_code)}</b> · ` : ''}${esc(q.owner_name)}</td>
        <td class="r">${money(q.subtotal)}</td><td class="r">${money(q.total)}</td>
        <td class="nowrap">${canEdit(q)
          ? `<select class="st st-${q.status}" data-doc="${esc(q.doc_no)}">${Object.keys(ST).map(k => `<option value="${k}"${k === q.status ? ' selected' : ''}${(k === 'won' || k === 'lost') && q.appr === 'wait' ? ' disabled' : ''}>${stTxt(q, k)}${(k === 'won' || k === 'lost') && q.appr === 'wait' ? ' (รออนุมัติก่อน)' : ''}</option>`).join('')}</select>`
          : `<span class="st st-${q.status}">${stTxt(q, q.status)}</span>`}${signedBtn(q)}${isLate(q) ? `<div><span class="tag late-tag" title="นับจากวันที่ Manager อนุมัติ · ควรโทรตามลูกค้า">⏰ รอมา ${q.wd} วัน</span></div>` : ''}${whyTag(q, canEdit(q))}</td>
        <td class="nowrap">${!Auth.ro(user) ? `<button class="btn btn-sm" data-ec="${esc(q.doc_no)}" data-can="${canEdit(q) ? 1 : ''}" title="แก้ไขใบนี้ หรือ คัดลอกเป็นใบใหม่">✏️ แก้ไข/คัดลอก</button>` : ''}</td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5">รวม ${list.length.toLocaleString()} ใบ${pages > 1 ? ` (ทุกหน้า) · หน้านี้ใบที่ ${(page - 1) * PER + 1}-${(page - 1) * PER + rows.length}` : ''}${oldN && !showOld ? ' <span class="mut">ไม่รวมใบเก่าที่ซ่อน</span>' : ''}</td><td class="r">${money(list.reduce((s, q) => s + q.subtotal, 0))}</td><td class="r">${money(list.reduce((s, q) => s + q.total, 0))}</td><td colspan="2"></td></tr></tfoot></table>${foot}`;
  }

  // ---------- สถิติการแก้ใบ (ท้ายแท็บสรุปตามเซลล์) ----------
  // ก่อนอนุมัติ = draft_count · หลังอนุมัติ = after_count · หลังจบงาน (ลูกค้าเซ็น/ไม่ได้งาน) = rev_no · ไม่นับใบก่อนขึ้นระบบ (ไม่เคยผ่านการอนุมัติ)
  const EDITS = [['none', 'ไม่เคยแก้', '#00a884'], ['draft', 'แก้ก่อนอนุมัติ', '#f2a600'], ['after', 'แก้หลังอนุมัติ', '#c2418a'], ['rev', 'แก้หลังจบงาน (rev)', '#4a5fd0']];
  function editStats(rows) {
    const use = rows.filter(q => q.appr !== 'pre'), pre = rows.length - use.length;
    const head = '📝 การแก้ไขใบเสนอราคา', preTxt = pre ? `ไม่รวมใบก่อนขึ้นระบบ ${pre} ใบ` : '';
    if (!use.length) return `<h3 class="sec">${head}</h3><div class="empty">ยังไม่มีใบที่ผ่านระบบอนุมัติ ตามเงื่อนไขนี้${preTxt ? ` · ${preTxt}` : ''}</div>`;
    const ready = use.some(q => q.after_count !== undefined), num = (q, k) => Number(q[{ draft: 'draft_count', after: 'after_count', rev: 'rev_no' }[k]]) || 0;
    const add = (o, q) => {
      o.n++; let last = 'none';
      ['draft', 'after', 'rev'].forEach(k => { const c = num(q, k); if (c) { o[k].n++; o[k].t += c; last = k; } });
      o.stage[last]++;
    };
    const mk = name => ({ name, n: 0, draft: { n: 0, t: 0 }, after: { n: 0, t: 0 }, rev: { n: 0, t: 0 }, stage: { none: 0, draft: 0, after: 0, rev: 0 } });
    const all_ = mk('รวม'), g = {};
    use.forEach(q => { const k = q.owner_name || '-'; add(g[k] || (g[k] = mk(k)), q); add(all_, q); });
    const cell = (x, k) => k === 'after' && !ready ? '<span class="mut">-</span>' : x.n ? `<b>${x.n}</b> ใบ <span class="mut">(${x.t} ครั้ง)</span>` : '<span class="mut">0</span>';
    const row = o => `<td>${esc(o.name)}</td><td class="r"><b>${o.n}</b></td><td class="r">${o.stage.none}</td>${['draft', 'after', 'rev'].map(k => `<td class="r">${cell(o[k], k)}</td>`).join('')}<td class="r"><b>${pctTxt(pct(o.n - o.stage.none, o.n))}</b></td>`;
    const colors = Object.fromEntries(EDITS.map(e => [e[0], e[2]]));
    return `<div class="edit-rep">${donut(EDITS.map(e => ({ key: e[0], name: e[1], value: all_.stage[e[0]], count: all_.stage[e[0]] })), colors, 'การแก้ไขใบเสนอราคา', { fixed: true, unit: 'ใบ', sub: 'จากใบที่ออกทั้งหมด' + (preTxt ? ` · ${preTxt}` : '') })}
      <table class="grid"><thead><tr><th>เซลล์</th><th class="r">ออกกี่ใบ</th><th class="r">ไม่เคยแก้</th><th class="r">แก้ก่อนอนุมัติ</th><th class="r">แก้หลังอนุมัติ</th><th class="r" title="ลูกค้าเซ็นแล้ว หรือปิดเป็นไม่ได้งานแล้ว แต่กลับมาแก้ = ออก rev ใหม่">แก้หลังจบงาน (rev)</th><th class="r">ใบที่ถูกแก้</th></tr></thead>
      <tbody>${Object.values(g).sort((a, b) => b.n - a.n).map(o => `<tr>${row(o)}</tr>`).join('')}</tbody>${Object.keys(g).length > 1 ? `<tfoot><tr>${row(all_)}</tr></tfoot>` : ''}</table>
      <p class="mut edit-note">ใบเดียวอาจถูกแก้หลายช่วง: ตารางนับทุกช่วง · วงโดนัทนับช่วงหลังสุดช่วงเดียว${ready ? '' : ' · "แก้หลังอนุมัติ" จะเริ่มนับหลังอัปเดตหลังบ้าน (Deploy v34)'}</p></div>`;
  }

  function drawGroup(rows, keyFn, label, nameFn, isCust, sk) {
    const g = {};
    rows.forEach(q => {
      const k = keyFn(q) || '-';
      const o = g[k] || (g[k] = { key: k, name: nameFn(q), tax: q.tax_id || '', count: 0, value: 0, won: 0, wonN: 0, lostN: 0, last: '', who: new Set(), custs: new Set() });
      o.count++; o.value += q.subtotal;
      if (q.status === 'won') { o.won += q.subtotal; o.wonN++; }
      if (q.status === 'lost') o.lostN++;
      if (q.doc_date > o.last) { o.last = q.doc_date; o.name = nameFn(q); }
      o.who.add(q.owner_name); o.custs.add((q.tax_id || q.customer_name).trim());
    });
    let arr = Object.values(g).map(o => Object.assign(o, { rate: (o.wonN + o.lostN) ? o.wonN / (o.wonN + o.lostN) : -1, who: [...o.who].join(', '), nc: o.custs.size }));
    if (!arr.length) { $('panel').innerHTML = '<div class="empty">ไม่มีข้อมูล</div>'; return; }
    const key = sk || (isCust ? 'cust' : 'sales');
    sortRows(arr, key);
    const max = Math.max(...arr.map(o => o.value)) || 1, tot = arr.reduce((s, o) => s + o.value, 0);
    const chart = key === 'ind' ? donut(arr, colorMap(keyFn), 'สัดส่วนประเภทธุรกิจ') : key === 'sales' ? donut(arr, colorMap(keyFn), 'สัดส่วนตามเซลล์') : '';
    $('panel').innerHTML = `${chart}<table class="grid"><thead><tr>
      ${th(key, 'name', label)}${th(key, 'count', 'จำนวนใบ', 'r')}${th(key, 'value', 'มูลค่าเสนอ (ก่อน VAT)', 'r')}${th(key, 'value', 'สัดส่วน', 'r')}<th></th>
      ${th(key, 'won', 'ได้งาน (บาท)', 'r')}${th(key, 'rate', 'อัตราได้งาน', 'r')}
      ${isCust ? th(key, 'who', 'เซลล์ที่ดูแล') : th(key, 'nc', 'จำนวนลูกค้า', 'r')}${th(key, 'last', 'ใบล่าสุด')}</tr></thead><tbody>
      ${arr.map(o => `<tr>
        <td>${isCust ? `<a href="#" data-search="${esc(o.tax || o.name)}">${esc(o.name)}</a>` : esc(o.name)}${o.tax && isCust ? `<div class="mut">${esc(o.tax)}</div>` : ''}</td>
        <td class="r">${o.count}</td><td class="r">${money(o.value)}</td><td class="r"><b>${pctTxt(pct(o.value, tot))}</b></td>
        <td><div class="bar-mini"><i style="width:${(o.value / max * 100).toFixed(1)}%"></i></div></td>
        <td class="r">${o.won ? money(o.won) : '-'}</td><td class="r">${o.rate < 0 ? '-' : Math.round(o.rate * 100) + '%'}</td>
        <td${isCust ? '' : ' class="r"'}>${isCust ? esc(o.who) : o.nc}</td><td class="nowrap">${Doc.dmy(o.last)}</td></tr>`).join('')}
      </tbody></table>${key === 'sales' ? editStats(rows) : ''}`;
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
    const max = Math.max(...arr.map(o => o.value)) || 1, tot = arr.reduce((s, o) => s + o.value, 0);
    const yr = Number($('f-year').value) || 0;
    const chrono = yr ? Array.from({ length: 12 }, (_, i) => { const k = yr + '-' + String(i + 1).padStart(2, '0'); return g[k] || { key: k, count: 0, value: 0, won: 0 }; })   // เลือกปี = โชว์ครบ 12 เดือน
      : [...arr].sort((a, b) => a.key.localeCompare(b.key)).slice(-24);
    $('panel').innerHTML = `${monthBars(chrono)}<table class="grid"><thead><tr>${th('month', 'key', 'เดือน')}${th('month', 'count', 'จำนวนใบ', 'r')}
      ${th('month', 'value', 'มูลค่าเสนอ (ก่อน VAT)', 'r')}${th('month', 'value', 'สัดส่วน', 'r')}<th style="width:30%"></th>${th('month', 'won', 'ได้งาน', 'r')}</tr></thead><tbody>
      ${arr.map(o => `<tr><td>${MONTHS[+o.key.slice(5) - 1]} ${o.key.slice(0, 4)}</td><td class="r">${o.count}</td><td class="r">${money(o.value)}</td><td class="r"><b>${pctTxt(pct(o.value, tot))}</b></td>
        <td><div class="bar-mini"><i style="width:${(o.value / max * 100).toFixed(1)}%"></i></div></td><td class="r">${o.won ? money(o.won) : '-'}</td></tr>`).join('')}
      </tbody></table>`;
  }

  function setTab(t, silent) {
    tab = t;
    sessionStorage.setItem('qt_tab', t);
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    if (!silent) draw();
  }

  // ---------- tooltip กราฟ ----------
  const tipEl = document.createElement('div'); tipEl.className = 'viz-tip'; document.body.appendChild(tipEl);
  $('panel').addEventListener('mousemove', e => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tipEl.style.display = 'none'; return; }
    tipEl.innerHTML = t.dataset.tip; tipEl.style.display = 'block';
    const w = tipEl.offsetWidth, x = Math.min(e.clientX + 14, innerWidth - w - 8);
    tipEl.style.left = x + 'px'; tipEl.style.top = (e.clientY + 16) + 'px';
  });
  $('panel').addEventListener('mouseleave', () => tipEl.style.display = 'none');

  // ---------- events ----------
  $('tabs').addEventListener('click', e => { if (e.target.dataset.t) setTab(e.target.dataset.t); });
  // มือถือ: เลื่อนแท็บที่เลือกให้อยู่ในจอ · ปัดถึงขวาสุดแล้วเอาเงาจางออก
  $('tabs').addEventListener('click', e => { if (e.target.dataset.t) e.target.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' }); });
  const tabsEnd = () => { const t = $('tabs'); t.classList.toggle('end', t.scrollLeft + t.clientWidth >= t.scrollWidth - 4); };
  $('tabs').addEventListener('scroll', tabsEnd, { passive: true }); tabsEnd();
  ['f-month', 'f-owner', 'f-status', 'f-ind'].forEach(id => $(id).addEventListener('change', draw));
  $('f-q').addEventListener('input', () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 200); });
  $('f-year').addEventListener('change', () => load(Number($('f-year').value)));
  $('b-reload').onclick = async () => { await load(Number($('f-year').value), true); if (tab === 'real') loadReal(true); };

  // ปุ่ม แก้ไข/คัดลอก ในรายการ → เลือกว่าจะแก้ใบเดิม หรือคัดลอกเป็นใบใหม่
  function editOrCopy(doc, can) {
    const u = encodeURIComponent(doc);
    const m = UI.modal(`<h3>${esc(doc)}</h3>
      <div class="done-actions">
        ${can ? `<a class="btn btn-primary btn-lg" href="quote.html?doc=${u}">✏️ แก้ไขใบนี้<br><small style="font-weight:400">เลขที่เดิม · แก้แล้วบันทึกทับ</small></a>` : ''}
        <a class="btn btn-lg${can ? '' : ' btn-primary'}" href="quote.html?copy=${u}">📄 คัดลอกเป็นใบใหม่<br><small style="font-weight:400">ได้เลขที่ใหม่ · ใบเดิมไม่เปลี่ยน</small></a>
        <button class="btn" data-x>ยกเลิก</button>
      </div>`, { cls: 'modal-done' });
    m.el.querySelector('[data-x]').onclick = () => m.close();
  }

  $('panel').addEventListener('click', async e => {
    const h = e.target.closest('th[data-sort]');
    if (h) {
      const s = sort[tab];
      sort[tab] = [h.dataset.sort, s[0] === h.dataset.sort ? -s[1] : (['doc_no', 'doc_date', 'name', 'customer_name', 'owner_name', 'who', 'key', 'status'].includes(h.dataset.sort) ? 1 : -1)];
      draw(); return;
    }
    const pg = e.target.closest('[data-pg]'), od = e.target.closest('[data-old]');
    if (pg) { savePage(Number(pg.dataset.pg)); draw(); window.scrollTo(0, $('tabs').getBoundingClientRect().top + window.scrollY - $('topbar').offsetHeight - 8); return; }
    if (od) { sessionStorage.setItem('qt_old', od.dataset.old); draw(); return; }
    const v = e.target.closest('[data-vat]');
    if (v) { sessionStorage.setItem('qt_vat', v.dataset.vat); draw(); return; }
    const pf = e.target.closest('[data-pdf]');
    if (pf) {      // ดึงใบล่าสุดจากระบบทุกครั้ง (กันส่งฉบับเก่าให้ลูกค้า)
      if (pf.disabled) return;
      pf.disabled = true;
      try {
        const r = await Api.call('getQuote', { doc_no: pf.dataset.pdf }, { label: 'กำลังเปิดเอกสารล่าสุด...' });
        if (!r.success) return void UI.alert(r.message);
        if (r.quote.appr !== 'ok') return void UI.alert('ใบนี้เพิ่งถูกแก้ไข ต้องรอ Manager อนุมัติใหม่ก่อนส่งลูกค้า\nกด "โหลดใหม่" เพื่อดูสถานะล่าสุด');
        if (r.quote.status === 'cancel') return void UI.alert('ใบนี้ถูกยกเลิกแล้ว');
        await Pdf.save(r.quote);
      } finally { pf.disabled = false; }
      return;
    }
    const sg = e.target.closest('[data-signed]');
    if (sg) {
      const q = all.find(x => x.doc_no === sg.dataset.signed); if (!q) return;
      const mine = user.role === 'admin' || (user.role === 'sales' && String(q.owner_id) === String(user.id));
      if (!(await UI.signedList(q.doc_no, Doc.docLabel(q), q.signed, mine && q.status === 'won', q.rev_no))) return;
      const files = await UI.attachSigned(Doc.docLabel(q), true);
      if (!files) return;
      const r = await Api.call('addSigned', { doc_no: q.doc_no, files }, { label: `กำลังอัปโหลด ${files.length} ไฟล์...`, timeout: 240000 });
      if (!r.success) { UI.alert(r.message); return; }
      await load(Number($('f-year').value), true); UI.toast(`แนบเพิ่ม ${files.length} ไฟล์แล้ว ✓`); return;
    }
    const wy = e.target.closest('[data-why]');
    if (wy) { const q = all.find(x => x.doc_no === wy.dataset.why); if (q && await saveReason(q, q.status)) draw(); return; }
    const ec = e.target.closest('[data-ec]');
    if (ec) { editOrCopy(ec.dataset.ec, !!ec.dataset.can); return; }
    const b = e.target.closest('[data-sale]');
    if (b) { saleAction(b.dataset.sale, b.dataset.doc, b.dataset.so); return; }
    const a = e.target.closest('[data-search]');
    if (a) { e.preventDefault(); $('f-q').value = a.dataset.search; setTab('list'); }
  });

  $('panel').addEventListener('change', async e => {
    const s = e.target.closest('select.st');
    if (!s) return;
    const q = all.find(x => x.doc_no === s.dataset.doc);
    const prev = q.status;
    if (s.value === 'lost' || s.value === 'cancel') {                 // ไม่ได้งาน/ยกเลิก = ต้องเลือกเหตุผล
      if (await saveReason(q, s.value)) draw(); else s.value = prev;
      return;
    }
    let files = null;
    if (s.value === 'won' && q.appr !== 'pre' && !q.signed_cur) {     // ได้งาน = ต้องแนบใบที่ลูกค้าเซ็น
      files = await UI.attachSigned(Doc.docLabel(q));
      if (!files) { s.value = prev; return; }
    }
    const r = await Api.call('setStatus', Object.assign({ doc_no: q.doc_no, status: s.value }, !files ? {} : files.length === 1 ? { file: files[0] } : { files }),
      { label: files ? `กำลังอัปโหลดใบที่ลูกค้าเซ็น ${files.length} ไฟล์...` : 'กำลังบันทึกสถานะ...', timeout: files ? 240000 : undefined });
    if (!r.success) { s.value = prev; UI.alert(files && files.length > 1 && r.code === 'NEED_FILE' ? 'แนบหลายไฟล์ยังใช้ไม่ได้ — ผู้ดูแลต้อง Deploy Code.gs v30 ก่อน' : r.message); return; }
    q.status = s.value; s.className = 'st st-' + s.value; q.out_reason = q.out_note = '';
    if (files) { Api.clearCache(); await load(Number($('f-year').value), true); UI.toast(`${Doc.docLabel(q)} → ได้งาน ✓ แนบใบลูกค้าเซ็น ${files.length} ไฟล์`); return; }
    applyWd(); UI.toast(`${q.doc_no} → ${ST[q.status]}`);
    draw();
  });

  // ผู้ดูแลยืนยันทีเดียว: เฉพาะคู่ที่ยอดขายจริงต่างจากที่เสนอไม่เกิน 30% (ที่ต่างมากให้เซลล์ดูเอง)
  async function confirmAll(list, left) {
    if (!await UI.confirm(`ยืนยัน ${list.length} คู่ที่ยอดขายจริงต่างจากที่เสนอไม่เกิน 30%\nใบเหล่านี้จะเป็น "ได้งาน" และผูกกับ SO\n\n${left ? `เหลือ ${left} คู่ที่ยอดต่างมาก ให้ดูและกดเองทีละใบ` : ''}`, 'ยืนยันทั้งหมด')) return;
    let ok = 0, fail = [];
    for (let i = 0; i < list.length; i += 40) {
      const part = list.slice(i, i + 40).map(q => ({ doc_no: q.doc_no, so: pm.matches[q.doc_no].so }));
      const r = await Api.call('confirmSaleBulk', { pairs: part }, { label: `กำลังยืนยัน ${Math.min(i + 40, list.length)}/${list.length}...` });
      if (!r.success) { UI.alert(r.message); break; }
      ok += r.ok; fail = fail.concat(r.fail);
    }
    await UI.alert(`ยืนยันแล้ว ${ok} คู่${fail.length ? `\nไม่ผ่าน ${fail.length} ใบ (SO ถูกใช้แล้ว/ไม่พบ): ${fail.slice(0, 10).join(', ')}` : ''}`, 'เสร็จแล้ว');
    await load(Number($('f-year').value));
    await loadReal();
  }

  async function saleAction(mode, doc, so) {
    if (mode === 'unlink' && !(await UI.confirm(`ยกเลิกการจับคู่ ${doc} กับยอดขาย? (สถานะกลับเป็น "รอลูกค้าตอบ")`))) return;
    const r = await Api.call('confirmSale', { doc_no: doc, so: so || '', mode }, { label: 'กำลังบันทึก...' });
    if (!r.success) { UI.alert(r.message); return; }
    UI.toast(mode === 'ok' ? `${doc} → ได้งาน (${so})` : mode === 'reject' ? 'ไม่จับคู่นี้อีก' : 'ยกเลิกการจับคู่แล้ว');
    // ✗ ไม่ใช่ → ถามต่อว่ารู้เลข SO ที่ถูกไหม (ไม่รู้ก็ปิดได้ ใบจะกลับไปรอระบบหาคู่ใหม่)
    if (mode === 'reject') {
      const q = all.find(x => x.doc_no === doc);
      if (await UI.confirm(`ใบ ${doc} มีเลข SO ที่ถูกต้องไหม?\nถ้ารู้ ใส่เลยได้ ระบบจะผูกยอดจริงให้`, 'ใส่เลข SO', 'ยังไม่รู้')) await UI.linkSO(doc, '', q && q.sale_code);
    }
    await load(Number($('f-year').value));
    await loadReal();
  }

  // ---------- รีเฟรชเอง (เฉพาะหน้ารายการ · หน้ากรอกใบไม่ถูกแตะ) ----------
  // Manager/ผู้ดูแล: ทุก 1 นาที + ตอนสลับกลับมาหน้านี้ · วาดใหม่เฉพาะเมื่อข้อมูลเปลี่ยน
  //   อยู่แท็บอื่น/ย่อจอ: ทุก 3 นาที ไม่เกิน 4 ชม. (ให้เลข (n) บนแท็บขึ้นเอง) · มีใบใหม่ = แถบส้มค้างไว้จนกดดู/ปิด
  // เซลล์: เช็กเฉพาะตอนมีใบรออนุมัติค้าง (ทุก 3 นาที) · วาดใหม่เฉพาะเมื่อมีใบที่เพิ่งได้รับอนุมัติ · ไม่มีใบค้าง = ไม่เช็กเลย
  // หยุดเมื่อ: เซลล์ไม่ได้เปิดหน้านี้อยู่ · ไม่มีการขยับเกิน 30 นาที (ไม่กินโควต้า + เซสชันหมดอายุตามปกติ) · มีป็อปอัพ/กำลังเลือก/กำลังพิมพ์
  if (Auth.approver(user) || user.role === 'sales') {
    const boss = Auth.approver(user), every = () => boss && !document.hidden ? 60000 : 180000, idle = () => (document.hidden ? 240 : 30) * 60000, title0 = document.title;
    let lastPull = Date.now(), lastMove = Date.now(), running = false;
    const waiting = () => all.filter(q => q.appr === 'wait' && q.status !== 'cancel').map(q => q.doc_no);
    const sig = l => JSON.stringify(l.map(q => [q.doc_no, q.status, q.appr, q.updated_at, q.saved_at, q.so_ref, q.rev_no, (q.signed || []).length]));
    const busy = () => pulling || document.querySelector('.modal-back') || (Date.now() - lastMove < 10000 && /^(SELECT|INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || ''));
    const mark = () => { if (!boss) return; const n = waiting().length; document.title = (n ? `(${n}) ` : '') + title0; };
    // แถบส้ม "มีใบใหม่รออนุมัติ" (Manager) — ค้างไว้จนกดดูหรือปิด · ใบที่อนุมัติ/ยกเลิกไปแล้วหลุดออกเอง
    const news = new Set();
    let bar = null;
    const banner = ring => {
      const w = new Set(waiting()); news.forEach(n => { if (!w.has(n)) news.delete(n); });
      if (!news.size) { if (bar) bar.remove(); bar = null; return; }
      if (!bar) { bar = document.createElement('div'); bar.className = 'appr-bar'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
      const one = news.size === 1 && all.find(q => news.has(q.doc_no));
      bar.innerHTML = `<span class="tx">🟠 <b>มีใบใหม่รออนุมัติ${one ? '' : ` ${news.size} ใบ`}</b><small>${one ? `${esc(one.doc_no)} · ${esc(one.customer_name)}` : [...news].map(esc).join(' · ')}</small></span><button class="btn go">เปิดดู</button><button class="x" title="ปิด">✕</button>`;
      const off = () => { news.clear(); banner(); };
      bar.querySelector('.x').onclick = off;
      bar.querySelector('.go').onclick = () => {
        if (one) { location.href = 'quote.html?doc=' + encodeURIComponent(one.doc_no); return; }
        off(); $('f-status').value = 'appr'; setTab('list', true); draw(); window.scrollTo(0, 0);
      };
      const b = ring && document.querySelector('.bell');
      if (b) { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); }
    };
    const auto = async () => {
      if (running || (document.hidden && !boss) || !all.length || Date.now() - lastMove > idle() || busy() || (!boss && !waiting().length)) return;
      running = true; lastPull = Date.now();
      const y = Number($('f-year').value) || '', was = sig(all), before = new Set(waiting());
      const r = await Api.call('listQuotes', { year: y }, { silent: true, cache: true, fresh: true });
      running = false;
      if (!r.success || busy() || (Number($('f-year').value) || '') !== y || sig(all) !== was) return;   // ระหว่างดึงมีการแก้บนจอ → ทิ้งผลนี้ รอรอบหน้า
      pulledAt = new Date().toTimeString().slice(0, 5).replace(':', '.');
      if (sig(r.quotes) === was) return;
      const okNow = r.quotes.filter(q => q.appr === 'ok' && q.status !== 'cancel' && before.has(q.doc_no)).map(q => q.doc_no);
      if (!boss && !okNow.length) return;
      const top = window.scrollY;
      applyList(r, y); window.scrollTo(0, top); mark();
      const add = waiting().filter(n => !before.has(n));
      if (!boss) UI.toast(`🟢 Manager อนุมัติแล้ว ${okNow.length === 1 ? okNow[0] : okNow.length + ' ใบ'} · พิมพ์ส่งลูกค้าได้`);
      else { add.forEach(n => news.add(n)); banner(add.length > 0); }
    };
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { lastMove = Date.now(); }, { passive: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastMove = Date.now(); if (Date.now() - lastPull > 20000) auto(); } });
    setInterval(() => { mark(); if (Date.now() - lastPull >= every()) auto(); }, 15000);
  }

  if (new URLSearchParams(location.search).get('f') === 'appr') {     // มาจากป็อปอัพหลังอนุมัติ → เปิดมาเห็นใบที่ยังรอเลย
    $('f-status').value = 'appr'; sort.list = ['act', -1]; setTab('list', true);
    history.replaceState(null, '', 'list.html');
  }
  load(new Date().getFullYear());
})();
