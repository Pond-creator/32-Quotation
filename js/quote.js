// ============================================================
//  หน้าออก/แก้ใบเสนอราคา
//  quote.html            = ออกใบใหม่
//  quote.html?doc=QT...  = เปิดใบเดิม (เจ้าของ/แอดมิน = แก้ได้ · คนอื่น = ดูและพิมพ์)
//  quote.html?copy=QT... = คัดลอกใบเดิมเป็นใบใหม่
// ============================================================
(async function () {
  const user = Auth.require(['admin', 'sales', 'view', 'manager']);
  if (!user) return;

  const params = new URLSearchParams(location.search);
  const paper = document.getElementById('paper');
  const bar = document.getElementById('action-bar');
  const fileInput = document.getElementById('file-img');
  let q = null, mode = 'edit', dirty = false, customers = [], imgTarget = -1, imgSlot = 1, mySign = null, mySignId = '', mySignN = 0;   // mySign: null = ยังโหลดไม่เสร็จ/โหลดไม่ได้ · '' = ยังไม่เคยมีลายเซ็น
  // ✅ อนุมัติโดย Manager: ใบที่รออนุมัติ → เซลล์ดูตัวอย่าง/จัดหน้าได้ แต่พิมพ์ไม่ได้ (Manager/ผู้ดูแลพิมพ์ได้)
  const approver = Auth.approver(user);
  const printLocked = () => !!(q && q.original_doc_no) && q.appr === 'wait' && !approver;
  const fmtTs = v => { const d = new Date(String(v || '').replace(' ', 'T')); if (isNaN(d)) return String(v || ''); const p2 = n => String(n).padStart(2, '0');
    return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const apprTag = () => !q.original_doc_no ? '' : q.appr === 'wait'
    ? '<span class="appr appr-wait" title="Manager ต้องเซ็นอนุมัติก่อน ถึงพิมพ์ส่งลูกค้าได้">🟠 รอ Manager อนุมัติ</span>'
    : q.appr === 'ok' ? `<span class="appr appr-ok" title="อนุมัติโดย ${esc(q.approved_by || '')} · ${esc(fmtTs(q.approved_at))}">🟢 อนุมัติแล้ว</span>`
    : '<span class="appr appr-pre" title="ใบที่ออกก่อนขึ้นระบบจริง (ปี 2026) ถือว่าอนุมัติแล้ว">✓ อนุมัติก่อนขึ้นระบบจริง</span>';
  const isDone = () => !!(q && q.original_doc_no) && (q.status === 'won' || q.status === 'lost');   // จบงานแล้ว → แก้ = rev ใหม่
  const isMine = () => !q.original_doc_no || String(q.owner_id) === String(user.id);

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  // ไม่คิด VAT (ลูกค้าต่างประเทศ/ยกเว้น) = อัตรา VAT ในใบเป็น 0
  const stdVat = () => { const t = Auth.template() || {}; return t.vat_rate == null || Number(t.vat_rate) === 0 ? 7 : Number(t.vat_rate); };
  const noVat = () => q.template.vat_rate != null && Number(q.template.vat_rate) === 0;
  function setNoVat(on) { q.template.vat_rate = on ? 0 : stdVat(); touch(); render(); }
  const draftKey = () => `qt_draft_${user.id}_${q && q.original_doc_no ? q.original_doc_no : 'new'}`;

  function blank() {
    return {
      doc_no: '', auto_no: true, doc_date: today(), customer_name: '', address: '', tax_id: '', contact: '',
      tel: '', email: '', industry: '', shipped_from: 'BANGKOK', payment: 'Bank Transfer', seller_line: sellerLine(),
      items: [{}], template: clone(Auth.template() || {})
    };
  }

  // ---------------- เริ่มต้น ----------------
  const docParam = params.get('doc'), copyParam = params.get('copy');
  // ← ย้อนกลับ: กลับหน้าที่กดเข้ามา · ยังไม่ได้บันทึกอะไร = ถอยกลับที่เดิม (ตัวกรอง/ตำแหน่งไม่หาย) · บันทึกแล้ว = เปิดใหม่ให้เห็นข้อมูลล่าสุด
  // กรอกค้างอยู่ → ตัวเตือน "ยังไม่ได้บันทึก" ด้านล่างไฟล์ดักก่อนเสมอ
  const qBack = document.getElementById('q-back');
  const from = document.referrer.startsWith(location.origin + '/') && (/\/((?:list|customers|acts|issues)\.html)(?:[?#]|$)/.exec(document.referrer) || [])[1];
  if (from) qBack.href = from;
  qBack.addEventListener('click', e => {
    if (!from || Api.wrote() || history.length < 2 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); history.back();
  });
  let pvOnly = params.get('pv') === '1' && !!docParam;      // มาจากปุ่ม 👁️ ดู/พิมพ์ ในหน้ารายการ → เปิดตัวอย่างเลย แบบดูอย่างเดียว (กันเผลอแก้ใบที่อนุมัติแล้ว)
  if (docParam || copyParam) {
    const r = await Api.call('getQuote', { doc_no: docParam || copyParam }, { label: 'กำลังเปิดเอกสาร...' });
    if (!r.success) { await UI.alert(r.message); location.href = 'list.html'; return; }
    if (copyParam) {
      if (Auth.ro(user)) { location.href = 'list.html'; return; }
      const src = r.quote;
      q = Object.assign(blank(), {
        customer_name: src.customer_name, address: src.address, tax_id: src.tax_id, contact: src.contact,
        tel: src.tel, email: src.email, industry: src.industry || '', shipped_from: src.shipped_from, payment: src.payment, discount: src.discount || '',
        items: src.items.map(it => ({ code: it.code, description: it.description, qty: it.qty, unit_price: it.unit_price,
                                       image_id: it.image_id, image_data: it.image_data, img_w: it.img_w,
                                       image2_id: it.image2_id, image2_data: it.image2_data, img2_w: it.img2_w, img2_x: it.img2_x, img2_y: it.img2_y, row_h: it.row_h })),
        template: src.template
      });
      dirty = true;
      history.replaceState(null, '', 'quote.html');
    } else {
      q = r.quote;
      q.original_doc_no = q.doc_no;
      q.auto_no = false;
      mode = (q.can_edit && !Auth.ro(user) && !pvOnly) ? 'edit' : 'view';
      if (mode === 'edit') await restoreEdit();
    }
  } else {
    if (Auth.ro(user)) { location.href = 'list.html'; return; }
    q = blank();
    const saved = readDraft();
    if (saved && await UI.confirm('มีใบเสนอราคาที่กรอกค้างไว้ยังไม่ได้บันทึก\nจะกู้คืนมากรอกต่อไหม?', 'กู้คืน', 'เริ่มใบใหม่')) {
      q = saved; dirty = true;
    } else clearDraft();
  }

  render();
  if (pvOnly) openPreview();
  // เปิดหน้ากรอก: ขอครั้งเดียวได้ครบ (ผู้ใช้ + รายชื่อลูกค้า + เลขถัดไป) · หลังบ้านรุ่นเก่ายังไม่มีคำสั่งนี้ → แยกขอแบบเดิม
  let safeRetry = false;                       // true = หลังบ้านกันใบซ้ำได้ กดบันทึกซ้ำได้เลย
  let init = null;
  if (mode === 'edit' && !Auth.ro(user)) {
    init = Api.call('quoteInit', { date: q.auto_no ? q.doc_date : '' }, { silent: true }).then(r => {
      if (r.success) safeRetry = !!r.dedupe;
      return r.success ? r : null;
    });
  }
  const orCall = (pick, action) => (init || Promise.resolve(null)).then(r => r ? pick(r) : Api.call(action, {}, { silent: true }));
  if (mode === 'edit' && !Auth.ro(user)) {     // ข้อมูลผู้ใช้ล่าสุด (เบอร์โทร/บรรทัดผู้นำเสนอที่แอดมินเพิ่งแก้) → ใบใหม่ที่ยังไม่ได้แตะบรรทัดนี้ อัปเดตให้
    orCall(r => ({ success: true, user: r.user }), 'me').then(r => {
      if (!r.success || !r.user) return;
      const before = sellerLine();
      Object.assign(user, r.user); localStorage.setItem('qt_user', JSON.stringify(user));
      if (!q.original_doc_no && q.seller_line === before && sellerLine() !== before) {
        q.seller_line = sellerLine();
        const el = paper.querySelector('[data-k="seller_line"]'); if (el) el.value = q.seller_line;
      }
    });
  }
  if ((mode === 'edit' && !Auth.ro(user)) || approver) {     // ลายเซ็นของฉัน (จำไว้ในแท็บ) · ใบใหม่ที่มีลายเซ็นแล้ว = ใส่ให้เลย · Manager ใช้เซ็นอนุมัติ
    loadSign().then(ok => {
      if (!ok) return;
      if (!q.original_doc_no && q.sign_on === undefined && mySign) { q.sign_on = true; q.sign_data = mySign; render(); }
      else renderTools();
    });
  }
  if (mode === 'edit') {
    if (q.auto_no) { const dt = q.doc_date; (init || Promise.resolve(null)).then(r => r && r.next && dt === q.doc_date ? applyNo(r.next) : q.auto_no && peekNo()); }
    orCall(r => ({ success: true, customers: r.customers }), 'customers').then(r => {
      if (!r.success) return;
      customers = r.customers;
      document.getElementById('dl-customers').innerHTML =
        customers.map(c => `<option value="${esc(c.customer_name)}">${esc(c.tax_id || '')}</option>`).join('');
    });
  }

  // ---------------- วาดหน้า ----------------
  function render() {
    document.getElementById('mode-label').innerHTML = mode === 'view'
      ? `ดูเอกสาร <b>${esc(Doc.docLabel(q))}</b> <small>(ของ ${esc(q.owner_name || '')} · ดูและพิมพ์ได้อย่างเดียว)</small>`
      : q.original_doc_no ? `แก้ไขเอกสาร <b>${esc(q.original_doc_no + Doc.revTxt(q))}</b>` : 'ออกใบเสนอราคาใหม่';
    if (q.original_doc_no) document.getElementById('mode-label').insertAdjacentHTML('beforeend', ' ' + apprTag()
      + (mode === 'edit' && isDone() ? ` <span class="appr appr-done" title="ลูกค้าเซ็น/ปิดงานแล้ว · ถ้าแก้ไขแล้วบันทึก = ออกเป็น rev ใหม่ และต้องรอ Manager อนุมัติอีกครั้ง">🔒 ${q.status === 'won' ? 'ได้งานแล้ว' : 'ไม่ได้งาน'} · แก้ไข = ออก rev.${String((Number(q.rev_no) || 0) + 1).padStart(2, '0')}</span>` : ''));
    document.querySelector('.legend').style.display = mode === 'edit' ? '' : 'none';
    paper.innerHTML = Doc.render(q, q.template, mode === 'edit' ? 'edit' : 'print');
    renderBar();
    renderTools();
    decorateAppr();
    if (mode !== 'edit') return;
    paper.querySelectorAll('textarea').forEach(autoGrow);
    docNoHint();
  }

  // ช่อง Approved By ในใบ: Manager กดเพื่อเซ็นอนุมัติ · เซลล์เห็น "รอ Manager อนุมัติ" (ป้ายไม่พิมพ์ลงกระดาษ)
  function decorateAppr() {
    const box = paper.querySelector('.s-appr');
    if (!box || !q.original_doc_no) return;
    if (approver) {
      box.classList.add('can-appr');
      box.title = q.appr === 'ok' ? 'อนุมัติแล้ว · กดเพื่อดู / ยกเลิกอนุมัติ' : 'กดเพื่อเซ็นอนุมัติใบนี้';
      if (q.appr !== 'ok') box.insertAdjacentHTML('beforeend', '<span class="appr-hint go no-print">✍️ กดเพื่อเซ็นอนุมัติ</span>');
      box.onclick = openApprove;
    } else if (q.appr === 'wait') box.insertAdjacentHTML('beforeend', '<span class="appr-hint wait no-print">🟠 รอ Manager อนุมัติ</span>');
  }
  function apprBtn() {
    return approver && q.original_doc_no
      ? `<button class="btn${q.appr === 'ok' ? '' : ' btn-appr'}" id="b-appr">${q.appr === 'ok' ? '🟢 อนุมัติแล้ว' : '✍️ เซ็นอนุมัติ'}</button>` : '';
  }

  function renderBar() {
    if (mode === 'view') {
      const lk = printLocked();
      bar.innerHTML = `<a class="btn" href="list.html">← กลับหน้ารายการ</a>
        ${!Auth.ro(user) ? `<a class="btn" href="quote.html?copy=${encodeURIComponent(q.doc_no)}">📄 คัดลอกเป็นใบใหม่</a>` : ''}
        <div class="sp"></div>${apprBtn()}
        <button class="btn" id="b-pv">👁️ ดูตัวอย่าง</button>
        <button class="btn btn-primary" id="b-print"${lk ? ' disabled title="ใบนี้รอ Manager เซ็นอนุมัติก่อน ถึงพิมพ์ได้"' : ''}>${lk ? '🔒 รอ Manager อนุมัติ' : '🖨️ พิมพ์ / บันทึก PDF'}</button>`;
      bar.querySelector('#b-print').onclick = () => { if (!printLocked()) printDoc(q); };
      bar.querySelector('#b-pv').onclick = openPreview;
      const ba = bar.querySelector('#b-appr'); if (ba) ba.onclick = openApprove;
      return;
    }
    bar.innerHTML = `
      <div class="sum">ยอดรวม <b id="bar-total">${Doc.money(Doc.calc(q, q.template).total)}</b> บาท <small>(รวม VAT)</small></div>
      ${apprTag()}
      ${q.original_doc_no ? `<button class="btn" id="b-so" title="ลูกค้าสั่งแล้ว ใส่เลข SO เพื่อผูกยอดขายจริง">🔗 ${q.so_ref ? 'SO ' + esc(q.so_ref) : 'ใส่เลข SO ถ้าออกเลขแล้ว'}</button>` : ''}
      <div class="sp"></div>
      ${q.original_doc_no ? '' : `<button class="btn" id="b-clear">🧹 ล้างฟอร์ม</button>`}
      ${apprBtn()}
      <button class="btn" id="b-pv" title="ดูหน้าตาก่อนพิมพ์ · พิมพ์ได้จากในนี้ · ขยับลายเซ็น / บีบหรือลบบรรทัดเงื่อนไขได้">👁️ ดูตัวอย่าง / พิมพ์</button>
      <button class="btn btn-primary btn-lg" id="b-save">✅ ยืนยันบันทึก</button>`;
    bar.querySelector('#b-save').onclick = () => save(false);
    const bso = bar.querySelector('#b-so');
    if (bso) bso.onclick = async () => {
      if (printLocked()) { UI.alert('ใบนี้ยังรอ Manager อนุมัติ — ใส่เลข SO ได้หลังอนุมัติ'); return; }
      const r = await UI.linkSO(q.original_doc_no, q.so_ref, q.sale_code);
      if (r) {
        q.so_ref = r.so; q.status = r.status || (r.so ? 'won' : 'open'); render();
        if (r.so && q.status !== 'won') UI.alert('ผูกเลข SO แล้ว ✓\nเมื่อลูกค้าเซ็นแล้ว ไปที่หน้ารายการ → เปลี่ยนสถานะเป็น "ได้งาน" แล้วแนบใบที่ลูกค้าเซ็น');
      }
    };
    bar.querySelector('#b-pv').onclick = openPreview;
    const ba = bar.querySelector('#b-appr'); if (ba) ba.onclick = openApprove;
    const c = bar.querySelector('#b-clear');
    if (c) c.onclick = async () => {
      if (!await UI.confirm('ล้างข้อมูลที่กรอกทั้งหมด แล้วเริ่มใบใหม่?', 'ล้างฟอร์ม')) return;
      clearDraft(); q = blank(); dirty = false; render(); peekNo();
    };
  }

  async function savePrint() {
    if (dirty || !q.original_doc_no) {
      if (!await UI.confirm('ต้องบันทึกเข้าระบบก่อนพิมพ์ (จะได้เลขเอกสารจริง)\nบันทึกเลยไหม?', 'บันทึกแล้วพิมพ์')) return;
      if (!(await save(true))) return;
    }
    if (printLocked()) { await UI.alert('บันทึกแล้ว ✓\nใบนี้ต้องรอ Manager เซ็นอนุมัติก่อน ถึงพิมพ์ส่งลูกค้าได้\n(ดูสถานะได้ที่หน้ารายการ · อนุมัติแล้วจะขึ้น 🟢)', '🟠 รอ Manager อนุมัติ'); return; }
    printDoc(q);
  }

  // ---------------- ✍️ Manager เซ็นอนุมัติ (เซ็นบนจอ / แนบรูป / ใช้ลายเซ็นเดิม) · ยกเลิกอนุมัติได้ ----------------
  // ลายเซ็นของฉัน: เรียกซ้ำระหว่างโหลด = รอรอบเดิม ไม่ยิงซ้ำ
  function loadSign() {
    if (!loadSign.p) {
      const set = r => { mySign = r.sign || ''; mySignId = r.id || ''; mySignN = r.count || 0; };
      loadSign.p = Api.call('getSign', {}, { silent: true, cache: true, onFresh: set }).then(r => { loadSign.p = null; if (r.success) set(r); return r.success; });
    }
    return loadSign.p;
  }
  // รอจนรู้แน่ว่ามีลายเซ็นหรือไม่ ก่อนเปิดหน้าต่างเซ็น (เดิมเปิดเลย → ลายเซ็นดูเหมือนหาย)
  async function waitSign() {
    if (mySign !== null) return true;
    UI.toast('⏳ กำลังโหลดลายเซ็นของคุณ...');
    if (await loadSign() || await loadSign()) return true;
    return UI.confirm('โหลดลายเซ็นที่บันทึกไว้ไม่สำเร็จ (ลายเซ็นเดิมไม่ได้หาย)\nกด "ยกเลิก" แล้วลองใหม่อีกครั้ง หรือเซ็นใหม่ตอนนี้เลยก็ได้', '✍️ เซ็นใหม่');
  }

  async function openApprove() {
    if (openApprove.busy) return;
    openApprove.busy = true;
    try { if (approver && q.original_doc_no && !dirty && q.appr !== 'ok' && !(await waitSign())) return; } finally { openApprove.busy = false; }
    if (!approver || !q.original_doc_no) return;
    if (dirty) { UI.alert('มีการแก้ไขที่ยังไม่บันทึก — กดบันทึกก่อน แล้วค่อยอนุมัติ'); return; }
    const after = r => {
      if (!r.success) { if (r.code === 'STALE') UI.alert(r.message).then(() => location.reload()); else UI.alert(r.message); return false; }
      q = r.quote; q.original_doc_no = q.doc_no; q.auto_no = false; dirty = false; render(); return true;
    };
    if (q.appr === 'ok') {
      const m = UI.modal(`<div class="done-ico">🟢</div><h3 class="center">อนุมัติแล้ว</h3>
        <p class="center">โดย <b>${esc(q.approved_by || '')}</b> · ${esc(fmtTs(q.approved_at))}</p>
        ${q.appr_sign_data ? `<p class="center"><img src="${q.appr_sign_data}" alt="" style="max-height:60px;max-width:70%"></p>` : ''}
        <div class="done-actions"><button class="btn btn-primary" data-a="close">ปิด</button>
          <button class="btn" data-a="undo" style="color:var(--bad)">↩️ ยกเลิกอนุมัติ (กลับเป็นรออนุมัติ)</button></div>`, { cls: 'modal-done' });
      m.el.querySelector('[data-a=close]').onclick = m.close;
      m.el.querySelector('[data-a=undo]').onclick = async () => {
        m.close();
        if (!(await UI.confirm(`ยกเลิกการอนุมัติใบ ${q.doc_no}?\nเซลล์จะพิมพ์ใบนี้ไม่ได้จนกว่าจะอนุมัติใหม่`, '↩️ ยกเลิกอนุมัติ'))) return;
        if (after(await Api.call('approveQuote', { doc_no: q.doc_no, undo: true, updated_at: q.updated_at }, { label: 'กำลังยกเลิก...' }))) UI.toast('ยกเลิกอนุมัติแล้ว');
      };
      return;
    }
    const m = UI.modal(`<h3>✍️ เซ็นอนุมัติใบ ${esc(q.doc_no)}</h3>
      <p class="hint">${esc(q.customer_name)} · ยอดรวม <b>${Doc.money(q.total)}</b> บาท · เซลล์ ${esc(q.owner_name || '')}</p>
      ${mySign ? `<label class="chk sig-use"><input type="radio" name="sg" value="old" checked> ใช้ลายเซ็นล่าสุดของฉัน <img src="${mySign}" alt=""></label>
      <div id="sig-olds"></div>${mySignN > 1 ? `<button class="btn btn-sm" id="sig-more">🗂️ เลือกลายเซ็นอื่นที่เคยใช้ (${mySignN - 1})</button>` : ''}
      <label class="chk sig-use"><input type="radio" name="sg" value="new"> เซ็นใหม่ / แนบรูปลายเซ็น</label>` : '<p class="mut">เซ็นในกรอบด้วยเมาส์หรือนิ้ว หรือแนบรูปลายเซ็น (พื้นขาว) · ระบบจำไว้ใช้ครั้งต่อไป</p>'}
      <div id="sig-new"${mySign ? ' style="display:none"' : ''}>
        <canvas id="sig-c" class="sig-pad" width="600" height="220"></canvas>
        <div class="sig-tools"><button class="btn btn-sm" id="sig-clear">🧽 ล้างกรอบ</button>
          <button class="btn btn-sm" id="sig-up">📁 แนบรูปลายเซ็น</button><input type="file" id="sig-f" accept="image/*" style="display:none"></div>
      </div>
      <label class="chk appr-ok-chk" style="margin-top:12px;font-weight:600"><input type="checkbox" id="ap-ok"> ✅ ตรวจแล้ว อนุมัติใบเสนอราคานี้</label>
      <p class="err" id="sig-err"></p>
      <div class="modal-actions"><button class="btn" id="sig-no">ยกเลิก</button><button class="btn btn-primary" id="sig-ok" disabled>✅ อนุมัติ</button></div>`, { cls: 'wide', sticky: true });   // sticky: เผลอกดนอกกรอบแล้วลายเซ็นที่เพิ่งเซ็นไม่หาย
    const $m = s => m.el.querySelector(s), err = t => $m('#sig-err').textContent = t;
    const c = $m('#sig-c'), g = c.getContext('2d');
    let drawn = false, last = null;
    const clear = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); drawn = false; };
    clear();
    const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); last = pos(e); drawn = true; g.beginPath(); g.arc(last[0], last[1], 1.4, 0, 7); g.fillStyle = '#10204a'; g.fill(); });
    c.addEventListener('pointermove', e => {
      if (!last) return;
      const p = pos(e);
      g.strokeStyle = '#10204a'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => c.addEventListener(t, () => last = null));
    $m('#sig-clear').onclick = clear;
    const fi = $m('#sig-f');
    $m('#sig-up').onclick = () => fi.click();
    fi.onchange = () => {
      const file = fi.files[0]; fi.value = ''; if (!file) return;     // ล้างค่า → เลือกไฟล์เดิมซ้ำได้
      const img = new Image();
      img.onerror = () => err('เปิดรูปนี้ไม่ได้ — ใช้ไฟล์ JPG หรือ PNG');
      img.onload = () => { clear(); const s = Math.min(c.width / img.width, c.height / img.height); const w = img.width * s, h = img.height * s;
        g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h); drawn = true; URL.revokeObjectURL(img.src); };
      img.src = URL.createObjectURL(file);
    };
    const picked = () => { const r = m.el.querySelector('input[name=sg]:checked'); return r ? r.value : 'new'; };
    const useOld = () => picked() !== 'new';
    const curId = mySignId;
    m.el.addEventListener('change', e => { if (e.target.name === 'sg') { $m('#sig-new').style.display = useOld() ? 'none' : ''; err(''); } });
    const more = $m('#sig-more');
    if (more) more.onclick = async () => {       // โหลดรูปเฉพาะตอนอยากเลือก (หน้าต่างอนุมัติจะได้ไม่ช้า)
      more.disabled = true; more.textContent = '⏳ กำลังโหลด...';
      const r = await Api.call('getSigns', {}, { silent: true });
      if (!m.el.isConnected) return;
      if (!r.success) { more.disabled = false; more.textContent = '🗂️ โหลดไม่สำเร็จ กดลองใหม่'; return; }
      more.remove();
      $m('#sig-olds').innerHTML = r.signs.filter(x => x.id !== curId).map(x => `<label class="chk sig-use"><input type="radio" name="sg" value="${esc(x.id)}"> ลายเซ็นที่เคยใช้${x.at ? ' ' + esc(fmtTs(x.at)) : ''} <img src="${x.img}" alt=""></label>`).join('')
        || '<p class="mut">ไม่มีลายเซ็นอื่น</p>';
    };
    $m('#ap-ok').onchange = () => { $m('#sig-ok').disabled = !$m('#ap-ok').checked; };
    $m('#sig-no').onclick = m.close;
    $m('#sig-ok').onclick = async () => {
      let image = '';
      if (!useOld()) {
        if (!drawn) { err('ยังไม่ได้เซ็น หรือแนบรูปลายเซ็น'); return; }
        image = cleanSign(c);
        if (!image) { err('ไม่พบเส้นลายเซ็นในกรอบ'); return; }
      }
      const sid = image ? '' : picked() === 'old' ? curId : picked();      // ส่งลายเซ็นที่เห็นบนจอไปตรงๆ
      const r = await Api.call('approveQuote', { doc_no: q.doc_no, image, sign_id: sid, updated_at: q.updated_at }, { label: 'กำลังอนุมัติ...' });
      if (r.success && (image || sid !== curId)) { Api.clearCache(); mySign = null; loadSign(); }     // ที่เพิ่งใช้ = ลายเซ็นล่าสุด
      m.close();
      if (after(r)) approvedDialog();
    };
  }

  // ---------------- ดูตัวอย่างก่อนพิมพ์: แบ่งหน้า A4 โดยประมาณ · ขยับลายเซ็น / บีบ / ลบบรรทัดเงื่อนไข ----------------
  function openPreview() {
    const ed = mode === 'edit';
    const ov = document.createElement('div');
    ov.className = 'pv-back';
    ov.innerHTML = `<div class="pv-bar">
        <b>👁️ ตัวอย่างก่อนพิมพ์</b><span class="pv-pages" id="pv-pages"></span>
        ${ed ? `<span class="pv-grp">ลายเซ็น <button class="btn btn-sm" data-g="-3" title="ขยับลายเซ็นขึ้น">▲ ขึ้น</button><button class="btn btn-sm" data-g="3" title="ขยับลายเซ็นลง">▼ ลง</button></span>
        <label class="chk"><input type="checkbox" id="pv-compact"${q.template.compact ? ' checked' : ''}> บีบบรรทัดให้ชิด</label>
        <button class="btn btn-sm" id="pv-std" title="เอาบรรทัดเงื่อนไขที่ลบไปกลับมา (ตามฟอร์มมาตรฐาน)">↺ คืนบรรทัดเงื่อนไข</button>` : ''}
        <label class="chk pv-fit" title="ย่อทั้งใบให้พอดีกระดาษ A4 หน้าเดียว (ตัวหนังสือ/รูปจะเล็กลงตามสัดส่วน) · ตอนพิมพ์ใช้ตามนี้"><input type="checkbox" id="pv-fit"${q.template.fit1 ? ' checked' : ''}> 📄 บีบให้อยู่หน้าเดียว (A4)</label>
        <span class="sp"></span>
        <button class="btn" data-x>${ed ? '✏️ กลับไปแก้' : pvOnly ? '← กลับหน้ารายการ' : '✕ ปิด'}</button>
        ${!ed && !printLocked() ? '<button class="btn" data-pdf title="ได้ไฟล์ PDF ลงเครื่อง ส่งลูกค้าได้เลย">⬇️ โหลด PDF</button>' : ''}
        <button class="btn btn-primary" data-print${!dirty && printLocked() ? ' disabled title="ใบนี้รอ Manager เซ็นอนุมัติก่อน ถึงพิมพ์ได้"' : ''}>${!dirty && printLocked() ? '🔒 รอ Manager อนุมัติ' : '🖨️ พิมพ์'}</button></div>
      ${ed ? '<p class="pv-hint">ชี้ที่บรรทัดเงื่อนไขแล้วกด <b class="pv-x">✕</b> = ลบบรรทัดนั้นออกจากใบนี้ · เส้นแดง = ตัดขึ้นหน้าใหม่ (โดยประมาณ)</p>' : '<p class="pv-hint">เส้นแดง = ตัดขึ้นหน้าใหม่ (โดยประมาณ)</p>'}
      <div class="pv-scroll"><div class="pv-paper print-like" id="pv-paper"></div></div>`;
    document.body.appendChild(ov);
    document.body.classList.add('pv-open');
    const box = ov.querySelector('#pv-paper');
    const close = () => { ov.remove(); document.body.classList.remove('pv-open'); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc_);
    const draw = async () => {
      const y = ov.querySelector('.pv-scroll').scrollTop;
      box.innerHTML = Doc.render(q, q.template, 'print');
      if (ed) box.querySelectorAll('.terms tbody tr').forEach((tr, i) => {
        const b = document.createElement('button'); b.className = 'term-x pv-tx'; b.textContent = '✕'; b.dataset.term = i; b.title = 'ลบบรรทัดนี้';
        tr.lastElementChild.appendChild(b);
      });
      await paginate(box);
      ov.querySelector('.pv-scroll').scrollTop = y;
    };
    const changed = () => { touch(); render(); draw(); };
    ov.querySelector('[data-x]').onclick = () => {
      if (!pvOnly) return close();
      if (/\/list\.html/.test(document.referrer) && history.length > 1) history.back(); else location.href = 'list.html';   // กลับไปที่เดิม ตัวกรองไม่หาย
    };
    const pf = ov.querySelector('[data-pdf]'); if (pf) pf.onclick = () => Pdf.save(q);
    ov.querySelector('[data-print]').onclick = () => { if (!pvOnly) close(); ed ? savePrint() : (printLocked() ? null : printDoc(q)); };   // มาจากหน้ารายการ: พิมพ์แล้วตัวอย่างยังอยู่ กดกลับได้เลย
    ov.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      q.template.sign_gap = Math.max(-3, Math.min(90, Doc.num(q.template.sign_gap) + Number(b.dataset.g)));
      changed();
    });
    const ft = ov.querySelector('#pv-fit');
    ft.onchange = () => { q.template.fit1 = ft.checked; if (ed) changed(); else draw(); };
    const cp = ov.querySelector('#pv-compact');
    if (cp) cp.onchange = () => { q.template.compact = cp.checked; changed(); };
    const st = ov.querySelector('#pv-std');
    if (st) st.onclick = () => { q.template.terms = clone((Auth.template() || {}).terms || []); changed(); UI.toast('คืนบรรทัดเงื่อนไขตามฟอร์มมาตรฐานแล้ว'); };
    box.addEventListener('click', e => {
      const x = e.target.closest('.pv-tx'); if (!x) return;
      q.template.terms.splice(+x.dataset.term, 1); changed();
    });
    draw();
  }

  // จำลองการตัดหน้า A4 (พื้นที่พิมพ์ 190×275 มม.): ส่วนที่ห้ามตัดกลาง (แถวสินค้า ยอดรวม เงื่อนไข ลายเซ็น) ถ้าคร่อมเส้น → ดันขึ้นหน้าใหม่ เหมือนตอนพิมพ์จริง
  async function paginate(box) {
    const doc = box.querySelector('.doc');
    await Doc.imgsReady(box);
    if (!doc.isConnected) return;      // กดปุ่มรัวๆ → วาดใหม่ไปแล้ว ไม่จัดหน้าซ้อน
    const t = document.createElement('div'); t.style.height = '100mm'; box.appendChild(t);
    const PH = t.getBoundingClientRect().height / 100 * 275; t.remove();
    const s = q.template.fit1 ? Doc.fitOne(doc, PH) : 1;
    const pages = Doc.flow(doc, PH);
    Doc.pinFoot(doc, PH, pages, s);
    for (let k = 1; k < pages; k++) {
      const m = document.createElement('div'); m.className = 'pv-break'; m.style.top = (k * PH) + 'px';
      m.innerHTML = `<span>✂ หน้า ${k + 1}</span>`; box.appendChild(m);
    }
    box.style.minHeight = (pages * PH) + 'px';
    const pg = document.getElementById('pv-pages');
    if (pg) pg.innerHTML = `ทั้งหมด <b>${pages}</b> หน้า${s < 1 ? ` <span class="${s < 0.7 ? 'pv-small' : ''}">(ย่อเหลือ ${Math.round(s * 100)}%${s < 0.7 ? ' · ตัวหนังสือจะเล็ก' : ''})</span>` : ''}`;
  }

  // ---------------- ลายเซ็นของฉัน: เซ็นบนจอ (เมาส์/นิ้ว) หรืออัปโหลดรูป · ตั้งครั้งเดียวใช้ทุกใบ ----------------
  function openSign() {
    return new Promise(done => {
      const m = UI.modal(`<h3>✍️ ลายเซ็นของฉัน</h3>
        <p class="hint">เซ็นในกรอบด้วยเมาส์หรือนิ้ว หรืออัปโหลดรูปลายเซ็น (พื้นขาว) · ระบบตัดพื้นขาวออกให้ · เก็บแบบส่วนตัว ใส่ได้เฉพาะใบของคุณเอง</p>
        ${mySign ? `<div class="sig-cur"><span class="mut">ลายเซ็นปัจจุบัน</span><img src="${mySign}" alt=""></div>` : ''}
        <canvas id="sig-c" class="sig-pad" width="600" height="220"></canvas>
        <div class="sig-tools"><button class="btn btn-sm" id="sig-clear">🧽 ล้างกรอบ</button>
          <button class="btn btn-sm" id="sig-up">📁 อัปโหลดรูป</button><input type="file" id="sig-f" accept="image/*" style="display:none">
          ${mySign ? '<button class="btn btn-sm" id="sig-del" style="margin-left:auto;color:var(--bad)">🗑️ ลบลายเซ็น</button>' : ''}</div>
        <p class="err" id="sig-err"></p>
        <div class="modal-actions"><button class="btn" id="sig-no">ยกเลิก</button><button class="btn btn-primary" id="sig-ok">บันทึกลายเซ็น</button></div>`, { cls: 'wide', sticky: true });
      const c = m.el.querySelector('#sig-c'), g = c.getContext('2d');
      let drawn = false, last = null;
      const clear = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); drawn = false; };
      clear();
      const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
      c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); last = pos(e); drawn = true; g.beginPath(); g.arc(last[0], last[1], 1.4, 0, 7); g.fillStyle = '#10204a'; g.fill(); });
      c.addEventListener('pointermove', e => {
        if (!last) return;
        const p = pos(e);
        g.strokeStyle = '#10204a'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round';
        g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); g.stroke(); last = p;
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => c.addEventListener(t, () => last = null));
      m.el.querySelector('#sig-clear').onclick = clear;
      const fi = m.el.querySelector('#sig-f');
      m.el.querySelector('#sig-up').onclick = () => fi.click();
      fi.onchange = () => {
        const file = fi.files[0]; fi.value = ''; if (!file) return;
        const img = new Image();
        img.onerror = () => { m.el.querySelector('#sig-err').textContent = 'เปิดรูปนี้ไม่ได้ — ใช้ไฟล์ JPG หรือ PNG'; };
        img.onload = () => { clear(); const s = Math.min(c.width / img.width, c.height / img.height); const w = img.width * s, h = img.height * s;
          g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h); drawn = true; URL.revokeObjectURL(img.src); };
        img.src = URL.createObjectURL(file);
      };
      const finish = v => { m.close(); done(v); };
      m.el.querySelector('#sig-no').onclick = () => finish(false);
      const del = m.el.querySelector('#sig-del');
      if (del) del.onclick = async () => {
        if (!(await UI.confirm('ลบลายเซ็นของคุณ?\n(ใบที่บันทึกไปแล้วยังมีลายเซ็นเดิม)', '🗑️ ลบ'))) return;
        const r = await Api.call('setSign', { image: '' }, { label: 'กำลังลบ...' });
        if (!r.success) { m.el.querySelector('#sig-err').textContent = r.message; return; }
        mySign = ''; Api.clearCache(); if (isMine()) { q.sign_on = false; q.sign_data = ''; } render(); finish(false);
      };
      m.el.querySelector('#sig-ok').onclick = async () => {
        if (!drawn) { m.el.querySelector('#sig-err').textContent = 'ยังไม่ได้เซ็น หรืออัปโหลดรูป'; return; }
        const data = cleanSign(c);
        if (!data) { m.el.querySelector('#sig-err').textContent = 'ไม่พบเส้นลายเซ็นในกรอบ'; return; }
        const r = await Api.call('setSign', { image: data }, { label: 'กำลังบันทึกลายเซ็น...' });
        if (!r.success) { m.el.querySelector('#sig-err').textContent = r.message; return; }
        mySign = r.sign; mySignId = r.id || ''; Api.clearCache();
        if (isMine()) { q.sign_on = true; q.sign_data = mySign; touch(); }
        render(); UI.toast('บันทึกลายเซ็นแล้ว ✓'); finish(true);
      };
    });
  }
  // ตัดขอบว่าง + ทำพื้นขาวให้โปร่งใส → PNG (วางทับเส้นในใบได้สวย)
  function cleanSign(c) {
    const g = c.getContext('2d'), { width: W, height: H } = c, d = g.getImageData(0, 0, W, H), px = d.data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, lum = (px[i] + px[i + 1] + px[i + 2]) / 3;
      if (lum > 215) px[i + 3] = 0;                       // พื้นขาว → โปร่งใส
      else { px[i + 3] = Math.min(255, (255 - lum) * 1.6); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return '';
    const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const t = document.createElement('canvas'); t.width = x1 - x0 + 1; t.height = y1 - y0 + 1;
    const tg = t.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
    tmp.getContext('2d').putImageData(d, 0, 0);
    tg.drawImage(tmp, x0, y0, t.width, t.height, 0, 0, t.width, t.height);
    return t.toDataURL('image/png');
  }

  // ---------------- เครื่องมือด้านบน: ฟอร์มของฉัน · ซ่อนเลขที่ตอนพิมพ์ · ประวัติแก้ไข ----------------
  function renderTools() {
    const el = document.getElementById('q-tools');
    if (!el) return;
    const ed = mode === 'edit';
    el.innerHTML = `${ed ? `<button class="btn btn-sm" id="t-forms">📑 ฟอร์มของฉัน</button>
        <label class="chk" title="ใช้กับลูกค้าราชการ / ไม่ระบุตัวตน — ใบพิมพ์จะเว้นเลขที่และวันที่ว่างไว้ แต่ระบบยังรันเลขและเก็บวันที่ตามปกติ">
          <input type="checkbox" id="t-hide"${q.template.hide_docno ? ' checked' : ''}> 🏛️ ไม่พิมพ์เลขที่/วันที่</label>
        <label class="chk" title="ลูกค้าต่างประเทศ / สถานทูต / ยกเว้นภาษี — ใบนี้ VAT 0%">
          <input type="checkbox" id="t-novat"${noVat() ? ' checked' : ''}> 🌏 ไม่คิด VAT</label>
        ${isMine() || q.sign_data ? `<label class="chk" title="ใส่ลายเซ็นในช่อง AUTHORIZED SIGNATURE (ของเจ้าของใบเท่านั้น)">
          <input type="checkbox" id="t-sign"${q.sign_on ? ' checked' : ''}> ✍️ ใส่ลายเซ็น</label>` : ''}
        ${isMine() && !Auth.ro(user) ? `<button class="btn btn-sm" id="t-signset">${mySign ? '✍️ ลายเซ็นของฉัน' : '✍️ ตั้งลายเซ็น'}</button>` : ''}`
        : (q.template.hide_docno ? '<span class="tag">🏛️ ไม่พิมพ์เลขที่/วันที่</span> ' : '') + (noVat() ? '<span class="tag">🌏 ไม่คิด VAT</span>' : '')}
      ${q.rev_count || (q.signed || []).length ? `<button class="btn btn-sm" id="t-revs" title="ดูทุกฉบับ: ดราฟต์ · rev · ไฟล์ที่ลูกค้าเซ็น">🕘 ประวัติ${q.rev_count ? ` · แก้ ${q.rev_count} ครั้ง` : ''}${q.rev_no ? ` · rev.${String(q.rev_no).padStart(2, '0')}` : ''}${(q.signed || []).length ? ` · 📎 ${q.signed.length}` : ''}</button>` : ''}`;
    const nv = el.querySelector('#t-novat');
    if (nv) nv.onchange = () => setNoVat(nv.checked);
    const h = el.querySelector('#t-hide');
    if (h) h.onchange = () => { q.template.hide_docno = h.checked; touch(); };
    const f = el.querySelector('#t-forms');
    if (f) f.onclick = openForms;
    const sg = el.querySelector('#t-sign');
    if (sg) sg.onchange = async () => {
      if (sg.checked && isMine() && !mySign) { sg.checked = false; if (!(await waitSign())) return; if (mySign) { q.sign_on = true; q.sign_data = mySign; touch(); render(); return; } if (!(await openSign())) return; sg.checked = true; }
      q.sign_on = sg.checked;
      if (q.sign_on && isMine() && mySign) q.sign_data = mySign;
      touch(); render();
    };
    const ss = el.querySelector('#t-signset');
    if (ss) ss.onclick = async () => { if (await waitSign()) openSign(); };
    const rv = el.querySelector('#t-revs');
    if (rv) rv.onclick = openRevs;
  }

  // แผงด้านขวา: ฟอร์มส่วนตัว (เก็บเฉพาะข้อความคงที่/เงื่อนไข ไม่เก็บลูกค้า สินค้า เลขที่)
  async function openForms() {
    document.querySelector('.drawer') && document.querySelector('.drawer').remove();
    const d = document.createElement('div');
    d.className = 'drawer';
    document.body.appendChild(d);
    let forms = [];
    const draw = () => {
      d.innerHTML = `<div class="drawer-head"><b>📑 ฟอร์มของฉัน</b><button class="btn btn-sm" data-x>✕</button></div>
        <p class="mut note">ฟอร์มเก็บข้อความคงที่และเงื่อนไขในใบ (หัวบริษัท Note Delivery Payment บัญชีธนาคาร ฯลฯ) · ไม่เก็บลูกค้า สินค้า เลขที่ · เลขเอกสารยังรันตามปกติ</p>
        <button class="btn btn-sm full" data-std>↺ ใช้ฟอร์มมาตรฐานของบริษัท</button>
        <div class="drawer-list">${forms.length ? forms.map(x => `<div class="frm"><button class="btn btn-sm frm-use" data-use="${esc(x.id)}">${esc(x.name)}${x.template.hide_docno ? ' 🏛️' : ''}</button>
          <button class="btn btn-sm" data-del="${esc(x.id)}" title="ลบฟอร์มนี้">🗑</button></div>`).join('') : '<p class="mut">ยังไม่มีฟอร์มที่บันทึกไว้</p>'}</div>
        <label>บันทึกฟอร์มในหน้านี้เป็น<input id="frm-name" maxlength="60" placeholder="เช่น ราชการ / ลูกค้าต่างประเทศ"></label>
        <button class="btn btn-primary btn-sm full" data-save>💾 บันทึกฟอร์ม</button>
        <p class="mut note">ตั้งชื่อเดิม = บันทึกทับฟอร์มเดิม</p>`;
      d.querySelector('[data-x]').onclick = () => d.remove();
      d.querySelector('[data-std]').onclick = async () => {
        if (!await UI.confirm('เปลี่ยนข้อความคงที่ในใบนี้กลับเป็นฟอร์มมาตรฐาน?\n(ลูกค้าและรายการสินค้าไม่เปลี่ยน)', 'ใช้ฟอร์มมาตรฐาน')) return;
        q.template = clone(Auth.template() || {}); touch(); render(); UI.toast('ใช้ฟอร์มมาตรฐานแล้ว');
      };
      d.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
        const x = forms.find(y => y.id === b.dataset.use);
        if (!await UI.confirm(`ใช้ฟอร์ม "${x.name}" กับใบนี้?\n(ลูกค้าและรายการสินค้าไม่เปลี่ยน)`, 'ใช้ฟอร์มนี้')) return;
        q.template = Object.assign(clone(Auth.template() || {}), clone(x.template)); touch(); render(); UI.toast('ใช้ฟอร์ม ' + x.name + ' แล้ว');
      });
      d.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const x = forms.find(y => y.id === b.dataset.del);
        if (!await UI.confirm(`ลบฟอร์ม "${x.name}"?`, 'ลบ')) return;
        const r = await Api.call('deleteForm', { id: x.id }, { label: 'กำลังลบ...' });
        if (r.success) { forms = r.forms; draw(); }
      });
      d.querySelector('[data-save]').onclick = async () => {
        const name = d.querySelector('#frm-name').value.trim();
        if (!name) return UI.alert('ตั้งชื่อฟอร์มก่อน');
        if (forms.some(y => y.name === name) && !await UI.confirm(`มีฟอร์มชื่อ "${name}" แล้ว บันทึกทับไหม?`, 'บันทึกทับ')) return;
        const r = await Api.call('saveForm', { name, template: q.template }, { label: 'กำลังบันทึกฟอร์ม...' });
        if (!r.success) return UI.alert(r.message);
        forms = r.forms; draw(); UI.toast('บันทึกฟอร์ม ' + name + ' แล้ว');
      };
    };
    d.innerHTML = '<div class="drawer-head"><b>📑 ฟอร์มของฉัน</b></div><p class="mut">กำลังโหลด...</p>';
    const r = await Api.call('listForms', {}, { silent: true });
    if (r.success) forms = r.forms;
    draw();
  }

  // ประวัติการแก้ไข: เทียบทีละเวอร์ชันว่าเปลี่ยนอะไร
  async function openRevs() {
    const r = await Api.call('getRevisions', { doc_no: q.original_doc_no || q.doc_no }, { label: 'กำลังโหลดประวัติ...' });
    if (!r.success) return UI.alert(r.message);
    const L = r.revisions, m = Doc.money;
    const line = it => `${esc(String(it.description || '').split('\n')[0].slice(0, 60))} · ${it.qty} × ${m(it.unit_price)}`;
    const diff = (a, b) => {
      const out = [];
      if (a.customer_name !== b.customer_name) out.push(`ลูกค้า: ${esc(a.customer_name)} → <b>${esc(b.customer_name)}</b>`);
      if (a.doc_date !== b.doc_date) out.push(`วันที่: ${Doc.dmy(a.doc_date)} → <b>${Doc.dmy(b.doc_date)}</b>`);
      if (a.contact !== b.contact || a.tel !== b.tel) out.push(`ผู้ติดต่อ: ${esc(a.contact || '-')} → <b>${esc(b.contact || '-')}</b>`);
      const n = Math.max(a.items.length, b.items.length);
      for (let i = 0; i < n; i++) {
        const x = a.items[i], y = b.items[i];
        if (!x) out.push(`➕ เพิ่มรายการ: <b>${line(y)}</b>`);
        else if (!y) out.push(`➖ ลบรายการ: <s>${line(x)}</s>`);
        else if (line(x) !== line(y)) out.push(`✏️ รายการ ${i + 1}: ${line(x)} → <b>${line(y)}</b>`);
      }
      if (JSON.stringify(a.terms) !== JSON.stringify(b.terms)) out.push('เงื่อนไข/ข้อความในใบเปลี่ยน');
      if (a.hide !== b.hide) out.push(b.hide ? '🏛️ ตั้งเป็นไม่พิมพ์เลขที่/วันที่' : 'กลับมาพิมพ์เลขที่/วันที่');
      if (a.subtotal !== b.subtotal) out.push(`ยอดก่อน VAT: ${m(a.subtotal)} → <b>${m(b.subtotal)}</b>`);
      return out.length ? out.join('<br>') : '<span class="mut">ไม่มีความต่างที่สำคัญ</span>';
    };
    const rv = n => n ? 'rev.' + String(n).padStart(2, '0') : 'ฉบับแรก';
    const KIND = { draft: '<span class="tag">📝 ดราฟต์</span>', edit: '<span class="tag">✏️ แก้ไข</span>', after: '<span class="tag">✏️ แก้หลังอนุมัติ</span>', rev: '<span class="tag tag-rev">🔁 ออก rev ใหม่</span>' };
    const drafts = L.filter(v => v.kind === 'draft').length, isOld = f => (Number(f.rev) || 0) !== (Number(q.rev_no) || 0),
      signed = (r.signed || []).slice().sort((a, b) => isOld(a) - isOld(b) || (Number(b.rev) || 0) - (Number(a.rev) || 0)), signedNow = signed.some(f => !isOld(f));
    const doc0 = q.original_doc_no || q.doc_no;
    const m0 = UI.modal(`<h3>🕘 ประวัติ ${esc(doc0)}</h3>
      <p class="mut">แก้ไขทั้งหมด ${L.length - 1} ครั้ง · 📝 ดราฟต์ (แก้ก่อน Manager อนุมัติ) ${drafts} ครั้ง · 🔁 rev ${Number(q.rev_no) || 0} ครั้ง</p>
      ${signed.length ? `<div class="sec-s"><b>📎 ใบที่ลูกค้าเซ็น</b>${signedNow ? '' : `<div class="att-h warn" style="margin:6px 0 0">⚠️ ฉบับปัจจุบัน (${rv(q.rev_no)}) ลูกค้ายังไม่ได้เซ็น</div>`}${signed.map(f => `<div class="sg-row"><button class="btn btn-sm${isOld(f) ? ' sg-old' : ''}" data-sg="${esc(f.id)}">${isOld(f) ? '🔴 เก่า ·' : '📎'} ${esc(rv(f.rev))} · ${esc(f.name || (f.type === 'application/pdf' ? 'PDF' : 'รูป'))}</button> <span class="mut">${esc(Doc.stamp(f.at))} · ${esc(f.by || '')}</span></div>`).join('')}</div>` : ''}
      <div class="revs">${L.map((v, i) => `<div class="rev${v.current ? ' cur' : ''}">
        <div><b>${v.current ? 'ฉบับปัจจุบัน' : 'ฉบับที่ ' + v.rev}</b> <span class="tag">${rv(v.rev_no)}</span> ${i > 0 ? KIND[L[i - 1].kind] || '' : ''} <span class="mut">· ${esc(String(v.edited_at || '').slice(0, 16))} ${esc(v.edited_by || '')}</span>
          <span style="float:right">${m(v.subtotal)} บาท</span></div>
        <div class="rev-d">${i === 0 ? `<span class="mut">ฉบับแรก · ${v.items.length} รายการ</span>` : diff(L[i - 1], v)}</div></div>`).join('')}</div>
      <div class="modal-actions"><button class="btn btn-primary" onclick="this.closest('.modal-back').remove()">ปิด</button></div>`, { cls: 'wide' });
    m0.el.querySelectorAll('[data-sg]').forEach(b => b.onclick = () => UI.openSigned(doc0, b.dataset.sg));
  }

  function refreshTotals() {
    const t = Doc.calc(q, q.template);
    paper.querySelector('#t-sub').textContent = Doc.money(t.gross);
    const net = paper.querySelector('#t-net');
    if (net) { net.textContent = Doc.money(t.subtotal); net.closest('tr').style.display = t.discount ? '' : 'none'; }
    paper.querySelector('#t-vat').textContent = Doc.money(t.vat);
    paper.querySelector('#t-total').textContent = Doc.money(t.total);
    paper.querySelector('#t-words').textContent = Doc.bahtText(t.total);
    const bt = document.getElementById('bar-total');
    if (bt) bt.textContent = Doc.money(t.total);
  }

  function rerenderItems() {
    const body = paper.querySelector('#items-body');
    body.innerHTML = q.items.map((it, i) => Doc.itemRow('edit', it, i)).join('');
    Doc.applyCols(paper, q.items, q.template);
    body.querySelectorAll('textarea').forEach(autoGrow);
    refreshTotals();
  }

  function autoGrow(el) { el.style.height = 'auto'; el.style.height = (el.scrollHeight + 2) + 'px'; }

  function touch() {
    dirty = true;
    clearTimeout(touch.t);
    touch.t = setTimeout(writeDraft, 700);
  }

  // ---------------- เลขเอกสาร ----------------
  async function peekNo() {
    applyNo(await Api.call('peekNextNo', { date: q.doc_date }, { silent: true }));
  }
  function applyNo(r) {
    if (r.code === 'NOCODE') {
      const h = document.getElementById('docno-hint');
      if (h) h.innerHTML = '<span style="color:#c62828">ยังไม่มีรหัสเซลล์ — แจ้งผู้ดูแล</span>';
      if (!peekNo.warned) { peekNo.warned = true; UI.alert(r.message); }
      return;
    }
    if (r.success && q.auto_no) {
      q.doc_no = r.doc_no;
      const el = paper.querySelector('[data-k="doc_no"]');
      if (el) el.value = r.doc_no;
      docNoHint();
    }
  }
  function docNoHint() {
    const h = document.getElementById('docno-hint');
    if (!h) return;
    if (q.original_doc_no) h.textContent = 'เลขเดิมของเอกสารนี้';
    else h.innerHTML = q.auto_no ? 'เลขอัตโนมัติ' : 'กำหนดเอง · <a href="#" id="docno-auto">ใช้เลขอัตโนมัติ</a>';
    const a = document.getElementById('docno-auto');
    if (a) a.onclick = e => { e.preventDefault(); q.auto_no = true; peekNo(); };
  }

  // ---------------- รับค่าจากช่องกรอก ----------------
  paper.addEventListener('input', e => {
    if (mode !== 'edit') return;
    const el = e.target;
    if (el.tagName === 'TEXTAREA') autoGrow(el);
    if (el.dataset.date) {
      const iso = parseDate(el.value);
      el.classList.toggle('bad', !iso);
      if (iso) q[el.dataset.k] = iso;
    } else if (el.dataset.k) {
      q[el.dataset.k] = el.value;
      if (el.dataset.k === 'doc_no') { q.auto_no = false; docNoHint(); }
      if (el.dataset.k === 'discount') refreshTotals();
    } else if (el.dataset.ik) {
      const i = +el.closest('tr').dataset.i;
      q.items[i][el.dataset.ik] = el.value;
      if (el.dataset.ik === 'qty' || el.dataset.ik === 'unit_price') {
        const it = q.items[i];
        el.closest('tr').querySelector('.amt').textContent = Doc.money(Doc.num(it.qty) * Doc.num(it.unit_price));
        refreshTotals();
      }
    } else if (el.dataset.t) {
      setTemplateText(el.dataset.t, el.innerText.replace(/\n+$/, ''));
    }
    touch();
  });

  paper.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.k === 'doc_date') {
      if (el.classList.contains('bad')) UI.toast('วันที่ต้องเป็น วว/ดด/ปปปป เช่น 29/08/2026');
      else { el.value = Doc.dmy(q.doc_date); if (q.auto_no) peekNo(); }
    }
    if (el.dataset.k === 'customer_name') fillCustomer(el.value);
    if (el.dataset.k === 'discount' && /%\s*$/.test(el.value)) {     // ส่วนลดเป็น % → ตรวจแค่ตัวเลขข้างหน้า
      const v = el.value.replace(/[, ]/g, '');
      el.classList.toggle('bad', isNaN(Number(v.slice(0, -1))));
      if (!el.classList.contains('bad')) { el.value = v; q.discount = v; refreshTotals(); }
    } else if (el.classList.contains('num')) {              // จัดรูปตัวเลข: ตัด , และช่องว่าง
      const v = el.value.replace(/[, ]/g, '');
      if (v && isNaN(Number(v))) { el.classList.add('bad'); UI.toast('กรอกเป็นตัวเลข'); }
      else { el.classList.remove('bad'); el.value = v; }
    }
  });

  // รับ วว/ดด/ปปปป (ปี พ.ศ. ก็ได้) → yyyy-mm-dd
  function parseDate(s) {
    const m = String(s).trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if (!m) return null;
    let [d, mo, y] = [+m[1], +m[2], +m[3]];
    if (y > 2400) y -= 543;
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function setTemplateText(key, text) {
    const m = key.match(/^term_([lr])_(\d+)$/);
    if (m) q.template.terms[+m[2]][m[1] === 'l' ? 0 : 1] = text;
    else q.template[key] = text;
  }

  function fillCustomer(name) {
    const c = customers.find(x => x.customer_name === name);
    if (!c) return;
    let filled = 0;
    ['address', 'tax_id', 'contact', 'tel', 'email', 'industry'].forEach(k => {
      if ((k === 'industry' ? !Doc.IND.includes(q[k]) && Doc.IND.includes(c[k]) : !String(q[k] || '').trim() && c[k])) {
        q[k] = c[k]; filled++;
        const el = paper.querySelector(`[data-k="${k}"]`);
        if (el) { el.value = c[k]; if (el.tagName === 'TEXTAREA') autoGrow(el); }
      }
    });
    if (c.no_vat && !noVat()) { setNoVat(true); UI.toast('ลูกค้ารายนี้ใบล่าสุดไม่คิด VAT — ตั้งใบนี้เป็นไม่คิด VAT ให้แล้ว (เอาติ๊กออกได้)'); return; }
    if (filled) UI.toast('เติมข้อมูลลูกค้าจากใบเก่าให้แล้ว');
  }

  // ---------------- รายการสินค้า ----------------
  paper.addEventListener('click', async e => {
    if (mode !== 'edit') return;
    const t = e.target;
    if (t.classList.contains('term-x')) {
      q.template.terms.splice(+t.dataset.term, 1); touch(); render();
      UI.toast('ลบบรรทัดแล้ว · เอากลับได้ที่ 👁️ ดูตัวอย่าง → ↺ คืนบรรทัดเงื่อนไข');
      return;
    }
    if (t.id === 'btn-add-row') {
      q.items.push({}); rerenderItems(); touch();
      const rows = paper.querySelectorAll('#items-body tr');
      rows[rows.length - 1].querySelector('textarea').focus();
      return;
    }
    const tr = t.closest('tr.it');
    if (!tr) return;
    if (img2Moved) { img2Moved = false; return; }      // เพิ่งลากย้าย/ขยายรูปที่ 2 → ไม่เปิดเลือกรูป
    const i = +tr.dataset.i;
    if (t.classList.contains('row-del')) {
      const it = q.items[i];
      if ((it.description || it.qty || it.image_data || it.image2_data) && !await UI.confirm('ลบรายการที่ ' + (i + 1) + ' ?', 'ลบ')) return;
      q.items.splice(i, 1);
      if (!q.items.length) q.items.push({});
      rerenderItems(); touch();
    } else if (t.classList.contains('row-up') && i > 0) {
      [q.items[i - 1], q.items[i]] = [q.items[i], q.items[i - 1]]; rerenderItems(); touch();
    } else if (t.classList.contains('row-down') && i < q.items.length - 1) {
      [q.items[i + 1], q.items[i]] = [q.items[i], q.items[i + 1]]; rerenderItems(); touch();
    } else if (t.classList.contains('img-x')) {
      e.stopPropagation();
      if (t.closest('.img-drop2')) ['image2_data', 'image2_id', 'img2_w', 'img2_x', 'img2_y'].forEach(k => delete q.items[i][k]);
      else { delete q.items[i].image_data; delete q.items[i].image_id; delete q.items[i].img_w; }
      rerenderItems(); Doc.applyCols(paper, q.items, q.template); touch();
    } else if (t.closest('.img-rs')) {
      return;                                    // ปุ่มลากปรับขนาด ไม่ใช่เปิดเลือกรูป
    } else if (t.closest('.img-drop')) {
      imgTarget = i; imgSlot = t.closest('.img-drop2') ? 2 : 1; fileInput.value = ''; fileInput.click();
    }
  });

  // ลากมุม ⇲ ปรับขนาดรูป: ขยายไปทางขวา → คอลัมน์รูปกว้างขึ้น DESCRIPTION แคบลง (ทั้งใบเท่ากัน) · ดับเบิลคลิก = ขนาดปกติ
  paper.addEventListener('pointerdown', e => {
    const h = e.target.closest('.img-rs');
    if (!h || mode !== 'edit' || h.classList.contains('img-rs2')) return;
    e.preventDefault(); e.stopPropagation();
    const tr = h.closest('tr.it'), i = +tr.dataset.i, it = q.items[i];
    const W = paper.querySelector('table.items').getBoundingClientRect().width;
    const img = tr.querySelector('.img-drop img');
    const start = Number(it.img_w) || img.getBoundingClientRect().width / W * 100, x0 = e.clientX;
    const box = h.closest('.img-drop'); box.classList.add('rs-on');
    h.setPointerCapture(e.pointerId);
    const move = ev => {
      it.img_w = Math.round(Math.min(Doc.IMG_MAX, Math.max(Doc.IMG_MIN, start + (ev.clientX - x0) / W * 100)) * 10) / 10;
      Doc.applyCols(paper, q.items, q.template);
      paper.querySelectorAll('textarea').forEach(autoGrow);
    };
    const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); box.classList.remove('rs-on'); touch(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  // เส้นแบ่งคอลัมน์ (หัวตาราง): ลากซ้าย/ขวา = ความกว้าง · ขอบซ้าย/ขวาสุดตรึงไว้ · แคบสุด = หัวข้อคอลัมน์ยังอ่านได้ครบ
  function colMins(W) {
    const g = document.createElement('canvas').getContext('2d'), mins = [0, 0, 0, 0, 0];
    const fit = (k, el, txt) => { g.font = getComputedStyle(el).font; mins[k] = Math.max(mins[k], g.measureText(txt).width + 14); };
    paper.querySelectorAll('table.items thead tr:first-child th').forEach((th, k) => fit(k, th, th.childNodes[0].textContent));
    paper.querySelectorAll('table.totals th:not(.words-lbl)').forEach(th => fit(3, th, th.textContent));
    paper.querySelectorAll('table.totals td.c-num[id]').forEach(td => fit(4, td, td.textContent));
    paper.querySelectorAll('#items-body .amt').forEach(td => fit(4, td, td.textContent));
    return mins.map(px => px / W * 100);
  }
  paper.addEventListener('pointerdown', e => {
    const h = e.target.closest('.col-rs');
    if (!h || mode !== 'edit') return;
    e.preventDefault(); e.stopPropagation();
    const k = +h.dataset.c, W = paper.querySelector('table.items').getBoundingClientRect().width;
    const b0 = Doc.baseOf(q.template).slice(), mins = colMins(W);
    const extra = Doc.imgCol(q.items, q.template) - b0[0];    // รูปที่ขยายไว้กินที่ช่อง DESCRIPTION อยู่
    if (k <= 1) mins[1] += extra;
    const x0 = e.clientX;
    h.setPointerCapture(e.pointerId); h.classList.add('on');
    const move = ev => {
      const d = (ev.clientX - x0) / W * 100, sum = b0[k] + b0[k + 1];
      let a = Math.min(sum - mins[k + 1], Math.max(mins[k], b0[k] + d));
      if (a < mins[k]) a = mins[k];
      const nb = b0.slice(); nb[k] = Math.round(a * 10) / 10; nb[k + 1] = Math.round((sum - nb[k]) * 10) / 10;
      q.template.cols = nb;
      Doc.applyCols(paper, q.items, q.template);
      paper.querySelectorAll('textarea').forEach(autoGrow);
    };
    const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); h.classList.remove('on'); touch(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  paper.addEventListener('dblclick', e => {
    if (!e.target.closest('.col-rs') || mode !== 'edit') return;
    delete q.template.cols; Doc.applyCols(paper, q.items, q.template); paper.querySelectorAll('textarea').forEach(autoGrow); touch();
    UI.toast('ความกว้างคอลัมน์กลับเป็นแบบเดิม');
  });

  // เส้นแถวสินค้า: ลากขึ้น/ลง = ความสูงแถว (row_h มม.) · ไม่ย่อรูปให้ (รูปใหญ่ไปให้เซลล์ลาก ⇲ เอง) · ดับเบิลคลิก = พอดีอัตโนมัติ
  function applyRowH(tr, it) {
    tr.style.height = Number(it.row_h) ? it.row_h + 'mm' : '';
  }
  paper.addEventListener('pointerdown', e => {
    const h = e.target.closest('.row-rs');
    if (!h || mode !== 'edit') return;
    e.preventDefault(); e.stopPropagation();
    const tr = h.closest('tr.it'), it = q.items[+tr.dataset.i], MM = 96 / 25.4;
    const y0 = e.clientY, h0 = tr.getBoundingClientRect().height / MM;
    h.setPointerCapture(e.pointerId); tr.classList.add('rs-row');
    const move = ev => {
      it.row_h = Math.round(Math.min(250, Math.max(8, h0 + (ev.clientY - y0) / MM)));
      applyRowH(tr, it);
    };
    const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); tr.classList.remove('rs-row'); touch(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  paper.addEventListener('dblclick', e => {
    const h = e.target.closest('.row-rs');
    if (!h || mode !== 'edit') return;
    const tr = h.closest('tr.it'), it = q.items[+tr.dataset.i];
    delete it.row_h; applyRowH(tr, it); touch(); UI.toast('แถวนี้กลับเป็นความสูงพอดีอัตโนมัติ');
  });

  // รูปที่ 2: ลากรูป = ย้ายตำแหน่งในช่อง (ซ้าย-ขวา / ลง) · ลากมุม ⇲ = ปรับขนาด
  let img2Moved = false;
  paper.addEventListener('pointerdown', e => {
    if (mode !== 'edit') return;
    const box = e.target.closest('.img-drop2.has');
    if (!box) return;
    const im = box.querySelector('img'), rs = e.target.closest('.img-rs2');
    if (!rs && e.target !== im) return;
    e.preventDefault(); e.stopPropagation();
    const it = q.items[+box.closest('tr.it').dataset.i];
    const W = box.clientWidth - 6, br = box.getBoundingClientRect(), r0 = im.getBoundingClientRect();
    if (!Number(it.img2_w)) {                     // ครั้งแรก: จำขนาด/ตำแหน่งปัจจุบันไว้ก่อน รูปจะได้ไม่กระโดด
      it.img2_w = Math.round(Math.min(100, r0.width / W * 100) * 10) / 10;
      const free = W - r0.width;
      it.img2_x = free > 1 ? Math.round((r0.left - br.left - box.clientLeft - 3) / free * 1000) / 10 : 0;
    }
    const sx = e.clientX, sy = e.clientY, w0 = Number(it.img2_w), x0 = Number(it.img2_x) || 0, y0 = Number(it.img2_y) || 0, MM = 96 / 25.4;
    const cap = rs || im; cap.setPointerCapture(e.pointerId);
    box.classList.add('rs-on');
    const move = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) img2Moved = true;
      if (rs) it.img2_w = Math.round(Math.min(100, Math.max(10, w0 + dx / W * 100)) * 10) / 10;
      else {
        const free = W * (1 - w0 / 100);
        it.img2_x = free > 1 ? Math.round(Math.min(100, Math.max(0, x0 + dx / free * 100)) * 10) / 10 : 0;
        it.img2_y = Math.round(Math.min(80, Math.max(0, y0 + dy / MM)) * 2) / 2;
      }
      im.setAttribute('style', Doc.img2Css(it));
    };
    const up = () => {
      cap.removeEventListener('pointermove', move); cap.removeEventListener('pointerup', up); cap.removeEventListener('pointercancel', up);
      box.classList.remove('rs-on'); touch();
      setTimeout(() => { img2Moved = false; }, 300);
    };
    cap.addEventListener('pointermove', move); cap.addEventListener('pointerup', up); cap.addEventListener('pointercancel', up);
  });

  paper.addEventListener('dblclick', e => {
    const h = e.target.closest('.img-rs');
    if (!h || mode !== 'edit') return;
    if (h.classList.contains('img-rs2')) {
      const it = q.items[+h.closest('tr.it').dataset.i];
      ['img2_w', 'img2_x', 'img2_y'].forEach(k => delete it[k]);
      h.closest('.img-drop2').querySelector('img').setAttribute('style', Doc.img2Css(it)); touch();
      UI.toast('รูปที่ 2 กลับเป็นขนาด/ตำแหน่งปกติ'); return;
    }
    delete q.items[+h.closest('tr.it').dataset.i].img_w;
    Doc.applyCols(paper, q.items, q.template); paper.querySelectorAll('textarea').forEach(autoGrow); touch();
    UI.toast('รูปกลับเป็นขนาดปกติ');
  });

  fileInput.addEventListener('change', () => { if (fileInput.files[0]) setImage(imgTarget, fileInput.files[0], imgSlot); });

  // วางรูป (Ctrl+V) ตอนเคอร์เซอร์อยู่ในแถวไหน ก็ใส่รูปให้แถวนั้น · อยู่ที่กรอบรูปที่ 2 / ช่องรายละเอียด (ที่มีรูปแรกแล้ว) = รูปที่ 2
  document.addEventListener('paste', e => {
    if (mode !== 'edit') return;
    const tr = document.activeElement && document.activeElement.closest && document.activeElement.closest('tr.it');
    if (!tr) return;
    const file = [...(e.clipboardData || {}).items || []].find(x => x.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    const ae = document.activeElement, i = +tr.dataset.i;
    const two = ae.closest('.img-drop2') || (ae.closest('.c-desc') && q.items[i].image_data);
    setImage(i, file.getAsFile(), two ? 2 : 1);
  });
  paper.addEventListener('dragover', e => { if (e.target.closest('.img-drop')) e.preventDefault(); });
  paper.addEventListener('drop', e => {
    const d = e.target.closest('.img-drop');
    if (!d || !e.dataTransfer.files[0]) return;
    e.preventDefault();
    setImage(+d.closest('tr').dataset.i, e.dataTransfer.files[0], d.classList.contains('img-drop2') ? 2 : 1);
  });

  async function setImage(i, file, slot) {
    if (!file || !file.type.startsWith('image/')) { UI.toast('ไฟล์นี้ไม่ใช่รูป'); return; }
    const k = slot === 2 ? 'image2' : 'image';
    try {
      q.items[i][k + '_data'] = await shrink(file);
      if (slot === 2) ['img2_w', 'img2_x', 'img2_y'].forEach(x => delete q.items[i][x]);
      delete q.items[i][k + '_id'];              // รูปใหม่ → อัปโหลดใหม่ตอนบันทึก
      rerenderItems(); touch();
    } catch (_) { UI.toast('เปิดรูปไม่ได้'); }
  }

  // ย่อรูปไม่เกิน 1000px เป็น JPEG (พื้นขาว) — กันไฟล์ใหญ่หลุดระหว่างส่ง
  function shrink(file) {
    return new Promise((ok, fail) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1000 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        let data = c.toDataURL('image/jpeg', 0.85);
        if (data.length > 1400000) data = c.toDataURL('image/jpeg', 0.6);
        ok(data);
      };
      img.onerror = fail;
      img.src = URL.createObjectURL(file);
    });
  }

  // ---------------- บันทึก ----------------
  async function save(quiet) {
    const items = q.items.filter(it => String(it.description || '').trim() || it.qty || it.image_data || it.image2_data);
    if (!String(q.customer_name || '').trim()) { await UI.alert('กรุณากรอกชื่อลูกค้า'); focusK('customer_name'); return false; }
    if (!items.length) { await UI.alert('กรุณาใส่สินค้าอย่างน้อย 1 รายการ'); return false; }
    const badRow = items.findIndex(it => isNaN(Number(String(it.qty || 0).replace(/,/g, ''))) || isNaN(Number(String(it.unit_price || 0).replace(/,/g, ''))));
    if (badRow >= 0) { await UI.alert('จำนวน/ราคา ของรายการที่ ' + (badRow + 1) + ' ไม่ใช่ตัวเลข'); return false; }
    if (!q.doc_no && !q.auto_no) { await UI.alert('กรุณากรอกเลขเอกสาร'); focusK('doc_no'); return false; }
    q.industry = String(q.industry || '').replace(/\s+/g, ' ').trim();
    if (!Doc.IND.includes(q.industry)) { await UI.alert('กรุณาเลือกประเภทธุรกิจของลูกค้า\n(ช่องใต้วันที่ · ไม่พิมพ์ลงใบ ใช้เก็บสถิติ)'); focusK('industry'); return false; }
    const wasRev = Number(q.rev_no) || 0, wasDone = isDone(), oldTotal = Number(q.total) || 0;
    if (wasDone) {
      const nx = 'rev.' + String(wasRev + 1).padStart(2, '0');
      if (!(await UI.confirm(`ใบนี้${q.status === 'won' ? 'ได้งาน (ลูกค้าเซ็น) ' : 'ไม่ได้งาน '}แล้ว\nบันทึกการแก้ไข = ออกเป็น ${q.doc_no} (${nx})\n• สถานะกลับไปเริ่มใหม่ ต้องรอ Manager อนุมัติก่อน แล้วค่อยเสนอลูกค้า\n• ยอดเปลี่ยน = ต้องใส่เลข SO ใหม่\n• ใบเดิมและไฟล์ที่ลูกค้าเซ็นยังเก็บไว้ในประวัติ`, `บันทึกเป็น ${nx}`))) return false;
    }

    const payload = clone(q);
    payload.items = items.map(it => Object.assign({}, it, it.image_id ? { image_data: undefined } : {}, it.image2_id ? { image2_data: undefined } : {}));
    delete payload.sign_data; payload.sign_on = !!q.sign_on;
    payload.discount = Doc.calc(q, q.template).discount;          // ส่วนลดเก็บเป็นบาทเสมอ (พิมพ์ % ก็แปลงให้)
    // รหัสครั้งบันทึกของใบใหม่: กดบันทึกซ้ำ (เน็ตหลุด/รอนาน) ใช้รหัสเดิม → หลังบ้านรู้ว่าเป็นใบเดียวกัน ไม่ออกเลขใหม่
    if (!q.original_doc_no) {
      if (!q.req_id) q.req_id = 'r' + Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36)).join('');
      payload.req_id = q.req_id;
    }
    dirty = true; writeDraft();                 // เก็บร่างล่าสุดในเครื่องก่อนส่งเสมอ · ลบเมื่อหลังบ้านยืนยันว่าบันทึกแล้วเท่านั้น
    const r = await Api.call('saveQuote', { quote: payload }, { label: 'กำลังบันทึกเข้าระบบ อย่าเพิ่งปิดหน้านี้', keepOnAuthFail: true });
    if (!r.success) {
      if (r.code === 'NET') {
        await UI.alert('ยังไม่ได้รับคำตอบจากระบบ (เน็ตหลุดหรือ Google ตอบช้า)\nข้อมูลที่กรอกยังอยู่ครบในหน้านี้\n\n'
          + (safeRetry || q.original_doc_no ? 'กด "ยืนยันบันทึก" อีกครั้งได้เลย ระบบจะไม่ออกใบซ้ำ' : 'เปิดหน้ารายการในแท็บใหม่ ดูก่อนว่ามีใบนี้หรือยัง ถ้ายังไม่มีค่อยกดบันทึกอีกครั้ง'), 'ยังไม่ยืนยันว่าบันทึกแล้ว');
        return false;
      }
      if (r.code === 'AUTH') { await UI.alert('หมดเวลาเข้าระบบ — ข้อมูลที่กรอกเก็บไว้ในเครื่องแล้ว\nเข้าระบบใหม่แล้วกดกู้คืนได้'); writeDraft(); Auth.logout(true); return false; }
      await UI.alert(r.message, 'บันทึกไม่สำเร็จ');
      if (r.code === 'DUP') focusK('doc_no');
      return false;
    }
    clearDraft();
    q = r.quote; q.original_doc_no = q.doc_no; q.auto_no = false; dirty = false;
    history.replaceState(null, '', 'quote.html?doc=' + encodeURIComponent(q.doc_no));
    render();
    if (r.again) UI.toast('ใบนี้บันทึกเข้าระบบไปแล้วตั้งแต่ครั้งก่อน — เลขเดิม ไม่ได้ออกซ้ำ');
    if (r.notice) await UI.alert(r.notice, 'เลขเอกสารเปลี่ยน');
    if ((Number(q.rev_no) || 0) > wasRev) await UI.alert(`ออกเป็น ${Doc.docLabel(q)} แล้ว\nสถานะกลับไปเริ่มใหม่ · รอ Manager อนุมัติใหม่${wasDone && q.so_ref ? '\nยอดเท่าเดิม → เลข SO ' + q.so_ref + ' ติดมาด้วย' : wasDone && oldTotal !== Number(q.total) ? '\nยอดเปลี่ยน → ใส่เลข SO ใหม่หลังลูกค้าสั่ง' : ''}`, '🔁 ออก rev ใหม่');
    if (!quiet) doneDialog();
    return true;
  }

  // บรรทัดผู้นำเสนอ: คำนำหน้า "ผู้ขาย" เดิม → "ผู้นำเสนอ" · ต่อท้ายเบอร์โทรของเซลล์ (จากหน้าผู้ใช้) ถ้ายังไม่มี
  function sellerLine() {
    let s = String(user.seller_line || '').trim().replace(/^ผู้ขาย/, 'ผู้นำเสนอ');
    const ph = String(user.phone || '').trim();
    if (ph && !s.replace(/\D/g, '').includes(ph.replace(/\D/g, ''))) s += (s ? ' ' : '') + 'โทร. ' + ph;
    return s;
  }

  function focusK(k) { const el = paper.querySelector(`[data-k="${k}"]`); if (el) el.focus(); }

  // ป็อปอัพกลางจอหลังบันทึก — เลือกพิมพ์ หรือไปทำอย่างอื่นต่อ
  // หลังอนุมัติ: ไปใบถัดไปที่รออยู่ (เก่าสุดก่อน) / กลับหน้ารายการ / ดูใบนี้ต่อ · เปิดทันที แล้วค่อยเติมจำนวนใบที่เหลือ
  async function approvedDialog() {
    const m = UI.modal(`
      <div class="done-ico">✅</div>
      <h3 class="center">อนุมัติเรียบร้อย</h3>
      <p class="center">เลขที่ <b>${esc(Doc.docLabel(q))}</b> · ${esc(q.customer_name)}<br>ยอดรวม <b>${Doc.money(q.total)}</b> บาท · เซลล์ ${esc(q.owner_name || '')}<br><small class="mut">เซลล์พิมพ์ส่งลูกค้าได้แล้ว</small></p>
      <div class="done-actions">
        <button class="btn btn-primary btn-lg" data-a="next" disabled>⏳ กำลังดูใบที่เหลือ...</button>
        <button class="btn" data-a="list">📋 กลับหน้ารายการ</button>
        <button class="btn" data-a="stay">👁️ ดูใบนี้ต่อ</button>
      </div>`, { cls: 'modal-done' });
    const $a = a => m.el.querySelector(`[data-a=${a}]`), done = q.doc_no, nx = $a('next');
    let left = null;
    $a('stay').onclick = m.close;
    $a('list').onclick = () => { location.href = 'list.html' + (left && left.length ? '?f=appr' : ''); };
    const r = await Api.call('listQuotes', { year: Number(String(q.doc_date).slice(0, 4)) || '' }, { silent: true, cache: true, fresh: true });
    if (!r.success) { nx.remove(); $a('list').classList.add('btn-primary'); return; }
    left = r.quotes.filter(x => x.appr === 'wait' && x.status !== 'cancel' && x.doc_no !== done)
      .sort((a, b) => String(a.saved_at || a.updated_at).localeCompare(String(b.saved_at || b.updated_at)));
    if (!left.length) { nx.outerHTML = '<p class="center" style="margin:0;color:var(--ok);font-weight:600">🎉 ไม่มีใบรออนุมัติแล้ว</p>'; $a('list').classList.add('btn-primary'); return; }
    nx.disabled = false;
    nx.textContent = `➡️ ใบถัดไป (เหลือ ${left.length} ใบ)`;
    nx.title = `${left[0].doc_no} · ${left[0].customer_name}`;
    nx.onclick = () => { location.href = 'quote.html?doc=' + encodeURIComponent(left[0].doc_no); };
  }

  function doneDialog() {
    const m = UI.modal(`
      <div class="done-ico">✅</div>
      <h3 class="center">บันทึกเรียบร้อย</h3>
      <p class="center">เลขที่ <b>${esc(q.doc_no)}</b> · ${esc(q.customer_name)}<br>ยอดรวม <b>${Doc.money(q.total)}</b> บาท</p>
      ${printLocked() ? '<p class="center"><span class="appr appr-wait" style="font-size:14px">🟠 ส่งให้ Manager อนุมัติแล้ว</span><br><small class="mut">Manager เซ็นอนุมัติแล้ว (ขึ้น 🟢) ถึงพิมพ์ส่งลูกค้าได้</small></p>' : ''}
      <div class="done-actions">
        ${printLocked() ? '' : '<button class="btn btn-primary btn-lg" data-a="print">🖨️ พิมพ์ใบเสนอราคา</button>'}
        <button class="btn" data-a="new">➕ ออกใบใหม่</button>
        <button class="btn" data-a="list">📋 ไปหน้ารายการ</button>
        <button class="btn" data-a="stay">✏️ แก้ไขต่อ</button>
      </div>`, { cls: 'modal-done' });
    m.el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      m.close();
      const a = b.dataset.a;
      if (a === 'print') printDoc(q);
      if (a === 'new') location.href = 'quote.html';
      if (a === 'list') location.href = 'list.html';
    });
  }

  // ---------------- พิมพ์ A4 ----------------
  async function printDoc(doc) {
    // ลายเซ็นโหลดมาไม่ครบ → ไม่ปล่อยให้พิมพ์ใบที่ช่องเซ็นว่างโดยไม่รู้ตัว
    const miss = Doc.signMiss(doc);
    if (miss && !await UI.confirm(`รูปลายเซ็น${miss}โหลดมาไม่สำเร็จ (ยังอยู่ในระบบ ไม่ได้หาย)\nกด "ยกเลิก" แล้วเปิดใบนี้ใหม่อีกครั้งก่อนพิมพ์`, 'พิมพ์ต่อโดยไม่มีลายเซ็น')) return;
    const area = document.getElementById('print-area');
    area.innerHTML = Doc.render(doc, doc.template, 'print');
    const hide = doc.template && doc.template.hide_docno;   // 🏛️ ไม่พิมพ์เลขที่ → ไม่ใส่เลขที่มุมกระดาษ/ชื่อไฟล์ด้วย
    Doc.pageFooter(hide ? '' : Doc.docLabel(doc));
    await document.fonts.ready;
    await Doc.imgsReady(area);
    await Promise.race([Promise.all([...area.querySelectorAll('img')].map(im => im.decode ? im.decode().catch(() => {}) : null)), new Promise(ok => setTimeout(ok, 2000))]);
    Doc.layoutPrint(area, !!(doc.template && doc.template.fit1));   // 📄 บีบหน้าเดียว + ท้ายใบยึดล่างสุด
    const oldTitle = document.title;
    document.title = (hide ? `ใบเสนอราคา ${doc.customer_name}` : `${Doc.docLabel(doc)} ${doc.customer_name}`).replace(/[\\/:*?"<>|]/g, ' ');   // = ชื่อไฟล์ตอนบันทึก PDF
    const done = () => { document.title = oldTitle; area.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  // ---------------- งานค้าง (กันข้อมูลหาย) ----------------
  function writeDraft() {
    if (mode !== 'edit' || !dirty || !hasContent()) return;
    try { localStorage.setItem(draftKey(), JSON.stringify(q)); }
    catch (_) {      // รูปใหญ่จนเต็มที่เก็บ → เก็บแบบไม่มีรูป
      try { const lite = clone(q); lite.items.forEach(it => { delete it.image_data; delete it.image2_data; }); localStorage.setItem(draftKey(), JSON.stringify(lite)); } catch (__) {}
    }
  }
  function readDraft() { try { return JSON.parse(localStorage.getItem(`qt_draft_${user.id}_new`)); } catch (_) { return null; } }
  function clearDraft() { clearTimeout(touch.t); localStorage.removeItem(draftKey()); }
  // ใบเดิมที่แก้ค้างไว้ (ปิดหน้า/เครื่องดับ/หมดเวลา ก่อนบันทึก) → ถามกู้คืน · ถ้าใบถูกแก้ไปแล้วหลังจากนั้น ไม่เอาของเก่ามาทับ
  async function restoreEdit() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(draftKey())); } catch (_) {}
    if (!d || !Array.isArray(d.items)) return;
    if (String(d.updated_at) !== String(q.updated_at)) { clearDraft(); UI.toast('มีงานแก้ค้างของใบนี้ แต่ใบถูกบันทึกใหม่ไปแล้ว — ใช้ฉบับล่าสุด'); return; }
    if (!await UI.confirm('ใบนี้มีการแก้ไขค้างไว้ที่ยังไม่ได้บันทึก\nจะกู้คืนมาทำต่อไหม?\n(กด "ยกเลิก" = ทิ้งส่วนที่แก้ค้าง ใช้ใบที่บันทึกไว้เดิม)', 'กู้คืนงานที่แก้ค้าง')) { clearDraft(); return; }
    const cur = q, img = {};
    cur.items.forEach(it => { if (it.image_id) img[it.image_id] = it.image_data; if (it.image2_id) img[it.image2_id] = it.image2_data; });
    const EDIT = ['doc_no', 'doc_date', 'customer_name', 'address', 'tax_id', 'contact', 'tel', 'email', 'industry', 'shipped_from', 'payment', 'seller_line', 'discount', 'items', 'template', 'sign_on', 'sign_data'];
    q = Object.assign({}, cur);                 // สถานะ/อนุมัติ/SO/ไฟล์เซ็น ใช้ของปัจจุบันเสมอ กู้เฉพาะช่องที่เซลล์กรอกเอง
    EDIT.forEach(k => { if (k in d) q[k] = d[k]; });
    q.items.forEach(it => {
      if (it.image_id && !it.image_data) it.image_data = img[it.image_id] || '';
      if (it.image2_id && !it.image2_data) it.image2_data = img[it.image2_id] || '';
    });
    dirty = true;
  }

  // เตือนก่อนออกจากหน้า เฉพาะตอนที่กรอกข้อมูลจริงแล้ว (ฟอร์มว่าง/แก้แค่ข้อความคงที่ = ไม่เตือน)
  const hasContent = () => String(q.customer_name || '').trim() ||
    q.items.some(it => String(it.description || '').trim() || it.qty || it.unit_price || it.image_data || it.image2_data);
  let leaving = false;
  const unsaved = () => !leaving && dirty && mode === 'edit' && hasContent();
  window.addEventListener('beforeunload', e => {          // ปิดแท็บ/รีเฟรช = เบราว์เซอร์ถามเอง (แก้ข้อความไม่ได้)
    if (unsaved()) { writeDraft(); e.preventDefault(); e.returnValue = ''; }
  });
  // เผลอกดเมนู/ลิงก์อื่น/ออกจากระบบ ระหว่างกรอก → ป็อปอัพกลางจอ: บันทึกแล้วไป / ออกโดยไม่บันทึก / อยู่ทำต่อ
  document.addEventListener('click', e => {
    if (!unsaved() || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const a = e.target.closest('a[href]'), out = e.target.closest('#btn-out');
    let go = null;
    if (out) go = () => Auth.logout();
    else if (a && !a.target && !a.hasAttribute('download') && !/^(#|javascript:)/.test(a.getAttribute('href'))) {
      const url = a.href;
      if (url.split('#')[0] === location.href.split('#')[0]) return;
      go = () => { location.href = url; };
    }
    if (!go) return;
    e.preventDefault(); e.stopImmediatePropagation();
    leaveAsk(go);
  }, true);
  function leaveAsk(go) {
    const isNew = !q.original_doc_no;
    const m = UI.modal(`
      <div class="done-ico">⚠️</div>
      <h3 class="center">ใบนี้ยังไม่ได้บันทึก</h3>
      <p class="center">จะบันทึกก่อนออกจากหน้านี้ไหม?</p>
      <div class="done-actions">
        <button class="btn btn-primary btn-lg" data-a="save">💾 บันทึกแล้วไปต่อ</button>
        <button class="btn" data-a="leave">🚪 ออกโดยไม่บันทึก</button>
        <button class="btn" data-a="stay">✏️ อยู่ทำต่อ</button>
      </div>
      <p class="mut center" style="font-size:12px;margin-top:10px">${isNew ? 'ออกโดยไม่บันทึก = ระบบเก็บร่างไว้ในเครื่อง กลับมากด "ออกใบเสนอราคา" แล้วกดกู้คืนได้' : 'ออกโดยไม่บันทึก = สิ่งที่แก้รอบนี้จะหาย (ใบเดิมในระบบไม่เปลี่ยน)'}</p>`, { cls: 'modal-done' });
    m.el.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const act = b.dataset.a;
      m.close();
      if (act === 'stay') return;
      if (act === 'save') { if (!(await save(true))) return; }
      else if (isNew) writeDraft();
      else clearDraft();
      leaving = true; go();
    });
  }
})();
