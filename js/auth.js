// ============================================================
//  Session + แถบเมนูบน + ป็อปอัพทั่วไป
// ============================================================
// เวอร์ชันหน้าเว็บ — ปรับทุกครั้งที่ขึ้นเว็บ (โชว์มุมบนซ้าย ให้รู้ว่าเครื่องนี้ได้ของล่าสุดแล้วหรือยัง)
const APP_BUILD = { v: '20261223f', at: '23/12/2026 11:16' };
const Auth = (() => {
  const K = { t: 'qt_token', u: 'qt_user', tpl: 'qt_tpl' };
  const token = () => localStorage.getItem(K.t) || '';
  const setToken = t => localStorage.setItem(K.t, t);
  const user = () => { try { return JSON.parse(localStorage.getItem(K.u)); } catch (_) { return null; } };
  const template = () => { try { return JSON.parse(localStorage.getItem(K.tpl)); } catch (_) { return null; } };

  function save(res) {
    setToken(res.token);
    localStorage.setItem(K.u, JSON.stringify(res.user));
    localStorage.setItem(K.tpl, JSON.stringify(res.template));
  }
  function logout(expired) {
    Object.values(K).forEach(k => localStorage.removeItem(k));
    try { Api.clearCache(); sessionStorage.removeItem('qt_net'); } catch (e) {}
    // กด "ออก" เอง = ล้างร่างทิ้ง · หมดเวลาเข้าระบบ = เก็บร่างไว้ให้กู้ (แยกตาม user คนอื่นเข้าเครื่องเดียวกันไม่เห็น)
    if (!expired) Object.keys(localStorage).filter(k => k.startsWith('qt_draft')).forEach(k => localStorage.removeItem(k));
    location.href = 'index.html' + (expired ? '?expired=1' : '');
  }
  // เรียกตอนเปิดทุกหน้า (ยกเว้นหน้า login)
  function require(roles) {
    const u = user();
    if (!token() || !u) { location.href = 'index.html'; return null; }
    if (roles && !roles.includes(u.role)) { location.href = 'list.html'; return null; }
    renderTopbar(u);
    return u;
  }

  function renderTopbar(u) {
    const bar = document.getElementById('topbar');
    if (!bar) return;
    const page = location.pathname.split('/').pop() || 'index.html';
    const links = [];
    links.push(['list.html', '📋 รายการ / รายงาน']);
    links.push(['acts.html', '📅 นัดหมาย']);
    links.push(['customers.html', '🏢 ลูกค้า']);
    links.push(['issues.html', '🛠️ ปัญหาต่างๆ']);
    if (u.role === 'admin') links.push(['users.html', '👥 ผู้ใช้']);
    if (u.role === 'admin') links.push(['settings.html', '⚙️ ตั้งค่า']);
    bar.innerHTML = `
      <div class="brand">ใบเสนอราคา <small>APOSTROPHE L</small>${Api.useMock ? ' <span class="badge-mock">ข้อมูลจำลอง</span>' : ''}<span class="ver" title="เวอร์ชันหน้าเว็บ ${APP_BUILD.v} · ปรับปรุงล่าสุด ${APP_BUILD.at}">อัปเดต ${APP_BUILD.at}</span></div>
      <nav>${links.map(([h, t]) => `<a href="${h}" class="${page === h ? 'active' : ''}">${t}</a>`).join('')}</nav>
      <div class="me">
        ${!ro(u) ? `<a href="quote.html" class="btn-new${page === 'quote.html' ? ' active' : ''}" title="ออกใบเสนอราคา">➕ <span class="lg">ออกใบเสนอราคา</span><span class="sm">ใบใหม่</span></a>` : ''}
        <span class="net" id="net" title="ความไวการเชื่อมต่อกับ Google · กดเพื่อวัดใหม่"></span>
        <span class="who" title="${esc(u.name)} (${roleName(u.role, u.support)})">${u.sale_code ? `<b>${esc(u.sale_code)}</b><span class="lg"> · </span>` : ''}<span class="${u.sale_code ? 'lg' : ''}">${esc(u.name)}</span> <small>(${roleName(u.role, u.support)})</small></span>
        <button class="btn-ghost" id="btn-pw" title="เปลี่ยนรหัส"><span class="lg">เปลี่ยนรหัส</span><span class="sm">🔑</span></button>
        <button class="btn-ghost" id="btn-out" title="ออกจากระบบ"><span class="lg">ออก</span><span class="sm">🚪</span></button>
      </div>`;
    bar.querySelector('#btn-out').onclick = () => logout();
    // มือถือ: เลื่อนเมนูให้เห็นหน้าที่อยู่ · ปัดถึงขวาสุดแล้วเอาเงาจางออก
    const nav = bar.querySelector('nav'), navEnd = () => nav.classList.toggle('end', nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
    nav.addEventListener('scroll', navEnd, { passive: true });
    requestAnimationFrame(() => { const a = nav.querySelector('a.active'); if (a && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = a.offsetLeft - 12; navEnd(); });
    const net = bar.querySelector('#net');
    const paint = () => {
      const s = Api.netStatus();
      if (!s) { net.innerHTML = '⚪'; net.title = 'ยังไม่ได้วัดความไว · กดเพื่อวัด'; return; }
      const sec = (s.ms / 1000).toFixed(1);
      const [dot, txt] = !s.ok ? ['🔴', 'เชื่อมต่อไม่ได้'] : s.ms < 3000 ? ['🟢', 'เร็ว'] : s.ms < 8000 ? ['🟠', 'ช้าลงนิดหน่อย'] : ['🔴', 'ช้ามาก'];
      net.innerHTML = `${dot} <small>${s.ok ? sec + ' วิ' : 'หลุด'}</small>`;
      net.title = `ความไวการเชื่อมต่อ: ${txt} (${sec} วินาที) · กดเพื่อวัดใหม่ · เวอร์ชัน ${APP_BUILD.v} (${APP_BUILD.at})`;
    };
    paint();
    window.addEventListener('qt-net', paint);
    net.onclick = async () => { net.innerHTML = '⏳'; await Api.call('ping', {}, { silent: true }); paint(); };
    if (!Api.netStatus()) Api.call('ping', {}, { silent: true });
    bar.querySelector('#btn-pw').onclick = changePasswordDialog;
  }

  // ---------- มือถือ: ตาราง → การ์ด (ติดป้ายหัวคอลัมน์ให้ทุกช่องอัตโนมัติ · CSS จัดเป็นการ์ดเฉพาะจอแคบ) ----------
  function labelTables() {
    document.querySelectorAll('table.grid').forEach(t => {
      const hr = t.tHead && t.tHead.rows[0];
      if (!hr) return;
      t.classList.add('mcard');
      const L = [...hr.cells].flatMap(c => Array(c.colSpan).fill(c.textContent.replace(/[▲▼]/g, '').trim()));
      [...t.tBodies, t.tFoot].filter(Boolean).forEach(b => [...b.rows].forEach(r => {
        let i = 0;
        [...r.cells].forEach(c => { if (c.colSpan === 1 && !c.hasAttribute('data-l')) c.setAttribute('data-l', L[i] || ''); i += c.colSpan; });
      }));
    });
  }
  let lblQ = false;
  new MutationObserver(() => { if (!lblQ) { lblQ = true; requestAnimationFrame(() => { lblQ = false; labelTables(); }); } })
    .observe(document.documentElement, { childList: true, subtree: true });

  function changePasswordDialog() {
    const m = UI.modal(`
      <h3>เปลี่ยนรหัสผ่าน</h3>
      <label>รหัสเดิม<input type="password" id="pw-old" autocomplete="current-password"></label>
      <label>รหัสใหม่ (อย่างน้อย 8 ตัว)<input type="password" id="pw-new" autocomplete="new-password"></label>
      <label>ยืนยันรหัสใหม่<input type="password" id="pw-new2" autocomplete="new-password"></label>
      <p class="err" id="pw-err"></p>
      <div class="modal-actions"><button class="btn" id="pw-cancel">ยกเลิก</button><button class="btn btn-primary" id="pw-ok">บันทึก</button></div>`);
    m.el.querySelector('#pw-cancel').onclick = m.close;
    m.el.querySelector('#pw-ok').onclick = async () => {
      const o = m.el.querySelector('#pw-old').value, n = m.el.querySelector('#pw-new').value;
      const err = m.el.querySelector('#pw-err');
      if (n !== m.el.querySelector('#pw-new2').value) { err.textContent = 'รหัสใหม่ 2 ช่องไม่ตรงกัน'; return; }
      const r = await Api.call('changePassword', { oldPassword: o, newPassword: n });
      if (!r.success) { err.textContent = r.message; return; }
      m.close(); UI.toast('เปลี่ยนรหัสแล้ว');
    };
  }

  const roleName = (r, sup) => sup && r !== 'admin' && r !== 'manager' ? 'Support' : ({ admin: 'ผู้ดูแล', sales: 'เซลล์', view: 'ดูอย่างเดียว', manager: 'Manager (อนุมัติใบ)' }[r] || r);
  // อ่านอย่างเดียว (ไม่ออก/แก้ใบ · ไม่ลงนัด): ผู้ดู + Manager (Manager มีสิทธิ์เพิ่ม = เซ็นอนุมัติใบ)
  function ro(u) { return !!u && (u.role === 'view' || u.role === 'manager'); }
  const approver = u => !!u && (u.role === 'admin' || u.role === 'manager');
  return { token, setToken, user, template, save, logout, require, roleName, ro, approver };
})();

// ---------- ป็อปอัพกลางจอ / toast ----------
const UI = {
  modal(html, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-back';
    wrap.innerHTML = `<div class="modal ${opts.cls || ''}">${html}</div>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    if (!opts.sticky) wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
    const f = wrap.querySelector('input,button.btn-primary');
    if (f) setTimeout(() => f.focus(), 30);
    return { el: wrap, close };
  },
  alert(msg, title) {
    return new Promise(ok => {
      const m = UI.modal(`<h3>${esc(title || 'แจ้งเตือน')}</h3><p class="pre">${esc(msg)}</p>
        <div class="modal-actions"><button class="btn btn-primary">ตกลง</button></div>`, { sticky: true });
      m.el.querySelector('button').onclick = () => { m.close(); ok(); };
    });
  },
  confirm(msg, yes = 'ตกลง', no = 'ยกเลิก') {
    return new Promise(ok => {
      const m = UI.modal(`<p class="pre">${esc(msg)}</p><div class="modal-actions">
        <button class="btn" data-v="0">${esc(no)}</button><button class="btn btn-primary" data-v="1">${esc(yes)}</button></div>`, { sticky: true });
      m.el.querySelectorAll('button').forEach(b => b.onclick = () => { m.close(); ok(b.dataset.v === '1'); });
    });
  },
  // เซลล์ใส่เลข SO เอง → ระบบตรวจกับชีต Premium แล้วผูกยอดจริงให้ · onDone(r) เมื่อสำเร็จ
  linkSO(doc, current, code) {
    const norm = v => {
      const m = String(v || '').trim().toUpperCase().replace(/\s+/g, '').match(/^(\d{2})-?([A-Z]{2,4})-?(\d{1,4})$/);
      return m ? `${m[1]}-${m[2]}-${('00' + Number(m[3])).slice(-3)}` : String(v || '').trim().toUpperCase();
    };
    return new Promise(done => {
      const m = UI.modal(`<h3>🔗 ผูกใบ ${esc(doc)} กับเลข SO</h3>
        ${current ? `<p>ผูกอยู่กับ <b>${esc(current)}</b></p>` : ''}
        <label>เลข SO จากชีตยอดขาย<input id="so-in" placeholder="เช่น 26-NT-005" value="${esc(current || '')}"></label>
        <p class="mut note">พิมพ์ 26NT5 ก็ได้ ระบบจัดรูปให้ · ระบบดึงยอดขายจริงจากชีต Premium มาให้เอง</p>
        <div class="modal-actions">${current ? '<button class="btn" data-a="unlink">↩︎ ยกเลิกการผูก</button>' : ''}
          <button class="btn" data-a="x">ปิด</button><button class="btn btn-primary" data-a="ok">บันทึก</button></div>`, { sticky: true });
      const inp = m.el.querySelector('#so-in');
      inp.onblur = () => { inp.value = norm(inp.value); };
      m.el.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
        const a = b.dataset.a;
        if (a === 'x') { m.close(); return done(null); }
        const so = norm(inp.value);
        if (a === 'ok' && !so) return UI.alert('กรุณาใส่เลข SO');
        const sc = (so.match(/^\d{2}-([A-Z]{2,4})-/) || [])[1];
        if (a === 'ok' && code && sc && sc !== String(code).toUpperCase()
            && !(await UI.confirm(`SO ${so} เป็นของเซลล์ ${sc} แต่ใบนี้เป็นของ ${code}\nผูกต่อไหม?`, 'ผูกต่อ'))) return;
        const r = await Api.call('confirmSale', { doc_no: doc, so: a === 'ok' ? so : '', mode: a }, { label: 'กำลังตรวจกับชีตยอดขาย...' });
        if (!r.success) return UI.alert(r.message);
        m.close();
        UI.toast(a === 'ok' ? `ผูก ${so} แล้ว · ยอดจริง ${Number(r.sale.value).toLocaleString('th-TH')} บาท (ก่อน VAT)` : 'ยกเลิกการผูกแล้ว');
        done(a === 'ok' ? { so, sale: r.sale, status: r.status } : { so: '', status: 'open' });
      });
    });
  },
  // ✅ ได้งาน: แนบใบเสนอราคาที่ลูกค้าเซ็นแล้ว (รูป/PDF) → คืน { data, name } หรือ null ถ้ากดยกเลิก
  // แนบได้หลายไฟล์ · คืน [{name, data}] หรือ null (ยกเลิก) · more = แนบเพิ่มในใบที่ได้งานแล้ว
  attachSigned(label, more) {
    const MB = 1024 * 1024, MAXN = 10;
    return new Promise(done => {
      const m = UI.modal(`<div class="done-ico">${more ? '📎' : '✅'}</div><h3 class="center">${more ? 'แนบเพิ่ม' : 'ได้งาน'} · ${esc(label)}</h3>
        <p class="center">แนบ<b>ใบเสนอราคาที่ลูกค้าเซ็นแล้ว</b> (ถ่ายรูป หรือไฟล์ PDF)<br><b>แนบได้หลายไฟล์</b> · สูงสุด ${MAXN} ไฟล์<br><small class="mut">${more ? 'ไฟล์เดิมยังอยู่ครบ' : 'ถือว่าจบงานใบนี้'} · ไฟล์เก็บใน Drive ของบริษัทแบบส่วนตัว</small></p>
        <label class="btn btn-lg att-pick" style="justify-content:center;cursor:pointer"><span id="att-t">📎 เลือกรูป / PDF</span><input type="file" id="att-f" accept="image/*,application/pdf" multiple style="display:none"></label>
        <div id="att-n" class="att-list"></div><p class="err center" id="att-err"></p>
        <div class="modal-actions"><button class="btn" data-a="x">ยกเลิก</button><button class="btn btn-primary" data-a="ok" disabled>✅ ยืนยัน</button></div>`, { cls: 'modal-done', sticky: true });
      const $m = s => m.el.querySelector(s), f = $m('#att-f'), ok = $m('[data-a=ok]');
      let files = [], busy = false;
      const size = x => Math.round(x.data.length * 0.75);
      const show = () => {
        $m('#att-n').innerHTML = files.map((x, i) => `<div class="att-row">${/^data:image/.test(x.data) ? `<img src="${x.data}" alt="">` : '<span class="pdf">PDF</span>'}<span class="n">${esc(x.name)}</span><small class="mut">${(size(x) / MB).toFixed(1)} MB</small><button class="btn btn-sm" data-rm="${i}" title="เอาไฟล์นี้ออก">✕</button></div>`).join('');
        $m('#att-t').textContent = busy ? '⏳ กำลังอ่านไฟล์...' : files.length ? '➕ เพิ่มไฟล์อีก' : '📎 เลือกรูป / PDF';
        ok.textContent = `✅ ยืนยัน${more ? 'แนบเพิ่ม' : 'ได้งาน'}${files.length ? ` (${files.length} ไฟล์)` : ''}`;
        ok.disabled = busy || !files.length;
        $m('#att-n').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { if (busy) return; files.splice(+b.dataset.rm, 1); $m('#att-err').textContent = ''; show(); });
      };
      const read = async x => {
        if (x.type === 'application/pdf') {
          if (x.size > 10 * MB) throw new Error('PDF ใหญ่เกิน 10 MB');
          return new Promise((yes, no) => { const rd = new FileReader(); rd.onload = () => yes(rd.result); rd.onerror = () => no(new Error('เปิดไฟล์ไม่ได้')); rd.readAsDataURL(x); });
        }
        if (!/^image\//.test(x.type)) throw new Error('ต้องเป็นรูป หรือ PDF');
        const img = await new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => no(new Error('เปิดรูปไม่ได้')); i.src = URL.createObjectURL(x); });
        const k = Math.min(1, 2200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        return c.toDataURL('image/jpeg', 0.85);
      };
      f.onchange = async () => {
        const pick = [...f.files]; f.value = '';                       // ล้างค่า → เลือกไฟล์เดิมซ้ำหลังลบได้
        if (!pick.length || busy) return;
        const bad = [];
        busy = true; show();
        for (const x of pick) {
          const key = x.name + '|' + x.size + '|' + x.lastModified;
          if (files.some(y => y.key === key)) continue;                // เลือกไฟล์เดิมซ้ำ = ข้าม
          try {
            if (files.length >= MAXN) throw new Error(`เกิน ${MAXN} ไฟล์`);
            const y = { key, name: x.name, data: await read(x) };
            if (files.reduce((t, z) => t + size(z), size(y)) > 20 * MB) throw new Error('รวมกันเกิน 20 MB');
            files.push(y);
          } catch (e) { bad.push(`${x.name}: ${e.message}`); }
        }
        busy = false; show();
        $m('#att-err').innerText = bad.join('\n');
      };
      show();
      $m('[data-a=x]').onclick = () => { m.close(); done(null); };
      ok.onclick = () => { m.close(); done(files.map(x => ({ name: x.name, data: x.data }))); };
    });
  },
  // รายการไฟล์ที่ลูกค้าเซ็นของใบ (หลายไฟล์/หลาย rev) · canAdd = มีปุ่มแนบเพิ่ม · คืน true ถ้ากดแนบเพิ่ม
  // เลือกเหตุผลที่ไม่ได้งาน/ยกเลิก → คืน { reason, note } หรือ null (กดยกเลิก) · list มาจากหลังบ้าน (OUT_WHY)
  askReason(label, status, list, cur) {
    cur = cur || {};
    return new Promise(done => {
      const lost = status === 'lost';
      const m = UI.modal(`<h3>${lost ? '📉 ไม่ได้งาน' : '🚫 ยกเลิกใบ'} · ${esc(label)}</h3>
        <p>${lost ? 'เพราะอะไรถึงไม่ได้งาน?' : 'ยกเลิกเพราะอะไร?'} <span class="mut">(เลือก 1 ข้อ)</span></p>
        <div class="why-list">${list.map(w => `<button type="button" class="why${w === cur.reason ? ' on' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>
        <label class="why-n"><span id="why-l">รายละเอียดเพิ่ม (ไม่ใส่ก็ได้)</span><textarea id="why-t" rows="2" maxlength="300" placeholder="${lost ? 'เช่น คู่แข่งเสนอ 120 บาท/ชิ้น เราเสนอ 142' : 'เช่น ใช้ใบเลขที่ ... แทน'}">${esc(cur.note || '')}</textarea></label>
        <p class="err" id="why-e"></p>
        <div class="modal-actions"><button class="btn" data-a="x">ไม่เปลี่ยนสถานะ</button><button class="btn btn-primary" data-a="ok">บันทึก</button></div>`, { sticky: true });
      const $m = s => m.el.querySelector(s);
      let pick = list.includes(cur.reason) ? cur.reason : '';
      const show = () => {
        m.el.querySelectorAll('.why').forEach(b => b.classList.toggle('on', b.dataset.w === pick));
        $m('#why-l').innerHTML = pick === 'อื่นๆ' ? 'พิมพ์เหตุผล <b style="color:var(--bad)">(ต้องใส่)</b>' : 'รายละเอียดเพิ่ม (ไม่ใส่ก็ได้)';
        $m('[data-a=ok]').disabled = !pick; $m('#why-e').textContent = '';
      };
      show();
      m.el.querySelectorAll('.why').forEach(b => b.onclick = () => { pick = b.dataset.w; show(); if (pick === 'อื่นๆ') $m('#why-t').focus(); });
      $m('[data-a=x]').onclick = () => { m.close(); done(null); };
      $m('[data-a=ok]').onclick = () => {
        const note = $m('#why-t').value.trim();
        if (pick === 'อื่นๆ' && note.length < 3) { $m('#why-e').textContent = 'เลือก "อื่นๆ" ช่วยพิมพ์เหตุผลสั้นๆ ด้วยครับ'; $m('#why-t').focus(); return; }
        m.close(); done({ reason: pick, note });
      };
    });
  },
  // แยก: ไฟล์ของฉบับปัจจุบัน (rev) อยู่บน · ไฟล์ของฉบับเก่าอยู่ท้าย สีแดง (เก็บไว้เป็นหลักฐาน ใช้กับฉบับนี้ไม่ได้)
  signedList(doc, label, list, canAdd, rev) {
    rev = Number(rev) || 0;
    const cur = list.filter(f => (Number(f.rev) || 0) === rev).reverse(), old = list.filter(f => (Number(f.rev) || 0) !== rev).reverse();
    if (cur.length === 1 && !old.length && !canAdd) { UI.openSigned(doc, cur[0].id); return Promise.resolve(false); }
    const dt = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}.${m[5]} น.` : ''; };
    const rv = n => Number(n) ? 'rev.' + String(n).padStart(2, '0') : 'ฉบับแรก';
    const row = (f, o) => `<button class="att-row open${o ? ' old' : ''}" data-id="${esc(f.id)}"><span class="pdf${f.type === 'application/pdf' ? '' : ' img'}">${f.type === 'application/pdf' ? 'PDF' : 'รูป'}</span><span class="n">${esc(f.name || 'ไฟล์')}</span><small class="mut">${o ? `<b>${rv(f.rev)}</b> · ` : ''}${dt(f.at)}</small></button>`;
    return new Promise(done => {
      const m = UI.modal(`<h3>📎 ใบที่ลูกค้าเซ็น · ${esc(label)}</h3>
        ${cur.length ? `<p class="att-h">✅ ฉบับปัจจุบัน (${rv(rev)}) · ${cur.length} ไฟล์</p><div class="att-list">${cur.map(f => row(f)).join('')}</div>`
          : `<p class="att-h warn">⚠️ ฉบับปัจจุบัน (${rv(rev)}) ลูกค้ายังไม่ได้เซ็น<br><small>แนบใบที่เซ็นใหม่ตอนเลือก "ได้งาน"</small></p>`}
        ${old.length ? `<p class="att-h old">🔴 ฉบับเก่า · ${old.length} ไฟล์ <small>(เก็บเป็นหลักฐาน ใช้กับฉบับนี้ไม่ได้)</small></p><div class="att-list">${old.map(f => row(f, true)).join('')}</div>` : ''}
        <div class="modal-actions">${canAdd ? '<button class="btn" data-a="add">➕ แนบเพิ่ม</button>' : ''}<button class="btn btn-primary" data-a="x">ปิด</button></div>`, { sticky: true });
      m.el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => UI.openSigned(doc, b.dataset.id));
      m.el.querySelector('[data-a=x]').onclick = () => { m.close(); done(false); };
      const a = m.el.querySelector('[data-a=add]'); if (a) a.onclick = () => { m.close(); done(true); };
    });
  },
  // เปิดไฟล์ใบที่ลูกค้าเซ็น (แท็บใหม่)
  async openSigned(doc, id) {
    const w = window.open('', '_blank');
    const r = await Api.call('getSignedFile', { doc_no: doc, id }, { label: 'กำลังเปิดไฟล์...' });
    if (!r.success) { if (w) w.close(); return UI.alert(r.message); }
    const [h, b64] = r.data.split(','), type = (h.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type }));
    if (w) w.location.href = url; else location.href = url;
  },
  toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
  }
};

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
