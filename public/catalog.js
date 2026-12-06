const products = window.BOLVAN_PRODUCTS;
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
let category = "Все",
  query = "",
  sort = "popular",
  inStock = false;
let cart = JSON.parse(localStorage.getItem("bolvanshop-cart") || "[]");
let stockAlerts = JSON.parse(
  localStorage.getItem("bolvanshop-stock-alerts") || "[]",
);
const categories = ["Все", ...new Set(products.map((p) => p.cat))];
function productCard(p, index = 0, animate = true) {
  const item = cart.find((i) => i.id === p.id),
    subscribed = stockAlerts.includes(p.id);
  const unavailable = p.stock === 0 || p.isActive === false;
  const action =
    unavailable
      ? `<button class="stock-alert ${subscribed ? "active" : ""}" data-alert-id="${p.id}">${subscribed ? "Отменить уведомление" : "Уведомить о поступлении"}</button>`
      : item
        ? `<div class="product-quantity"><button data-id="${p.id}" data-delta="-1">−</button><b>${item.qty}</b><button data-id="${p.id}" data-delta="1" ${item.qty >= p.stock ? "disabled" : ""}>+</button></div>`
        : `<button class="add" data-id="${p.id}">В корзину</button>`;
  return `<article class="product${animate ? " product-enter" : ""}" style="--enter-index:${index}"><div class="product-visual"><img src="${p.img}" alt="${p.name}"></div><div class="product-info"><small>${p.cat}</small><h3>${p.name}</h3><span class="availability ${unavailable ? "sold-out" : p.stock < 4 ? "low" : ""}">${p.isActive === false ? "Продажа приостановлена" : p.stock === 0 ? "Нет в наличии" : p.stock < 4 ? "Осталось мало: " + p.stock : "В наличии: " + p.stock}</span><div class="product-bottom"><div class="price"><b>${p.price} АР</b><span>за ${p.pack} ${p.measure}</span></div>${action}</div></div></article>`;
}
function renderCategories() {
  $("#catalogCategories").innerHTML = categories
    .map(
      (c) =>
        `<button class="${c === category ? "active" : ""}" data-cat="${c}"><span>${c}</span><b>${c === "Все" ? products.length : products.filter((p) => p.cat === c).length}</b></button>`,
    )
    .join("");
  $$("[data-cat]").forEach(
    (b) =>
      (b.onclick = () => {
        category = b.dataset.cat;
        renderCategories();
        render();
      }),
  );
}
function render(animate = true) {
  let list = products.filter(
    (p) =>
      (category === "Все" || p.cat === category) &&
      p.name.toLowerCase().includes(query) &&
      (!inStock || (p.stock > 0 && p.isActive !== false)),
  );
  if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
  if (sort === "stock") list.sort((a, b) => b.stock - a.stock);
  $("#resultCount").textContent = `Найдено: ${list.length}`;
  $("#catalogEmpty").classList.toggle("show", !list.length);
  $("#catalogGrid").innerHTML = list
    .map((p, i) => productCard(p, i, animate))
    .join("");
  $$(".add").forEach((b) => (b.onclick = () => change(+b.dataset.id, 1)));
  $$(".product-quantity button").forEach(
    (b) => (b.onclick = () => change(+b.dataset.id, +b.dataset.delta)),
  );
  $$(".stock-alert").forEach(
    (b) => (b.onclick = () => toggleStockAlert(+b.dataset.alertId)),
  );
}
function toggleStockAlert(id) {
  const active = stockAlerts.includes(id);
  stockAlerts = active
    ? stockAlerts.filter((x) => x !== id)
    : [...stockAlerts, id];
  localStorage.setItem("bolvanshop-stock-alerts", JSON.stringify(stockAlerts));
  $$(`[data-alert-id="${id}"]`).forEach((button) => {
    button.classList.toggle("active", !active);
    button.textContent = active
      ? "Уведомить о поступлении"
      : "Отменить уведомление";
  });
  showNotice(
    active ? "Уведомление отменено" : "Уведомление включено",
    active ? "Подписка на товар удалена" : "Сообщим, когда товар появится",
  );
}
let noticeTimer;
function showNotice(title, text) {
  $("#noticeTitle").textContent = title;
  $("#noticeText").textContent = text;
  $("#notice").classList.add("show");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $("#notice").classList.remove("show"), 2200);
}
function change(id, delta) {
  const p = products.find((x) => x.id === id),
    item = cart.find((x) => x.id === id);
  if (!p || p.isActive === false || p.stock <= 0) return;
  if (item) item.qty = Math.min(p.stock, item.qty + delta);
  else if (delta > 0) cart.push({ ...p, qty: 1 });
  cart = cart.filter((x) => x.qty > 0);
  localStorage.setItem("bolvanshop-cart", JSON.stringify(cart));
  updateCart();
  render(false);
}
function updateCart() {
  const count = cart.reduce((n, i) => n + i.qty, 0),
    total = cart.reduce((n, i) => n + i.qty * i.price, 0);
  $("#cartCount").textContent = count;
  $("#itemCount").textContent = count;
  $("#total").textContent = total;
  $("#cartEmpty").classList.toggle("show", !!cart.length === false);
  $("#inventory").style.display = cart.length ? "grid" : "none";
  $("#inventory").innerHTML = cart
    .map(
      (i) =>
        `<div class="cart-product"><div class="slot"><img src="${i.img}" alt="${i.name}"><b>${i.qty}</b><button data-cart-id="${i.id}"></button></div><strong>${i.name}</strong><small>${i.price} АР</small></div>`,
    )
    .join("");
  $("#cartBreakdown").innerHTML = cart
    .map(
      (i) =>
        `<div><span>${i.name} × ${i.qty}</span><b>${i.price * i.qty} АР</b></div>`,
    )
    .join("");
  $$("[data-cart-id]").forEach(
    (b) => (b.onclick = () => change(+b.dataset.cartId, -1)),
  );
}
const theme = localStorage.getItem("bolvanshop-theme") || "dark";
document.documentElement.dataset.theme = theme;
$("#themeToggle").onclick = () => {
  const n =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = n;
  localStorage.setItem("bolvanshop-theme", n);
};
function closeSort() {
  $("#sortMenu").classList.remove("open");
  $("#sortToggle").setAttribute("aria-expanded", "false");
}
$("#sortToggle").onclick = (e) => {
  e.stopPropagation();
  const open = $("#sortMenu").classList.toggle("open");
  $("#sortToggle").setAttribute("aria-expanded", String(open));
};
$$("[data-sort]").forEach(
  (b) =>
    (b.onclick = () => {
      sort = b.dataset.sort;
      $("#sortLabel").textContent = b.textContent;
      $$("[data-sort]").forEach((x) => x.classList.toggle("active", x === b));
      closeSort();
      render();
    }),
);
document.addEventListener("click", closeSort);
$("#catalogSearch").oninput = (e) => {
  query = e.target.value.trim().toLowerCase();
  render();
};
$("#stockOnly").onchange = (e) => {
  inStock = e.target.checked;
  render();
};
$("#resetFilters").onclick = () => {
  category = "Все";
  query = "";
  sort = "popular";
  inStock = false;
  $("#catalogSearch").value = "";
  $("#stockOnly").checked = false;
  $("#sortLabel").textContent = "Сначала популярные";
  $$("[data-sort]").forEach((x) =>
    x.classList.toggle("active", x.dataset.sort === "popular"),
  );
  renderCategories();
  render();
};
$("#cartOpen").onclick = () => {
  $("#cartDrawer").classList.add("open");
  $("#shade").classList.add("show");
  document.body.classList.add("scroll-locked");
};
$("#cartClose").onclick = $("#shade").onclick = () => {
  $("#cartDrawer").classList.remove("open");
  $("#shade").classList.remove("show");
  document.body.classList.remove("scroll-locked");
};
$("#checkout").onclick = () => {
  if (!cart.length) return;
  $("#cartDrawer").classList.remove("open");
  $("#shade").classList.remove("show");
  $("#checkoutModal").showModal();
  document.body.classList.add("scroll-locked");
};
$$(".dialog-close").forEach(
  (b) =>
    (b.onclick = () => {
      b.closest("dialog").close();
      document.body.classList.remove("scroll-locked");
    }),
);
const savedUsername = localStorage.getItem("bolvanshop-username");
if (savedUsername && BolvanAPI.token()) {
  $("#authOpen").textContent = savedUsername;
  $("#mobileAuth").textContent = `Аккаунт: ${savedUsername}`;
}
$("#burgerOpen").onclick = () => {
  $("#mobileMenu").classList.add("open");
  $("#mobileMenu").setAttribute("aria-hidden", "false");
  $("#shade").classList.add("show");
  document.body.classList.add("scroll-locked");
};
$("#burgerClose").onclick = () => {
  $("#mobileMenu").classList.remove("open");
  $("#mobileMenu").setAttribute("aria-hidden", "true");
  $("#shade").classList.remove("show");
  document.body.classList.remove("scroll-locked");
};
$("#mobileAuth").onclick = () => $("#authOpen").click();
$("#catalogAdmin").onclick = $("#mobileAdmin").onclick = async () => {
  try {
    await BolvanAPI.admin('/me');
    if (window.loadLiveAdminData) await window.loadLiveAdminData();
    $("#mobileMenu").classList.remove("open");
    $("#adminPanel").classList.add("open");
    $("#adminPanel").setAttribute("aria-hidden", "false");
    $("#shade").classList.add("show");
    document.body.classList.add("scroll-locked");
  } catch (error) { showNotice("Нет доступа", error.message); }
};
if (BolvanAPI.token()) BolvanAPI.profile().then((profile) => {
  if (profile.is_admin) {
    $("#catalogAdmin").hidden = false;
    $("#mobileAdmin").hidden = false;
  }
}).catch(() => {});
$("#authOpen").onclick = () => {
  const username = localStorage.getItem("bolvanshop-username");
  if (!username || !BolvanAPI.token()) {
    window.location.href = "index.html#login";
    return;
  }
  $("#accountUsername").textContent = username;
  $("#accountModal").showModal();
  document.body.classList.add("scroll-locked");
};
$("#logoutButton").onclick = async () => {
  try { await BolvanAPI.logout(); } catch (_) {
    localStorage.removeItem("bolvanshop-auth-token");
    localStorage.removeItem("bolvanshop-username");
  }
  $("#accountModal").close();
  document.body.classList.remove("scroll-locked");
  $("#authOpen").textContent = "Войти";
  showNotice("Вы вышли", "Сессия аккаунта завершена");
};
const notice = showNotice;
function syncScrollLock() {
  document.body.classList.toggle("scroll-locked", Boolean(document.querySelector(".cart.open,.admin.open,.mobile-menu.open,dialog[open]")));
}
function showDialog(selector) {
  $(selector).showModal();
  syncScrollLock();
}
function refreshProductCards() { render(false); }
$("#confirmOrder").onclick = async () => {
  if (!BolvanAPI.token()) return showNotice("Нужен вход", "Войдите на главной странице, затем вернитесь к оформлению");
  if (!$("#checkoutModal .agreement input")?.checked) return showNotice("Подтвердите правила", "Без согласия заказ оформить нельзя");
  try {
    const result = await BolvanAPI.order(cart.map((item) => ({ productId: item.apiId || String(item.id), variantId: item.variantId || null, quantity: item.qty })));
    $("#checkoutModal").close(); document.body.classList.remove("scroll-locked");
    cart = []; localStorage.setItem("bolvanshop-cart", "[]"); updateCart(); render(false);
    showNotice(`Заказ №${result.orderId} оформлен`, `Сумма: ${result.totalAmount} АР`);
  } catch (error) { showNotice("Не удалось оформить заказ", error.message); }
};
renderCategories();
render();
updateCart();
BolvanAPI.products().then((rows) => {
  const live = BolvanAPI.normalizeProducts(rows);
  products.splice(0, products.length, ...live);
  cart = cart.filter((item) => products.some((p) => p.isActive !== false && (p.apiId === item.apiId || p.id === item.id)));
  renderCategories(); render(false); updateCart();
}).catch((error) => showNotice("Каталог временно недоступен", error.message));
