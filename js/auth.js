// ============================================================
//  Session + แถบเมนูบน + ป็อปอัพทั่วไป
// ============================================================
// เวอร์ชันหน้าเว็บ — ปรับทุกครั้งที่ขึ้นเว็บ (โชว์มุมบนซ้าย ให้รู้ว่าเครื่องนี้ได้ของล่าสุดแล้วหรือยัง)
const APP_BUILD = { v: '20261222i', at: '22/12/2026 16:30' };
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
    Object.keys(localStorage).filter(k => k.startsWith('qt_draft')).forEach(k => localStorage.removeItem(k));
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
        done(a === 'ok' ? { so, sale: r.sale } : { so: '' });
      });
    });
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
