// ============================================================
//  ตัวสร้างหน้าใบเสนอราคา (หน้าตาตาม Excel QT-2025.xlsx)
//  mode 'edit' = หน้ากรอก (ช่องไฮไลต์ = เซลล์กรอก · ข้อความคงที่แก้ได้ด้วยการคลิก)
//  mode 'print' = หน้าพิมพ์ A4 / ดูอย่างเดียว
// ============================================================
const Doc = (() => {
  // ความกว้างคอลัมน์ (ตาม Excel) · รูปที่ลากขยาย (img_w = % ของตาราง) → คอลัมน์รูปกว้างขึ้น DESCRIPTION แคบลงเท่ากัน ทั้งใบเส้นตรงกัน
  const BASE = [17.8, 37.9, 12.4, 13.5, 18.4], IMG_MIN = 6, IMG_MAX = 38;
  const hasImg = it => it && (it.image_data || it.image_id);
  // ความกว้างคอลัมน์ที่เซลล์ลากเส้นแบ่งเอง (template.cols = % 5 ช่อง รวม 100) · ไม่มี = ตาม Excel
  const baseOf = tpl => tpl && Array.isArray(tpl.cols) && tpl.cols.length === 5 && tpl.cols.every(x => Number(x) > 0) ? tpl.cols.map(Number) : BASE;
  function imgCol(items, tpl) {
    const b = baseOf(tpl);
    const w = Math.max(0, ...(items || []).map(it => hasImg(it) ? Number(it.img_w) || 0 : 0));
    return Math.min(IMG_MAX + 1.6, b[0] + b[1] - 10, Math.max(b[0], w + 1.6));
  }
  const colW = (c1, tpl) => { const b = baseOf(tpl); return [c1, b[1] - (c1 - b[0]), b[2], b[3], b[4]].map(x => x.toFixed(2) + '%'); };
  const cols = (items, tpl) => `<colgroup class="cg">${colW(imgCol(items, tpl), tpl).map(w => `<col style="width:${w}">`).join('')}</colgroup>`;
  // ความสูงแถว (row_h มม.) ที่เซลล์ลากเส้นแถวเอง · ไม่ย่อรูปให้ (รูปล้น/ใหญ่ไป เซลล์ลากมุม ⇲ ปรับเอง) · ต่ำสุดเท่าที่ข้อความ/รูปในแถวยอม
  const rowStyle = it => Number(it.row_h) ? ` style="height:${Number(it.row_h)}mm"` : '';
  const imgStyle = it => Number(it.img_w) ? ` class="sz" style="--w:${Number(it.img_w)}"` : '';
  // รูปที่ 2: img2_w = % ความกว้างช่อง DESCRIPTION · img2_x = ตำแหน่งซ้าย→ขวา (0-100% ของที่ว่าง) · img2_y = เลื่อนลง (มม.)
  function img2Css(it) {
    const w = Number(it.img2_w), x = Number(it.img2_x) || 0, y = Number(it.img2_y) || 0;
    const top = `margin-top:calc(4px + ${y}mm)`;
    if (!w) return top;
    return `${top};width:${w}%;max-height:none;height:auto;margin-left:calc((100% - ${w}%) * ${(x / 100).toFixed(4)});margin-right:0`;
  }
  // ปรับขนาดสด ๆ ตอนลาก (ไม่วาดใหม่ทั้งใบ)
  function applyCols(root, items, tpl) {
    const c1 = imgCol(items, tpl), w = colW(c1, tpl), w0 = colW(imgCol([], tpl), tpl);
    root.querySelectorAll('table.totals colgroup.cg').forEach(cg => [...cg.children].forEach((c, i) => c.style.width = w0[i]));
    root.querySelectorAll('table.items colgroup.cg').forEach(cg => [...cg.children].forEach((c, i) => c.style.width = w[i]));
    const d = root.querySelector('.doc'); if (d) d.style.setProperty('--c1i', (c1 - 1.6).toFixed(2));
    root.querySelectorAll('#items-body tr.it').forEach(tr => {
      const it = items[+tr.dataset.i] || {}, im = tr.querySelector('.img-drop img');
      if (!im) return;
      im.classList.toggle('sz', !!Number(it.img_w));
      if (Number(it.img_w)) im.style.setProperty('--w', Number(it.img_w)); else im.style.removeProperty('--w');
    });
  }

  const money = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const price = n => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const qtyFmt = n => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const num = v => Number(String(v == null ? '' : v).replace(/,/g, '')) || 0;
  const r2 = n => Math.round(n * 100) / 100;
  function dmy(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  }

  // ส่วนลด (บาท หรือพิมพ์ "5%") หักก่อนคิด VAT · subtotal = ยอดหลังหักส่วนลด (ก่อน VAT)
  function discOf(q, gross) {
    const v = String(q.discount == null ? '' : q.discount).replace(/[, ]/g, '');
    const d = /%$/.test(v) ? gross * num(v.slice(0, -1)) / 100 : num(v);
    return r2(Math.min(gross, Math.max(0, d)));
  }
  function calc(q, tpl) {
    const gross = r2((q.items || []).reduce((s, it) => s + r2(num(it.qty) * num(it.unit_price)), 0));
    const discount = discOf(q, gross), subtotal = r2(gross - discount);
    const vat = r2(subtotal * num((tpl || {}).vat_rate == null ? 7 : tpl.vat_rate) / 100);
    return { gross, discount, subtotal, vat, total: r2(subtotal + vat) };
  }

  // ---------- จำนวนเงินเป็นตัวอักษร (แบบ BAHTTEXT ของ Excel) ----------
  const D = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const P = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  function readGroup(n, hasHigher) {          // n < 1,000,000
    const s = String(n); let out = '';
    for (let i = 0; i < s.length; i++) {
      const d = +s[i], pos = s.length - i - 1;
      if (!d) continue;
      if (pos === 1 && d === 1) out += 'สิบ';
      else if (pos === 1 && d === 2) out += 'ยี่สิบ';
      else if (pos === 0 && d === 1 && (s.length > 1 || hasHigher)) out += 'เอ็ด';
      else out += D[d] + P[pos];
    }
    return out;
  }
  function readInt(n, hasHigher) {
    if (n >= 1e6) {
      const hi = Math.floor(n / 1e6), lo = n % 1e6;
      return readInt(hi, hasHigher) + 'ล้าน' + (lo ? readGroup(lo, true) : '');
    }
    return readGroup(n, hasHigher);
  }
  function bahtText(v) {
    let n = Math.round(Math.abs(Number(v) || 0) * 100);
    const baht = Math.floor(n / 100), satang = n % 100;
    if (!baht && !satang) return 'ศูนย์บาทถ้วน';
    return (v < 0 ? 'ลบ' : '') + (baht ? readInt(baht) + 'บาท' : '') + (satang ? readGroup(satang) + 'สตางค์' : 'ถ้วน');
  }

  // ---------- ช่องกรอก / ข้อความแก้ได้ ----------
  // ประเภทธุรกิจลูกค้า 10 หมวด · ต้องตรงกับ IND10 ใน gas/Code.gs
  const IND = ['ราชการ / รัฐวิสาหกิจ', 'ทหาร / ตำรวจ', 'การศึกษา', 'โรงพยาบาล / สุขภาพ', 'โรงงาน / การผลิต',
    'ธนาคาร / การเงิน / ประกัน', 'การบิน / ขนส่ง / โรงแรม', 'ค้าขาย / ห้างร้าน', 'ก่อสร้าง / อสังหา / พลังงาน', 'บริการ / อื่นๆ'];
  function field(mode, q, k, opts = {}) {
    const v = q[k] == null ? '' : q[k];
    if (mode !== 'edit') return `<span class="v ${opts.cls || ''}">${opts.prefix || ''}${esc(opts.show ? opts.show(v) : v)}</span>`;
    if (opts.type === 'date') return `<input class="f" data-k="${k}" data-date="1" value="${esc(dmy(v))}" placeholder="วว/ดด/ปปปป" autocomplete="off">`;
    if (opts.area) return `<textarea class="f ${opts.cls || ''}" data-k="${k}" rows="${opts.rows || 2}" placeholder="${opts.ph || ''}">${esc(v)}</textarea>`;
    return `<input class="f ${opts.cls || ''}" data-k="${k}" type="${opts.type || 'text'}" value="${esc(v)}" placeholder="${opts.ph || ''}"${opts.list ? ` list="${opts.list}"` : ''} autocomplete="off">`;
  }
  // ข้อความคงที่ (ไม่ไฮไลต์) — หน้ากรอกคลิกแก้ได้เหมือนพิมพ์ทับใน Excel
  function fixed(mode, text, key, cls = '') {
    return mode === 'edit'
      ? `<span class="ed ${cls}" contenteditable="plaintext-only" spellcheck="false" data-t="${key}">${esc(text)}</span>`
      : `<span class="${cls}">${esc(text)}</span>`;
  }

  function itemRow(mode, it, i) {
    const amt = r2(num(it.qty) * num(it.unit_price));
    if (mode !== 'edit') {
      return `<tr class="it"${rowStyle(it)}>
        <td class="c-img">${it.image_data ? `<img src="${it.image_data}" alt=""${imgStyle(it)}>` : ''}${it.code ? `<div class="code">${esc(it.code)}</div>` : ''}</td>
        <td class="c-desc">${esc(it.description)}${it.image2_data ? `<img class="img2" src="${it.image2_data}" alt="" style="${img2Css(it)}">` : ''}</td>
        <td class="c-num center">${it.qty === '' || it.qty == null ? '' : qtyFmt(it.qty)}</td>
        <td class="c-num">${it.unit_price === '' || it.unit_price == null ? '' : price(it.unit_price)}</td>
        <td class="c-num">${money(amt)}</td></tr>`;
    }
    return `<tr class="it" data-i="${i}"${rowStyle(it)}>
      <td class="c-img">
        <div class="img-drop f-cell" tabindex="0" title="คลิกเลือกรูป หรือ คัดลอกรูปแล้วกด Ctrl+V">
          ${it.image_data ? `<img src="${it.image_data}" alt=""${imgStyle(it)}><button class="img-x" title="ลบรูป">×</button><span class="img-rs" title="ลากเพื่อปรับขนาดรูป · ดับเบิลคลิก = ขนาดปกติ">⇲</span>` : '<span>🖼️ คลิกเลือกรูป<br>หรือ Ctrl+V วางรูป</span>'}
        </div>
        <input class="f f-code" data-ik="code" value="${esc(it.code || '')}" placeholder="รหัสสินค้า (ถ้ามี)">
<div class="row-rs no-print" title="ลากเส้นขึ้น/ลง = ปรับความสูงแถว (เหมือน Excel) · ดับเบิลคลิก = พอดีอัตโนมัติ"></div>
        <div class="row-tools no-print">
          <button class="row-up" title="เลื่อนขึ้น">▲</button><button class="row-down" title="เลื่อนลง">▼</button><button class="row-del" title="ลบรายการ">🗑</button>
        </div>
      </td>
      <td class="c-desc"><textarea class="f" data-ik="description" rows="3" placeholder="รายละเอียดสินค้า">${esc(it.description || '')}</textarea>
        <div class="img-drop img-drop2${it.image2_data ? ' has' : ''}" data-slot="2" tabindex="0" title="${it.image2_data ? 'รูปที่ 2 · ลากรูป = ย้ายตำแหน่ง · ลากมุม ⇲ = ปรับขนาด · คลิก = เปลี่ยนรูป' : 'รูปที่ 2 (แสดงใต้ข้อความ) · คลิกเลือกรูป หรือคัดลอกรูปแล้วกด Ctrl+V'}">
          ${it.image2_data ? `<img src="${it.image2_data}" alt="" draggable="false" style="${img2Css(it)}"><button class="img-x" title="ลบรูปที่ 2">×</button><span class="img-rs img-rs2" title="ลากเพื่อปรับขนาดรูป · ดับเบิลคลิก = ขนาด/ตำแหน่งปกติ">⇲</span>` : '<span>🖼️ + รูปที่ 2 (ใต้ข้อความ)</span>'}
        </div><div class="row-rs no-print" title="ลากเส้นขึ้น/ลง = ปรับความสูงแถว (เหมือน Excel) · ดับเบิลคลิก = พอดีอัตโนมัติ"></div></td>
      <td class="c-num"><input class="f num center" data-ik="qty" inputmode="decimal" value="${it.qty == null ? '' : esc(it.qty)}"><div class="row-rs no-print" title="ลากเส้นขึ้น/ลง = ปรับความสูงแถว (เหมือน Excel) · ดับเบิลคลิก = พอดีอัตโนมัติ"></div></td>
      <td class="c-num"><input class="f num" data-ik="unit_price" inputmode="decimal" value="${it.unit_price == null ? '' : esc(it.unit_price)}"><div class="row-rs no-print" title="ลากเส้นขึ้น/ลง = ปรับความสูงแถว (เหมือน Excel) · ดับเบิลคลิก = พอดีอัตโนมัติ"></div></td>
      <td class="c-num amt">${money(amt)}<div class="row-rs no-print" title="ลากเส้นขึ้น/ลง = ปรับความสูงแถว (เหมือน Excel) · ดับเบิลคลิก = พอดีอัตโนมัติ"></div></td></tr>`;
  }

  function render(q, tpl, mode) {
    const hideNo = mode !== 'edit' && tpl && tpl.hide_docno;   // ใบราชการ/ไม่ระบุ: ไม่พิมพ์เลขที่+วันที่ (ระบบยังรันเลขตามปกติ)
    tpl = tpl || {};
    const t = calc(q, tpl);
    const terms = tpl.terms || [];
    const items = (q.items && q.items.length) ? q.items : (mode === 'edit' ? [{}] : []);
    const vatLbl = `Vat ${num(tpl.vat_rate == null ? 7 : tpl.vat_rate)}%`;
    const colon = (s) => s; // ค่าทางขวาใน Excel ขึ้นต้นด้วย ": "
    return `
    <div class="doc ${mode}${tpl.compact ? ' compact' : ''}" style="--c1i:${(imgCol(items, tpl) - 1.6).toFixed(2)};--sgap:${num(tpl.sign_gap)}mm">
      <div class="doc-head">
        <div class="h-company">${fixed(mode, tpl.company, 'company')}</div>
        <div class="h-line">${fixed(mode, tpl.address, 'address')}</div>
        <div class="h-line">${fixed(mode, tpl.contact, 'contact')}</div>
        <div class="h-seller">${mode === 'edit' ? field(mode, q, 'seller_line', { cls: 'center plain' }) : esc(q.seller_line)}</div>
        <div class="h-title">${fixed(mode, tpl.title, 'title')}</div>
      </div>
      <table class="info"><colgroup><col style="width:23%"><col style="width:30%"><col style="width:3%"><col style="width:21%"><col style="width:23%"></colgroup><tbody>
        <tr><th>CUSTOMER NAME/ชื่อลูกค้า</th><td colspan="2">${field(mode, q, 'customer_name', { list: 'dl-customers', ph: 'ชื่อบริษัทลูกค้า' })}</td>
            <th>${hideNo ? '' : 'Doc No./เลขที่เอกสาร'}</th><td>${mode === 'edit' ? `<div class="docno-wrap">${field(mode, q, 'doc_no')}${revTxt(q) ? `<b class="rev-tag">${revTxt(q).trim()}</b>` : ''}<small id="docno-hint"></small></div>` : hideNo ? '' : field(mode, q, 'doc_no', { prefix: ': ', show: v => v + revTxt(q) })}</td></tr>
        <tr><th>ADDRESS/ ที่อยู่</th><td colspan="2" class="addr">${field(mode, q, 'address', { area: true, rows: 2, cls: 'pre' })}</td>
            <th>${hideNo ? '' : 'DATE/วันที่'}</th><td>${hideNo ? '' : field(mode, q, 'doc_date', { type: 'date', show: dmy, prefix: ': ' })}</td></tr>
        <tr><th>TAX ID/เลขประจำตัวผู้เสียภาษี</th><td colspan="2">${field(mode, q, 'tax_id', { ph: '13 หลัก' })}</td>${mode === 'edit'
          ? `<th class="ind-lbl">ประเภทธุรกิจลูกค้า <b>*</b><small>ไม่พิมพ์ลงใบ</small></th><td><select class="f ind" data-k="industry"><option value="">${q.industry && !IND.includes(q.industry) ? `เลือกหมวดใหม่ (เดิม: ${esc(q.industry)})` : 'เลือกประเภท'}</option>${IND.map(x => `<option${x === q.industry ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></td>`
          : '<th></th><td></td>'}</tr>
        <tr><th>CONTACT/ผู้ติดต่อ</th><td colspan="2">${field(mode, q, 'contact')}</td>
            <th>SHIPPED FROM/ ส่งจาก</th><td>${field(mode, q, 'shipped_from', { prefix: ': ' })}</td></tr>
        <tr><th>TEL/โทร</th><td colspan="2">${field(mode, q, 'tel')}</td>
            <th>PAYMENT/การชำระเงิน</th><td>${field(mode, q, 'payment', { prefix: ': ' })}</td></tr>
        <tr><th>E-MAIL/อีเมล์</th><td colspan="2">${field(mode, q, 'email')}</td><th></th><td></td></tr>
      </tbody></table>
      <table class="items">${cols(items, tpl)}
        <thead>
          <tr>${['PRODUCT CODE', 'DESCRIPTION', 'QUANTITY', 'UNIT PRICE', 'AMOUNT'].map((h, k) => `<th${k < 2 ? ' rowspan="2"' : ''}>${h}${mode === 'edit' && k < 4 ? `<span class="col-rs no-print" data-c="${k}" title="ลากซ้าย/ขวา = ปรับความกว้างคอลัมน์ · ดับเบิลคลิก = กลับเป็นค่าเดิมทั้งตาราง"></span>` : ''}</th>`).join('')}</tr>
          <tr><th>(PCS)</th><th>(THB)</th><th>(THB)</th></tr>
        </thead>
        <tbody id="items-body">${items.map((it, i) => itemRow(mode, it, i)).join('')}</tbody>
      </table>
      ${mode === 'edit' ? '<div class="add-row no-print"><button class="btn" id="btn-add-row">➕ เพิ่มรายการสินค้า</button></div>' : ''}
      <table class="totals">${cols([], tpl)}<tbody>
        <tr><td colspan="3" class="blank"></td><th>Total</th><td class="c-num" id="t-sub">${money(t.gross)}</td></tr>
        ${mode === 'edit' ? `<tr><td colspan="3" class="blank"></td><th>Discount</th><td class="c-num"><input class="f num" data-k="discount" inputmode="decimal" value="${esc(q.discount == null || q.discount === 0 ? '' : q.discount)}" placeholder="0 หรือ 5%" title="ส่วนลด: ใส่เป็นบาท หรือพิมพ์ % เช่น 5%"></td></tr>
        <tr class="disc-net"${t.discount ? '' : ' style="display:none"'}><td colspan="3" class="blank"></td><th>After Discount</th><td class="c-num" id="t-net">${money(t.subtotal)}</td></tr>`
        : t.discount ? `<tr><td colspan="3" class="blank"></td><th>Discount</th><td class="c-num">${money(t.discount)}</td></tr>
        <tr><td colspan="3" class="blank"></td><th>After Discount</th><td class="c-num">${money(t.subtotal)}</td></tr>` : ''}
        <tr><td colspan="3" class="blank"></td><th>${vatLbl}</th><td class="c-num" id="t-vat">${money(t.vat)}</td></tr>
        <tr><th class="words-lbl">จำนวน</th><td colspan="2" class="words" id="t-words">${bahtText(t.total)}</td><th>Total Balance</th><td class="c-num" id="t-total">${money(t.total)}</td></tr>
      </tbody></table>
      <table class="terms"><colgroup><col style="width:17.8%"><col></colgroup><tbody>
        ${terms.map((r, i) => `<tr${mode !== 'edit' && !String(r[0]).trim() && !String(r[1]).trim() ? ' class="gap"' : ''}><th>${fixed(mode, r[0], 'term_l_' + i)}</th><td>${fixed(mode, colon(r[1]), 'term_r_' + i)}${mode === 'edit' ? `<button class="term-x no-print" data-term="${i}" title="ลบบรรทัดนี้ออกจากใบนี้">✕</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <div class="signs">
        <div class="s-col">
          <div class="s-top">ACCEPTED BY :</div>
          <div class="stamp">ประทับตรา</div>
          <div class="s-bot">CUSTOMER SIGNATURE</div>
        </div>
        <div class="s-col s-mid">
          <div class="s-top">${esc(tpl.sign_company)}</div>
          ${q.sign_on && q.sign_data ? `<img class="s-sign" src="${q.sign_data}" alt="">${stamp(q.saved_at) ? `<div class="s-ts">${stamp(q.saved_at)}</div>` : ''}` : ''}
          <div class="s-bot">AUTHORIZED SIGNATURE</div>
        </div>
        <div class="s-col s-appr">
          <div class="s-top">Approved By :</div>
          ${q.appr === 'ok' && q.appr_sign_data ? `<img class="s-sign" src="${q.appr_sign_data}" alt="">${stamp(q.approved_at) ? `<div class="s-ts">${stamp(q.approved_at)}</div>` : ''}` : ''}
          <div class="s-name">${esc(tpl.sign_manager)}</div>
          <div class="s-bot">AUTHORIZED SIGNATURE</div>
        </div>
      </div>
      <div class="doc-foot"><img class="logo" src="img/logo.png" alt=""><span>${esc(tpl.footer)}</span></div>
    </div>`;
  }

  // 📄 บีบให้อยู่หน้าเดียว (template.fit1): ย่อทั้งใบด้วย CSS zoom ให้สูงไม่เกิน 1 หน้า A4 (PH px)
  // ขยายความกว้างก่อนย่อ (W/s) ให้ใบที่ย่อแล้วกว้างเต็มกระดาษเท่าเดิม · คืนค่าอัตราย่อ (1 = ไม่ต้องย่อ)
  function fitOne(doc, PH) {
    doc.style.zoom = ''; doc.style.width = '';
    const W = doc.getBoundingClientRect().width;
    let H = doc.getBoundingClientRect().height;
    if (H <= PH) return 1;
    let s = PH / H;
    for (let i = 0; i < 8; i++) {
      doc.style.width = (W / s) + 'px';
      H = doc.getBoundingClientRect().height;
      if (H * s <= PH || s <= 0.3) break;
      s = Math.max(0.3, PH / H * 0.995);
    }
    // วัดซ้ำหลังย่อจริง: เส้น/ตัวอักษรถูกปัดเศษตอนย่อ ทำให้สูงเกินที่คำนวณนิดเดียวแล้วล้นเป็น 2 หน้า → ย่อเพิ่มทีละนิดจนพอดี
    for (let i = 0; i < 12; i++) {
      doc.style.zoom = s; doc.style.width = (W / s) + 'px';
      const r = doc.getBoundingClientRect(), k = Math.abs(r.width - W) < 2 ? 1 : s;      // เบราว์เซอร์รุ่นเก่าคืนขนาดก่อนย่อ
      if (r.height * k <= PH - 3 || s <= 0.3) break;
      s = Math.max(0.3, s * Math.min(0.995, (PH - 3) / (r.height * k)));
    }
    return s;
  }

  // รอรูปพร้อม (รู้ขนาดแล้ว) · รอไม่เกิน 4 วิ กันค้างถ้ารูปมีปัญหา/แท็บถูกพับอยู่
  function imgsReady(root) {
    const all = [...root.querySelectorAll('img')].map(im => im.complete ? null : new Promise(ok => { im.addEventListener('load', ok); im.addEventListener('error', ok); }));
    return Promise.race([Promise.all(all), new Promise(ok => setTimeout(ok, 4000))]);
  }
  // จำลองการตัดหน้า A4: ของที่ห้ามตัดกลางถ้าไม่พอหน้า → ใส่ช่องว่างดันไปหน้าถัดไป · คืนจำนวนหน้า (ใช้ทั้งตัวอย่างและตอนพิมพ์)
  function flow(doc, PH) {
    const units = [];
    [...doc.children].forEach(ch => {
      if (ch.matches('table.items, table.info')) ch.querySelectorAll('tbody tr').forEach(tr => units.push({ el: tr, tr: true, head: ch.matches('.items') ? ch.querySelector('thead').getBoundingClientRect().height : 0 }));
      else units.push({ el: ch, split: ch.matches('.doc-head') });
    });
    let page = 1;
    for (const u of units) {
      for (let guard = 0; guard < 50; guard++) {
        const top0 = doc.getBoundingClientRect().top, r = u.el.getBoundingClientRect();
        const a = r.top - top0, b = r.bottom - top0, end = page * PH;
        if (b <= end + 0.5) break;
        if (a >= end) {      // ขอบหน้าตกตรงช่องว่างเหนือชิ้นนี้ → เบราว์เซอร์ตัดช่องว่างที่เหลือทิ้ง ชิ้นนี้เริ่มที่หัวหน้าถัดไปพอดี
          const mt = u.tr ? 0 : parseFloat(getComputedStyle(u.el).marginTop) || 0;
          if (a > end && a - mt < end) u.el.style.marginTop = (mt - (a - end)) + 'px';
          page++; continue;
        }
        if (u.split || b - a > PH) { page++; continue; }
        const gap = end - a;
        if (u.tr) {
          const sp = document.createElement('tr'); sp.className = 'pv-gap';
          sp.innerHTML = `<td colspan="5" style="height:${gap + u.head}px"></td>`;
          u.el.parentNode.insertBefore(sp, u.el);
        } else u.el.style.marginTop = (parseFloat(getComputedStyle(u.el).marginTop) + gap) + 'px';
        page++; break;
      }
    }
    return Math.max(1, Math.ceil((doc.getBoundingClientRect().height - 1) / PH));
  }
  // บรรทัดที่อยู่บริษัท (.doc-foot) ยึดล่างสุดของหน้าสุดท้ายเสมอ · เผื่อ 1.5 มม. กันเครื่องพิมพ์ปัดเศษแล้วตกไปหน้าใหม่
  // วิธี: ให้ใบสูงเต็มจำนวนหน้า แล้ววางท้ายใบชิดขอบล่างของใบ (เว้นที่ไว้เท่าความสูงท้ายใบ ไม่ทับเนื้อหา)
  function pinFoot(doc, PH, pages, s) {
    const f = doc.querySelector('.doc-foot'); if (!f) return;
    s = s || 1;
    const room = f.getBoundingClientRect().height / s + (parseFloat(getComputedStyle(f).marginTop) || 0);
    doc.style.paddingBottom = room + 'px';
    doc.style.minHeight = (pages * PH - PH / 275 * 1.5) / s + 'px';
    doc.classList.add('pinned');
  }
  // จัดหน้าก่อนพิมพ์: บีบหน้าเดียว (ถ้าเลือก) + ดันท้ายใบลงล่างสุด · คำนวณบนสำเนา ไม่ใส่ช่องว่างจำลองลงใบจริง (เบราว์เซอร์ตัดหน้าเอง)
  function layoutPrint(area, fit1) {
    const doc = area.querySelector('.doc');
    const t = document.createElement('div'); t.style.height = '100mm'; area.appendChild(t);
    const PH = t.getBoundingClientRect().height / 100 * 275; t.remove();
    const s = fit1 ? fitOne(doc, PH - 2) : 1;
    const copy = doc.cloneNode(true); area.appendChild(copy);
    const pages = flow(copy, PH);
    copy.remove();
    pinFoot(doc, PH, pages, s);
  }

  // ใส่เลขเอกสารที่มุมล่างซ้ายทุกหน้าตอนพิมพ์
  // เลขที่ + rev (ใบที่จบแล้วถูกแก้) เช่น QTTR20260009 (rev.01)
  const revTxt = q => Number(q && q.rev_no) > 0 ? ` (rev.${String(q.rev_no).padStart(2, '0')})` : '';
  const docLabel = q => String(q.doc_no || '') + revTxt(q);
  // วันเวลาประทับใต้ลายเซ็น: 22/12/2026 16.30 น.
  function stamp(v) {
    const d = new Date(String(v || '').replace(' ', 'T'));
    if (!v || isNaN(d)) return '';
    const p2 = n => String(n).padStart(2, '0');
    return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}.${p2(d.getMinutes())} น.`;
  }

  // ลายเซ็นที่ควรมีแต่รูปโหลดมาไม่ครบ → คืนชื่อ (ว่าง = ครบ)
  const signMiss = q => [q.sign_on && !q.sign_data ? 'เซลล์' : '', q.appr === 'ok' && !q.appr_sign_data ? 'Manager' : ''].filter(Boolean).join(' และ ');

  function pageFooter(docNo) {
    let st = document.getElementById('page-doc-style');
    if (!st) { st = document.createElement('style'); st.id = 'page-doc-style'; document.head.appendChild(st); }
    const safe = String(docNo || '').replace(/["\\]/g, '') || '\\00a0';
    st.textContent = `@page { @bottom-left { content: "${safe}"; font-family: 'Sarabun', Tahoma, sans-serif; font-size: 8pt; color: #555; } }`;
  }

  return { IND, signMiss, render, itemRow, pageFooter, fitOne, imgsReady, flow, pinFoot, layoutPrint, docLabel, revTxt, stamp, img2Css, calc, bahtText, money, price, num, dmy, applyCols, imgCol, baseOf, BASE, IMG_MIN, IMG_MAX };
})();
