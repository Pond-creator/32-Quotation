// ============================================================
//  ⬇️ โหลดใบเสนอราคาเป็นไฟล์ PDF — สร้างในเครื่องผู้ใช้ทั้งหมด ไม่ส่งข้อมูลไปเว็บแปลงไฟล์ใดๆ
//  วิธี: วาดใบ (ตัวเดียวกับที่พิมพ์) ในกรอบแยก → ถ่ายเป็นภาพคมชัดทีละหน้า A4 → ห่อเป็น PDF
//  (ตัวหนังสือในไฟล์เป็นภาพ ลากคลุมคัดลอกไม่ได้ · ถ้าต้องการแบบคัดลอกได้ ใช้ ดู/พิมพ์ → บันทึกเป็น PDF)
// ============================================================
const Pdf = (() => {
  const SELF = document.currentScript.src, ROOT = new URL('..', SELF).href, VER = new URL(SELF).search;
  const MM = 96 / 25.4, SCALE = 3;                                    // 3 เท่าของจอ ≈ 288 dpi
  const PAGE_W = 210, PAGE_H = 297, LEFT = 10, TOP = 10, BODY_W = 190, BODY_H = 275;   // มม. — ตรงกับ @page ใน doc.css
  const FONT = 'https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=block';

  const dataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  const get = async (u, how) => { const r = await fetch(u); if (!r.ok) throw new Error('โหลดไฟล์ประกอบไม่ได้'); return r[how](); };

  // ฟอนต์ + หน้าตาเอกสาร (โหลดครั้งเดียวต่อการเปิดหน้า) · ฝังฟอนต์ลงในภาพ ตัวหนังสือจึงเหมือนใบพิมพ์
  let cssP = null;
  function css() {
    if (!cssP) cssP = (async () => {
      const [a, b, f] = await Promise.all([get(ROOT + 'css/style.css' + VER, 'text'), get(ROOT + 'css/doc.css' + VER, 'text'), get(FONT, 'text')]);
      const faces = (f.match(/@font-face\s*{[^}]*}/g) || []).filter(x => /U\+0E01|U\+0000-00FF/.test(x));   // เฉพาะไทย + อังกฤษ
      const emb = await Promise.all(faces.map(async x => { const u = x.match(/url\(([^)]+)\)/)[1]; return x.replace(u, await dataUrl(await get(u, 'blob'))); }));
      return emb.join('\n') + a + b;
    })().catch(e => { cssP = null; throw e; });
    return cssP;
  }

  async function frame(cssText) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = `position:fixed;left:-99999px;top:0;width:${BODY_W}mm;height:${BODY_H}mm;border:0`;
    f.srcdoc = '<!DOCTYPE html><html lang="th"><head></head><body></body></html>';      // ต้องมี DOCTYPE ให้วัดระยะแบบเดียวกับหน้าจริง
    await new Promise(r => { f.onload = r; document.body.appendChild(f); });
    const d = f.contentDocument, st = d.createElement('style');
    st.textContent = cssText; d.head.appendChild(st);
    d.body.style.background = '#fff';
    return f;
  }

  // แถวสินค้าที่ถูกดันขึ้นหน้าใหม่: เว้นช่องว่างไม่มีเส้นข้าง + หัวตารางซ้ำบนหน้าใหม่ เหมือนที่เบราว์เซอร์ทำตอนพิมพ์
  function repeatHead(doc, PH) {
    const items = doc.querySelector('table.items'); if (!items) return;
    const top = doc.getBoundingClientRect().top, H = items.querySelector('thead').getBoundingClientRect().height;
    [...items.querySelectorAll('tr.pv-gap')].forEach(g => {
      const td = g.firstElementChild; td.style.borderLeft = td.style.borderRight = 'hidden';
      const k = Math.round((g.getBoundingClientRect().bottom - top - H) / PH);
      const t = doc.ownerDocument.createElement('table'); t.className = 'items';
      t.style.cssText = `position:absolute;left:0;top:${k * PH}px;width:100%;background:#fff`;
      t.append(items.querySelector('colgroup').cloneNode(true), items.querySelector('thead').cloneNode(true));
      doc.appendChild(t);
    });
  }

  async function shot(xml, w, h) {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    await img.decode();
    const c = document.createElement('canvas'); c.width = Math.round(w * SCALE); c.height = Math.round(h * SCALE);
    const g = c.getContext('2d');
    const draw = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); };
    draw(); await new Promise(r => setTimeout(r, 120)); draw();        // Safari: รอบแรกรูป/ฟอนต์ในภาพอาจยังไม่ขึ้น
    const px = g.getImageData(0, 0, c.width, Math.round(c.height / 2)).data;
    let ink = 0; for (let i = 0; i < px.length; i += 164) if (px[i] < 120) ink++;
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.93));
    if (!blob) throw new Error('สร้างภาพไม่สำเร็จ');
    return { ink, w: c.width, h: c.height, bytes: new Uint8Array(await blob.arrayBuffer()) };
  }

  // ห่อภาพ JPEG เป็นไฟล์ PDF (A4 หน้าละภาพ)
  function wrap(pages, title) {
    const enc = new TextEncoder(), parts = [], at = []; let len = 0;
    const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, head, body) => { at[n] = len; put(`${n} 0 obj\n${head}`); if (body) { put('\nstream\n'); put(body); put('\nendstream'); } put('\nendobj\n'); };
    const W = (PAGE_W / 25.4 * 72).toFixed(2), H = (PAGE_H / 25.4 * 72).toFixed(2), hex = 'FEFF' + [...Array(title.length)].map((_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('');
    put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</DisplayDocTitle true>>>>');
    obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}]>>`);
    obj(3, `<</Title<${hex}>>>`);
    pages.forEach((p, i) => {
      const n = 4 + i * 3, s = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /I Do Q`);
      obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents ${n + 1} 0 R/Resources<</XObject<</I ${n + 2} 0 R>>>>>>`);
      obj(n + 1, `<</Length ${s.length}>>`, s);
      obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.bytes.length}>>`, p.bytes);
    });
    const x = len, N = at.length;
    put(`xref\n0 ${N}\n0000000000 65535 f \n` + at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${N}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  // ชื่อไฟล์ = แบบเดียวกับตอนพิมพ์ (ใบที่ซ่อนเลขที่ → ไม่ใส่เลข)
  const nameOf = q => ((q.template && q.template.hide_docno) ? `ใบเสนอราคา ${q.customer_name}` : `${Doc.docLabel(q)} ${q.customer_name}`).replace(/[\\/:*?"<>|\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

  async function build(q) {
    const cssText = await css(), f = await frame(cssText);
    try {
      const d = f.contentDocument, box = d.createElement('div');
      box.style.cssText = `width:${BODY_W}mm;position:relative`;
      box.innerHTML = Doc.render(q, q.template, 'print');
      d.body.appendChild(box);
      await Promise.all([...box.querySelectorAll('img')].map(async im => {       // รูปทุกใบต้องฝังในไฟล์ · โหลดไม่ได้ = ไม่ออกไฟล์ที่รูปหาย
        if (!im.getAttribute('src').startsWith('data:')) im.src = await dataUrl(await get(new URL(im.getAttribute('src'), ROOT).href, 'blob'));
        await im.decode();
      }));
      await Promise.all(['400', '600', '700'].map(w => d.fonts.load(w + ' 12px Sarabun', 'กA')));
      await d.fonts.ready;
      const doc = box.querySelector('.doc'), PH = BODY_H * MM;
      const s = q.template && q.template.fit1 ? Doc.fitOne(doc, PH - 2) : 1;
      const pages = Doc.flow(doc, PH);
      Doc.pinFoot(doc, PH, pages, s);
      // รอยตัดระหว่างหน้า: ขยับขึ้น 4px ให้สระ/วรรณยุกต์บรรทัดแรกของหน้าใหม่ไม่ขาด · ถ้ามีของจบพอดีขอบหน้า ตัดตรงขอบ
      const t0 = doc.getBoundingClientRect().top, ends = [...doc.querySelectorAll('tr.it, .info, .totals, .terms, .signs')].map(x => x.getBoundingClientRect().bottom - t0);
      const cut = [0]; for (let k = 1; k < pages; k++) cut[k] = k * PH - (ends.some(b => b > k * PH - 5 && b < k * PH + 1) ? 0 : 4);
      cut[pages] = pages * PH + 1;
      if (pages > 1) repeatHead(doc, PH);
      const body = new XMLSerializer().serializeToString(box), W = PAGE_W * MM, H = PAGE_H * MM, out = [];
      const label = q.template && q.template.hide_docno ? '' : Doc.docLabel(q);
      const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      for (let k = 0; k < pages; k++) {
        const foot = `position:absolute;bottom:${4.5 * MM}px;font:8pt/1.2 Sarabun,Tahoma,sans-serif;color:#555;`;
        out.push(await shot(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">`
          + `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${W}px;height:${H}px;background:#fff;overflow:hidden;font-family:Sarabun,Tahoma,sans-serif;font-size:15px;color:#1d2533"><style>${esc(cssText)}</style>`
          + `<div style="position:absolute;left:${LEFT * MM}px;top:${TOP * MM - (k * PH - cut[k])}px;width:${BODY_W * MM}px;height:${cut[k + 1] - cut[k]}px;overflow:hidden"><div style="position:absolute;left:0;top:${-cut[k]}px;width:100%">${body}</div></div>`
          + `<div style="${foot}left:${LEFT * MM}px">${esc(label)}</div><div style="${foot}right:${LEFT * MM}px">หน้า ${k + 1} / ${pages}</div></div></foreignObject></svg>`, W, H));
      }
      if (out[0].ink < 50) throw new Error('เบราว์เซอร์นี้สร้างไฟล์ไม่ได้');      // ได้หน้าเปล่า → ไม่ปล่อยไฟล์เสียให้ลูกค้า
      return { blob: wrap(out, nameOf(q)), name: nameOf(q) + '.pdf', pages };
    } finally { f.remove(); }
  }

  // โหลดลงเครื่อง · คืน true เมื่อสำเร็จ
  let busy = false;
  async function save(q) {
    if (busy) return false;
    const miss = Doc.signMiss(q);
    if (miss) { await UI.alert(`รูปลายเซ็น${miss}โหลดมาไม่สำเร็จ (ยังอยู่ในระบบ ไม่ได้หาย)\nกดโหลด PDF ใหม่อีกครั้ง`, 'ยังไม่ได้สร้างไฟล์'); return false; }
    busy = true; Api.loader(true, 'กำลังสร้างไฟล์ PDF...');
    let r = null, bad = null;
    try { r = await build(q); } catch (e) { bad = e; console.warn('pdf', e); }
    Api.loader(false); busy = false;
    if (!r) {
      if (await UI.confirm('สร้างไฟล์ PDF ไม่สำเร็จ (' + (bad && bad.message || 'ไม่ทราบสาเหตุ') + ')\nใช้หน้าดู/พิมพ์ แล้วเลือก "บันทึกเป็น PDF" แทนได้', '👁️ เปิดหน้าดู/พิมพ์')) location.href = 'quote.html?doc=' + encodeURIComponent(q.doc_no) + '&pv=1';
      return false;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = r.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    UI.toast(`โหลด ${r.name} แล้ว ✓`);
    return true;
  }
  return { build, save };
})();
