// ============================================================
//  เรียกหลังบ้าน (Apps Script) — POST text/plain เสมอ (กัน CORS preflight · ไม่ส่ง token ใน URL)
//  ทดสอบในเครื่อง: http://localhost:xxxx/?mock=1 → ใช้ข้อมูลจำลองใน _local/mock.js (ไม่ขึ้น GitHub)
// ============================================================
const Api = (() => {
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (isLocal && new URLSearchParams(location.search).get('mock') === '1') sessionStorage.setItem('qt_mock', '1');
  const useMock = isLocal && sessionStorage.getItem('qt_mock') === '1';

  let mockReady = null;
  function loadMock() {
    if (!mockReady) mockReady = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = '_local/mock.js';
      s.onload = ok; s.onerror = () => fail(new Error('ไม่พบ _local/mock.js'));
      document.head.appendChild(s);
    });
    return mockReady;
  }

  // ---------- ตัวหมุนโหลด + ตัวเลข % วิ่ง (ให้รู้ว่าระบบยังทำงาน ไม่ค้าง) ----------
  // % เป็นค่าประมาณ: วิ่งเร็วช่วงแรกแล้วช้าลงจนรอที่ 95% · ได้คำตอบแล้วขึ้น 100% แล้วปิด
  // เกิน 10 วินาที → บอกว่ายังทำงานอยู่ ไม่ได้ค้าง
  const SLOW_MS = 10000;
  let loaderEl = null, loaderCount = 0, loaderTimer = null, slowTimer = null, pct = 0;
  function loader(on, label) {
    if (!loaderEl) {
      loaderEl = document.createElement('div');
      loaderEl.className = 'app-loader';
      loaderEl.innerHTML = '<div class="loader-box"><div class="spinner-wrap"><div class="spinner"></div><span class="pct">0%</span></div><div class="lbl"></div><div class="slow" hidden>Google ตอบช้ากว่าปกติ ยังทำงานอยู่ รอสักครู่</div></div>';
      document.body.appendChild(loaderEl);
    }
    const pctEl = loaderEl.querySelector('.pct');
    if (on) {
      loaderCount++;
      loaderEl.querySelector('.lbl').textContent = label || 'กำลังโหลด...';
      if (loaderCount === 1) {
        pct = 0; pctEl.textContent = '0%';
        loaderEl.classList.add('show');
        clearTimeout(slowTimer);
        slowTimer = setTimeout(() => { loaderEl.querySelector('.slow').hidden = false; }, SLOW_MS);
        loaderEl.querySelector('.slow').hidden = true;
        clearInterval(loaderTimer);
        loaderTimer = setInterval(() => {
          if (pct < 95) pct += Math.max(1, Math.round((95 - pct) * 0.08));
          pctEl.textContent = Math.min(pct, 95) + '%';
        }, 120);
      }
      return;
    }
    loaderCount = Math.max(0, loaderCount - 1);
    if (loaderCount) return;
    clearInterval(loaderTimer); clearTimeout(slowTimer);
    pctEl.textContent = '100%';
    setTimeout(() => { if (!loaderCount) loaderEl.classList.remove('show'); }, 180);
  }

  // ---------- จำข้อมูลล่าสุดไว้ในแท็บนี้ (เปิดเมนูซ้ำ = เห็นทันที แล้วอัปเดตเงียบๆ) ----------
  // opts.cache: ใช้ข้อมูลที่จำไว้ก่อน แล้วดึงใหม่เบื้องหลัง → ถ้าต่างจากเดิมเรียก opts.onFresh(ข้อมูลใหม่)
  // เก็บใน sessionStorage (ปิดแท็บ = หาย · ออกจากระบบ = ล้าง) · แยกตาม user · ไม่จำเบอร์โทร
  // ทำคำสั่งบันทึก/แก้ไขใดๆ → ล้างที่จำไว้ทั้งหมด หน้าถัดไปจึงเห็นของที่เพิ่งบันทึกทันที
  const READ = ['listQuotes', 'salesMatch', 'customers360', 'customers', 'listActs', 'listIssues', 'listUsers', 'listForms', 'getQuote', 'getRevisions', 'peekNextNo', 'ping', 'me', 'custPhone', 'syncStatus', 'getSign', 'getSigns', 'getSignedFile', 'quoteInit'];
  const CP = 'qt_c:';
  // กด F5 / รีเฟรช = อยากได้ข้อมูลล่าสุด → ไม่ใช้ที่จำไว้ (เฉพาะการเปิดหน้าครั้งนั้น)
  const RELOAD = (() => { try { return performance.getEntriesByType('navigation')[0].type === 'reload'; } catch (e) { return false; } })();
  let wrote = false;      // เปิดหน้านี้มาแล้วเคยบันทึกอะไรไหม (ปุ่มย้อนกลับใช้ตัดสินว่าต้องดึงของใหม่)
  function clearCache() { try { Object.keys(sessionStorage).filter(k => k.startsWith(CP)).forEach(k => sessionStorage.removeItem(k)); } catch (e) {} }
  function ckey(action, data) {
    const d = Object.assign({}, data); delete d.refresh;
    const u = (typeof Auth !== 'undefined' && Auth.user()) || {};
    return CP + (u.id || '') + ':' + action + ':' + JSON.stringify(d);
  }
  // บีบอัด (gzip) ก่อนจำ — ข้อมูลภาษาไทยเล็กลงราว 10 เท่า จึงจำได้ทุกหน้าในพื้นที่ ~5 MB ของเบราว์เซอร์
  const ZIP = typeof CompressionStream !== 'undefined';
  async function pack(s) {
    if (!ZIP) return 'J' + s;
    const u8 = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return 'Z' + btoa(bin);
  }
  async function unpack(v) {
    if (v[0] !== 'Z') return v.slice(1);
    const bin = atob(v.slice(1)), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function cget(k) {
    try { const v = sessionStorage.getItem(k); if (!v) return null; const s = await unpack(v); return { s, r: JSON.parse(s) }; }
    catch (e) { return null; }
  }
  async function cput(k, r) {
    const c = Object.assign({}, r); delete c.newToken;
    const s = JSON.stringify(c);
    try {
      const v = await pack(s);
      try { sessionStorage.setItem(k, v); }
      catch (e) {   // เต็ม → ทิ้งของหน้าอื่นที่จำไว้ แล้วลองใหม่ · ยังไม่พอ = ไม่จำหน้านี้
        Object.keys(sessionStorage).filter(x => x.startsWith(CP) && x !== k).forEach(x => sessionStorage.removeItem(x));
        try { sessionStorage.setItem(k, v); } catch (_) { sessionStorage.removeItem(k); }
      }
    } catch (e) {}
    return s;
  }

  async function call(action, data = {}, opts = {}) {
    if (!READ.includes(action)) { clearCache(); wrote = true; }
    if (opts.cache) {
      const key = ckey(action, data), sub = Object.assign({}, opts, { cache: false });
      const hit = !data.refresh && !opts.fresh && !RELOAD && await cget(key);
      if (hit) {
        call(action, data, Object.assign(sub, { silent: true })).then(async r => {
          if (r && r.success && (await cput(key, r)) !== hit.s && opts.onFresh) opts.onFresh(r);
        });
        return hit.r;
      }
      const r = await call(action, data, sub);
      if (r && r.success) await cput(key, r);
      return r;
    }
    const body = Object.assign({ action, token: Auth.token() }, data);
    if (!opts.silent) loader(true, opts.label);
    const t0 = Date.now();
    let ok = false;
    try {
      let res;
      if (useMock) {
        await loadMock();
        res = await window.MockAPI(JSON.parse(JSON.stringify(body)));
      } else {
        if (!API_URL) throw new Error('ยังไม่ได้ตั้งค่า API_URL ใน js/config.js');
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), opts.timeout || 90000);
        let text;
        try {
          const r = await fetch(API_URL, {
            method: 'POST', body: JSON.stringify(body), signal: ctrl.signal,
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }
          });
          text = await r.text();
        } finally { clearTimeout(timer); }
        try { res = JSON.parse(text); }
        catch (_) { res = { success: false, code: 'NET', message: 'เซิร์ฟเวอร์ตอบกลับผิดปกติ ลองใหม่อีกครั้ง' }; }
      }
      ok = true;
      if (res.newToken) Auth.setToken(res.newToken);
      if (res.code === 'AUTH' && !opts.keepOnAuthFail) Auth.logout(true);
      return res;
    } catch (e) {
      const msg = e.name === 'AbortError'
        ? 'Google ตอบช้าเกินไป — กด F5 โหลดหน้าใหม่ แล้วดูว่าข้อมูลบันทึกไปแล้วหรือยัง ก่อนกดซ้ำ'
        : e instanceof TypeError ? 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่' : (e.message || 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ต');
      return { success: false, code: 'NET', message: msg };   // NET = ไม่ได้รับคำตอบ (อาจบันทึกไปแล้วก็ได้)
    } finally {
      if (!opts.silent) loader(false);
      netMark(action, Date.now() - t0, ok);
    }
  }

  // ---------- สถานะการเชื่อมต่อ (จุดสีมุมขวาบน) ----------
  // จำเวลาตอบของคำสั่งล่าสุด · 🟢 < 3 วิ · 🟠 3-8 วิ · 🔴 > 8 วิ หรือเชื่อมต่อไม่ได้
  // คำสั่งที่อ่านชีตโปรเจกต์อื่น (หน้าลูกค้า/เทียบยอด/ดูเบอร์) ช้าเป็นปกติ → ไม่เอามาตัดสินความไว
  const HEAVY = ['customers360', 'salesMatch', 'custPhone', 'syncStatus', 'snapSave', 'snapDrop', 'syncLive', 'indFillPreview', 'indFill', 'indConvert'];
  function netMark(action, ms, ok) {
    if (HEAVY.includes(action) && ok) return;
    try { sessionStorage.setItem('qt_net', JSON.stringify({ ms, ok, at: Date.now() })); } catch (e) {}
    window.dispatchEvent(new Event('qt-net'));
  }
  function netStatus() { try { return JSON.parse(sessionStorage.getItem('qt_net') || 'null'); } catch (e) { return null; } }

  return { call, useMock, netStatus, clearCache, loader, wrote: () => wrote };
})();

// ติดตั้งเป็นแอปได้ (คอม/มือถือ) — sw.js ไม่แคชข้อมูลใดๆ
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
