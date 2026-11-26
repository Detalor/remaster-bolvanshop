const products = [
  {
    id: 1,
    name: "Тотем бессмертия",
    cat: "Редкости",
    price: 12,
    stock: 8,
    pack: 1,
    measure: "шт.",
    img: "assets/item-totem.png",
  },
  {
    id: 2,
    name: "Элитры",
    cat: "Снаряжение",
    price: 28,
    stock: 3,
    pack: 1,
    measure: "шт.",
    img: "assets/item-elytra.png",
  },
  {
    id: 3,
    name: "Золотая морковь",
    cat: "Еда",
    price: 4,
    stock: 18,
    pack: 16,
    measure: "шт.",
    img: "assets/item-carrot.png",
  },
  {
    id: 4,
    name: "Камень",
    cat: "Блоки",
    price: 2,
    stock: 64,
    pack: 1,
    measure: "стак",
    img: "assets/item-stone.png",
  },
  {
    id: 5,
    name: "Алмазная кирка",
    cat: "Инструменты",
    price: 16,
    stock: 7,
    pack: 1,
    measure: "шт.",
    img: "assets/item-pickaxe.png",
  },
  {
    id: 6,
    name: "Алмазная броня",
    cat: "Броня",
    price: 42,
    stock: 2,
    pack: 1,
    measure: "комплект",
    img: "assets/item-armor.png",
  },
  {
    id: 7,
    name: "Книга зачарований",
    cat: "Зачарования",
    price: 9,
    stock: 14,
    pack: 1,
    measure: "шт.",
    img: "assets/item-book.png",
  },
  {
    id: 8,
    name: "Незеритовый слиток",
    cat: "Ресурсы",
    price: 22,
    stock: 5,
    pack: 1,
    measure: "шт.",
    img: "assets/item-netherite.png",
  },
];
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
let category = "Все",
  query = "",
  fullCategory = "Все",
  fullQuery = "",
  cart = [];
function categories() {
  const list = ["Все", ...new Set(products.map((p) => p.cat))];
  $("#categories").innerHTML = list
    .map(
      (c) =>
        `<button class="${c === category ? "active" : ""}" data-cat="${c}">${c}</button>`,
    )
    .join("");
  $$("#categories button").forEach(
    (b) =>
      (b.onclick = () => {
        category = b.dataset.cat;
        categories();
        render();
      }),
  );
}
const productCard = (p) => {
  const item = cart.find((i) => i.id === p.id);
  return `<article class="product"><div class="product-visual"><img src="${p.img}" alt="${p.name}"></div><div class="product-info"><small>${p.cat}</small><h3>${p.name}</h3><span class="availability ${p.stock < 4 ? "low" : ""}">${p.stock < 4 ? "Осталось мало: " : "В наличии: "}${p.stock}</span><div class="product-bottom"><div class="price"><b>${p.price} АР</b><span>за ${p.pack} ${p.measure}</span></div>${item ? `<div class="product-quantity" aria-label="Количество товара в корзине"><button class="qty-change" data-id="${p.id}" data-delta="-1" aria-label="Убрать один ${p.name}">−</button><b>${item.qty}</b><button class="qty-change" data-id="${p.id}" data-delta="1" aria-label="Добавить ещё один ${p.name}" ${item.qty >= p.stock ? "disabled" : ""}>+</button></div>` : `<button class="add" data-id="${p.id}">В корзину</button>`}</div></div></article>`;
};
function bindAddButtons(root) {
  root
    .querySelectorAll(".add")
    .forEach((b) => (b.onclick = () => add(+b.dataset.id)));
  root
    .querySelectorAll(".qty-change")
    .forEach(
      (b) =>
        (b.onclick = () => changeQuantity(+b.dataset.id, +b.dataset.delta)),
    );
}
function render() {
  const list = products
    .filter(
      (p) =>
        (category === "Все" || p.cat === category) &&
        p.name.toLowerCase().includes(query),
    )
    .slice(0, 8);
  $("#empty").classList.toggle("show", !list.length);
  $("#productGrid").innerHTML = list.map(productCard).join("");
  bindAddButtons($("#productGrid"));
}
function fullCategories() {
  const list = ["Все", ...new Set(products.map((p) => p.cat))];
  $("#fullCategories").innerHTML = list
    .map(
      (c) =>
        `<button class="${c === fullCategory ? "active" : ""}" data-cat="${c}">${c}</button>`,
    )
    .join("");
  $$("#fullCategories button").forEach(
    (b) =>
      (b.onclick = () => {
        fullCategory = b.dataset.cat;
        fullCategories();
        renderFull();
      }),
  );
}
function renderFull() {
  const list = products.filter(
    (p) =>
      (fullCategory === "Все" || p.cat === fullCategory) &&
      p.name.toLowerCase().includes(fullQuery),
  );
  $("#fullEmpty").classList.toggle("show", !list.length);
  $("#fullProductGrid").innerHTML = list.map(productCard).join("");
  bindAddButtons($("#fullProductGrid"));
}
function syncScrollLock() {
  const panelOpen = $$(".cart.open,.admin.open,.mobile-menu.open").length > 0,
    dialogOpen = $$("dialog[open]").length > 0;
  document.body.classList.toggle("scroll-locked", panelOpen || dialogOpen);
}
function showDialog(selector) {
  $(selector).showModal();
  syncScrollLock();
}
function openFullCatalog() {
  closePanels();
  fullCategories();
  renderFull();
  showDialog("#catalogModal");
}
function refreshProductCards() {
  render();
  renderFull();
}
function add(id) {
  const p = products.find((x) => x.id === id),
    i = cart.find((x) => x.id === id);
  if (i) i.qty = Math.min(i.qty + 1, p.stock);
  else cart.push({ ...p, qty: 1 });
  updateCart();
  refreshProductCards();
}
function changeQuantity(id, delta) {
  const item = cart.find((x) => x.id === id),
    product = products.find((x) => x.id === id);
  if (!item || !product) return;
  item.qty = Math.min(product.stock, item.qty + delta);
  if (item.qty < 1) cart = cart.filter((x) => x.id !== id);
  updateCart();
  refreshProductCards();
}
function updateCart() {
  const count = cart.reduce((n, i) => n + i.qty, 0),
    total = cart.reduce((n, i) => n + i.qty * i.price, 0);
  $("#cartCount").textContent = count;
  $("#itemCount").textContent = count;
  $("#total").textContent = total;
  $("#cartEmpty").classList.toggle("show", !cart.length);
  $("#inventory").style.display = cart.length ? "grid" : "none";
  $("#inventory").innerHTML = cart
    .map(
      (i) =>
        `<div class="cart-product"><div class="slot" title="Нажмите, чтобы убрать один набор"><img src="${i.img}" alt="${i.name}"><b>${i.qty}</b><button data-id="${i.id}" aria-label="Убрать один набор ${i.name}"></button></div><strong>${i.name}</strong><small>${i.price} АР / ${i.pack === 1 ? "" : i.pack + " "}${i.measure}</small></div>`,
    )
    .join("");
  $("#cartBreakdown").innerHTML = cart
    .map(
      (i) =>
        `<div><span>${i.name}${i.qty > 1 ? ` × ${i.qty}` : ""}${i.pack > 1 ? ` · ${i.pack * i.qty} ${i.measure}` : ""}</span><b>${i.price * i.qty} АР</b></div>`,
    )
    .join("");
  $$(".slot button").forEach(
    (b) => (b.onclick = () => changeQuantity(+b.dataset.id, -1)),
  );
}
function openPanel(panel) {
  closePanels();
  $(panel).classList.add("open");
  $(panel).setAttribute("aria-hidden", "false");
  $("#shade").classList.add("show");
  syncScrollLock();
}
function closePanels() {
  ["#cartDrawer", "#adminPanel", "#mobileMenu"].forEach((s) => {
    $(s).classList.remove("open");
    $(s).setAttribute("aria-hidden", "true");
  });
  $("#shade").classList.remove("show");
  syncScrollLock();
}
let timer;
function notice(title, text) {
  $("#noticeTitle").textContent = title;
  $("#noticeText").textContent = text;
  $("#notice").classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => $("#notice").classList.remove("show"), 2200);
}
const savedTheme = localStorage.getItem("bolvanshop-theme") || "dark";
document.documentElement.dataset.theme = savedTheme;
function syncThemeButton() {
  const light = document.documentElement.dataset.theme === "light";
  $("#themeToggle").setAttribute(
    "aria-label",
    light ? "Включить тёмную тему" : "Включить светлую тему",
  );
  $("#themeToggle").title = light ? "Тёмная тема" : "Светлая тема";
}
syncThemeButton();
$("#themeToggle").onclick = () => {
  const next =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("bolvanshop-theme", next);
  syncThemeButton();
};
function openLogin() {
  closePanels();
  showDialog("#loginModal");
}
function openRegister() {
  $("#loginModal").close();
  showDialog("#registerModal");
}
$("#authOpen").onclick = openLogin;
$("#mobileAuth").onclick = openLogin;
$("#showRegister").onclick = openRegister;
$("#showLogin").onclick = () => {
  $("#registerModal").close();
  showDialog("#loginModal");
};
$("#telegramCode").onclick = () =>
  notice("Код запрошен", "В рабочей версии бот отправит его в Telegram");
$$(".account-submit").forEach(
  (b) =>
    (b.onclick = () =>
      notice("Демонстрационный режим", "Авторизация пока не подключена")),
);
$("#burgerOpen").onclick = () => openPanel("#mobileMenu");
$("#burgerClose").onclick = closePanels;
$$("#mobileMenu nav a").forEach((a) => (a.onclick = closePanels));
$("#mobileAdmin").onclick = () => openPanel("#adminPanel");
$("#search").oninput = (e) => {
  query = e.target.value.trim().toLowerCase();
  render();
};
$("#fullSearch").oninput = (e) => {
  fullQuery = e.target.value.trim().toLowerCase();
  renderFull();
};
$("#catalogMore").onclick = openFullCatalog;
$("#headerCatalogOpen").onclick = openFullCatalog;
$("#mobileCatalogOpen").onclick = openFullCatalog;
$("#cartOpen").onclick = () => openPanel("#cartDrawer");
$("#adminOpen").onclick = () => openPanel("#adminPanel");
$("#cartClose").onclick = closePanels;
$("#adminClose").onclick = closePanels;
$("#shade").onclick = closePanels;
$("#howOpen").onclick = () => showDialog("#infoModal");
$$(".dialog-close").forEach(
  (b) =>
    (b.onclick = () => {
      b.closest("dialog").close();
      syncScrollLock();
    }),
);
$$("dialog").forEach((d) => d.addEventListener("close", syncScrollLock));
$("#catalogModal").addEventListener("click", (e) => {
  const d = e.currentTarget,
    r = d.getBoundingClientRect();
  if (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  )
    d.close();
});
$("#checkout").onclick = () => {
  if (!cart.length) return notice("Корзина пустая", "Сначала выбери товары");
  closePanels();
  showDialog("#checkoutModal");
};
$("#confirmOrder").onclick = () => {
  $("#checkoutModal").close();
  syncScrollLock();
  cart = [];
  updateCart();
  refreshProductCards();
  notice("Демо-заказ оформлен", "Никакие данные не были отправлены");
};
$("#maintenance").onchange = (e) => {
  const s = $("#shopStatus");
  s.textContent = e.target.checked ? "Технические работы" : "Магазин открыт";
  s.style.color = e.target.checked ? "#a84423" : "#49633d";
  notice("Статус изменён", s.textContent);
};
categories();
render();
updateCart();
