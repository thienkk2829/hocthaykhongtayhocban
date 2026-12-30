export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Proxy cho tính năng AI (lọc đề & chấm câu trả lời ngắn)
    if (url.pathname === '/api/ai' && request.method === 'POST') {
      const apiKey = env.GEMINI_API_KEY;
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: { message: 'Chưa cấu hình GEMINI_API_KEY trên Cloudflare.' } }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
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
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Các file tĩnh còn lại (HTML, CSS, JS, ảnh...)
    return env.ASSETS.fetch(request);
  }
};
