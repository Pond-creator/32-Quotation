/* ใบเสนอราคา — Service Worker (มีไว้ให้ "ติดตั้งเป็นแอป" ได้เท่านั้น)
 * หลัก: ไม่แคชอะไรเลย → ข้อมูลลูกค้าไม่ค้างในเครื่อง · push โค้ดใหม่ เห็นทันทีเหมือนเว็บปกติ
 * เน็ตหลุดตอนเปิดหน้า → แสดงข้อความแจ้งแทนหน้าขาว */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;          // ไฟล์อื่น / API → ปล่อยผ่านตามปกติ
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ไม่มีอินเทอร์เน็ต</title>' +
    '<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#eef1f6;color:#1d2533;text-align:center">' +
    '<div><div style="font-size:48px">📶</div><h2>ไม่มีอินเทอร์เน็ต</h2><p>ต่อเน็ตแล้วกดลองใหม่</p><button onclick="location.reload()" style="padding:10px 22px;font-size:16px;border-radius:10px;border:0;background:#1f4fbf;color:#fff">ลองใหม่</button></div>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
