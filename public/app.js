const products = window.BOLVAN_PRODUCTS || [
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
  cart = JSON.parse(localStorage.getItem("bolvanshop-cart") || "[]"),
  stockAlerts = JSON.parse(
    localStorage.getItem("bolvanshop-stock-alerts") || "[]",
  );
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
const productCard = (p, index = 0, animate = true) => {
  const item = cart.find((i) => i.id === p.id);
  const subscribed = stockAlerts.includes(p.id);
  const unavailable = p.stock === 0 || p.isActive === false;
  const action =
    unavailable
      ? `<button class="stock-alert ${subscribed ? "active" : ""}" data-alert-id="${p.id}">${subscribed ? "Отменить уведомление" : "Уведомить о поступлении"}</button>`
      : item
        ? `<div class="product-quantity" aria-label="Количество товара в корзине"><button class="qty-change" data-id="${p.id}" data-delta="-1" aria-label="Убрать один ${p.name}">−</button><b>${item.qty}</b><button class="qty-change" data-id="${p.id}" data-delta="1" aria-label="Добавить ещё один ${p.name}" ${item.qty >= p.stock ? "disabled" : ""}>+</button></div>`
        : `<button class="add" data-id="${p.id}">В корзину</button>`;
  return `<article class="product${animate ? " product-enter" : ""}" style="--enter-index:${index}"><div class="product-visual"><img src="${p.img}" alt="${p.name}"></div><div class="product-info"><small>${p.cat}</small><h3>${p.name}</h3><span class="availability ${unavailable ? "sold-out" : p.stock < 4 ? "low" : ""}">${p.isActive === false ? "Продажа приостановлена" : p.stock === 0 ? "Нет в наличии" : p.stock < 4 ? "Осталось мало: " + p.stock : "В наличии: " + p.stock}</span><div class="product-bottom"><div class="price"><b>${p.price} АР</b><span>за ${p.pack} ${p.measure}</span></div>${action}</div></div></article>`;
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
  root
    .querySelectorAll(".stock-alert")
    .forEach((b) => (b.onclick = () => toggleStockAlert(+b.dataset.alertId)));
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
  notice(
    active ? "Уведомление отменено" : "Уведомление включено",
    active
      ? "Мы не будем сообщать о поступлении"
      : "Сообщим, когда товар снова появится",
  );
}
function render(animate = true) {
  const list = products
    .filter(
      (p) =>
        (category === "Все" || p.cat === category) &&
        p.name.toLowerCase().includes(query),
    )
    .slice(0, 8);
  $("#empty").classList.toggle("show", !list.length);
  $("#productGrid").innerHTML = list
    .map((p, i) => productCard(p, i, animate))
    .join("");
  bindAddButtons($("#productGrid"));
}
function fullCategories() {
  if (!$("#fullCategories")) return;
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
function renderFull(animate = true) {
  if (!$("#fullProductGrid")) return;
  const list = products.filter(
    (p) =>
      (fullCategory === "Все" || p.cat === fullCategory) &&
      p.name.toLowerCase().includes(fullQuery),
  );
  $("#fullEmpty").classList.toggle("show", !list.length);
  $("#fullProductGrid").innerHTML = list
    .map((p, i) => productCard(p, i, animate))
    .join("");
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
function refreshProductCards() {
  render(false);
  if ($("#fullProductGrid")) renderFull(false);
}
function add(id) {
  const p = products.find((x) => x.id === id),
    i = cart.find((x) => x.id === id);
  if (!p || p.isActive === false || p.stock <= 0) return;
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
  localStorage.setItem("bolvanshop-cart", JSON.stringify(cart));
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
  const username = localStorage.getItem("bolvanshop-username");
  if (username && BolvanAPI.token()) {
    $("#accountUsername").textContent = username;
    showDialog("#accountModal");
  } else {
    showDialog("#loginModal");
  }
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
$("#logoutButton").onclick = async () => {
  try { await BolvanAPI.logout(); } catch (_) {
    localStorage.removeItem("bolvanshop-auth-token");
    localStorage.removeItem("bolvanshop-username");
  }
  $("#accountModal").close();
  syncScrollLock();
  $("#authOpen").textContent = "Войти";
  $("#mobileAuth").textContent = "Войти в аккаунт";
  $("#adminOpen").hidden = true;
  $("#mobileAdmin").hidden = true;
  notice("Вы вышли", "Сессия аккаунта завершена");
};
$("#telegramCode").onclick = () => {
  const nick = $("#registerModal input[autocomplete='username']").value.trim();
  notice("Получение кода", nick ? `Откройте Telegram-бота и отправьте: /register ${nick}` : "Сначала укажите игровой ник");
};
$("#loginModal .account-submit").onclick = async () => {
  const username = $("#loginModal input[autocomplete='username']").value.trim();
  const password = $("#loginModal input[type='password']").value;
  try {
    const result = await BolvanAPI.login(username, password);
    BolvanAPI.saveSession(result, username);
    $("#loginModal").close(); syncScrollLock();
    $("#authOpen").textContent = username;
    $("#mobileAuth").textContent = `Аккаунт: ${username}`;
    await syncAccountPermissions();
    notice("Вход выполнен", `Добро пожаловать, ${username}`);
  } catch (error) { notice("Не удалось войти", error.message); }
};
$("#registerModal .account-submit").onclick = async () => {
  const username = $("#registerModal input[autocomplete='username']").value.trim();
  const password = $("#registerModal input[type='password']").value;
  const code = $("#registerModal input[inputmode='numeric']").value.trim();
  try {
    await BolvanAPI.register(username, password, code);
    $("#registerModal").close(); showDialog("#loginModal");
    $("#loginModal input[autocomplete='username']").value = username;
    notice("Аккаунт создан", "Теперь войдите с новым паролем");
  } catch (error) { notice("Ошибка регистрации", error.message); }
};
$("#burgerOpen").onclick = () => openPanel("#mobileMenu");
$("#burgerClose").onclick = closePanels;
$$("#mobileMenu nav a").forEach((a) => (a.onclick = closePanels));
async function openAdminPanel() {
  try {
    await BolvanAPI.admin('/me');
    if (window.loadLiveAdminData) await window.loadLiveAdminData();
    openPanel("#adminPanel");
  } catch (error) {
    closePanels();
    if (!BolvanAPI.token()) openLogin();
    notice("Нет доступа к управлению", error.message);
  }
}
$("#mobileAdmin").onclick = openAdminPanel;
$("#search").oninput = (e) => {
  query = e.target.value.trim().toLowerCase();
  render();
};
$("#cartOpen").onclick = () => openPanel("#cartDrawer");
$("#adminOpen").onclick = openAdminPanel;
async function syncAccountPermissions() {
  const adminButton = $("#adminOpen"), mobileAdmin = $("#mobileAdmin");
  adminButton.hidden = true;
  mobileAdmin.hidden = true;
  if (!BolvanAPI.token()) return;
  try {
    const profile = await BolvanAPI.profile();
    if (profile.is_admin) {
      adminButton.hidden = false;
      mobileAdmin.hidden = false;
      if (location.hash === "#admin") await openAdminPanel();
    }
  } catch (_) {
    localStorage.removeItem("bolvanshop-auth-token");
    localStorage.removeItem("bolvanshop-username");
    $("#authOpen").textContent = "Войти";
    $("#mobileAuth").textContent = "Войти в аккаунт";
  }
}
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
$("#checkout").onclick = () => {
  if (!cart.length) return notice("Корзина пустая", "Сначала выбери товары");
  closePanels();
  showDialog("#checkoutModal");
};
$("#confirmOrder").onclick = async () => {
  if (!BolvanAPI.token()) return notice("Нужен вход", "Войдите в аккаунт перед оформлением заказа");
  if (!$("#checkoutModal .agreement input")?.checked) return notice("Подтвердите правила", "Без согласия заказ оформить нельзя");
  try {
    const result = await BolvanAPI.order(cart.map((item) => ({ productId: item.apiId || String(item.id), variantId: item.variantId || null, quantity: item.qty })));
    $("#checkoutModal").close(); syncScrollLock();
    cart = []; updateCart(); refreshProductCards();
    notice(`Заказ №${result.orderId} оформлен`, `Сумма: ${result.totalAmount} АР`);
  } catch (error) { notice("Не удалось оформить заказ", error.message); }
};
$("#maintenance").onchange = (e) => {
  const s = $("#shopStatus");
  s.textContent = e.target.checked ? "Технические работы" : "Магазин открыт";
  s.style.color = e.target.checked ? "#a84423" : "#49633d";
  notice("Статус изменён", s.textContent);
};
const legacyAdminTemplates = {
  dashboard: () =>
    `<section class="shop-state"><div><span>Состояние сайта</span><b id="shopStatus">Магазин открыт</b></div><label><input id="maintenance" type="checkbox"> Включить технические работы</label></section><h3>Сводка за сегодня</h3><div class="admin-stats"><article><span>Новые заказы</span><b>4</b><small>2 требуют подтверждения</small></article><article><span>Низкий остаток</span><b>3 товара</b><small>Элитры, броня, маяк</small></article><article><span>Выручка</span><b>128 АР</b><small>+18% к вчерашнему дню</small></article></div><h3>Последние заказы</h3><button class="admin-row" data-admin-view="orders"><b>Заказ №1042</b><span>Steve_R · 5 позиций</span><em>Новый</em></button><button class="admin-row" data-admin-view="orders"><b>Заказ №1041</b><span>AlexCraft · 2 позиции</span><em class="ready">Готов</em></button>`,
  orders: () =>
    `<div class="admin-view-head"><div><small>Очередь</small><h3>Заказы</h3></div><select aria-label="Фильтр заказов"><option>Все статусы</option><option>Новые</option><option>Собираются</option><option>Готовы</option></select></div><div class="admin-order-card"><header><div><b>№1042 · Steve_R</b><span>Сегодня, 14:32 · 52 АР</span></div><select><option>Новый</option><option>Подтверждён</option><option>Собирается</option><option>Готов</option><option>Выдан</option></select></header><p>Тотем ×2, элитры ×1, золотая морковь ×2</p><label>Ячейка выдачи<input placeholder="Например, B-14"></label><label>Комментарий покупателю<textarea placeholder="Будет отправлен вместе со статусом"></textarea></label><button class="admin-primary" data-demo-save="Заказ обновлён">Сохранить и уведомить</button></div><div class="admin-order-card compact"><header><div><b>№1041 · AlexCraft</b><span>Сегодня, 12:08 · 18 АР</span></div><em class="ready">Готов</em></header><p>Книга зачарований ×2 · Ячейка A-07</p></div>`,
  products: () =>
    `<div class="admin-view-head"><div><small>Ассортимент</small><h3>Товары</h3></div><button class="admin-primary" id="newProduct">Добавить товар</button></div><div class="admin-split"><div class="admin-product-list">${products
      .slice(0, 6)
      .map(
        (p) =>
          `<button data-edit-product="${p.id}"><img src="${p.img}" alt=""><span><b>${p.name}</b><small>${p.stock} в наличии · ${p.price} АР</small></span></button>`,
      )
      .join(
        "",
      )}</div><form class="admin-form" id="productForm"><h3>Новый товар</h3><label>Название<input required placeholder="Название предмета"></label><div class="form-pair"><label>Категория<select>${[...new Set(products.map((p) => p.cat))].map((c) => `<option>${c}</option>`).join("")}</select></label><label>Цена, АР<input type="number" min="1" value="1"></label></div><div class="form-pair"><label>Остаток<input type="number" min="0" value="0"></label><label>Количество в наборе<input type="number" min="1" value="1"></label></div><label>Описание<textarea placeholder="Коротко о товаре и особенностях выдачи"></textarea></label><label>Изображение<input type="file" accept="image/*"></label><label class="agreement"><input type="checkbox" checked> Товар виден в каталоге</label><button class="admin-primary" type="submit">Сохранить товар</button></form></div>`,
  customers: () =>
    `<div class="admin-view-head"><div><small>Аудитория</small><h3>Покупатели</h3></div><input class="admin-search" placeholder="Найти по нику"></div><div class="customer-table"><div><b>Steve_R</b><span>12 заказов · 286 АР</span><em>Активен</em></div><div><b>AlexCraft</b><span>5 заказов · 94 АР</span><em>Активен</em></div><div><b>tom8hawk</b><span>3 заказа · 61 АР</span><em>Новый</em></div></div><p class="admin-hint">Здесь можно открыть историю заказов игрока, добавить внутреннюю заметку или временно ограничить оформление заказов.</p>`,
  settings: () =>
    `<div class="admin-view-head"><div><small>Магазин</small><h3>Настройки</h3></div></div><form class="admin-form settings-form"><label>Название магазина<input value="BolvanShop"></label><label>Контакт в Telegram<input value="@detalor"></label><div class="form-pair"><label>Срок хранения заказа, дней<input type="number" value="7"></label><label>Минимальная сумма, АР<input type="number" value="1"></label></div><label>Сообщение при технических работах<textarea>Магазин временно закрыт. Уже оформленные заказы будут выданы по плану.</textarea></label><fieldset><legend>Уведомления владельцу</legend><label class="agreement"><input type="checkbox" checked> Новый заказ</label><label class="agreement"><input type="checkbox" checked> Товар заканчивается</label><label class="agreement"><input type="checkbox"> Новый отзыв</label></fieldset><button class="admin-primary" type="submit">Сохранить настройки</button></form>`,
};
function legacyBindAdminActions() {
  $$("[data-admin-view]").forEach(
    (b) => (b.onclick = () => showAdminView(b.dataset.adminView)),
  );
  $$("[data-demo-save]").forEach(
    (b) =>
      (b.onclick = () =>
        notice(
          b.dataset.demoSave,
          "Изменения сохранены в демонстрационном режиме",
        )),
  );
  const form = $("#productForm");
  if (form)
    form.onsubmit = (e) => {
      e.preventDefault();
      notice("Товар сохранён", "В рабочей версии он появится в каталоге");
    };
  const settings = $(".settings-form");
  if (settings)
    settings.onsubmit = (e) => {
      e.preventDefault();
      notice("Настройки сохранены", "Демонстрационный режим");
    };
  $$("[data-edit-product]").forEach(
    (b) =>
      (b.onclick = () => {
        const p = products.find((x) => x.id === +b.dataset.editProduct);
        $("#productForm h3").textContent = `Редактирование: ${p.name}`;
        $("#productForm input[placeholder='Название предмета']").value = p.name;
      }),
  );
  const maintenance = $("#maintenance");
  if (maintenance)
    maintenance.onchange = (e) => {
      const s = $("#shopStatus");
      s.textContent = e.target.checked
        ? "Технические работы"
        : "Магазин открыт";
      notice("Статус изменён", s.textContent);
    };
}
let adminViewRequest = 0;
function adminSkeletonMarkup(view) {
  const cards =
    view === "products"
      ? 8
      : view === "orders"
        ? 4
        : view === "customers"
          ? 5
          : view === "settings"
            ? 6
            : 7;
  return `<div class="admin-skeleton admin-skeleton-${view}" aria-hidden="true"><div class="skeleton-head"><span></span><i></i></div><div class="skeleton-layout">${Array.from({ length: cards }, (_, index) => `<article class="skeleton-card skeleton-card-${index}"><b></b><span></span><span></span>${index % 2 === 0 ? "<i></i>" : ""}</article>`).join("")}</div></div>`;
}
function waitForAdminAssets(markup) {
  const template = document.createElement("template");
  template.innerHTML = markup;
  const sources = [
    ...new Set(
      [...template.content.querySelectorAll("img[src]")].map((img) =>
        img.getAttribute("src"),
      ),
    ),
  ];
  const images = sources.map(
    (src) =>
      new Promise((resolve) => {
        const image = new Image();
        image.onload = image.onerror = resolve;
        image.src = src;
        if (image.complete) resolve();
      }),
  );
  const fonts = document.fonts
    ? Promise.all([
        document.fonts.ready,
        document.fonts.load('16px "Manrope"'),
        document.fonts.load('16px "Press Start 2P"'),
      ])
    : Promise.resolve();
  const minimumSkeletonTime = new Promise((resolve) =>
    setTimeout(resolve, 220),
  );
  return Promise.all([fonts, ...images, minimumSkeletonTime]);
}
async function showAdminView(view) {
  const request = ++adminViewRequest;
  $$(".admin-nav [data-admin-view]").forEach((b) =>
    b.classList.toggle("active", b.dataset.adminView === view),
  );
  const body = $("#adminBody");
  body.setAttribute("aria-busy", "true");
  body.classList.remove("admin-view-ready");
  body.innerHTML = adminSkeletonMarkup(view);
  const markup = adminTemplates[view]();
  await waitForAdminAssets(markup);
  if (request !== adminViewRequest) return;
  body.innerHTML = markup;
  body.setAttribute("aria-busy", "false");
  bindAdminActions();
  requestAnimationFrame(() => body.classList.add("admin-view-ready"));
}
categories();
render();
updateCart();
BolvanAPI.products().then((rows) => {
  const live = BolvanAPI.normalizeProducts(rows);
  products.splice(0, products.length, ...live);
  cart = cart.filter((item) => products.some((p) => p.isActive !== false && (p.apiId === item.apiId || p.id === item.id)));
  categories(); render(false); updateCart();
}).catch((error) => notice("Каталог временно недоступен", error.message));
const savedUsername = localStorage.getItem("bolvanshop-username");
if (savedUsername) {
  $("#authOpen").textContent = savedUsername;
  $("#mobileAuth").textContent = `Аккаунт: ${savedUsername}`;
}
if (location.hash === "#login" && !savedUsername) openLogin();
syncAccountPermissions();
