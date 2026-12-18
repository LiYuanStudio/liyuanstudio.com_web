export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = new URL('https://www.liyuanstudio.com/');
    // Keep double-slash paths on the fixed host. 双斜线路径也必须留在指定主机。
    target.pathname = url.pathname;
    target.search = url.search;
    return new Response(null, {
      status: 301,
      headers: {
        Location: target.href,
        'Strict-Transport-Security': 'max-age=31536000',
      },
    });
  },
};
