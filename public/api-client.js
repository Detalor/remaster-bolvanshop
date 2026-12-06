window.BolvanAPI = {
  token: () => localStorage.getItem('bolvanshop-auth-token') || '',
  async request(path, options = {}) {
    const headers = { accept: 'application/json', ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) };
    const token = this.token();
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(path, { ...options, headers, body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Ошибка HTTP ${response.status}`);
    return data;
  },
  login(username, password) { return this.request('/api/login', { method: 'POST', body: { username, password } }); },
  register(username, password, code) { return this.request('/api/register', { method: 'POST', body: { username, password, code } }); },
  products() { return this.request('/api/products'); },
  profile() { return this.request('/api/profile'); },
  admin(path, options = {}) { return this.request(`/api/admin${path}`, options); },
  order(items) { return this.request('/api/orders', { method: 'POST', body: { items } }); },
  saveSession(result, username) {
    localStorage.setItem('bolvanshop-auth-token', result.token);
    localStorage.setItem('bolvanshop-username', username);
  },
  logout() {
    return this.request('/api/logout', { method: 'POST' }).finally(() => {
      localStorage.removeItem('bolvanshop-auth-token');
      localStorage.removeItem('bolvanshop-username');
    });
  },
  normalizeProducts(rows) {
    let visualId = 1000;
    return rows.flatMap((p) => {
      const base = { apiId: p.id, serverCategory: p.category, isActive: p.is_active !== 0, img: `/${String(p.image || 'assets/item-frame.png').replace(/^\//, '')}`, pack: Number(p.pack_size || 1), measure: Number(p.pack_size || 1) > 1 ? 'шт.' : 'шт.' };
      if (Array.isArray(p.variants) && p.variants.length) {
        return p.variants.map((v) => ({ ...base, id: visualId++, variantId: v.id, name: `${p.name}: ${v.name}`, cat: p.category === 'books' ? 'Зачарования' : 'Шаблоны', price: Number(v.price_override ?? p.price), stock: Number(v.stock || 0) }));
      }
      return [{ ...base, id: visualId++, variantId: null, name: p.name, cat: 'Товары', price: Number(p.price), stock: Number(p.stock || 0) }];
    });
  },
};
