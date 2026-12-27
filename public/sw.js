// Chỉ báo khi mất mạng; không lưu đệm để người dùng luôn nhận bản mới nhất
self.addEventListener('fetch', function (e) {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(function () {
    return new Response('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><h2 style="font-family:sans-serif;text-align:center;margin-top:30vh">JobUp cần kết nối mạng. Hãy thử lại.</h2>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }));
});
