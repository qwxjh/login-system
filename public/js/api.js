/**
 * 前端 API 工具模块
 */
const API = {
  async post(url, data) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  async get(url) {
    const res = await fetch(url);
    if (res.status === 401) {
      window.location.href = '/login';
      return null;
    }
    return res.json();
  },

  showMsg(selector, type, text) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.className = 'msg ' + type;
    el.textContent = text;
    el.style.display = 'block';
  },

  clearMsg(selector) {
    const el = document.querySelector(selector);
    if (el) { el.style.display = 'none'; el.className = 'msg'; el.textContent = ''; }
  },

  setLoading(btn, loading) {
    btn.disabled = loading;
    btn.textContent = loading ? '请稍候...' : btn.dataset.original || btn.textContent;
  },
};
