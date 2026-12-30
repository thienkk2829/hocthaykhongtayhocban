export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. Proxy cho tính năng AI (lọc đề & chấm câu trả lời ngắn) — không cache
    if (url.pathname === '/api/ai' && request.method === 'POST') {
      const apiKey = env.GEMINI_API_KEY;
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: { message: 'Chưa cấu hình GEMINI_API_KEY trên Cloudflare.' } }),
          {
            status: 500,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store'
            }
          }
        );
      }

      const model = url.searchParams.get('model') || 'gemini-3.5-flash-lite';
      const targetUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const body = await request.text();
      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body
      });

      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        }
      });
    }

    // 2. Các file tĩnh (HTML, CSS, JS, ảnh, âm thanh, font...)
    const response = await env.ASSETS.fetch(request);

    // Chỉ gắn cache cho request GET/HEAD trả về thành công (200)
    if ((request.method !== 'GET' && request.method !== 'HEAD') || !response.ok) {
      return response;
    }

    const pathname = url.pathname.toLowerCase();
    const newHeaders = new Headers(response.headers);

    if (/\.(png|jpg|jpeg|webp|gif|svg|ico|mp3|wav|ogg|woff|woff2|ttf)$/.test(pathname)) {
      // Ảnh, âm thanh, font: lưu 30 ngày
      newHeaders.set('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
    } else if (/\.(css|js)$/.test(pathname)) {
      // CSS, JS: lưu 1 giờ, tự cập nhật ngầm trong nền để sửa code vẫn ăn nhanh
      newHeaders.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    } else {
      // HTML & dữ liệu động: luôn kiểm tra bản mới nhất
      newHeaders.set('Cache-Control', 'no-cache');
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders
    });
  }
};
