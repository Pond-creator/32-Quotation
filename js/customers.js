// ============================================================
//  ฐานลูกค้ารวม — ลีด (PM-INFO) + ยอดซื้อจริง (Premium UP) + ใบเสนอราคา + งานเซลล์
//  เซลล์เห็นเฉพาะลูกค้าของตัวเอง (ตัดที่หลังบ้าน)
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view']);
  if (!user) return;
  const $ = id => document.getElementById(id);
  const money0 = n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const QST = { open: 'รอผล', won: 'ได้งาน', lost: 'ไม่ได้งาน' };
  let D = null, sort = ['last', -1], limit = 200;

  if (user.role === 'sales') $('f-code').style.display = 'none';

  async function load(refresh) {
    const r = await Api.call('customers360', { refresh: !!refresh }, { label: 'กำลังรวมข้อมูลลูกค้าจาก PM-INFO + ยอดขาย...', timeout: 120000 });
    if (!r.success) { $('panel').innerHTML = `<div class="empty">${esc(r.message)}</div>`; return; }
    D = r;
    const codes = [...new Set(D.customers.flatMap(c => c.codes))].sort();
    // เซลล์ที่ยังไม่มีชื่อในระบบ (เซลล์เก่า) รวมไว้ตัวเลือกเดียว — ลูกค้าของเขายังนับอยู่ใน "เซลล์ทุกคน"
    const named = codes.filter(c => D.names[c]), old = codes.filter(c => !D.names[c]);
    D.oldCodes = old;
    $('f-code').innerHTML = '<option value="">เซลล์ทุกคน</option>' + named.map(c => `<option value="${c}">${c} · ${esc(D.names[c])}</option>`).join('')
      + (old.length ? `<option value="old">เซลล์เก่า (${old.join(', ')})</option>` : '') + '<option value="-">ไม่ระบุเซลล์</option>';
    draw();
  }

  const daysAgo = d => d ? Math.round((new Date(D.today) - new Date(d)) / 86400000) : 99999;
  function groupOf(c) {
    if (c.buy) return 'buyer';
    if (c.qt) return 'quoted';
    return 'lead';
  }
  function filtered(anyGroup) {
    const g = anyGroup ? '' : $('f-group').value, code = $('f-code').value;
    const words = $('f-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return D.customers.filter(c => {
      if (g === 'buyer' && !(c.buy && buyOf(c).n)) return false;
      if (g === 'lead' && (c.buy || c.qt || !c.lead)) return false;
      if (g === 'quoted' && (c.buy || !c.qt)) return false;
      if (g === 'nocare' && !(c.buy && daysAgo(c.act && c.act.lastDone) > 90 && !(c.act && c.act.next))) return false;
      if (g === 'planned' && !(c.act && c.act.next)) return false;
      if (code === 'old') { if (!c.codes.some(x => D.oldCodes.includes(x))) return false; }
      else if (code === '-' ? c.codes.length : code && !c.codes.includes(code)) return false;
      if (words.length) {
        const L = c.lead || {};
        const hay = [c.name, L.line, L.contact, L.product, L.biz, (L.notes || []).map(n => n.t).join(' ')].join(' ').toLowerCase();
        if (!words.every(w => hay.includes(w))) return false;
      }
      return true;
    });
  }

  // ยอดซื้อของลูกค้า "ตามเซลล์ที่เลือก" — นับเฉพาะ SO ที่เป็นรหัสเซลล์นั้น (ลูกค้าที่หลายเซลล์ขาย จะไม่เอายอดคนอื่นมารวม)
  function buyOf(c) {
    if (!c.buy) return null;
    const code = $('f-code').value, by = c.buy.by;
    if (!by || !code || code === '-') return { v: c.buy.value, n: c.buy.n };
    const list = code === 'old' ? D.oldCodes : [code];
    return list.reduce((a, k) => by[k] ? { v: a.v + by[k].v, n: a.n + by[k].n } : a, { v: 0, n: 0 });
  }

  function draw() {
    const rows = filtered();
    const all = filtered(true);   // ตัวเลขบนการ์ดนับจากทุกกลุ่ม (ไม่เปลี่ยนตามการ์ดที่เลือก)
    const buyers = all.filter(c => c.buy && buyOf(c).n), leads = all.filter(c => !c.buy && !c.qt && c.lead), quoted = all.filter(c => !c.buy && c.qt);
    const planned = all.filter(c => c.act && c.act.next).length;
    const nocare = all.filter(c => c.buy && daysAgo(c.act && c.act.lastDone) > 90 && !(c.act && c.act.next)).length;
    const link = D.linked;
    const g = $('f-group').value;
    const on = k => g === k ? ' on' : '';
    $('cards').innerHTML = `
      <div class="card pick${on('')}" data-g=""><div class="k">ลูกค้าทั้งหมด</div><div class="v">${all.length.toLocaleString()}</div><div class="s">${link.pmi ? '' : '⚠️ ยังไม่ผูก PM-INFO · '}รวมทุกแหล่ง</div></div>
      <div class="card pick${on('buyer')}" data-g="buyer"><div class="k">💰 ซื้อแล้ว</div><div class="v" style="color:var(--ok)">${buyers.length.toLocaleString()}</div><div class="s">ยอดซื้อรวม ${money0(buyers.reduce((s, c) => s + buyOf(c).v, 0))} (ก่อน VAT)${$('f-code').value && $('f-code').value !== '-' ? ' · เฉพาะ SO ของเซลล์นี้' : ''}</div></div>
      <div class="card pick${on('lead')}" data-g="lead"><div class="k">🌱 ลีด ยังไม่ซื้อ</div><div class="v">${leads.length.toLocaleString()}</div><div class="s"><span class="sub-pick${on('quoted')}" data-g="quoted">📄 ได้ใบเสนอราคาแล้ว ${quoted.length}</span></div></div>
      <div class="card pick${on('planned')}" data-g="planned"><div class="k">📅 มีนัดถัดไป</div><div class="v">${planned}</div><div class="s" style="${nocare ? 'color:var(--warn)' : ''}"><span class="sub-pick${on('nocare')}" data-g="nocare">⚠️ ซื้อแล้วไม่มีการดูแล 90 วัน ${nocare}</span></div></div>`;
    $('cards').querySelectorAll('[data-g]').forEach(el => el.onclick = e => {
      e.stopPropagation();
      const v = el.dataset.g;
      $('f-group').value = g === v ? '' : v;   // กดซ้ำ = กลับไปทุกกลุ่ม
      limit = 200; draw();
    });

    const key = { name: c => c.name, buy: c => c.buy ? buyOf(c).v : -1, last: c => c.last, qt: c => c.qt ? c.qt.n : 0, act: c => c.act ? c.act.n : 0, next: c => (c.act && c.act.next) || '9' };
    const f = key[sort[0]];
    rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'th')) * sort[1]; });
    if (!rows.length) { $('panel').innerHTML = '<div class="empty">ไม่มีลูกค้าตามเงื่อนไขนี้</div>'; return; }
    const th = (k, t, cls = '') => `<th class="${cls}" data-sort="${k}">${t}${sort[0] === k ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    const badge = c => [c.buy ? '<span class="pill" style="background:#e3f6ea">💰 ซื้อแล้ว</span>' : '',
      c.qt ? `<span class="pill" style="background:#eef">📄 ใบเสนอ ${c.qt.n}</span>` : '',
      c.lead && !c.buy ? '<span class="pill" style="background:#fff7e0">🌱 ลีด</span>' : ''].join(' ');
    const acts = c => c.act ? ['visit', 'gift', 'present', 'call'].filter(k => c.act[k]).map(k => ActForm.TYPES[k].split(' ')[0] + c.act[k]).join(' ') || '-' : '-';
    const show = rows.slice(0, limit);
    $('panel').innerHTML = `<table class="grid"><thead><tr>${th('name', 'ลูกค้า')}<th>กลุ่ม</th><th>เซลล์</th>
      ${th('buy', 'ยอดซื้อรวม (ก่อน VAT)', 'r')}<th>สถานะลีดล่าสุด</th>${th('act', 'ดูแลแล้ว')}${th('next', 'นัดถัดไป')}${th('last', 'เคลื่อนไหวล่าสุด')}<th></th></tr></thead><tbody>
      ${show.map((c, i) => `<tr>
        <td><a href="#" data-i="${i}"><b>${esc(c.name)}</b></a>${c.lead && c.lead.product ? `<div class="mut">${esc(c.lead.product)}</div>` : ''}</td>
        <td>${badge(c)}</td><td class="nowrap">${c.codes.map(x => `<b>${x}</b>`).join(' ') || '<span class="mut">-</span>'}</td>
        <td class="r">${c.buy ? (b => money0(b.v) + `<div class="mut">${b.n} ออเดอร์${b.v !== c.buy.value ? ` · ทุกเซลล์ ${money0(c.buy.value)}` : ''}</div>`)(buyOf(c)) : '-'}</td>
        <td>${c.lead ? esc(c.lead.status || c.lead.follow || '-') : '-'}</td>
        <td class="nowrap">${acts(c)}</td>
        <td class="nowrap">${c.act && c.act.next ? Doc.dmy(c.act.next) + `<div class="mut">${ActForm.TYPES[c.act.nextType] || ''}</div>` : '-'}</td>
        <td class="nowrap">${c.last ? Doc.dmy(c.last) : '-'}</td>
        <td class="nowrap">${user.role !== 'view' ? `<button class="btn btn-sm" data-plan="${i}">➕ นัด</button>` : ''}</td></tr>`).join('')}
      </tbody></table>${rows.length > limit ? `<div class="empty"><button class="btn" id="b-more">แสดงเพิ่ม (เหลือ ${rows.length - limit} ราย)</button></div>` : ''}`;
    $('panel').dataset.rows = '';
    draw.show = show;
  }

  function detail(c) {
    const L = c.lead, B = c.buy, Q = c.qt, A = c.act;
    const sec = (t, h) => `<h4 class="sec4">${t}</h4>${h}`;
    let h = `<h3>${esc(c.name)}</h3><p class="mut">เซลล์: ${c.codes.map(x => `${x} · ${esc(D.names[x] || '')}`).join(', ') || 'ไม่ระบุ'}</p>`;
    if (B) h += sec('💰 ซื้อจริง (ชีตยอดขาย Premium UP)', `<p>รวม <b>${money0(B.value)}</b> บาท (ก่อน VAT) · รวม VAT ${money0(B.total)} · ${B.n} ออเดอร์ · ซื้อครั้งแรก ${Doc.dmy(B.first)} · ล่าสุด ${Doc.dmy(B.last)}</p>
      <p class="mut">${Object.keys(B.years).sort().reverse().map(y => `${y}: ${money0(B.years[y])}`).join(' · ')}</p>
      ${B.by && Object.keys(B.by).length > 1 ? `<p class="mut">แยกตามเซลล์ที่ขาย: ${Object.keys(B.by).sort((a, b) => B.by[b].v - B.by[a].v).map(k => `<b>${esc(k)}</b> ${money0(B.by[k].v)} (${B.by[k].n})`).join(' · ')}</p>` : ''}`);
    if (L) h += sec('🌱 ข้อมูลลีด (PM-INFO)', `<p>ติดต่อเข้ามา ${L.n} ครั้ง · ครั้งแรก ${Doc.dmy(L.first)} · ล่าสุด ${Doc.dmy(L.last)}<br>
      สถานะ: <b>${esc(L.status || '-')}</b> ${L.follow ? '· ' + esc(L.follow) : ''} · เซลล์ในชีต: ${esc(L.rep || '-')}<br>
      สนใจ: ${esc(L.product || '-')} ${L.qty ? '· ' + esc(L.qty) + ' ชุด' : ''} ${L.budget ? '· งบ ' + esc(L.budget) : ''}<br>
      ผู้ติดต่อ: ${esc(L.contact || '-')} ${L.ph ? '· ' + esc(L.ph) : ''} ${L.line ? '· ไลน์/เฟส ' + esc(L.line) : ''} ${L.biz ? '· ' + esc(L.biz) : ''}</p>
      ${L.notes.length ? `<div class="notes">${L.notes.map(n => `<div><span class="mut">${Doc.dmy(n.d)}</span> ${esc(n.t)}</div>`).join('')}</div>` : ''}`);
    if (Q) h += sec(`📄 ใบเสนอราคา (${Q.n} ใบ · ${money0(Q.value)} บาท)`, `<table class="grid"><tbody>${Q.docs.map(q => `<tr><td><a href="quote.html?doc=${encodeURIComponent(q.no)}">${esc(q.no)}</a></td><td>${Doc.dmy(q.d)}</td><td class="r">${Doc.money(q.v)}</td><td>${QST[q.st] || q.st}</td></tr>`).join('')}</tbody></table>`);
    h += sec('📅 งานเซลล์', A ? `<p>ทำแล้ว: ${['visit', 'gift', 'present', 'call', 'other'].map(k => `${ActForm.TYPES[k]} ${A[k] || 0}`).join(' · ')}<br>
      ${A.next ? `นัดถัดไป <b>${Doc.dmy(A.next)}</b> ${ActForm.TYPES[A.nextType] || ''}` : 'ยังไม่มีนัดถัดไป'} · <a href="acts.html?q=${encodeURIComponent(c.name)}">ดูทั้งหมด</a></p>` : '<p class="mut">ยังไม่มีการบันทึก</p>');
    const m = UI.modal(h + `<div class="modal-actions"><button class="btn" id="d-close">ปิด</button>${user.role !== 'view' ? '<button class="btn btn-primary" id="d-plan">➕ เพิ่มนัด</button>' : ''}</div>`, { cls: 'wide' });
    m.el.querySelector('#d-close').onclick = m.close;
    const p = m.el.querySelector('#d-plan');
    if (p) p.onclick = () => { m.close(); plan(c); };
  }
  function plan(c) {
    ActForm.open({ customer_name: c.name, sale_code: (c.codes || [])[0] || '', contact: c.lead ? [c.lead.contact, c.lead.ph].filter(Boolean).join(' ') : '' }, () => load(), D.customers.map(x => x.name));
  }

  $('panel').addEventListener('click', e => {
    const h = e.target.closest('th[data-sort]');
    if (h) { const k = h.dataset.sort; sort = [k, sort[0] === k ? -sort[1] : (k === 'name' || k === 'next' ? 1 : -1)]; draw(); return; }
    const a = e.target.closest('[data-i]');
    if (a) { e.preventDefault(); detail(draw.show[+a.dataset.i]); return; }
    const p = e.target.closest('[data-plan]');
    if (p) { plan(draw.show[+p.dataset.plan]); return; }
    if (e.target.id === 'b-more') { limit += 300; draw(); }
  });
  ['f-group', 'f-code'].forEach(id => $(id).addEventListener('change', () => { limit = 200; draw(); }));
  $('f-q').addEventListener('input', () => { clearTimeout(draw.t); draw.t = setTimeout(() => { limit = 200; draw(); }, 250); });
  $('b-reload').onclick = () => load(true);
  load();
})();
