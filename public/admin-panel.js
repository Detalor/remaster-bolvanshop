if (!document.querySelector('#adminPanel')) {
  document.body.insertAdjacentHTML('beforeend', `
    <dialog class="add-product-modal" id="addProductModal">
      <header class="add-product-head"><div><small>Новая позиция</small><h2>Добавить товар</h2></div><button class="close dialog-close" type="button">Закрыть</button></header>
      <form id="addProductForm"><div class="add-product-layout">
        <section class="product-image-editor"><div class="preview-label"><b>Предпросмотр карточки</b><span>Рамка добавляется автоматически</span></div><article class="product new-product-card"><div class="product-visual preview-empty" id="newProductVisual"><img id="newProductPreview" alt="Предпросмотр предмета"></div><div class="product-info"><small id="previewCategory">Категория</small><h3 id="previewName">Название товара</h3><span class="availability" id="previewStock">В наличии: 0</span><div class="product-bottom"><div class="price"><b id="previewPrice">1 АР</b><span id="previewPack">за 1 шт.</span></div></div></div></article><label class="image-upload">Изображение предмета<input id="newProductImage" type="file" accept="image/png,image/jpeg,image/webp" required><span>Загрузить предмет</span></label></section>
        <section class="add-product-fields"><label>Название товара<input name="name" required maxlength="60"></label><div class="form-pair"><label>Категория<select name="cat" id="newProductCategory"></select></label><label>Цена, АР<input name="price" required type="number" min="1" value="1"></label></div><div class="form-pair"><label>Остаток<input name="stock" required type="number" min="0" value="0"></label><label>Количество в наборе<input name="pack" required type="number" min="1" value="1"></label></div><label>Единица измерения<input name="measure" required value="шт."></label><label class="settings-check product-sale-check"><input name="enabled" type="checkbox" checked><span><b>Сразу включить продажу</b></span></label></section>
      </div><footer class="add-product-actions"><button class="button plain-button dialog-close" type="button">Отмена</button><button class="button main-button" type="submit">Добавить товар</button></footer></form>
    </dialog>
    <dialog class="order-confirm-modal" id="orderConfirmModal"><button class="close dialog-close">Закрыть</button><small>Подтверждение</small><h2>Вы подтверждаете изменение заказа?</h2><div id="orderConfirmDetails"></div><div class="confirm-actions"><button class="button plain-button dialog-close" type="button">Отмена</button><button class="button main-button" id="confirmOrderStatus" type="button">Подтвердить и уведомить</button></div></dialog>
    <aside class="admin" id="adminPanel" aria-hidden="true"><header><div><small>Администрирование</small><h2>Управление магазином</h2></div><button class="close" id="adminClose">Закрыть</button></header><nav class="admin-nav" aria-label="Разделы управления"><button class="active" data-admin-view="dashboard">Обзор</button><button data-admin-view="orders">Заказы</button><button data-admin-view="products">Товары</button><button data-admin-view="customers">Покупатели</button><button data-admin-view="settings">Настройки</button></nav><div class="admin-body" id="adminBody"></div></aside>
  `);
}

const adminState = {
  maintenance: false,
  period: "today",
  orderFilter: "all",
  selectedProduct: products[0].id,
  selectedCustomer: 1,
  productEnabled: Object.fromEntries(products.map((p) => [p.id, true])),
};
let adminSettings = {
  shop_name: "BolvanShop", contact: "@detalor", maintenance: 0,
  storage_days: 7, min_order: 1, low_stock_threshold: 5,
  maintenance_message: "Магазин временно закрыт. Уже оформленные заказы будут выданы по плану.",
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
  return `<div class="admin-view-head"><div><small>Магазин и заказы</small><h3>Настройки</h3></div><span class="settings-saved">Сохраняются на сервере</span></div><form class="admin-form settings-form"><section class="settings-section"><div><small>Основное</small><h4>Данные магазина</h4></div><div class="settings-fields"><label>Название магазина<input name="shop_name" value="${esc(adminSettings.shop_name)}" required></label><label>Контакт в Telegram<input name="contact" value="${esc(adminSettings.contact)}" required></label></div></section><section class="settings-section"><div><small>Заказы</small><h4>Правила получения</h4></div><div class="settings-fields"><div class="form-pair"><label>Срок хранения, дней<input name="storage_days" type="number" min="1" max="90" value="${adminSettings.storage_days}"></label><label>Минимальная сумма, АР<input name="min_order" type="number" min="0" value="${adminSettings.min_order}"></label></div><label>Порог низкого остатка<input name="low_stock_threshold" type="number" min="0" value="${adminSettings.low_stock_threshold}"></label><label>Сообщение при технических работах<textarea name="maintenance_message" required>${esc(adminSettings.maintenance_message)}</textarea></label></div></section><button class="admin-primary settings-submit">Сохранить настройки</button></form>`;
}
const adminTemplates = {
  dashboard: dashboardTemplate,
  orders: ordersTemplate,
  products: productsTemplate,
  customers: customersTemplate,
  settings: settingsTemplate,
};
async function renderAdminView(view) {
  const template = adminTemplates[view] || adminTemplates.dashboard;
  $$(".admin-nav [data-admin-view]").forEach((button) =>
    button.classList.toggle("active", button.dataset.adminView === view),
  );
  const body = $("#adminBody");
  body.setAttribute("aria-busy", "true");
  body.innerHTML = template();
  body.setAttribute("aria-busy", "false");
  bindAdminActions();
}
let pendingOrderUpdate = null;
function bindAdminActions() {
  $$("[data-admin-view]").forEach(
    (b) => (b.onclick = () => renderAdminView(b.dataset.adminView)),
  );
  $$("[data-shop-state]").forEach(
    (b) =>
      (b.onclick = async () => {
        adminState.maintenance = b.dataset.shopState === "maintenance";
        try {
          adminSettings = await BolvanAPI.admin('/settings', { method: 'PATCH', body: { ...adminSettings, maintenance: adminState.maintenance } });
          await renderAdminView("dashboard");
          notice("Состояние изменено", adminState.maintenance ? "Технические работы" : "Магазин открыт");
        } catch (error) { notice("Ошибка", error.message); }
      }),
  );
  const period = $("#summaryPeriod");
  if (period)
    period.onchange = (e) => {
      adminState.period = e.target.value;
      renderAdminView("dashboard");
    };
  $$("[data-order-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        adminState.orderFilter = b.dataset.orderFilter;
        renderAdminView("orders");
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
        renderAdminView("products");
      }),
  );
  $$("[data-toggle-sale]").forEach(
    (b) =>
      (b.onclick = async () => {
        const id = +b.dataset.toggleSale;
        const product = products.find((p) => p.id === id);
        try {
          const endpoint = product.variantId
            ? `/variants/${encodeURIComponent(product.variantId)}/toggle`
            : `/products/${encodeURIComponent(product.apiId)}/toggle`;
          const result = await BolvanAPI.admin(endpoint, { method: "PATCH" });
          product.isActive = Boolean(result.is_active);
          adminState.productEnabled[id] = Boolean(result.is_active);
          renderAdminView("products");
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
        refreshProductCards(); renderAdminView("products"); notice("Товар обновлён", p.name);
      } catch (error) { notice("Ошибка сохранения", error.message); }
    };
  const add = $("#newProduct");
  if (add) add.onclick = () => openAddProductModal();
  $$("[data-customer]").forEach(
    (b) =>
      (b.onclick = () => {
        adminState.selectedCustomer = +b.dataset.customer;
        renderAdminView("customers");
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
    save.onclick = async () => {
      const c = adminCustomers.find(
        (x) => x.id === adminState.selectedCustomer,
      );
      const note = $("#customerNote").value.trim();
      const blocked = !$("#customerAccess").checked;
      try {
        await BolvanAPI.admin(`/users/${c.id}`, { method: 'PATCH', body: { is_blocked: blocked, admin_note: note } });
        c.note = note; c.blocked = blocked;
        await renderAdminView("customers");
        notice("Карточка сохранена", blocked ? "Заказы ограничены" : "Заказы разрешены");
      } catch (error) { notice("Ошибка", error.message); }
    };
  const settings = $(".settings-form");
  if (settings)
    settings.onsubmit = async (e) => {
      e.preventDefault();
      const d = new FormData(settings);
      try {
        adminSettings = await BolvanAPI.admin('/settings', { method: 'PATCH', body: { shop_name: d.get('shop_name'), contact: d.get('contact'), maintenance: adminState.maintenance, storage_days: +d.get('storage_days'), min_order: +d.get('min_order'), low_stock_threshold: +d.get('low_stock_threshold'), maintenance_message: d.get('maintenance_message') } });
        notice("Настройки сохранены", "Параметры применены на сервере");
      } catch (error) { notice("Ошибка", error.message); }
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
  renderAdminView("orders");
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
    const file = $("#newProductImage").files[0];
    const uploaded = file ? await BolvanAPI.upload(file) : { path: 'assets/item-frame.png' };
    newProduct.img = `/${uploaded.path}`;
    await BolvanAPI.admin('/products', { method: 'POST', body: { id: apiId, name: newProduct.name, image: uploaded.path, price: newProduct.price, stock: newProduct.stock, category: 'simple', pack_size: newProduct.pack } });
  } catch (error) { notice("Ошибка добавления", error.message); return; }
  products.push(newProduct);
  adminState.productEnabled[id] = data.get("enabled") === "on";
  adminState.selectedProduct = id;
  $("#addProductModal").close();
  syncScrollLock();
  if (typeof renderCategories === "function") renderCategories();
  else categories();
  refreshProductCards();
  renderAdminView("products");
  notice("Товар добавлен", newProduct.name);
};
renderAdminView("dashboard");

window.loadLiveAdminData = async () => {
  const [orders, users, stats, settings, catalog] = await Promise.all([BolvanAPI.admin('/orders'), BolvanAPI.admin('/users'), BolvanAPI.admin('/stats'), BolvanAPI.admin('/settings'), BolvanAPI.admin('/catalog')]);
  adminSettings = settings;
  adminState.maintenance = Boolean(settings.maintenance);
  for (const [key, labels] of Object.entries({ today: ['сегодня', 'За текущий день'], week: ['за неделю', 'Последние 7 дней'], month: ['за месяц', 'Последние 30 дней'], all: ['за всё время', 'С момента открытия магазина'] })) {
    const period = stats.periods?.[key] || { orders: 0, revenue: 0, average: 0 };
    summaryData[key] = [labels[0], period.orders, period.revenue, period.average, labels[1]];
  }
  const liveProducts = BolvanAPI.normalizeProducts(catalog);
  products.splice(0, products.length, ...liveProducts);
  adminState.productEnabled = Object.fromEntries(liveProducts.map((p) => [p.id, p.isActive]));
  adminState.selectedProduct = liveProducts[0]?.id || 0;
  const userMap = new Map(users.map((u) => [u.id, u]));
  const statusMap = { pending: "Не готов", confirmed: "Ожидает", completed: "Готово", cancelled: "Отменён", penalty_pending: "Штраф" };
  adminOrders.splice(0, adminOrders.length, ...orders.map((o) => ({ id: Number(o.id), nick: userMap.get(o.user_id)?.username || `Пользователь #${o.user_id}`, time: new Date(`${o.created_at}Z`).toLocaleString('ru-RU'), total: Number(o.total_price), status: statusMap[o.status] || o.status, cell: o.cell_number ? String(o.cell_number) : "", comment: o.cancel_reason || "", items: (o.items || []).map((i) => `${i.name} ×${i.quantity}`) })));
  adminCustomers.splice(0, adminCustomers.length, ...users.map((u) => { const own = orders.filter((o) => o.user_id === u.id); const total = own.reduce((sum, o) => sum + Number(o.total_price || 0), 0); return { id: Number(u.id), nick: u.username, orders: own.length, total, last: own[0]?.created_at || "Нет заказов", status: u.is_blocked ? "Ограничен" : "Активен", blocked: Boolean(u.is_blocked), note: u.admin_note || "", history: own.slice(0, 5).map((o) => `№${o.id} · ${o.total_price} АР · ${statusMap[o.status] || o.status}`) }; }));
  adminState.selectedCustomer = adminCustomers[0]?.id || 0;
  await renderAdminView("dashboard");
};

function closeEmbeddedAdmin() {
  $("#adminPanel").classList.remove("open");
  $("#adminPanel").setAttribute("aria-hidden", "true");
  $("#shade").classList.remove("show");
  syncScrollLock();
}
$("#adminClose").onclick = closeEmbeddedAdmin;
$("#shade").addEventListener("click", closeEmbeddedAdmin);
$$("#addProductModal .dialog-close, #orderConfirmModal .dialog-close").forEach((button) => {
  button.addEventListener("click", () => {
    button.closest("dialog").close();
    syncScrollLock();
  });
});
