const adminState = {
  maintenance: false,
  period: "today",
  orderFilter: "all",
  selectedProduct: products[0].id,
  selectedCustomer: 1,
  productEnabled: Object.fromEntries(products.map((p) => [p.id, true])),
};
const adminOrders = [
  {
    id: 1042,
    nick: "Steve_R",
    time: "Сегодня, 14:32",
    total: 52,
    status: "Не готов",
    cell: "",
    comment: "",
    items: ["Тотем бессмертия ×2", "Элитры ×1", "Золотая морковь ×2"],
  },
  {
    id: 1041,
    nick: "AlexCraft",
    time: "Сегодня, 12:08",
    total: 18,
    status: "Ожидает",
    cell: "A-07",
    comment: "Заказ ждёт вас в торговом зале.",
    items: ["Книга зачарований ×2"],
  },
  {
    id: 1040,
    nick: "tom8hawk",
    time: "Вчера, 20:41",
    total: 31,
    status: "Не готов",
    cell: "",
    comment: "",
    items: ["Незеритовый слиток ×1", "Золотая морковь ×2"],
  },
  {
    id: 1039,
    nick: "MinerPro",
    time: "Вчера, 18:16",
    total: 64,
    status: "Готово",
    cell: "C-03",
    comment: "Заказ получен покупателем.",
    items: ["Маяк ×1", "Фейерверки III ×3"],
  },
  {
    id: 1038,
    nick: "RedStoneFox",
    time: "30 ноября, 16:20",
    total: 22,
    status: "Отменён",
    cell: "",
    comment: "Отменён покупателем до начала сборки.",
    items: ["Незеритовый слиток ×1"],
  },
  {
    id: 1037,
    nick: "EndBuilder",
    time: "29 ноября, 19:05",
    total: 48,
    status: "Штраф",
    cell: "D-11",
    comment: "Отмена после сборки. Покупателю назначен штраф.",
    items: ["Маяк ×1"],
  },
];
const adminCustomers = [
  {
    id: 1,
    nick: "Steve_R",
    orders: 12,
    total: 286,
    last: "Сегодня, 14:32",
    status: "Активен",
    blocked: false,
    note: "Часто заказывает расходники.",
    history: ["№1042 · 52 АР · Не готов", "№1028 · 34 АР · Собран"],
  },
  {
    id: 2,
    nick: "AlexCraft",
    orders: 5,
    total: 94,
    last: "Сегодня, 12:08",
    status: "Активен",
    blocked: false,
    note: "",
    history: ["№1041 · 18 АР · Собран", "№1017 · 26 АР · Собран"],
  },
  {
    id: 3,
    nick: "tom8hawk",
    orders: 3,
    total: 61,
    last: "Вчера, 20:41",
    status: "Новый",
    blocked: false,
    note: "Первый заказ оформлен на этой неделе.",
    history: ["№1040 · 31 АР · Не готов"],
  },
  {
    id: 4,
    nick: "MinerPro",
    orders: 8,
    total: 211,
    last: "Вчера, 18:16",
    status: "Активен",
    blocked: false,
    note: "Выдача обычно вечером.",
    history: ["№1039 · 64 АР · Собран"],
  },
];
const summaryData = {
  today: ["сегодня", 4, 128, 32, "+18% к вчерашнему дню"],
  week: ["за неделю", 19, 612, 32, "+9% к прошлой неделе"],
  month: ["за месяц", 74, 2486, 34, "+14% к прошлому месяцу"],
  all: ["за всё время", 318, 10942, 34, "С момента открытия магазина"],
};
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>'"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[
        c
      ],
  );
const lowStock = () => products.filter((p) => p.stock <= 5);
function dashboardTemplate() {
  const s = summaryData[adminState.period];
  return `<div class="admin-view-head"><div><small>Главное</small><h3>Обзор</h3></div><label class="period-select">Период<select id="summaryPeriod"><option value="today" ${adminState.period === "today" ? "selected" : ""}>Сегодня</option><option value="week" ${adminState.period === "week" ? "selected" : ""}>Неделя</option><option value="month" ${adminState.period === "month" ? "selected" : ""}>Месяц</option><option value="all" ${adminState.period === "all" ? "selected" : ""}>Всё время</option></select></label></div><section class="shop-state admin-shop-state"><div><span>Состояние магазина</span><b class="${adminState.maintenance ? "is-closed" : ""}">${adminState.maintenance ? "Технические работы" : "Магазин открыт"}</b><small>${adminState.maintenance ? "Оформление новых заказов остановлено" : "Заказы доступны для оформления"}</small></div><div class="state-switch"><button data-shop-state="open" class="${!adminState.maintenance ? "active" : ""}">Открыт</button><button data-shop-state="maintenance" class="${adminState.maintenance ? "active" : ""}">Тех. работы</button></div></section><div class="admin-section-title"><h3>Сводка ${s[0]}</h3><span>${s[4]}</span></div><div class="admin-stats admin-stats-wide"><article><span>Заказы</span><b>${s[1]}</b><small>${adminOrders.filter((o) => o.status === "Не готов").length} сейчас не готовы</small></article><article><span>Выручка</span><b>${s[2]} АР</b><small>Оплата алмазной рудой</small></article><article><span>Средний чек</span><b>${s[3]} АР</b><small>На один заказ</small></article></div><div class="admin-dashboard-grid"><section><div class="admin-section-title"><h3>Последние заказы</h3><button data-admin-view="orders">Все заказы</button></div>${adminOrders
    .slice(0, 3)
    .map(
      (o) =>
        `<button class="admin-row" data-admin-view="orders"><b>№${o.id}</b><span><strong>${o.nick}</strong><small>${o.items.length} поз. · ${o.total} АР</small></span><em class="${["Ожидает", "Готово"].includes(o.status) ? "ready" : ""}">${o.status}</em></button>`,
    )
    .join(
      "",
    )}</section><section class="low-stock-card"><div class="admin-section-title"><h3>Осталось мало товара</h3><b>${lowStock().length}</b></div>${lowStock()
    .map(
      (p) =>
        `<button data-admin-view="products"><img src="${p.img}" alt=""><span><b>${p.name}</b><small>${p.stock ? `Осталось ${p.stock}` : "Нет в наличии"}</small></span><strong>${p.stock}</strong></button>`,
    )
    .join("")}</section></div>`;
}
function ordersTemplate() {
  const filters = [
    ["all", "Все"],
    ["working", "В работе"],
    ["waiting", "Ожидают"],
    ["done", "Готово"],
    ["cancelled", "Отменённые"],
    ["penalty", "Штраф"],
  ];
  const match = {
    working: "Не готов",
    waiting: "Ожидает",
    done: "Готово",
    cancelled: "Отменён",
    penalty: "Штраф",
  };
  const list =
    adminState.orderFilter === "all"
      ? adminOrders
      : adminOrders.filter((o) => o.status === match[adminState.orderFilter]);
  return `<div class="admin-view-head orders-view-head"><div><small>Управление выдачей</small><h3>Заказы</h3></div><span class="orders-total">${list.length} из ${adminOrders.length}</span></div><div class="order-filters" role="group" aria-label="Фильтр заказов">${filters.map(([id, label]) => `<button class="${adminState.orderFilter === id ? "active" : ""}" data-order-filter="${id}">${label}<b>${id === "all" ? adminOrders.length : adminOrders.filter((o) => o.status === match[id]).length}</b></button>`).join("")}</div><div class="order-status-help"><p><b>Ожидают</b><span>Заказ собран и ждёт, когда покупатель нажмёт «Я забрал заказ».</span></p><p><b>Готово</b><span>Покупатель забрал заказ. Редактирование закрыто.</span></p><p><b>Отменённые</b><span>Покупатель отменил заказ до сборки.</span></p><p><b>Штраф</b><span>Отмена после сборки; покупателю назначен штраф.</span></p></div><div class="admin-orders">${list.length ? list.map(orderCardTemplate).join("") : '<div class="orders-empty"><b>Заказов в этом разделе нет</b><span>Выберите другой статус.</span></div>'}</div>`;
}
function orderCardTemplate(o) {
  const locked = ["Готово", "Отменён", "Штраф"].includes(o.status);
  const statusClass = {
    "Не готов": "working",
    Ожидает: "waiting",
    Готово: "done",
    Отменён: "cancelled",
    Штраф: "penalty",
  }[o.status];
  return `<article class="admin-order-card ${locked ? "order-locked" : ""}" data-order-card="${o.id}"><header><div><div class="order-number-line"><small>Заказ №${o.id}</small><span class="order-status-badge ${statusClass}">${o.status}</span></div><b>${o.nick}</b><span>${o.time} · ${o.total} АР</span></div>${locked ? '<span class="order-readonly">Редактирование закрыто</span>' : `<label>Статус<select data-order-status><option ${o.status === "Не готов" ? "selected" : ""}>Не готов</option><option ${o.status === "Ожидает" ? "selected" : ""}>Ожидает</option></select></label>`}</header><div class="order-content"><b>Содержимое заказа</b><ul>${o.items.map((i) => `<li>${i}</li>`).join("")}</ul></div><div class="form-pair"><label>Ячейка выдачи<input data-order-cell value="${esc(o.cell)}" placeholder="Например, B-14" ${locked ? "disabled" : ""}></label><label>Сумма<input value="${o.total} АР" disabled></label></div><label>Комментарий покупателю<textarea data-order-comment placeholder="Что нужно знать при получении" ${locked ? "disabled" : ""}>${esc(o.comment)}</textarea></label>${locked ? '<p class="locked-note">Этот заказ завершён. Его данные сохранены только для просмотра.</p>' : '<p class="order-validation" role="alert"></p><button class="admin-primary" data-save-order="' + o.id + '">Сохранить и уведомить</button>'}</article>`;
}
function productsTemplate() {
  const p =
    products.find((x) => x.id === adminState.selectedProduct) || products[0];
  return `<div class="admin-view-head"><div><small>Полный каталог</small><h3>Товары <sup>${products.length}</sup></h3></div><button class="admin-primary" id="newProduct">Добавить товар</button></div><div class="admin-split products-admin-split"><div class="admin-product-list">${products.map((x) => `<div class="admin-product-row ${x.id === p.id ? "selected" : ""} ${adminState.productEnabled[x.id] ? "" : "disabled"}"><button class="product-edit-target" data-edit-product="${x.id}"><img src="${x.img}" alt=""><span><b>${x.name}</b><small>${x.stock} шт. · ${x.price} АР за ${x.pack} ${x.measure}</small></span></button><button class="sale-toggle" data-toggle-sale="${x.id}">${adminState.productEnabled[x.id] ? "Отключить продажу" : "Включить продажу"}</button></div>`).join("")}</div><form class="admin-form" id="productForm" data-product-id="${p.id}"><div class="product-form-head"><div><small>Редактирование</small><h3>${p.name}</h3></div><span class="sale-status ${adminState.productEnabled[p.id] ? "" : "off"}">${adminState.productEnabled[p.id] ? "Продаётся" : "Отключён"}</span></div><label>Название<input name="name" required value="${esc(p.name)}"></label><div class="form-pair"><label>Категория<select name="cat">${[...new Set(products.map((x) => x.cat))].map((c) => `<option ${c === p.cat ? "selected" : ""}>${c}</option>`).join("")}</select></label><label>Цена, АР<input name="price" type="number" min="1" value="${p.price}"></label></div><div class="form-pair"><label>Остаток<input name="stock" type="number" min="0" value="${p.stock}"></label><label>Количество в наборе<input name="pack" type="number" min="1" value="${p.pack}"></label></div><label>Единица измерения<input name="measure" value="${esc(p.measure)}"></label><div class="form-actions"><button class="admin-secondary" type="button" data-toggle-sale="${p.id}">${adminState.productEnabled[p.id] ? "Отключить продажу" : "Включить продажу"}</button><button class="admin-primary">Сохранить изменения</button></div></form></div>`;
}
function customersTemplate() {
  const c =
    adminCustomers.find((x) => x.id === adminState.selectedCustomer) ||
    adminCustomers[0];
  return `<div class="admin-view-head"><div><small>Клиентская база</small><h3>Покупатели</h3></div><input class="admin-search" id="customerSearch" placeholder="Найти по нику"></div><div class="customer-layout"><div class="customer-list" id="customerList">${adminCustomers.map((x) => `<button data-customer="${x.id}" class="${x.id === c.id ? "active" : ""}"><span><b>${x.nick}</b><small>${x.orders} заказов · ${x.total} АР</small></span><em class="${x.blocked ? "blocked" : ""}">${x.blocked ? "Ограничен" : x.status}</em></button>`).join("")}</div><section class="customer-profile"><header><div><small>Карточка покупателя</small><h3>${c.nick}</h3></div><span>Последний заказ: ${c.last}</span></header><div class="customer-metrics"><div><span>Заказов</span><b>${c.orders}</b></div><div><span>Потрачено</span><b>${c.total} АР</b></div><div><span>Средний чек</span><b>${Math.round(c.total / c.orders)} АР</b></div></div><div class="customer-history"><b>История заказов</b>${c.history.map((h) => `<p>${h}</p>`).join("")}</div><label>Внутренняя заметка<textarea id="customerNote" placeholder="Покупатель её не увидит">${esc(c.note)}</textarea></label><label class="customer-access"><span><b>Разрешить оформление заказов</b><small>Отключите при нарушении правил</small></span><input id="customerAccess" type="checkbox" ${c.blocked ? "" : "checked"}></label><button class="admin-primary" id="saveCustomer">Сохранить карточку</button></section></div>`;
}
function settingsTemplate() {
  return `<div class="admin-view-head"><div><small>Магазин и уведомления</small><h3>Настройки</h3></div><span class="settings-saved">Локальный прототип</span></div><form class="admin-form settings-form"><section class="settings-section"><div><small>Основное</small><h4>Данные магазина</h4></div><div class="settings-fields"><label>Название магазина<input value="BolvanShop"></label><label>Контакт в Telegram<input value="@detalor"></label></div></section><section class="settings-section"><div><small>Заказы</small><h4>Правила получения</h4></div><div class="settings-fields"><div class="form-pair"><label>Срок хранения, дней<input type="number" value="7"></label><label>Минимальная сумма, АР<input type="number" value="1"></label></div><div class="form-pair"><label>Порог низкого остатка<input type="number" value="5"></label><label>Формат ячейки<input value="A-07"></label></div><label>Сообщение при технических работах<textarea>Магазин временно закрыт. Уже оформленные заказы будут выданы по плану.</textarea></label></div></section><section class="settings-section"><div><small>Автоматизация</small><h4>Напоминания</h4></div><div class="settings-fields"><label class="settings-check"><input type="checkbox" checked><span><b>Напомнить о готовом заказе</b><small>Повторно через 3 дня</small></span></label><label class="settings-check"><input type="checkbox" checked><span><b>Предупреждать о низком остатке</b><small>При достижении заданного порога</small></span></label><label class="settings-check"><input type="checkbox"><span><b>Тихий режим ночью</b><small>Не уведомлять с 00:00 до 08:00</small></span></label></div></section><section class="settings-section"><div><small>Telegram</small><h4>Уведомления владельца</h4></div><div class="settings-fields"><label class="settings-check"><input type="checkbox" checked><span><b>Новый заказ</b><small>Номер, состав и сумма</small></span></label><label class="settings-check"><input type="checkbox" checked><span><b>Изменение статуса</b><small>Журнал отправленных уведомлений</small></span></label></div></section><button class="admin-primary settings-submit">Сохранить настройки</button></form>`;
}
const adminTemplates = {
  dashboard: dashboardTemplate,
  orders: ordersTemplate,
  products: productsTemplate,
  customers: customersTemplate,
  settings: settingsTemplate,
};
let pendingOrderUpdate = null;
function bindAdminActions() {
  $$("[data-admin-view]").forEach(
    (b) => (b.onclick = () => showAdminView(b.dataset.adminView)),
  );
  $$("[data-shop-state]").forEach(
    (b) =>
      (b.onclick = () => {
        adminState.maintenance = b.dataset.shopState === "maintenance";
        showAdminView("dashboard");
        notice(
          "Состояние изменено",
          adminState.maintenance ? "Технические работы" : "Магазин открыт",
        );
      }),
  );
  const period = $("#summaryPeriod");
  if (period)
    period.onchange = (e) => {
      adminState.period = e.target.value;
      showAdminView("dashboard");
    };
  $$("[data-order-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        adminState.orderFilter = b.dataset.orderFilter;
        showAdminView("orders");
      }),
  );
  $$("[data-save-order]").forEach(
    (b) =>
      (b.onclick = () => {
        const o = adminOrders.find((x) => x.id === +b.dataset.saveOrder),
          card = b.closest("[data-order-card]"),
          status = card.querySelector("[data-order-status]").value,
          cell = card.querySelector("[data-order-cell]").value.trim(),
          comment = card.querySelector("[data-order-comment]").value.trim(),
          error = card.querySelector(".order-validation");
        if (status === "Ожидает" && !cell) {
          error.textContent =
            "Укажите ячейку выдачи перед переводом заказа в ожидание.";
          card.querySelector("[data-order-cell]").focus();
          return;
        }
        error.textContent = "";
        pendingOrderUpdate = { o, status, cell, comment };
        $("#orderConfirmDetails").innerHTML =
          `<dl><div><dt>Заказ</dt><dd>№${o.id} · ${esc(o.nick)}</dd></div><div><dt>Статус</dt><dd>${status}</dd></div><div><dt>Сумма</dt><dd>${o.total} АР</dd></div><div><dt>Ячейка</dt><dd>${esc(cell) || "Не указана"}</dd></div><div><dt>Комментарий</dt><dd>${esc(comment) || "Без комментария"}</dd></div></dl>`;
        showDialog("#orderConfirmModal");
      }),
  );
  $$("[data-edit-product]").forEach(
    (b) =>
      (b.onclick = () => {
        adminState.selectedProduct = +b.dataset.editProduct;
        showAdminView("products");
      }),
  );
  $$("[data-toggle-sale]").forEach(
    (b) =>
      (b.onclick = async () => {
        const id = +b.dataset.toggleSale;
        const product = products.find((p) => p.id === id);
        try {
          const result = await BolvanAPI.admin(`/products/${encodeURIComponent(product.apiId)}/toggle`, { method: "PATCH" });
          adminState.productEnabled[id] = Boolean(result.is_active);
          showAdminView("products");
          notice(adminState.productEnabled[id] ? "Продажа включена" : "Продажа отключена", product.name);
        } catch (error) { notice("Ошибка", error.message); }
      }),
  );
  const form = $("#productForm");
  if (form)
    form.onsubmit = async (e) => {
      e.preventDefault();
      const p = products.find((x) => x.id === +form.dataset.productId),
        d = new FormData(form);
      try {
        await BolvanAPI.admin(`/products/${encodeURIComponent(p.apiId)}`, { method: "PATCH", body: { name: d.get("name"), image: p.img.replace(/^\//, ""), category: p.serverCategory || "simple", price: +d.get("price"), stock: +d.get("stock"), pack_size: +d.get("pack") } });
        p.name = d.get("name"); p.cat = d.get("cat"); p.price = +d.get("price"); p.stock = +d.get("stock"); p.pack = +d.get("pack"); p.measure = d.get("measure");
        refreshProductCards(); showAdminView("products"); notice("Товар обновлён", p.name);
      } catch (error) { notice("Ошибка сохранения", error.message); }
    };
  const add = $("#newProduct");
  if (add) add.onclick = () => openAddProductModal();
  $$("[data-customer]").forEach(
    (b) =>
      (b.onclick = () => {
        adminState.selectedCustomer = +b.dataset.customer;
        showAdminView("customers");
      }),
  );
  const search = $("#customerSearch");
  if (search)
    search.oninput = (e) =>
      $$("#customerList button").forEach(
        (b) =>
          (b.hidden = !b.textContent
            .toLowerCase()
            .includes(e.target.value.toLowerCase())),
      );
  const save = $("#saveCustomer");
  if (save)
    save.onclick = () => {
      const c = adminCustomers.find(
        (x) => x.id === adminState.selectedCustomer,
      );
      c.note = $("#customerNote").value.trim();
      c.blocked = !$("#customerAccess").checked;
      showAdminView("customers");
      notice(
        "Карточка сохранена",
        c.blocked ? "Заказы ограничены" : "Заказы разрешены",
      );
    };
  const settings = $(".settings-form");
  if (settings)
    settings.onsubmit = (e) => {
      e.preventDefault();
      notice("Настройки сохранены", "Параметры применены в прототипе");
    };
}
$("#confirmOrderStatus").onclick = async () => {
  if (!pendingOrderUpdate) return;
  const statuses = { "Не готов": "pending", "Ожидает": "confirmed", "Готово": "completed", "Отменён": "cancelled", "Штраф": "penalty_pending" };
  try {
    await BolvanAPI.admin(`/orders/${pendingOrderUpdate.o.id}/status`, { method: "PATCH", body: { status: statuses[pendingOrderUpdate.status], cell_number: pendingOrderUpdate.cell ? Number(String(pendingOrderUpdate.cell).replace(/\D/g, "")) : null } });
  } catch (error) { notice("Ошибка обновления", error.message); return; }
  Object.assign(pendingOrderUpdate.o, {
    status: pendingOrderUpdate.status,
    cell: pendingOrderUpdate.cell,
    comment: pendingOrderUpdate.comment,
  });
  $("#orderConfirmModal").close();
  syncScrollLock();
  notice(
    "Заказ обновлён",
    `№${pendingOrderUpdate.o.id}: покупатель будет уведомлён`,
  );
  pendingOrderUpdate = null;
  showAdminView("orders");
};
let newProductImageUrl = "";
function openAddProductModal() {
  const form = $("#addProductForm");
  form.reset();
  if (newProductImageUrl.startsWith("blob:"))
    URL.revokeObjectURL(newProductImageUrl);
  newProductImageUrl = "";
  $("#newProductPreview").removeAttribute("src");
  $("#newProductVisual").classList.add("preview-empty");
  const categories = [...new Set(products.map((p) => p.cat))];
  $("#newProductCategory").innerHTML =
    categories.map((c) => `<option>${c}</option>`).join("") +
    `<option value="Другое">Другое</option>`;
  updateNewProductPreview();
  showDialog("#addProductModal");
}
function updateNewProductPreview() {
  const form = $("#addProductForm"),
    data = new FormData(form),
    name = (data.get("name") || "").trim() || "Название товара",
    category = data.get("cat") || "Категория",
    price = Math.max(1, +data.get("price") || 1),
    stock = Math.max(0, +data.get("stock") || 0),
    pack = Math.max(1, +data.get("pack") || 1),
    measure = (data.get("measure") || "").trim() || "шт.";
  $("#previewName").textContent = name;
  $("#previewCategory").textContent = category;
  $("#previewPrice").textContent = `${price} АР`;
  $("#previewPack").textContent = `за ${pack} ${measure}`;
  const availability = $("#previewStock");
  availability.className = `availability ${stock === 0 ? "sold-out" : stock < 4 ? "low" : ""}`;
  availability.textContent =
    stock === 0
      ? "Нет в наличии"
      : stock < 4
        ? `Осталось мало: ${stock}`
        : `В наличии: ${stock}`;
}
$("#addProductForm").addEventListener("input", updateNewProductPreview);
$("#addProductForm").addEventListener("change", updateNewProductPreview);
$("#newProductImage").onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (newProductImageUrl.startsWith("blob:"))
    URL.revokeObjectURL(newProductImageUrl);
  newProductImageUrl = URL.createObjectURL(file);
  $("#newProductPreview").src = newProductImageUrl;
  $("#newProductVisual").classList.remove("preview-empty");
};
$("#addProductForm").onsubmit = async (e) => {
  e.preventDefault();
  const data = new FormData(e.currentTarget),
    id = Math.max(...products.map((p) => p.id)) + 1,
    apiId = `${String(data.get("name")).toLowerCase().replace(/[^a-zа-яё0-9]+/giu, "_").replace(/^_|_$/g, "")}_${Date.now().toString(36)}`,
    newProduct = {
      id,
      apiId,
      serverCategory: "simple",
      name: data.get("name").trim(),
      cat: data.get("cat"),
      price: +data.get("price"),
      stock: +data.get("stock"),
      pack: +data.get("pack"),
      measure: data.get("measure").trim(),
      img: newProductImageUrl || "/assets/item-frame.png",
    };
  try {
    await BolvanAPI.admin('/products', { method: 'POST', body: { id: apiId, name: newProduct.name, image: 'assets/item-frame.png', price: newProduct.price, stock: newProduct.stock, category: 'simple', pack_size: newProduct.pack } });
  } catch (error) { notice("Ошибка добавления", error.message); return; }
  products.push(newProduct);
  adminState.productEnabled[id] = data.get("enabled") === "on";
  adminState.selectedProduct = id;
  $("#addProductModal").close();
  syncScrollLock();
  categories();
  refreshProductCards();
  showAdminView("products");
  notice("Товар добавлен", newProduct.name);
};
showAdminView("dashboard");

window.loadLiveAdminData = async () => {
  const [orders, users] = await Promise.all([BolvanAPI.admin('/orders'), BolvanAPI.admin('/users')]);
  const userMap = new Map(users.map((u) => [u.id, u]));
  const statusMap = { pending: "Не готов", confirmed: "Ожидает", completed: "Готово", cancelled: "Отменён", penalty_pending: "Штраф" };
  adminOrders.splice(0, adminOrders.length, ...orders.map((o) => ({ id: Number(o.id), nick: userMap.get(o.user_id)?.username || `Пользователь #${o.user_id}`, time: new Date(`${o.created_at}Z`).toLocaleString('ru-RU'), total: Number(o.total_price), status: statusMap[o.status] || o.status, cell: o.cell_number ? String(o.cell_number) : "", comment: o.cancel_reason || "", items: (o.items || []).map((i) => `${i.name} ×${i.quantity}`) })));
  adminCustomers.splice(0, adminCustomers.length, ...users.map((u) => { const own = orders.filter((o) => o.user_id === u.id); const total = own.reduce((sum, o) => sum + Number(o.total_price || 0), 0); return { id: Number(u.id), nick: u.username, orders: own.length, total, last: own[0]?.created_at || "Нет заказов", status: u.is_blocked ? "Ограничен" : "Активен", blocked: Boolean(u.is_blocked), note: "", history: own.slice(0, 5).map((o) => `№${o.id} · ${o.total_price} АР · ${statusMap[o.status] || o.status}`) }; }));
  adminState.selectedCustomer = adminCustomers[0]?.id || 0;
  await showAdminView("dashboard");
};
