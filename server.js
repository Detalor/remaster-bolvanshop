const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { Bot, InlineKeyboard, InputFile } = require('grammy');

const app = express();
const PORT = Number(process.env.PORT || 22008);
const PID_FILE = path.join(__dirname, 'data', `server-${PORT}.pid`);

const STATUS_RU = {
  pending: 'Ожидает подтверждения',
  confirmed: 'Подтверждён',
  completed: 'Получен',
  cancelled: 'Отменён',
  penalty_pending: 'Штраф'
};

// ------------------------------------------------------------
// 1. Загрузка конфигурации
// ------------------------------------------------------------
const config = {
  bot_token: process.env.TELEGRAM_BOT_TOKEN || '',
  admin_api_key: process.env.ADMIN_API_KEY || '',
  admin_ids: (process.env.TELEGRAM_ADMIN_IDS || '').split(',').map((x) => Number(x.trim())).filter(Number.isSafeInteger),
  admin_usernames: (process.env.ADMIN_USERNAMES || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean),
};
if (!config.admin_api_key || config.admin_api_key.length < 24) {
  console.error('ADMIN_API_KEY обязателен и должен содержать минимум 24 символа');
  process.exit(1);
}

// ------------------------------------------------------------
// 2. Инициализация базы данных
// ------------------------------------------------------------
const db = new DatabaseSync(process.env.DATABASE_FILE || path.join(__dirname, 'data', 'database.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
db.transaction = (fn) => {
  const execute = (...args) => {
    db.exec('BEGIN');
    try { const result = fn(...args); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  execute.immediate = (...args) => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(...args); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  return execute;
};

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token TEXT NOT NULL UNIQUE,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      salt TEXT,
      telegram_id INTEGER UNIQUE,
      registration_code TEXT,
      code_expires TEXT,
      is_blocked INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    image TEXT,
    price INTEGER NOT NULL CHECK (price >= 0),
    stock INTEGER DEFAULT 0 CHECK (stock >= 0),
    category TEXT NOT NULL DEFAULT 'simple',
    is_active INTEGER DEFAULT 1,
    pack_size INTEGER DEFAULT 1 CHECK (pack_size > 0)
  );

  CREATE TABLE IF NOT EXISTS product_variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    name TEXT NOT NULL,
    stock INTEGER DEFAULT 0,
    price_override INTEGER DEFAULT 4,
    image TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    total_price INTEGER NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')), -- Добавлено
    confirmed_at TEXT,
    cell_number INTEGER,
    penalty_percent INTEGER DEFAULT 0,
    cancel_reason TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

  CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id TEXT NOT NULL,
      variant_id TEXT,
      name TEXT NOT NULL,
      price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id)
  );

  CREATE TABLE IF NOT EXISTS penalties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      reason TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS user_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      reason TEXT NOT NULL,
      blocked_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS shop_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    shop_name TEXT NOT NULL DEFAULT 'BolvanShop',
    contact TEXT NOT NULL DEFAULT '@detalor',
    maintenance INTEGER NOT NULL DEFAULT 0,
    storage_days INTEGER NOT NULL DEFAULT 7,
    min_order INTEGER NOT NULL DEFAULT 1,
    low_stock_threshold INTEGER NOT NULL DEFAULT 5,
    maintenance_message TEXT NOT NULL DEFAULT 'Магазин временно закрыт. Уже оформленные заказы будут выданы по плану.'
  );

  INSERT OR IGNORE INTO shop_settings (id) VALUES (1);

  INSERT OR IGNORE INTO products (id, name, image, price, stock, category) VALUES
  ('enchanted_book', 'Зачарованные книги', 'images/enchanted-book.png', 4, NULL, 'books'),
  ('netherite_ingot', 'Незеритовый слиток', 'images/netherite-ingot.png', 18, 50, 'simple'),
  ('totem', 'Тотем бессмертия', 'images/totem.png', 1, 100, 'simple'),
  ('elytra', 'Элитры', 'images/elytra.png', 96, 30, 'simple'),
  ('templates', 'Шаблоны', 'images/sample.png', 8, NULL, 'templates');

  INSERT OR IGNORE INTO products (id, name, image, price, stock, category, pack_size) VALUES
  ('powder', 'Порох', 'images/powder.png', 3, 200, 'simple', 64);

  INSERT OR IGNORE INTO product_variants (id, product_id, name, stock, price_override) VALUES
  ('book_mending', 'enchanted_book', 'Починка', 12, 4),
  ('book_unbreaking3', 'enchanted_book', 'Прочность 3', 12, 4),
  ('book_protection4', 'enchanted_book', 'Защита 4', 12, 4),
  ('book_fortune3', 'enchanted_book', 'Удача 3', 12, 4),
  ('book_silk_touch', 'enchanted_book', 'Шёлковое касание', 12, 4),
  ('book_thorns3', 'enchanted_book', 'Шипы 3', 12, 4),
  ('book_looting3', 'enchanted_book', 'Добыча 3', 12, 4),
  ('book_sharpness5', 'enchanted_book', 'Острота 5', 12, 4),
  ('book_efficiency5', 'enchanted_book', 'Эффективность 5', 12, 4),
  ('book_sweeping3', 'enchanted_book', 'Разящий клинок 3', 12, 4),
  ('book_density5', 'enchanted_book', 'Плотность 5', 12, 4),
  ('book_fire_aspect', 'enchanted_book', 'Воспламенение', 12, 4),
  ('book_power5', 'enchanted_book', 'Сила 5', 12, 4),
  ('book_feather_falling4', 'enchanted_book', 'Невесомость 4', 12, 4),

  ('template_netherite_upgrade', 'templates', 'Незеритовое улучшение', 5, 8),
  ('template_debris', 'templates', 'Дебри', 5, 8),
  ('template_chief', 'templates', 'Вождь', 5, 8);
`);

db.exec(`
  UPDATE products SET image = CASE id
    WHEN 'enchanted_book' THEN 'assets/item-book.png'
    WHEN 'netherite_ingot' THEN 'assets/item-netherite.png'
    WHEN 'totem' THEN 'assets/item-totem.png'
    WHEN 'elytra' THEN 'assets/item-elytra.png'
    WHEN 'templates' THEN 'assets/template-netherite-upgrade.png'
    WHEN 'powder' THEN 'assets/item-gunpowder.png'
    ELSE image END;
`);
try { db.exec(`ALTER TABLE product_variants ADD COLUMN image TEXT;`); } catch {}
try { db.exec(`ALTER TABLE product_variants ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;`); } catch {}
db.exec(`
  UPDATE product_variants SET image = CASE id
    WHEN 'template_netherite_upgrade' THEN 'assets/template-netherite-upgrade.png'
    WHEN 'template_debris' THEN 'assets/template-debris.png'
    WHEN 'template_chief' THEN 'assets/template-chief.png'
    ELSE image END
  WHERE product_id = 'templates';
`);

try {
  db.exec(`ALTER TABLE orders ADD COLUMN updated_at TEXT DEFAULT (datetime('now'));`);
} catch (e) {
  // Колонка уже существует — игнорируем ошибку
}

try {
  db.exec(`ALTER TABLE products ADD COLUMN pack_size INTEGER DEFAULT 1 CHECK (pack_size > 0);`);
} catch (e) {
  // Колонка уже существует — игнорируем
}
try { db.exec(`ALTER TABLE users ADD COLUMN admin_note TEXT DEFAULT '';`); } catch {}

// ------------------------------------------------------------
// 3. Вспомогательные функции
// ------------------------------------------------------------
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function findSession(token) {
  const tokenHash = hashSessionToken(token);
  let session = db.prepare(`
    SELECT s.user_id, u.username, u.is_blocked
    FROM sessions s JOIN users u ON s.user_id = u.id
    WHERE s.token = ?
  `).get(tokenHash);
  if (!session) {
    session = db.prepare(`
      SELECT s.user_id, u.username, u.is_blocked
      FROM sessions s JOIN users u ON s.user_id = u.id
      WHERE s.token = ?
    `).get(token);
    if (session) db.prepare('UPDATE sessions SET token = ? WHERE token = ?').run(tokenHash, token);
  }
  return session;
}

function updateStock(productId, variantId, delta) {
  if (variantId) {
    db.prepare('UPDATE product_variants SET stock = stock + ? WHERE id = ? AND product_id = ?').run(delta, variantId, productId);
  } else {
    db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(delta, productId);
  }
}

function generateRegistrationCode(username, telegramId) {
  db.prepare('DELETE FROM users WHERE telegram_id = ? AND registration_code IS NOT NULL').run(telegramId);
  const code = crypto.randomInt(100000, 1000000).toString();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const existing = db.prepare('SELECT id FROM users WHERE telegram_id = ?').get(telegramId);
  if (existing) {
    db.prepare('UPDATE users SET registration_code = ?, code_expires = ? WHERE telegram_id = ?').run(code, expires, telegramId);
  } else {
    db.prepare('INSERT INTO users (username, telegram_id, registration_code, code_expires) VALUES (?, ?, ?, ?)').run(username, telegramId, code, expires);
  }
  return code;
}

const USERNAME_RE = /^[A-Za-zА-Яа-яЁё0-9_]{3,32}$/u;
function validUsername(value) {
  return typeof value === 'string' && USERNAME_RE.test(value.trim());
}
function validPassword(value) {
  return typeof value === 'string' && value.length >= 10 && value.length <= 128;
}
function cleanText(value, max = 500) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max);
}

// ------------------------------------------------------------
// 4. Middleware
// ------------------------------------------------------------
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb', strict: true }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https://mc-heads.net data:; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'");
  next();
});

const rateBuckets = new Map();
function rateLimit({ windowMs = 60_000, max = 60 } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.socket.remoteAddress || 'local'}:${req.path}`;
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', Math.ceil((bucket.resetAt - now) / 1000));
      return res.status(429).json({ error: 'Слишком много запросов. Попробуйте позже.' });
    }
    next();
  };
}
app.use('/api', rateLimit({ max: 120 }));
app.use(['/api/login', '/api/register'], rateLimit({ windowMs: 15 * 60_000, max: 12 }));
app.use(express.static(path.join(__dirname, 'public')));

function authUser(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return res.status(401).json({ error: 'Не авторизован' });
  
  const token = header.slice(7);
  if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(401).json({ error: 'Неверный токен' });
  const session = findSession(token);
  
  if (!session) return res.status(401).json({ error: 'Неверный токен' });
  if (session.is_blocked) return res.status(403).json({ error: 'Аккаунт заблокирован' });
  
  req.userId = session.user_id;
  next();
}

function authAdmin(req, res, next) {
  const key = req.headers['x-admin-key'];
  const expected = Buffer.from(config.admin_api_key);
  const received = Buffer.from(typeof key === 'string' ? key : '');
  if (received.length === expected.length && crypto.timingSafeEqual(received, expected)) return next();
  const authorization = req.headers.authorization || '';
  if (authorization.startsWith('Bearer ')) {
    const token = authorization.slice(7);
    const session = /^[a-f0-9]{64}$/i.test(token) ? findSession(token) : null;
    if (session && !session.is_blocked && config.admin_usernames.includes(session.username.toLowerCase())) {
      req.userId = session.user_id;
      return next();
    }
  }
  return res.status(401).json({ error: 'Требуется учётная запись администратора' });
}

app.use((err, req, res, next) => {
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: 'Тело запроса слишком большое' });
  }
  if (err instanceof SyntaxError && err?.status === 400) {
    return res.status(400).json({ error: 'Некорректный JSON' });
  }
  if (err instanceof URIError) {
    return res.status(400).json({ error: 'Bad Request' });
  }
  res.status(500).json({ error: 'Internal Server Error' });
});
// ------------------------------------------------------------
// 5. API для клиентов
// ------------------------------------------------------------
app.get('/api/products', (req, res) => {
  try {
    const products = db.prepare('SELECT * FROM products').all();
    const result = products.map(p => {
      if (p.category === 'books' || p.category === 'templates') {
        p.variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(p.id);
      }
      return p;
    });
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/settings', (req, res) => {
  const row = db.prepare('SELECT shop_name, contact, maintenance, maintenance_message FROM shop_settings WHERE id = 1').get();
  res.json(row);
});

app.post('/api/register', async (req, res) => {
  try {
    const { username, password, code } = req.body;
    if (!validUsername(username) || !validPassword(password) || !/^\d{6}$/.test(String(code || ''))) return res.status(400).json({ error: 'Проверьте ник, пароль (минимум 10 символов) и шестизначный код' });
    
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || user.registration_code !== code) return res.status(400).json({ error: 'Неверный код регистрации' });
    if (new Date(user.code_expires) < new Date()) return res.status(400).json({ error: 'Код истёк' });
    
    const salt = generateSalt();
    const hash = hashPassword(password, salt);
    db.prepare('UPDATE users SET password_hash = ?, salt = ?, registration_code = NULL, code_expires = NULL WHERE id = ?').run(hash, salt, user.id);
    
    const tgId = user.telegram_id;
    if (tgId && global.sendTelegramMessage) {
      // Оборачиваем отправку в телегу отдельно, чтобы проблемы с ТГ не ломали ответ сайта клиенту
      await global.sendTelegramMessage(tgId, '✅ Вы успешно зарегистрировались на сайте!').catch(e => console.error(e));
    }
    res.json({ success: true, message: 'Регистрация успешна' });
  } catch (error) {
    console.error("Ошибка регистрации:", error);
    res.status(500).json({ error: 'Внутренняя ошибка при регистрации' });
  }
});
// Стало:
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!validUsername(username) || !validPassword(password)) return res.status(400).json({ error: 'Неверные учётные данные' });
    
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !user.password_hash || !user.salt) {
      return res.status(400).json({ error: 'Неверные учётные данные' });
    }
    if (user.is_blocked) return res.status(403).json({ error: 'Аккаунт заблокирован' });
    
    const computedHashBuf = Buffer.from(hashPassword(password, user.salt), 'hex');
    const storedHashBuf = Buffer.from(user.password_hash, 'hex');

    if (computedHashBuf.length !== storedHashBuf.length || !crypto.timingSafeEqual(computedHashBuf, storedHashBuf)) {
      return res.status(400).json({ error: 'Неверные учётные данные' });
    }
    
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (user_id, token) VALUES (?, ?)').run(user.id, hashSessionToken(token));
    
    if (user.telegram_id && global.sendTelegramMessage) {
      const siteUrl = `http://${req.headers.host || 'localhost'}`;
      const keyboard = new InlineKeyboard().text('🚫 Заблокировать аккаунт (разбан @detalor)', `force_logout_${user.id}`);
      
      await global.sendTelegramMessage(
        user.telegram_id,
        `🔔 Обнаружен вход на наш сайт ${siteUrl}\nЕсли это не вы, срочно нажмите кнопку ниже!`,
        keyboard
      ).catch(e => console.error("Не удалось отправить уведомление о входе:", e));
    }
    
    res.json({ success: true, message: 'Вход выполнен', token, userId: user.id });
  } catch (error) {
    console.error("Ошибка авторизации:", error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера при входе' });
  }
});

app.post('/api/logout', authUser, (req, res) => {
  const token = req.headers.authorization.slice('Bearer '.length);
  db.prepare('DELETE FROM sessions WHERE token IN (?, ?)').run(hashSessionToken(token), token);
  res.json({ success: true });
});

app.get('/api/profile', authUser, (req, res) => {
  const user = db.prepare('SELECT id, username, telegram_id, created_at, is_blocked FROM users WHERE id = ?').get(req.userId);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  const orders = db.prepare('SELECT id, status, total_price, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
  res.json({
    id: user.id,
    username: user.username,
    telegram_id: user.telegram_id,
    telegram_username: null,
    created_at: user.created_at,
    is_blocked: user.is_blocked,
    is_admin: config.admin_usernames.includes(user.username.toLowerCase()),
    orders
  });
});

// Функция объединения дубликатов в корзине
function consolidateItems(items) {
  if (!Array.isArray(items) || items.length > 100) throw new Error('Слишком много позиций в заказе');
  const map = new Map();

  for (const item of items) {
    // 1. Проверка типов ID (защита от передачи объектов и массивов)
    if (
      (item.productId !== undefined && item.productId !== null && typeof item.productId !== 'string' && typeof item.productId !== 'number') ||
      (item.variantId !== undefined && item.variantId !== null && typeof item.variantId !== 'string' && typeof item.variantId !== 'number')
    ) {
      throw new Error('Некорректный формат ID товара или вариации');
    }

    // 2. Жесткая проверка количества ДО консолидации
    const qty = Number(item.quantity);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 10000) {
      throw new Error('Количество товара должно быть целым положительным числом (макс. 10 000)');
    }

    const pId = item.productId ? String(item.productId).trim() : 'null';
    const vId = item.variantId ? String(item.variantId).trim() : 'null';

    const key = `${pId}_${vId}`;

    if (map.has(key)) {
      map.get(key).quantity += qty;
      if (map.get(key).quantity > 10000) throw new Error('Суммарное количество товара превышает лимит');
    } else {
      map.set(key, {
        productId: item.productId,
        variantId: item.variantId,
        quantity: qty
      });
    }
  }

  return Array.from(map.values());
}

app.post('/api/orders', authUser, async (req, res) => {
  const shop = db.prepare('SELECT maintenance, maintenance_message FROM shop_settings WHERE id = 1').get();
  if (shop?.maintenance) return res.status(503).json({ error: shop.maintenance_message });
  const { items, customerInfo } = req.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Корзина пуста' });
  }

  let consolidatedItems;
  try {
    // 1. Консолидация и валидация входящих элементов
    consolidatedItems = consolidateItems(items);
  } catch (valErr) {
    return res.status(400).json({ error: valErr.message });
  }

  let orderResult;

  try {
    // 2. Объявляем транзакцию
    const processOrderTx = db.transaction(() => {
      let totalAmount = 0;
      const verifiedItems = [];

      for (const item of consolidatedItems) {
        let price = 0;
        let currentStock = null;
        let itemName = '';

        let pId = item.productId ? String(item.productId).trim() : null;
        const vId = item.variantId ? String(item.variantId).trim() : null;

        if (vId) {
          // Поиск вариации и родительского товара
          const variant = db.prepare(`
            SELECT v.*, p.name as product_title, p.price as base_price 
            FROM product_variants v 
            JOIN products p ON p.id = v.product_id 
            WHERE v.id = ? AND v.is_active = 1 AND p.is_active = 1
          `).get(vId);

          if (!variant) {
            throw new Error(`Вариация товара не найдена (ID: ${vId})`);
          }

          // Фиксируем реальный ID родительского товара
          pId = String(variant.product_id);
          price = variant.price_override ?? variant.base_price;
          currentStock = variant.stock;
          itemName = `${variant.product_title} (${variant.name})`;
        } else {
          const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(pId);

          if (!product) {
            throw new Error(`Товар не найден (ID: ${pId})`);
          }

          price = product.price;
          currentStock = product.stock;
          itemName = product.name;
        }

        // Проверка наличия на складе
        if (currentStock !== null && currentStock < item.quantity) {
          throw new Error(`Недостаточно товара "${itemName}". Доступно: ${currentStock}, запрошено: ${item.quantity}`);
        }

        totalAmount += price * item.quantity;

        // Сохраняем корректный pId
        verifiedItems.push({
          productId: pId,
          variantId: vId || null,
          quantity: item.quantity,
          price: price,
          name: itemName
        });
      }

      const minimum = Number(db.prepare('SELECT min_order FROM shop_settings WHERE id = 1').get()?.min_order || 0);
      if (totalAmount < minimum) throw new Error(`Минимальная сумма заказа: ${minimum} АР`);

      const userId = req.userId;

      // Создаем заказ
      const resOrder = db.prepare(`
        INSERT INTO orders (user_id, total_price, status)
        VALUES (?, ?, 'pending')
      `).run(userId, totalAmount);

      const orderId = resOrder.lastInsertRowid;

      // Записываем позиции заказа
      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, variant_id, name, price, quantity)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const vItem of verifiedItems) {
        insertOrderItem.run(orderId, vItem.productId, vItem.variantId, vItem.name, vItem.price, vItem.quantity);

        // Списываем остатки
        if (vItem.variantId) {
          db.prepare(`
            UPDATE product_variants 
            SET stock = stock - ? 
            WHERE id = ? AND product_id = ? AND stock IS NOT NULL
          `).run(vItem.quantity, vItem.variantId, vItem.productId);
        } else {
          db.prepare(`
            UPDATE products 
            SET stock = stock - ? 
            WHERE id = ? AND stock IS NOT NULL
          `).run(vItem.quantity, vItem.productId);
        }
      }

      return { orderId, totalAmount, verifiedItems };
    });

    // Запускаем в режиме .immediate(), чтобы исключить Race Condition при чтении stock
    orderResult = processOrderTx.immediate();

  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  // 3. Успешный ответ клиенту
  res.json({ success: true, orderId: orderResult.orderId, totalAmount: orderResult.totalAmount });

  // 4. Безопасная отправка уведомлений
  (async () => {
    try {
      const userId = req.userId;
      const user = db.prepare('SELECT username, telegram_id FROM users WHERE id = ?').get(userId);

      // --- А. Уведомление пользователю ---
      if (user && user.telegram_id && global.sendTelegramMessage) {
        const userItemsText = orderResult.verifiedItems
          .map(i => `• ${i.name} x${i.quantity} — ${i.price * i.quantity} ар.`)
          .join('\n');

        const userMessage = `🛍 <b>Ваш заказ #${orderResult.orderId} успешно создан!</b>\n\n` +
                            `📦 <b>Состав заказа:</b>\n${userItemsText}\n\n` +
                            `💰 <b>Итого:</b> ${orderResult.totalAmount} ар.\n` +
                            `⏳ Ожидайте подтверждения администратором.`;

        const userKeyboard = new InlineKeyboard()
          .text('❌ Отменить заказ', `user_cancel_order_${orderResult.orderId}`);

        await global.sendTelegramMessage(user.telegram_id, userMessage, userKeyboard);
      }

      // --- Б. Уведомление администраторам ---
      if (global.notifyAdminsNewOrder) {
        const username = user ? user.username : 'Неизвестный';
        await global.notifyAdminsNewOrder(
          orderResult.orderId,
          username,
          userId,
          orderResult.totalAmount,
          orderResult.verifiedItems
        );
      }
    } catch (noticeErr) {
      console.error('Ошибка при отправке уведомлений о заказе:', noticeErr);
    }
  })();
});

app.get('/api/orders', authUser, (req, res) => {
  try {
    const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
    
    for (const order of orders) {
      order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
    }
    
    res.json(orders);
  } catch (error) {
    console.error("Ошибка при получении заказов:", error);
    res.status(500).json({ error: 'Внутренняя ошибка сервера при загрузке заказов.' });
  }
});

// ------------------------------------------------------------
// 6. Админские API
// ------------------------------------------------------------
app.get('/api/admin/me', authAdmin, (req, res) => res.json({ success: true, userId: req.userId || null }));
app.get('/api/admin/settings', authAdmin, (req, res) => res.json(db.prepare('SELECT * FROM shop_settings WHERE id = 1').get()));
app.patch('/api/admin/settings', authAdmin, (req, res) => {
  const shopName = cleanText(req.body.shop_name, 60);
  const contact = cleanText(req.body.contact, 80);
  const message = cleanText(req.body.maintenance_message, 500);
  const maintenance = req.body.maintenance ? 1 : 0;
  const storageDays = Number(req.body.storage_days);
  const minOrder = Number(req.body.min_order);
  const lowStock = Number(req.body.low_stock_threshold);
  if (!shopName || !contact || !message || !Number.isInteger(storageDays) || storageDays < 1 || storageDays > 90 || !Number.isInteger(minOrder) || minOrder < 0 || minOrder > 1_000_000 || !Number.isInteger(lowStock) || lowStock < 0 || lowStock > 1_000_000) return res.status(400).json({ error: 'Некорректные настройки магазина' });
  db.prepare(`UPDATE shop_settings SET shop_name=?, contact=?, maintenance=?, storage_days=?, min_order=?, low_stock_threshold=?, maintenance_message=? WHERE id=1`)
    .run(shopName, contact, maintenance, storageDays, minOrder, lowStock, message);
  res.json(db.prepare('SELECT * FROM shop_settings WHERE id = 1').get());
});
app.get('/api/admin/catalog', authAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY name').all();
  for (const product of rows) product.variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY name').all(product.id);
  res.json(rows);
});
app.post('/api/admin/uploads', authAdmin, express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '1mb' }), (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 16) return res.status(400).json({ error: 'Файл изображения пуст или повреждён' });
  const mime = req.headers['content-type'];
  const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  const extension = extensions[mime];
  if (!extension) return res.status(415).json({ error: 'Разрешены PNG, JPEG и WebP' });
  const signatures = {
    png: req.body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
    jpg: req.body[0] === 0xff && req.body[1] === 0xd8,
    webp: req.body.subarray(0, 4).toString() === 'RIFF' && req.body.subarray(8, 12).toString() === 'WEBP'
  };
  if (!signatures[extension]) return res.status(400).json({ error: 'Содержимое файла не соответствует его типу' });
  const directory = path.join(__dirname, 'public', 'uploads');
  fs.mkdirSync(directory, { recursive: true });
  const filename = `${crypto.randomUUID()}.${extension}`;
  fs.writeFileSync(path.join(directory, filename), req.body, { flag: 'wx' });
  res.status(201).json({ path: `uploads/${filename}` });
});
app.get('/api/admin/products', authAdmin, (req, res) => res.json(db.prepare('SELECT * FROM products').all()));
app.patch('/api/admin/products/:id', authAdmin, (req, res) => {
  const name = cleanText(req.body.name, 80);
  const category = cleanText(req.body.category, 40);
  const image = cleanText(req.body.image, 200);
  const price = Number(req.body.price);
  const stock = Number(req.body.stock);
  const packSize = Number(req.body.pack_size);
  if (!name || !category || !Number.isInteger(price) || price < 0 || price > 1_000_000 || !Number.isInteger(stock) || stock < 0 || stock > 1_000_000 || !Number.isInteger(packSize) || packSize < 1 || packSize > 4096) {
    return res.status(400).json({ error: 'Некорректные данные товара' });
  }
  const result = db.prepare('UPDATE products SET name = ?, image = ?, price = ?, stock = ?, category = ?, pack_size = ? WHERE id = ?').run(name, image, price, stock, category, packSize, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Товар не найден' });
  res.json({ success: true });
});
app.patch('/api/admin/products/:id/price', authAdmin, (req, res) => {
  const price = Number(req.body.price);
  if (!Number.isInteger(price) || price < 0 || price > 1_000_000) return res.status(400).json({ error: 'Некорректная цена' });
  db.prepare('UPDATE products SET price = ? WHERE id = ?').run(price, req.params.id);
  res.json({ success: true });
});
app.patch('/api/admin/products/:id/stock', authAdmin, (req, res) => {
  const stock = Number(req.body.stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) return res.status(400).json({ error: 'Некорректный остаток' });
  db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(stock, req.params.id);
  res.json({ success: true });
});
app.patch('/api/admin/products/:id/toggle', authAdmin, (req, res) => {
  const product = db.prepare('SELECT is_active FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Товар не найден' });
  const newStatus = product.is_active ? 0 : 1;
  db.prepare('UPDATE products SET is_active = ? WHERE id = ?').run(newStatus, req.params.id);
  res.json({ is_active: newStatus });
});
app.post('/api/admin/products', authAdmin, (req, res) => {
  const { id, name, image, price, stock, category, pack_size } = req.body;
  const size = parseInt(pack_size, 10) || 1;
  if (!/^[a-z0-9_-]{2,80}$/i.test(String(id || '')) || !cleanText(name, 80) || !cleanText(category, 40) || !Number.isInteger(Number(price)) || Number(price) < 0 || !Number.isInteger(Number(stock)) || Number(stock) < 0 || size < 1 || size > 4096) return res.status(400).json({ error: 'Некорректные данные товара' });
  db.prepare('INSERT INTO products (id, name, image, price, stock, category, pack_size) VALUES (?,?,?,?,?,?,?)')
    .run(id, cleanText(name, 80), cleanText(image, 200), Number(price), Number(stock), cleanText(category, 40), size);
  res.json({ success: true });
});
app.delete('/api/admin/products/:id', authAdmin, (req, res) => {
  const productId = req.params.id;

  const deleteTx = db.transaction(() => {
    // 1. Удаляем варианты товара
    db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(productId);
    // 2. Удаляем сам товар
    db.prepare('DELETE FROM products WHERE id = ?').run(productId);
  });

  try {
    deleteTx();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/admin/products/:id/pack_size', authAdmin, (req, res) => {
  const packSize = parseInt(req.body.pack_size, 10);
  if (isNaN(packSize) || packSize <= 0) {
    return res.status(400).json({ error: 'Количество должно быть числом больше 0' });
  }
  
  const stmt = db.prepare('UPDATE products SET pack_size = ? WHERE id = ?');
  const info = stmt.run(packSize, req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }

  res.json({ success: true, pack_size: packSize });
});

app.get('/api/admin/products/:id/variants', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(req.params.id));
});
// Добавить новый вариант
app.post('/api/admin/variants', authAdmin, (req, res) => {
  const { id, product_id, name, stock } = req.body;
  if (!id || !product_id || !name) return res.status(400).json({ error: 'id, product_id и name обязательны' });
  // Проверяем существование товара и его категорию (должна быть books или templates)
  const product = db.prepare('SELECT category FROM products WHERE id = ?').get(product_id);
  if (!product) return res.status(404).json({ error: 'Товар не найден' });
  if (product.category !== 'books' && product.category !== 'templates') {
    return res.status(400).json({ error: 'Варианты можно добавлять только к товарам категории books или templates' });
  }
  db.prepare('INSERT INTO product_variants (id, product_id, name, stock) VALUES (?,?,?,?)').run(id, product_id, name, stock || 0);
  res.json({ success: true });
});

// Удалить вариант
app.delete('/api/admin/variants/:id', authAdmin, (req, res) => {
  const variant = db.prepare('SELECT * FROM product_variants WHERE id = ?').get(req.params.id);
  if (!variant) return res.status(404).json({ error: 'Вариант не найден' });
  db.prepare('DELETE FROM product_variants WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ИСПРАВЛЕНИЕ: Добавлен роут изменения остатка варианта, к которому обращается бот
app.patch('/api/admin/variants/:id/stock', authAdmin, (req, res) => {
  const variant = db.prepare('SELECT id FROM product_variants WHERE id = ?').get(req.params.id);
  if (!variant) return res.status(404).json({ error: 'Вариант не найден' });
  db.prepare('UPDATE product_variants SET stock = ? WHERE id = ?').run(req.body.stock, req.params.id);
  res.json({ success: true });
});
app.patch('/api/admin/variants/:id/toggle', authAdmin, (req, res) => {
  const variant = db.prepare('SELECT is_active FROM product_variants WHERE id = ?').get(req.params.id);
  if (!variant) return res.status(404).json({ error: 'Вариант не найден' });
  const next = variant.is_active ? 0 : 1;
  db.prepare('UPDATE product_variants SET is_active = ? WHERE id = ?').run(next, req.params.id);
  res.json({ is_active: next });
});

app.get('/api/admin/users', authAdmin, (req, res) => {
  res.json(db.prepare('SELECT id, username, telegram_id, is_blocked, admin_note, created_at FROM users').all());
});
app.patch('/api/admin/users/:id', authAdmin, (req, res) => {
  const blocked = req.body.is_blocked ? 1 : 0;
  const note = cleanText(req.body.admin_note, 1000);
  const result = db.prepare('UPDATE users SET is_blocked = ?, admin_note = ? WHERE id = ?').run(blocked, note, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Пользователь не найден' });
  if (blocked) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.params.id);
  res.json({ success: true, is_blocked: blocked, admin_note: note });
});
app.get('/api/admin/users/:id', authAdmin, (req, res) => {
  const user = db.prepare('SELECT id, username, telegram_id, is_blocked, created_at FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  res.json(user);
});
app.patch('/api/admin/users/:id/block', authAdmin, (req, res) => {
  const user = db.prepare('SELECT id, is_blocked FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  const newStatus = user.is_blocked ? 0 : 1;
  db.prepare('UPDATE users SET is_blocked = ? WHERE id = ?').run(newStatus, req.params.id);
  res.json({ is_blocked: newStatus });
});
app.patch('/api/admin/users/:id/password', authAdmin, (req, res) => {
  const { password } = req.body;
  if (!validPassword(password)) return res.status(400).json({ error: 'Пароль должен содержать от 10 до 128 символов' });
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
  const salt = generateSalt();
  const hash = hashPassword(password, salt);
  db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, req.params.id);
  res.json({ success: true });
});
app.delete('/api/admin/users/:id/telegram', authAdmin, (req, res) => {
  db.prepare('UPDATE users SET telegram_id = NULL WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

app.get('/api/admin/orders', authAdmin, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  for (const order of orders) order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  res.json(orders);
});

app.patch('/api/admin/orders/:id/status', authAdmin, (req, res) => {
  const orderId = req.params.id;
  const { status, cell_number } = req.body; // Принимаем cell_number если передан
  if (!['pending', 'confirmed', 'completed', 'cancelled', 'penalty_pending'].includes(status)) return res.status(400).json({ error: 'Недопустимый статус заказа' });
  if (cell_number != null && !/^\d{1,6}$/.test(String(cell_number))) return res.status(400).json({ error: 'Некорректный номер ячейки' });

  const statusTx = db.transaction(() => {
    const currentOrder = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
    if (!currentOrder) throw new Error('Заказ не найден');

    if (status === 'cancelled' && currentOrder.status !== 'cancelled') {
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
      for (const item of items) {
        updateStock(item.product_id, item.variant_id, item.quantity);
      }
    }

    // Если заказ подтверждают, записываем confirmed_at и cell_number (если передан)
    if (status === 'confirmed') {
      db.prepare(`
        UPDATE orders 
        SET status = ?, 
            confirmed_at = datetime('now'), 
            cell_number = COALESCE(?, cell_number),
            updated_at = datetime('now') 
        WHERE id = ?
      `).run(status, cell_number || null, orderId);
    } else {
      db.prepare('UPDATE orders SET status = ?, updated_at = datetime(\'now\') WHERE id = ?')
        .run(status, orderId);
    }
  });

  try {
    statusTx();
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});
// Статистика для админа
app.get('/api/admin/stats', authAdmin, (req, res) => {
  const activeProducts = db.prepare('SELECT COUNT(*) AS count FROM products WHERE is_active = 1').get().count;
  const totalOrders = db.prepare('SELECT COUNT(*) AS count FROM orders').get().count;
  const todayOrders = db.prepare("SELECT COUNT(*) AS count FROM orders WHERE date(created_at) = date('now')").get().count;
  const totalRevenue = db.prepare("SELECT COALESCE(SUM(total_price), 0) AS total FROM orders WHERE status IN ('confirmed', 'completed')").get().total;
  const periodStats = {};
  const periods = {
    today: "date(created_at) = date('now')",
    week: "created_at >= datetime('now', '-7 days')",
    month: "created_at >= datetime('now', '-30 days')",
    all: '1 = 1'
  };
  for (const [key, where] of Object.entries(periods)) {
    const row = db.prepare(`SELECT COUNT(*) count, COALESCE(SUM(CASE WHEN status IN ('confirmed','completed') THEN total_price ELSE 0 END),0) revenue FROM orders WHERE ${where}`).get();
    periodStats[key] = { orders: Number(row.count), revenue: Number(row.revenue), average: row.count ? Math.round(Number(row.revenue) / Number(row.count)) : 0 };
  }
  
  // Самые популярные товары (по количеству проданных)
  const popularItems = db.prepare(`
    SELECT oi.name, SUM(oi.quantity) as total_qty, SUM(oi.quantity * oi.price) as total_revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status IN ('confirmed', 'completed')
    GROUP BY oi.name
    ORDER BY total_qty DESC
    LIMIT 5
  `).all();

  res.json({
    activeProducts,
    totalOrders,
    todayOrders,
    totalRevenue,
    periods: periodStats,
    popularItems
  });
});

// Эндпоинт для изменения цены конкретной вариации товара
app.post('/api/admin/variants/update-price', authAdmin, (req, res) => {
  const { variantId, price } = req.body;
  
  const parsedPrice = parseInt(price, 10);
  if (!variantId || isNaN(parsedPrice) || parsedPrice < 0) {
    return res.status(400).json({ error: 'Некорректные данные (variantId или price)' });
  }

  try {
    const stmt = db.prepare('UPDATE product_variants SET price_override = ? WHERE id = ?');
    const info = stmt.run(parsedPrice, variantId);

    if (info.changes === 0) {
      return res.status(404).json({ error: 'Вариация не найдена' });
    }

    res.json({ success: true, message: `Цена вариации успешно изменена на ${parsedPrice} ар.` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера при обновлении цены вариации' });
  }
});
// ------------------------------------------------------------
// 7. SPA Fallback
// ------------------------------------------------------------
app.use('/api', (req, res) => res.status(404).json({ error: 'API-маршрут не найден' }));
app.use((err, req, res, next) => {
  console.error('Unhandled request error:', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ------------------------------------------------------------
// 8. Запуск сервера и бота
// ------------------------------------------------------------
// Пересено в функцию запуска бота, чтобы сайт запускался только если запустился и бот

// ------------------------------------------------------------
// 9. Telegram-бот
// ------------------------------------------------------------
async function startBot() {
  const bot = new Bot(config.bot_token);
  bot.catch(err => console.error('Ошибка в боте:', err));

  const isAdmin = (userId) => config.admin_ids.includes(userId);

  // Состояния
  const adminStates = new Map();
  const userStates = new Map();

  async function adminRequest(method, endpoint, body) {
    const url = `http://localhost:${PORT}${endpoint}`;
    const options = {
      method,
      headers: { 'X-Admin-Key': config.admin_api_key, 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    const res = await fetch(url, options);
    const text = await res.text();
    if (!res.ok) throw new Error(`API error ${res.status}: ${text}`);
    try { return JSON.parse(text); } catch { throw new Error(`Invalid JSON response: ${text}`); }
  }

  global.sendTelegramMessage = async (telegramId, text, keyboard = null) => {
    try {
      await bot.api.sendMessage(telegramId, text, { parse_mode: 'HTML', reply_markup: keyboard });
    } catch (e) {
      console.error(`Ошибка отправки пользователю ${telegramId}:`, e.message);
    }
  };

  global.notifyAdminsNewOrder = async (orderId, username, userId, total, items) => {
    const itemsText = items.map(i => `${i.name} x${i.quantity} - ${i.price * i.quantity} ар`).join('\n');
    const text = `🔔 <b>Новый заказ #${orderId}</b>\nОт: ${username} (ID: ${userId})\n\n${itemsText}\n\n💰 Сумма: ${total} ар`;
    const keyboard = new InlineKeyboard()
      .text('✅ Подтвердить', `confirm_order_${orderId}`)
      .text('❌ Отменить', `cancel_order_${orderId}`);
    for (const adminId of config.admin_ids) {
      await global.sendTelegramMessage(adminId, text, keyboard);
    }
  };

  // Клавиатуры
  const mainKeyboard = {
  keyboard: [
    ['📦 Товары', '🔧 Варианты'],
    ['📋 Список товаров', '📊 Заказы'],
    ['👥 Пользователи', '💸 Штрафы'], // Добавили "Штрафы"
    ['📈 Статистика', '⚙️ Резервная копия']
  ],
  resize_keyboard: true,
  persistent: true
};
  const productsKeyboard = {
    keyboard: [
      ['➕ Добавить товар', '✏️ Изменить цену'],
      ['📦 Изменить остаток', '🔢 Изменить кол-во за цену'],
      ['👁️ Скрыть/показать', '❌ Удалить товар'],
      ['🔙 Назад']
    ],
    resize_keyboard: true
  };

  const variantsKeyboard = {
    keyboard: [
      ['📋 Список вариантов', '✏️ Остаток варианта'],
      ['➕ Добавить вариант', '❌ Удалить вариант'],
      ['🔙 Назад']
    ],
    resize_keyboard: true
  };

  const usersKeyboard = {
  keyboard: [
    ['👥 Список пользователей', '🚫 Список заблокированных пользователей'],
    ['⛔ Заблокировать пользователя', '🔓 Разблокировать'],
    ['🔑 Сменить пароль', '🔗 Отвязать Telegram'],
    ['🔙 Назад']
  ],
  resize_keyboard: true
};

  const penaltiesKeyboard = {
  keyboard: [
    ['📋 Показать все штрафы', '✏️ Отредактировать штраф'],
    ['❌ Удалить штраф', '➕ Выдать штраф'],
    ['🔙 Назад']
  ],
  resize_keyboard: true
};

  // /start
  bot.command('start', async (ctx) => {
    if (isAdmin(ctx.from.id)) {
      await ctx.reply('👋 Добро пожаловать, администратор! Используйте меню.', { reply_markup: mainKeyboard });
    } else {
      await ctx.reply('🛒 Добро пожаловать в BolvanShop!\nДля регистрации введите /register <ваш_ник>\nНапример: /register steve123');
    }
  });

  bot.command('help', async (ctx) => {
    if (isAdmin(ctx.from.id)) {
        return ctx.reply("Панель администратора:\n/orders - последние 10 заказов\n/order [id] - управление заказом\n/block_user [username] - заблокировать\n/unblock_user [username] - разблокировать");
    }
    ctx.reply("Доступные команды:\n/profile - Просмотр вашего профиля и статуса привязки\n/changepassword - Инструкция по смене пароля аккаунта\n/help - Справка");
  });
  
  bot.command('profile', async (ctx) => {
      try {
          const user = db.prepare("SELECT username, is_blocked FROM users WHERE telegram_id = ?").get(ctx.from.id);
          if (!user) {
              return ctx.reply("Ваш Telegram не привязан к аккаунту на сайте. Войдите в профиль на сайте и привяжите аккаунт.");
          }
          ctx.reply(`👤 Ваш профиль:\nАккаунт: ${user.username}\nСтатус блокировки: ${user.is_blocked ? '⛔ Заблокирован' : '✅ Активен'}`);
      } catch (err) {
          ctx.reply("Ошибка загрузки профиля.");
      }
  });
  
  bot.command('changepassword', async (ctx) => {
      ctx.reply("Смена пароля производится на сайте в личном кабинете, либо вы можете воспользоваться кнопкой 'Забыли пароль' на форме входа.");
  });

  // /register
  bot.command('register', async (ctx) => {
    if (isAdmin(ctx.from.id)) return;
    const args = ctx.message.text.split(' ');
    if (args.length < 2) return ctx.reply('Укажите ник: /register <ник>');
    const username = args[1];
    if (username.length < 3) return ctx.reply('Ник должен быть не менее 3 символов');
    const existing = db.prepare('SELECT id FROM users WHERE username = ? AND password_hash IS NOT NULL').get(username);
    if (existing) return ctx.reply('Этот ник уже занят. Выберите другой.');
    const code = generateRegistrationCode(username, ctx.from.id);
    await ctx.reply(`🔐 Ваш код для регистрации: <b>${code}</b>\nВведите его на сайте вместе с ником и паролем.\nКод действителен 1 час.`, { parse_mode: 'HTML' });
  });

  // /menu
  bot.command('menu', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    await ctx.reply('Главное меню', { reply_markup: mainKeyboard });
  });

  // Команда для изменения цены вариации: /setprice <id_вариации> <цена>
bot.command("setprice", (ctx) => {
  const userId = ctx.from?.id;
  
  // Проверяем, является ли пользователь админом (функция isAdmin должна быть в вашем коде)
  if (!isAdmin(userId)) {
    return ctx.reply("❌ У вас нет прав для выполнения этой команды.");
  }

  // Получаем текст после команды и разбиваем его по пробелам
  const args = ctx.message.text.split(' ').slice(1);
  
  if (args.length < 2) {
    return ctx.reply("💡 Инструкция:\nИспользуйте: `/setprice <id_вариации> <цена>`\nПример: `/setprice mending 12`", { parse_mode: "Markdown" });
  }

  const [variantId, priceStr] = args;
  const price = parseInt(priceStr, 10);

  // Валидация цены
  if (isNaN(price) || price < 0) {
    return ctx.reply("❌ Ошибка: Цена должна быть положительным числом.");
  }

  try {
    // Обновляем цену вариации в базе данных
    const stmt = db.prepare('UPDATE product_variants SET price_override = ? WHERE id = ?');
    const info = stmt.run(price, variantId);

    if (info.changes === 0) {
      return ctx.reply(`❌ Вариация с ID \`${variantId}\` не найдена в базе данных.`, { parse_mode: "Markdown" });
    }

    return ctx.reply(`✅ Цена для вариации \`${variantId}\` успешно изменена на **${price} ар**.`, { parse_mode: "Markdown" });
  } catch (err) {
    console.error("Ошибка при смене цены через бота:", err);
    return ctx.reply("❌ Произошла внутренняя ошибка сервера при обновлении цены.");
  }
});

  // Кнопки главного меню
  bot.hears('📦 Товары', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Управление товарами:', { reply_markup: productsKeyboard }); });
  bot.hears('🔧 Варианты', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Управление вариантами:', { reply_markup: variantsKeyboard }); });
  bot.hears('👥 Пользователи', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Управление пользователями:', { reply_markup: usersKeyboard }); });
  bot.hears('🔙 Назад', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Главное меню', { reply_markup: mainKeyboard }); });
    // Список всех товаров (кнопка «📋 Список товаров»)
  bot.hears('📋 Список товаров', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    await ctx.reply('Загружаю список...');
    const products = await adminRequest('GET', '/api/admin/products');
    if (!Array.isArray(products) || products.length === 0) {
      return ctx.reply('В базе пока нет товаров.');
    }
    let text = '<b>Список товаров:</b>\n\n';
    products.forEach(p => {
      const active = p.is_active ? '✅' : '❌';
      const packSize = p.pack_size || 1;
      const unitName = packSize === 64 ? 'стаков' : (packSize > 1 ? `пачек (по ${packSize}шт)` : 'шт');

      text += `<b>${p.name}</b> (${p.id})\n`;
      text += `Категория: ${p.category}\n`;
      text += `Цена: ${p.price} ар (за ${packSize} шт)\n`;
      text += `Остаток: ${p.stock} ${unitName}\n`;
      text += `Активен: ${active}\n`;
      if (p.category === 'books' || p.category === 'templates') {
        const variants = db.prepare('SELECT COUNT(*) AS count FROM product_variants WHERE product_id = ?').get(p.id);
        text += `Вариантов: ${variants.count}\n`;
      }
      text += '――――――――――\n';
    });
    const chunks = [];
    let current = '';
    for (const line of text.split('\n')) {
      if ((current + line).length > 3900) {
        chunks.push(current);
        current = line;
      } else {
        current += line + '\n';
      }
    }
    if (current) chunks.push(current);
    for (const chunk of chunks) {
      await ctx.reply(chunk, { parse_mode: 'HTML' });
    }
  });

  // Подменю Товары/Варианты/Пользователи – подсказки
  bot.hears('➕ Добавить товар', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    adminStates.set(ctx.from.id, { step: 'add_product_id' });
    await ctx.reply('Введите уникальный ID товара (латиница, без пробелов):');
  });
  bot.hears('✏️ Изменить цену', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите: /edit_price id новая_цена'); });
  bot.hears('📦 Изменить остаток', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите: /set_stock id новый_остаток'); });
  bot.hears('🔢 Изменить кол-во за цену', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    await ctx.reply('Введите команду:\n`/set_pack_size <id_товара> <количество>`\n\nПример: `/set_pack_size powder 64`', { parse_mode: 'Markdown' });
  });
  bot.hears('👁️ Скрыть/показать', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите: /toggle_product id'); });
  bot.hears('❌ Удалить товар', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите: /delete_product id'); });
  bot.hears('📋 Список вариантов', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите: /variants product_id'); });
  bot.hears('✏️ Остаток варианта', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите: /variant_stock variant_id новый_остаток'); });
    // ---- Диалог добавления варианта ----
  bot.hears('➕ Добавить вариант', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    adminStates.set(ctx.from.id, { step: 'add_variant_product_id' });
    await ctx.reply('Введите ID товара, к которому добавляем вариант (например, enchanted_book):');
  });

  // ---- Диалог удаления варианта ----
  bot.hears('❌ Удалить вариант', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    adminStates.set(ctx.from.id, { step: 'delete_variant_id' });
    await ctx.reply('Введите ID варианта, который нужно удалить:');
  });
  bot.hears('👥 Список пользователей', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const users = db.prepare('SELECT id, username, telegram_id, is_blocked FROM users').all();
    if (users.length === 0) return ctx.reply('Нет зарегистрированных пользователей.');
    let text = '<b>Пользователи:</b>\n\n';
    users.forEach(u => text += `ID: ${u.id}\nНик: ${u.username}\nTelegram ID: ${u.telegram_id || 'нет'}\nСтатус: ${u.is_blocked ? '❌ Заблокирован' : '✅ Активен'}\n――――――\n`);
    await ctx.reply(text, { parse_mode: 'HTML' });
  });
  bot.hears('🚫 Заблокировать', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите /block_user <id>'); });
  bot.hears('🔓 Разблокировать', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите /unblock_user <id>'); });
  bot.hears('🔑 Сменить пароль', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите /change_password <id> <новый_пароль>'); });
  bot.hears('🔗 Отвязать Telegram', async (ctx) => { if (!isAdmin(ctx.from.id)) return; await ctx.reply('Введите /unlink_telegram <id>'); });
  // ===== РАЗДЕЛ ЗАКАЗОВ (с фильтрацией по статусам) =====
const orderStatuses = {
  all: 'Все',
  pending: '🕒 Ожидают',
  confirmed: '✅ Подтверждённые',
  cancelled: '❌ Отменённые',
  completed: '🏁 Завершённые',
  penalty_pending: '⚠️ Штраф'
};

bot.hears('📊 Заказы', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  await sendOrdersList(ctx, 1, 'all');
});
bot.hears('📈 Статистика', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  try {
    const stats = await adminRequest('GET', '/api/admin/stats');
    let text = '<b>📈 Статистика магазина</b>\n\n';
    text += `📦 Активных товаров: ${stats.activeProducts}\n`;
    text += `📋 Всего заказов: ${stats.totalOrders}\n`;
    text += `📅 Заказов сегодня: ${stats.todayOrders}\n`;
    text += `💰 Общая выручка: ${stats.totalRevenue} ар\n\n`;
    
    if (stats.popularItems && stats.popularItems.length > 0) {
      text += '<b>🏆 Популярные товары:</b>\n';
      stats.popularItems.forEach((item, index) => {
        text += `${index + 1}. ${item.name} – продано ${item.total_qty} шт (${item.total_revenue} ар)\n`;
      });
    } else {
      text += 'Нет данных о продажах.';
    }
    
    await ctx.reply(text, { parse_mode: 'HTML' });
  } catch (e) {
    console.error('Ошибка получения статистики:', e);
    await ctx.reply('Не удалось загрузить статистику.');
  }
});

// Открытие меню штрафов
bot.hears('💸 Штрафы', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  await ctx.reply('Управление штрафами:', { reply_markup: penaltiesKeyboard });
});

// 1. Показать все штрафы
bot.hears('📋 Показать все штрафы', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  const list = db.prepare(`
    SELECT p.id, u.username, p.amount, p.reason, p.created_at 
    FROM penalties p 
    JOIN users u ON p.user_id = u.id 
    ORDER BY p.created_at DESC
  `).all();

  if (list.length === 0) return ctx.reply('Штрафов нет.');

  let text = '<b>📋 Список штрафов:</b>\n\n';
  list.forEach(p => {
    text += `ID штрафа: <b>${p.id}</b>\nПользователь: ${p.username}\nСумма: ${p.amount} ар\nПричина: ${p.reason || 'не указана'}\nДата: ${p.created_at}\n――――――――――\n`;
  });
  await ctx.reply(text, { parse_mode: 'HTML' });
});

// 2. Выдать штраф (запуск диалога)
bot.hears('➕ Выдать штраф', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  adminStates.set(ctx.from.id, { step: 'penalty_give_username' });
  await ctx.reply('Введите никнейм пользователя, которому нужно выдать штраф:');
});

// 3. Отредактировать штраф (запуск диалога)
bot.hears('✏️ Отредактировать штраф', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  adminStates.set(ctx.from.id, { step: 'penalty_edit_id' });
  await ctx.reply('Введите ID штрафа, который хотите отредактировать:');
});

// 4. Удалить штраф (запуск диалога)
bot.hears('❌ Удалить штраф', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  adminStates.set(ctx.from.id, { step: 'penalty_delete_id' });
  await ctx.reply('Введите ID штрафа для удаления:');
});

// Список заблокированных пользователей
bot.hears('🚫 Список заблокированных пользователей', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  const list = db.prepare(`
    SELECT b.id, u.username, u.telegram_id, b.reason, b.blocked_at 
    FROM user_blocks b 
    JOIN users u ON b.user_id = u.id 
    ORDER BY b.blocked_at DESC
  `).all();

  if (list.length === 0) return ctx.reply('Заблокированных пользователей нет.');

  let text = '<b>⛔ Список заблокированных пользователей:</b>\n\n';
  list.forEach(b => {
    text += `Ник: <b>${b.username}</b> (TG ID: ${b.telegram_id || 'нет'})\nПричина: ${b.reason}\nДата: ${b.blocked_at}\n――――――――――\n`;
  });
  await ctx.reply(text, { parse_mode: 'HTML' });
});

// Заблокировать пользователя (выбор из списка через интерактивное диалоговое состояние)
bot.hears('⛔ Заблокировать пользователя', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  const activeUsers = db.prepare('SELECT id, username FROM users WHERE is_blocked = 0').all();
  if (activeUsers.length === 0) return ctx.reply('Нет активных пользователей для блокировки.');

  let text = 'Выберите или введите никнейм пользователя из списка:\n\n';
  activeUsers.forEach(u => text += `- <code>${u.username}</code>\n`);

  adminStates.set(ctx.from.id, { step: 'block_user_select' });
  await ctx.reply(text, { parse_mode: 'HTML' });
});

bot.command('orders', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;
  const args = ctx.message.text.split(' ');
  let page = 1, status = 'all';
  if (args[1] && !isNaN(args[1])) page = parseInt(args[1]);
  if (args[2] && orderStatuses[args[2]]) status = args[2];
  await sendOrdersList(ctx, page, status);
});

async function sendOrdersList(ctx, page = 1, status = 'all') {
  const perPage = 5;
  const offset = (page - 1) * perPage;

  let whereClause = '';
  const params = [];
  if (status !== 'all') {
    whereClause = 'WHERE o.status = ?';
    params.push(status);
  }

  const orders = db.prepare(`
    SELECT o.*, u.username
    FROM orders o
    JOIN users u ON o.user_id = u.id
    ${whereClause}
    ORDER BY o.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, perPage, offset);

  const countRow = db.prepare(`
    SELECT COUNT(*) as count FROM orders o
    ${whereClause}
  `).get(...params);
  const totalOrders = countRow.count;
  const totalPages = Math.ceil(totalOrders / perPage);

  if (orders.length === 0) {
    const keyboard = buildStatusFilterKeyboard(1, status, 1);
    return ctx.reply(`Нет заказов со статусом «${orderStatuses[status]}».`, { reply_markup: keyboard });
  }

  let text = `<b>📊 Заказы (стр. ${page}/${totalPages}) – ${orderStatuses[status]}</b>\n\n`;
  orders.forEach(o => {
  o.status_ru =
    STATUS_RU[o.status] || o.status;
    const statusEmoji = {
      pending: '🕒',
      confirmed: '✅',
      cancelled: '❌',
      completed: '🏁',
      penalty_pending: '⚠️'
    }[o.status] || '❓';
    text += `🔹 <b>#${o.id}</b> ${statusEmoji}\n`;
    text += `👤 ${o.username} | 💰 ${o.total_price} ар\n`;
    text += `📅 ${o.created_at}\n`;
    text += `⚙️ Статус: ${STATUS_RU[o.status] || o.status}\n`;
    text += `――――――――――\n`;
  });

  const keyboard = buildStatusFilterKeyboard(page, status, totalPages);
  await ctx.reply(text, { parse_mode: 'HTML', reply_markup: keyboard });
}

function buildStatusFilterKeyboard(page, currentStatus, totalPages) {
  const keyboard = new InlineKeyboard();

  // Первый ряд: фильтры статусов
  const statusKeys = Object.keys(orderStatuses);
  const row = [];
  for (const s of statusKeys) {
    const label = (s === currentStatus ? '✅ ' : '') + orderStatuses[s];
    row.push({ text: label, callback_data: `orders_filter_${s}_1` });
  }
  keyboard.row(...row);

  // Второй ряд: пагинация
  const pageRow = [];
  if (page > 1) pageRow.push({ text: '◀️ Назад', callback_data: `orders_filter_${currentStatus}_${page - 1}` });
  pageRow.push({ text: `${page}/${totalPages}`, callback_data: 'ignore' });
  if (page < totalPages) pageRow.push({ text: '▶️ Вперёд', callback_data: `orders_filter_${currentStatus}_${page + 1}` });
  keyboard.row(...pageRow);

  return keyboard;
}

// Callback для фильтрации и пагинации
bot.callbackQuery(/^orders_filter_(.+)_(\d+)$/, async (ctx) => {
  if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
  const status = ctx.match[1];
  const page = parseInt(ctx.match[2]);
  if (!orderStatuses[status]) return ctx.answerCallbackQuery('Неверный статус');
  
  await ctx.answerCallbackQuery({ text: 'Загружаю...' });
  await sendOrdersList(ctx, page, status);
});
  bot.callbackQuery('add_product_confirm_yes', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    const state = adminStates.get(ctx.from.id);
    if (!state || state.step !== 'add_product_confirm') {
      return ctx.answerCallbackQuery('Диалог не активен.');
    }
    const res = await adminRequest('POST', '/api/admin/products', {
      id: state.id,
      name: state.name,
      image: state.image,
      price: state.price,
      stock: state.stock,
      pack_size: state.pack_size,
      category: state.category
    });
    if (res.success) {
      await ctx.editMessageText(`✅ Товар "${state.name}" добавлен на сайт!`);
    } else {
      await ctx.editMessageText(`❌ Ошибка: ${JSON.stringify(res)}`);
    }
    adminStates.delete(ctx.from.id);
  });

  bot.callbackQuery('add_product_confirm_no', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    adminStates.delete(ctx.from.id);
    await ctx.editMessageText('❌ Добавление отменено.');
  });

    bot.callbackQuery('add_variant_confirm_yes', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    const state = adminStates.get(ctx.from.id);
    if (!state || state.step !== 'add_variant_confirm') {
      return ctx.answerCallbackQuery('Диалог не активен.');
    }
    const res = await adminRequest('POST', '/api/admin/variants', {
      id: state.variantId,
      product_id: state.product_id,
      name: state.variantName,
      stock: state.variantStock
    });
    if (res.success) {
      await ctx.editMessageText(`✅ Вариант "${state.variantName}" добавлен.`);
    } else {
      await ctx.editMessageText(`❌ Ошибка: ${JSON.stringify(res)}`);
    }
    adminStates.delete(ctx.from.id);
  });

  bot.callbackQuery('add_variant_confirm_no', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    adminStates.delete(ctx.from.id);
    await ctx.editMessageText('❌ Добавление варианта отменено.');
  });

  bot.callbackQuery('delete_variant_confirm_yes', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    const state = adminStates.get(ctx.from.id);
    if (!state || state.step !== 'delete_variant_confirm') {
      return ctx.answerCallbackQuery('Диалог не активен.');
    }
    const res = await adminRequest('DELETE', `/api/admin/variants/${state.deleteVariantId}`);
    if (res.success) {
      await ctx.editMessageText(`✅ Вариант "${state.deleteVariantName}" удалён.`);
    } else {
      await ctx.editMessageText(`❌ Ошибка: ${JSON.stringify(res)}`);
    }
    adminStates.delete(ctx.from.id);
  });

  bot.callbackQuery('delete_variant_confirm_no', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    adminStates.delete(ctx.from.id);
    await ctx.editMessageText('❌ Удаление варианта отменено.');
  });
// Просмотр деталей заказа
bot.command('order', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;

  const args = ctx.message.text.split(' ');
  const orderId = parseInt(args[1], 10);

  if (isNaN(orderId) || orderId <= 0) {
    return ctx.reply('Укажите корректный ID заказа: /order 123');
  }

  try {
    const order = db.prepare('SELECT o.*, u.username FROM orders o JOIN users u ON o.user_id = u.id WHERE o.id = ?').get(orderId);
    if (!order) return ctx.reply('Заказ не найден.');
    
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

    let text = `<b>Заказ #${order.id}</b>\n`;
    text += `👤 ${order.username} (ID: ${order.user_id})\n`;
    text += `📅 ${order.created_at}\n`;
    text += `Статус: ${STATUS_RU[order.status] || order.status}\n`;
    if (order.cell_number) text += `📦 Ячейка: ${order.cell_number}\n`;
    if (order.cancel_reason) text += `📝 Причина отмены: ${order.cancel_reason}\n`;
    if (order.penalty_percent) text += `💸 Штраф: ${order.penalty_percent}%\n`;
    text += `💰 Сумма: ${order.total_price} ар\n\n`;
    text += `<b>Товары:</b>\n`;
    
    items.forEach(i => {
      text += `- ${i.name} x${i.quantity} = ${(i.price * i.quantity)} ар\n`;
    });

    // Замена синтаксиса на InlineKeyboard от gramY
    let keyboard = null;
    // Кнопки управления (Подтвердить/Отменить) показываются ТОЛЬКО если заказ в ожидании (pending)
    if (order.status === 'pending') {
      keyboard = new InlineKeyboard()
        .text('✅ Подтвердить', `confirm_order_${order.id}`)
        .text('❌ Отменить', `cancel_order_${order.id}`);
    } else if (order.status === 'confirmed') {
      // Если админ уже подтвердил, он может только принудительно отменить его при необходимости
      keyboard = new InlineKeyboard()
        .text('❌ Отменить подтвержденный', `cancel_order_${order.id}`);
    }

    if (keyboard) {
      await ctx.reply(text, { parse_mode: 'HTML', reply_markup: keyboard });
    } else {
      await ctx.reply(text, { parse_mode: 'HTML' });
    }
  } catch (err) {
    console.error("Ошибка в команде /order:", err);
    ctx.reply("Произошла ошибка при обработке запроса заказа.");
  }
});
  bot.hears('⚙️ Резервная копия', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    try {
      const filePath = path.join(__dirname, 'database.db');
      const timestamp = new Date().toLocaleString();
      await ctx.replyWithDocument(
        new InputFile(filePath, 'database.db'),
        { caption: `📦 Резервная копия базы данных\n🕒 ${timestamp}` }
      );
    } catch (e) {
      console.error('Ошибка отправки backup:', e);
      await ctx.reply('Ошибка при создании резервной копии.');
    }
  });

  // Админские команды управления пользователями
bot.command('block_user', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const args = ctx.message.text.split(' ');
    const input = args[1];
    if (!input) return ctx.reply("❌ Укажите ID или никнейм пользователя: /block_user username");

    const cleanInput = input.replace('@', '');

    const result = db.prepare(`
      UPDATE users 
      SET is_blocked = 1 
      WHERE id = ? OR telegram_id = ? OR username = ?
    `).run(cleanInput, cleanInput, cleanInput);

    if (result.changes > 0) {
      ctx.reply(`✅ Пользователь ${input} успешно заблокирован.`);
    } else {
      ctx.reply(`❌ Пользователь "${input}" не найден в базе данных.`);
    }
  });

bot.command('unblock_user', async (ctx) => {
  if (!isAdmin(ctx.from.id)) return;

  const args = ctx.message.text.split(' ');
  const input = args[1]; // Это может быть ID или @username

  if (!input) {
    return ctx.reply("❌ Укажите ID или никнейм пользователя:\n/unblock_user 1\n/unblock_user @username");
  }

  // Очищаем от символа @, если передан никнейм
  const cleanInput = input.replace('@', '');

  // Выполняем SQL-запрос только по существующей колонке is_blocked
  const result = db.prepare(`
    UPDATE users 
    SET is_blocked = 0
    WHERE id = ? OR telegram_id = ? OR username = ?
  `).run(cleanInput, cleanInput, cleanInput);

  // Проверяем, изменилась ли хоть одна строка в базе данных
  if (result.changes > 0) {
    ctx.reply(`✅ Пользователь ${input} успешно разблокирован.`);
  } else {
    ctx.reply(`❌ Пользователь "${input}" не найден в базе данных.`);
  }
});

  bot.command('change_password', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const [idStr, ...passwordParts] = ctx.message.text.split(' ').slice(1);
    const id = parseInt(idStr);
    if (isNaN(id) || passwordParts.length === 0) return ctx.reply('❌ Формат: /change_password <id> <новый_пароль>');
    const password = passwordParts.join(' ');
    const res = await adminRequest('PATCH', `/api/admin/users/${id}/password`, { password });
    await ctx.reply(JSON.stringify(res));
  });

  bot.command('unlink_telegram', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const id = parseInt(ctx.message.text.split(' ')[1]);
    if (isNaN(id)) return ctx.reply('❌ ID пользователя должен быть числом! Формат: /unlink_telegram <id>');
    const res = await adminRequest('DELETE', `/api/admin/users/${id}/telegram`);
    await ctx.reply(JSON.stringify(res));
  });

  // Команды управления товарами
  bot.command('add_product', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const args = ctx.message.text.split(' ').slice(1);
    if (args.length < 6) return ctx.reply('❌ Формат: /add_product id Название image_url цена остаток категория');
    const [id, ...rest] = args;
    const name = rest.slice(0, -4).join(' ');
    const image = rest[rest.length - 4];
    const price = parseInt(rest[rest.length - 3]);
    const stock = parseInt(rest[rest.length - 2]);
    const category = rest[rest.length - 1];
    if (isNaN(price) || isNaN(stock)) return ctx.reply('❌ Цена и остаток должны быть числами!');
    const res = await adminRequest('POST', '/api/admin/products', { id, name, image, price, stock, pack_size, category });
    await ctx.reply(JSON.stringify(res));
  });

  bot.command('edit_price', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const [id, priceStr] = ctx.message.text.split(' ').slice(1);
    if (!id) return ctx.reply('❌ Укажите id товара! Формат: /edit_price <id> <цена>');
    const price = parseInt(priceStr);
    if (isNaN(price)) return ctx.reply('❌ Цена должна быть числом!');
    const res = await adminRequest('PATCH', `/api/admin/products/${id}/price`, { price });
    await ctx.reply(JSON.stringify(res));
  });

  bot.command('set_pack_size', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const [id, packSizeStr] = ctx.message.text.split(' ').slice(1);
    if (!id || !packSizeStr) {
      return ctx.reply('❌ Формат: /set_pack_size <id_товара> <количество_штук>');
    }
    const pack_size = parseInt(packSizeStr, 10);
    if (isNaN(pack_size) || pack_size <= 0) {
      return ctx.reply('❌ Количество должно быть положительным числом больше 0!');
    }
    try {
      const res = await adminRequest('PATCH', `/api/admin/products/${id}/pack_size`, { pack_size });
      if (res.success) {
        await ctx.reply(`✅ Количество штук за цену для товара \`${id}\` изменено на **${pack_size} шт.**`, { parse_mode: 'Markdown' });
      } else {
        await ctx.reply(`❌ Ошибка: ${JSON.stringify(res)}`);
      }
    } catch (e) {
      await ctx.reply(`❌ Ошибка запроса: ${e.message}`);
    }
  });

  bot.command('set_stock', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const [id, stockStr] = ctx.message.text.split(' ').slice(1);
    if (!id) return ctx.reply('❌ Укажите id товара! Формат: /set_stock <id> <остаток>');
    const stock = parseInt(stockStr);
    if (isNaN(stock)) return ctx.reply('❌ Остаток должен быть числом!');
    const res = await adminRequest('PATCH', `/api/admin/products/${id}/stock`, { stock });
    await ctx.reply(JSON.stringify(res));
  });

  bot.command('toggle_product', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('❌ Укажите id товара! Формат: /toggle_product <id>');
    const res = await adminRequest('PATCH', `/api/admin/products/${id}/toggle`);
    await ctx.reply(JSON.stringify(res));
  });

  bot.command('delete_product', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const id = ctx.message.text.split(' ')[1];
    if (!id) return ctx.reply('❌ Укажите id товара! Формат: /delete_product <id>');
    const res = await adminRequest('DELETE', `/api/admin/products/${id}`);
    await ctx.reply(JSON.stringify(res));
  });

  // Варианты
  bot.command('variants', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const productId = ctx.message.text.split(' ')[1];
    if (!productId) return ctx.reply('❌ Формат: /variants product_id');
    const variants = await adminRequest('GET', `/api/admin/products/${productId}/variants`);
    if (!Array.isArray(variants) || variants.length === 0) return ctx.reply(`Для товара "${productId}" нет вариантов.`);
    let text = `<b>Варианты товара ${productId}:</b>\n\n`;
    variants.forEach(v => {
      text += `<b>${v.name}</b> (${v.id})\nОстаток: ${v.stock}\n`;
      if (v.price_override) text += `Цена: ${v.price_override} ар\n`;
      text += '――――――\n';
    });
    await ctx.reply(text, { parse_mode: 'HTML' });
  });

  bot.command('variant_stock', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const [variantId, stockStr] = ctx.message.text.split(' ').slice(1);
    if (!variantId) return ctx.reply('❌ Укажите variant_id! Формат: /variant_stock variant_id новый_остаток');
    const stock = parseInt(stockStr);
    if (isNaN(stock)) return ctx.reply('❌ Новый остаток должен быть числом!');
    const res = await adminRequest('PATCH', `/api/admin/variants/${variantId}/stock`, { stock });
    await ctx.reply(JSON.stringify(res));
  });

  // Резервное копирование базы данных
  bot.command('backup', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    try {
      const filePath = path.join(__dirname, 'database.db');
      const timestamp = new Date().toLocaleString();
      await ctx.replyWithDocument(
        new InputFile(filePath, 'database.db'),
        { caption: `📦 Резервная копия базы данных\n🕒 ${timestamp}` }
      );
    } catch (e) {
      console.error('Ошибка отправки backup:', e);
      await ctx.reply('❌ Ошибка при создании резервной копии.');
    }
  });

  bot.command('stats', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    try {
      const stats = await adminRequest('GET', '/api/admin/stats');
      let text = '<b>📈 Статистика магазина</b>\n\n';
      text += `📦 Активных товаров: ${stats.activeProducts}\n`;
      text += `📋 Всего заказов: ${stats.totalOrders}\n`;
      text += `📅 Заказов сегодня: ${stats.todayOrders}\n`;
      text += `💰 Общая выручка: ${stats.totalRevenue} ар\n\n`;
      
      if (stats.popularItems && stats.popularItems.length > 0) {
        text += '<b>🏆 Популярные товары:</b>\n';
        stats.popularItems.forEach((item, index) => {
          text += `${index + 1}. ${item.name} – продано ${item.total_qty} шт (${item.total_revenue} ар)\n`;
        });
      } else {
        text += 'Нет данных о продажах.';
      }
      
      await ctx.reply(text, { parse_mode: 'HTML' });
    } catch (e) {
      console.error('Ошибка получения статистики:', e);
      await ctx.reply('❌ Не удалось загрузить статистику.');
    }
  });

  // Callback-обработчики
  bot.callbackQuery(/^confirm_order_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    const orderId = parseInt(ctx.match[1]);
    adminStates.set(ctx.from.id, { orderId, step: 'select_cell' });
    await ctx.editMessageReplyMarkup(undefined);
    await ctx.reply('Введите номер ячейки (от 1 до 30):');
  });

  bot.callbackQuery(/^cancel_order_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    const orderId = parseInt(ctx.match[1]);
    adminStates.set(ctx.from.id, { orderId, step: 'cancel_reason' });
    await ctx.editMessageReplyMarkup(undefined);
    await ctx.reply('Введите причину отмены:');
  });

  bot.callbackQuery(/^pickup_order_(\d+)$/, async (ctx) => {
    const orderId = parseInt(ctx.match[1]);
    const order = db.prepare('SELECT user_id, status FROM orders WHERE id = ?').get(orderId);
    if (!order) return ctx.answerCallbackQuery('Заказ не найден');
    const user = db.prepare('SELECT telegram_id FROM users WHERE id = ?').get(order.user_id);
    if (!user || user.telegram_id !== ctx.from.id) return ctx.answerCallbackQuery('Не ваш заказ');
    if (order.status !== 'confirmed') return ctx.answerCallbackQuery('Заказ не в статусе ожидания');
    
    const res = await adminRequest('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'completed' });
    
    if (res.success) {
        await ctx.editMessageText('✅ Заказ получен. Спасибо!');
        
        // Получаем информацию о заказе для уведомления админов
        const orderInfo = db.prepare('SELECT total_price, user_id FROM orders WHERE id = ?').get(orderId);
        const userInfo = db.prepare('SELECT username FROM users WHERE id = ?').get(orderInfo.user_id);
        
        // Уведомляем всех администраторов
        for (const adminId of config.admin_ids) {
            await global.sendTelegramMessage(
                adminId,
                `✅ Пользователь <b>${userInfo?.username || 'Неизвестный'}</b> забрал заказ #${orderId}.\nСумма заказа: <b>${orderInfo.total_price} ар</b>`
            );
        }
    } else {
        await ctx.answerCallbackQuery('Ошибка при обновлении статуса');
    }
});

  bot.callbackQuery(/^user_cancel_order_(\d+)$/, async (ctx) => {
    const orderId = parseInt(ctx.match[1]);

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return ctx.answerCallbackQuery('Заказ не найден');

    const user = db.prepare('SELECT telegram_id, username FROM users WHERE id = ?').get(order.user_id);
    if (!user || user.telegram_id !== ctx.from.id) return ctx.answerCallbackQuery('Не ваш заказ');
    
    if (order.status === 'completed') {
      return ctx.answerCallbackQuery('❌ Выполненный заказ нельзя отменить!');
    }
    if (order.status === 'cancelled') {
      return ctx.answerCallbackQuery('Заказ уже отменён');
    }

    // ==== ИСПРАВЛЕНИЕ: Если заказ уже подтвержден админом, то ВСЕГДА штраф ====
    if (order.status === 'confirmed') {
      const penaltyAmount = Math.ceil(order.total_price * 0.10);
      const confirmKeyboard = new InlineKeyboard()
        .text('Да, отменить', `user_penalty_confirm_yes_${orderId}`)
        .text('Нет, оставить', `user_penalty_confirm_no_${orderId}`);

      await ctx.reply(
        `⚠️ Администратор уже подтвердил ваш заказ. При отмене вам будет назначен штраф 10% (${penaltyAmount} ар). Вы уверены, что хотите отменить?`,
        { reply_markup: confirmKeyboard }
      );
      await ctx.answerCallbackQuery();
      return;
    }
    // ======================================================================

    const createdAt = new Date(order.created_at);
    const ageMs = Date.now() - createdAt.getTime();

    // Бесплатная отмена в течение 1 часа (только если статус pending)
    if (ageMs <= 60 * 60 * 1000) {
      const res = await adminRequest('PATCH', `/api/admin/orders/${orderId}/status`, {
        status: 'cancelled',
        cancel_reason: 'Отменён пользователем (бесплатно в течение часа)',
        penalty_percent: 0
      });
      if (res.success) {
        await ctx.editMessageText('✅ Заказ успешно отменён без штрафа.');
        
        // ==== ИСПРАВЛЕНИЕ: Уведомляем админов и убираем кнопки из их сообщений ====
        for (const adminId of config.admin_ids) {
          await global.sendTelegramMessage(
            adminId, 
            `❌ Пользователь <b>${user.username}</b> отменил заказ #${orderId} (бесплатно в течение часа).`
          );
        }
        // ======================================================================
      } else {
        await ctx.answerCallbackQuery('Ошибка отмены заказа.');
      }
      return;
    }

    // Если прошло больше 1 часа
    const penaltyAmount = Math.floor(order.total_price * 0.10);
    const confirmKeyboard = new InlineKeyboard()
      .text('Да, отменить', `user_penalty_confirm_yes_${orderId}`)
      .text('Нет, оставить', `user_penalty_confirm_no_${orderId}`);

    await ctx.reply(
      `⚠️ С момента создания заказа прошло больше 1 часа. При отмене вам будет назначен штраф 10% (${penaltyAmount} ар). Вы уверены, что хотите отменить?`,
      { reply_markup: confirmKeyboard }
    );
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^user_penalty_confirm_yes_(\d+)$/, async (ctx) => {
    const orderId = parseInt(ctx.match[1]);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) return ctx.answerCallbackQuery('Заказ не найден');
    
    const user = db.prepare('SELECT telegram_id, username FROM users WHERE id = ?').get(order.user_id);
    if (!user || user.telegram_id !== ctx.from.id) return ctx.answerCallbackQuery('Нет доступа');
    if (order.status === 'completed' || order.status === 'cancelled') return ctx.editMessageText('Заказ уже завершен или отменен.');

    const penaltyAmount = Math.floor(order.total_price * 0.10);

    const res = await adminRequest('PATCH', `/api/admin/orders/${orderId}/status`, {
      status: 'cancelled',
      cancel_reason: order.status === 'confirmed' ? 'Отмена пользователем после подтверждения админом' : 'Отмена пользователем со штрафом 10%',
      penalty_percent: 10
    });

    if (res.success) {
      await ctx.editMessageText(`📋 Заказ #${orderId} отменён.\n⚠️ Вам выдан штраф ${penaltyAmount} ар.`);
      
      // ==== ИСПРАВЛЕНИЕ: Уведомление администраторам с фиксацией отмены ====
      for (const adminId of config.admin_ids) {
        await global.sendTelegramMessage(
          adminId, 
          `❌ Пользователь <b>${user.username}</b> (ID TG: <code>${ctx.from.id}</code>) отменил заказ #${orderId}.\n⚠️ Назначен штраф за отмену: <b>${penaltyAmount} ар</b>`
        );
      }
      // ======================================================================
    } else {
      await ctx.editMessageText('Произошла ошибка при отмене заказа.');
    }
  });

  bot.callbackQuery(/^user_penalty_confirm_no_(\d+)$/, async (ctx) => {
    await ctx.editMessageText('❌ Отмена заказа отменена. Ваш заказ остаётся активным.');
  });

  bot.callbackQuery(/^force_logout_(\d+)$/, async (ctx) => {
  const userId = parseInt(ctx.match[1]);
  // Проверяем, что запрос именно от того пользователя (по telegram_id)
  const user = db.prepare(
  'SELECT username, telegram_id, is_blocked FROM users WHERE id = ?'
).get(userId);
  if (!user || user.telegram_id !== ctx.from.id) {
    return ctx.answerCallbackQuery('Не ваш аккаунт');
  }
  // Блокируем аккаунт
  db.prepare('UPDATE users SET is_blocked = 1 WHERE id = ?').run(userId);
  // Завершаем все сессии
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  await ctx.editMessageText('🚫 Ваш аккаунт заблокирован. Обратитесь к администратору для разблокировки.');
  // Уведомляем админов
  for (const adminId of config.admin_ids) {
    await global.sendTelegramMessage(adminId, `⚠️ Пользователь ${user.username} (ID: ${userId}) заблокировал аккаунт через кнопку выхода.`);
  }
});

  bot.callbackQuery(/^confirm_yes_(\d+)_(\d+)$/, async (ctx) => {
    const orderId = parseInt(ctx.match[1]);
    const cell = parseInt(ctx.match[2]);
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    const res = await adminRequest('PATCH', `/api/admin/orders/${orderId}/status`, { status: 'confirmed', cell_number: cell });
    if (res.success) {
      await ctx.editMessageText(`✅ Заказ #${orderId} подтверждён. Ячейка №${cell}.`);
      const order = db.prepare('SELECT user_id FROM orders WHERE id = ?').get(orderId);
      const user = db.prepare('SELECT telegram_id FROM users WHERE id = ?').get(order.user_id);
      if (user && user.telegram_id) {
        const keyboard = new InlineKeyboard()
          .text('✅ Я забрал заказ', `pickup_order_${orderId}`)
          .text('❌ Отменить заказ', `user_cancel_order_${orderId}`);
        await global.sendTelegramMessage(user.telegram_id, `✅ Ваш заказ #${orderId} выполнен и ожидает в ячейке №${cell} на координатах -1210 64 -1355 (Болвания). У вас есть 7 дней для получения.`, keyboard);
      }
    } else {
      await ctx.answerCallbackQuery('Ошибка при подтверждении заказа.');
    }
  });

  bot.callbackQuery(/^confirm_no_(\d+)$/, async (ctx) => {
    const orderId = parseInt(ctx.match[1]);
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery('Нет доступа');
    await ctx.editMessageText(`❌ Подтверждение заказа #${orderId} отменено.`);
  });


    // Временная команда очистки тестовых данных
  bot.command('cleardb', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    
    // Очищаем заказы
    db.exec('DELETE FROM order_items');
    db.exec('DELETE FROM orders');
    
    // Очищаем сессии
    db.exec('DELETE FROM sessions');
    
    // Очищаем пользователей
    db.exec('DELETE FROM users');
    
    const products = db.prepare('SELECT COUNT(*) as count FROM products').get();
    const variants = db.prepare('SELECT COUNT(*) as count FROM product_variants').get();
    
    await ctx.reply(`✅ База очищена!\nТоваров осталось: ${products.count}\nВариантов осталось: ${variants.count}`);
  });

  // Текстовые сообщения для состояний
    // Текстовые сообщения для состояний
  bot.on('message:text', async (ctx) => {
    const userId = ctx.from.id;
    const adminState = adminStates.get(userId);
    const text = ctx.message.text.trim();

    // --- Админские состояния (заказы) ---
    if (adminState && isAdmin(userId)) {
      if (adminState.step === 'select_cell') {
        const cell = parseInt(text);
        if (isNaN(cell) || cell < 1 || cell > 30) return ctx.reply('Некорректный номер. Введите число от 1 до 30.');
        adminStates.delete(userId);
        const keyboard = new InlineKeyboard()
          .text('✅ Да', `confirm_yes_${adminState.orderId}_${cell}`)
          .text('❌ Нет', `confirm_no_${adminState.orderId}`);
        await ctx.reply(`Подтвердите выполнение заказа #${adminState.orderId} и ячейку №${cell}`, { reply_markup: keyboard });
        return;
      } else if (adminState.step === 'cancel_reason') {
        const reason = text;
        const res = await adminRequest('PATCH', `/api/admin/orders/${adminState.orderId}/status`, { status: 'cancelled', cancel_reason: reason });
        if (res.success) {
          await ctx.reply(`❌ Заказ #${adminState.orderId} отменён. Причина: ${reason}`);
          const order = db.prepare('SELECT user_id FROM orders WHERE id = ?').get(adminState.orderId);
          const user = db.prepare('SELECT telegram_id FROM users WHERE id = ?').get(order.user_id);
          if (user && user.telegram_id) {
            await global.sendTelegramMessage(user.telegram_id, `❌ Ваш заказ #${adminState.orderId} отменён. Причина: ${reason}`);
          }
        }
        adminStates.delete(userId);
        return;
      }
    }

    // --- Диалог добавления товара (пошаговый) ---
    if (adminState && adminState.step && adminState.step.startsWith('add_product_')) {
      if (adminState.step === 'add_product_id') {
        if (!text) return ctx.reply('Введите корректный ID.');
        adminState.id = text;
        adminState.step = 'add_product_name';
        await ctx.reply('Введите название товара:');
      } else if (adminState.step === 'add_product_name') {
        adminState.name = text;
        adminState.step = 'add_product_image';
        await ctx.reply('Введите URL или путь к картинке (например, images/totem.png):');
      } else if (adminState.step === 'add_product_image') {
        adminState.image = text;
        adminState.step = 'add_product_price';
        await ctx.reply('Введите цену товара (целое число, в ар):');
      } else if (adminState.step === 'add_product_price') {
        const price = parseInt(text);
        if (isNaN(price)) return ctx.reply('Цена должна быть числом.');
        adminState.price = price;
        adminState.step = 'add_product_stock';
        await ctx.reply('Введите начальный остаток (целое число):');
      } else if (adminState.step === 'add_product_stock') {
        const stock = parseInt(text);
        if (isNaN(stock)) return ctx.reply('Остаток должен быть числом.');
        adminState.stock = stock;
        adminState.step = 'add_product_category';
        await ctx.reply('Введите категорию (simple, books, templates):');
      } else if (adminState.step === 'add_product_category') {
        const category = text.toLowerCase();
        if (!['simple', 'books', 'templates'].includes(category)) {
          return ctx.reply('Категория должна быть: simple, books или templates.');
        }
        adminState.category = category;
        adminState.step = 'add_product_pack_size';
        await ctx.reply('Введите количество товара за указанную цену (например: 64 для стака, или 1 по умолчанию):');
      
      } else if (adminState.step === 'add_product_pack_size') {
        const packSize = parseInt(text, 10);
        if (isNaN(packSize) || packSize <= 0) return ctx.reply('Количество должно быть числом больше 0.');
        adminState.pack_size = packSize;
      
        const summary = `📦 Новый товар:\n\n` +
          `ID: ${adminState.id}\n` +
          `Название: ${adminState.name}\n` +
          `Картинка: ${adminState.image}\n` +
          `Цена: ${adminState.price} ар\n` +
          `Продается по: ${adminState.pack_size} шт\n` +
          `Остаток: ${adminState.stock} ${adminState.pack_size === 64 ? 'стаков' : 'шт'}\n` +
          `Категория: ${adminState.category}`;

        adminState.step = 'add_product_confirm';
        const keyboard = new InlineKeyboard()
          .text('✅ Добавить на сайт', `add_product_confirm_yes`)
          .text('❌ Отмена', `add_product_confirm_no`);
        await ctx.reply(summary, { reply_markup: keyboard });
      }
      return;
    }
      

    // --- Диалог добавления варианта ---
    if (adminState && adminState.step === 'add_variant_product_id') {
      adminState.product_id = ctx.message.text.trim();
      adminState.step = 'add_variant_id';
      await ctx.reply('Введите уникальный ID варианта (латиница, без пробелов):');
      return;
    }
    if (adminState && adminState.step === 'add_variant_id') {
      adminState.variantId = ctx.message.text.trim();
      adminState.step = 'add_variant_name';
      await ctx.reply('Введите название варианта:');
      return;
    }
    if (adminState && adminState.step === 'add_variant_name') {
      adminState.variantName = ctx.message.text.trim();
      adminState.step = 'add_variant_stock';
      await ctx.reply('Введите начальный остаток (целое число):');
      return;
    }
    if (adminState && adminState.step === 'add_variant_stock') {
      const stock = parseInt(ctx.message.text.trim());
      if (isNaN(stock)) return ctx.reply('Остаток должен быть числом.');
      adminState.variantStock = stock;
      const summary = `➕ Новый вариант:\n` +
        `Товар: ${adminState.product_id}\n` +
        `ID варианта: ${adminState.variantId}\n` +
        `Название: ${adminState.variantName}\n` +
        `Остаток: ${adminState.variantStock} шт`;
      adminState.step = 'add_variant_confirm';
      const keyboard = new InlineKeyboard()
        .text('✅ Добавить', 'add_variant_confirm_yes')
        .text('❌ Отмена', 'add_variant_confirm_no');
      await ctx.reply(summary, { reply_markup: keyboard });
      return;
    }

    // --- Диалог удаления варианта ---
    if (adminState && adminState.step === 'delete_variant_id') {
      adminState.deleteVariantId = ctx.message.text.trim();
      const variant = db.prepare('SELECT * FROM product_variants WHERE id = ?').get(adminState.deleteVariantId);
      if (!variant) {
        adminStates.delete(userId);
        return ctx.reply('Вариант с таким ID не найден.');
      }
      adminState.deleteVariantName = variant.name;
      adminState.step = 'delete_variant_confirm';
      const keyboard = new InlineKeyboard()
        .text('✅ Да, удалить', 'delete_variant_confirm_yes')
        .text('❌ Отмена', 'delete_variant_confirm_no');
      await ctx.reply(`Вы действительно хотите удалить вариант "${variant.name}" (${variant.id})?`, { reply_markup: keyboard });
      return;
    }

    // --- Состояние отмены заказа пользователем ---
    const userState = userStates.get(userId);
    if (userState) {
      if (userState.step === 'confirm_user_cancel') {
        if (text.toLowerCase() === 'да') {
          const order = db.prepare('SELECT total_price, user_id FROM orders WHERE id = ?').get(userState.orderId);
          const penalty = Math.floor(order.total_price * 0.1);
          const res = await adminRequest('PATCH', `/api/admin/orders/${userState.orderId}/status`, {
            status: 'cancelled',
            cancel_reason: 'Отмена пользователем после выполнения',
            penalty_percent: 10
          });
          if (res.success) {
            await ctx.reply(`Заказ отменён. Ваш штраф: ${penalty} ар.`);
            const user = db.prepare('SELECT username FROM users WHERE id = ?').get(order.user_id);
            for (const adminId of config.admin_ids) {
              await global.sendTelegramMessage(adminId, `⚠️ Пользователь ${user.username} отменил заказ #${userState.orderId} после выполнения.\nШтраф: ${penalty} ар.`);
            }
          } else {
            await ctx.reply('Ошибка при отмене заказа.');
          }
        } else {
          await ctx.reply('Отмена отмены.');
        }
        userStates.delete(userId);
      }
      return;
    }

    // --- Логика добавления штрафа ---
    if (adminState && adminState.step === 'penalty_give_username') {
      const user = db.prepare('SELECT id FROM users WHERE username = ?').get(text);
      if (!user) return ctx.reply('Пользователь не найден. Попробуйте снова:');
      adminState.targetUserId = user.id;
      adminState.step = 'penalty_give_amount';
      return ctx.reply('Введите сумму штрафа (число в ар):');
    }
    if (adminState && adminState.step === 'penalty_give_amount') {
      const amount = parseInt(text, 10);
      if (isNaN(amount) || amount <= 0) return ctx.reply('Сумма должна быть положительным числом.');
      adminState.amount = amount;
      adminState.step = 'penalty_give_reason';
      return ctx.reply('Введите причину выдачи штрафа:');
    }
    if (adminState && adminState.step === 'penalty_give_reason') {
      db.prepare('INSERT INTO penalties (user_id, amount, reason) VALUES (?, ?, ?)').run(adminState.targetUserId, adminState.amount, text);
      adminStates.delete(userId);
      return ctx.reply(`✅ Штраф в размере ${adminState.amount} ар успешно выдан!`);
    }

    // --- Логика редактирования штрафа ---
    if (adminState && adminState.step === 'penalty_edit_id') {
      const penalty = db.prepare('SELECT id FROM penalties WHERE id = ?').get(parseInt(text));
      if (!penalty) return ctx.reply('Штраф с таким ID не найден.');
      adminState.penaltyId = penalty.id;
      adminState.step = 'penalty_edit_amount';
      return ctx.reply('Введите новую сумму штрафа:');
    }
    if (adminState && adminState.step === 'penalty_edit_amount') {
      const amount = parseInt(text, 10);
      if (isNaN(amount) || amount <= 0) return ctx.reply('Сумма должна быть числом.');
      db.prepare('UPDATE penalties SET amount = ? WHERE id = ?').run(amount, adminState.penaltyId);
      adminStates.delete(userId);
      return ctx.reply('✅ Сумма штрафа обновлена!');
    }

    // --- Логика удаления штрафа ---
    if (adminState && adminState.step === 'penalty_delete_id') {
      const penaltyId = parseInt(text);
      db.prepare('DELETE FROM penalties WHERE id = ?').run(penaltyId);
      adminStates.delete(userId);
      return ctx.reply('✅ Штраф успешно удален!');
    }

    // --- Логика блокировки пользователя с указанием причины ---
    if (adminState && adminState.step === 'block_user_select') {
      const user = db.prepare('SELECT id, username FROM users WHERE username = ?').get(text.replace('@', ''));
      if (!user) return ctx.reply('Пользователь не найден. Введите точный никнейм из списка:');
      adminState.blockTargetUserId = user.id;
      adminState.blockTargetUsername = user.username;
      adminState.step = 'block_user_reason';
      return ctx.reply(`Укажите причину блокировки для ${user.username}:`);
    }
    if (adminState && adminState.step === 'block_user_reason') {
      const reason = text;
      db.prepare('UPDATE users SET is_blocked = 1 WHERE id = ?').run(adminState.blockTargetUserId);
      db.prepare('INSERT OR REPLACE INTO user_blocks (user_id, reason) VALUES (?, ?)').run(adminState.blockTargetUserId, reason);
      adminStates.delete(userId);
      return ctx.reply(`⛔ Пользователь ${adminState.blockTargetUsername} заблокирован.\nПричина: ${reason}`);
    }

    
  });

  // Функция проверки просроченных заказов (выполняется раз в час)
async function checkExpiredOrders() {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const expiredOrders = db.prepare(`
    SELECT * FROM orders 
    WHERE status = 'confirmed' 
      AND confirmed_at IS NOT NULL 
      AND confirmed_at < ?
  `).all(sevenDaysAgo);

  for (const order of expiredOrders) {
    const penaltyPercent = 10;
    const penaltyAmount = Math.floor(order.total_price * penaltyPercent / 100);
    
    // Обновляем статус заказа
    db.prepare(`
      UPDATE orders 
      SET status = 'cancelled', 
          cancel_reason = 'Просрочен (7 дней)', 
          penalty_percent = ? 
      WHERE id = ?
    `).run(penaltyPercent, order.id);

    // Уведомление пользователю
    const user = db.prepare('SELECT telegram_id, username FROM users WHERE id = ?').get(order.user_id);
    if (user && user.telegram_id) {
      await global.sendTelegramMessage(
        user.telegram_id,
        `⏰ Ваш заказ #${order.id} отменён из-за истечения 7-дневного срока хранения.\n` +
        `💰 Штраф: ${penaltyAmount} ар (10% от суммы заказа).`
      );
    }

    // Уведомление админам
    for (const adminId of config.admin_ids) {
      await global.sendTelegramMessage(
        adminId,
        `⚠️ Просроченный заказ #${order.id} пользователя ${user?.username || 'неизвестный'}.\n` +
        `Сумма заказа: ${order.total_price} ар.\n` +
        `Начислен штраф 10%: ${penaltyAmount} ар.`
      );
    }
  }
}

// Запускаем проверку сразу и затем каждые 60 минут
await checkExpiredOrders();
setInterval(() => {
  checkExpiredOrders().catch(err => console.error("Ошибка автоотмены:", err));
}, 60 * 60 * 1000); // 1 час

  console.log('Запуск бота Telegram...');
  await bot.start();

}

const server = app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
  if (process.env.NODE_ENV !== 'test') fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');
  console.log(`BolvanShop: http://${process.env.HOST || '127.0.0.1'}:${PORT}`);
  console.log(config.bot_token ? 'Telegram-бот запускается…' : 'Telegram-бот отключён: заполните TELEGRAM_BOT_TOKEN в .env');
});

if (config.bot_token) {
  startBot().catch((err) => {
    console.error('Критическая ошибка Telegram-бота:', err.message);
    process.exitCode = 1;
  });
}

function shutdown(signal) {
  console.log(`\n${signal}: останавливаем сервер…`);
  server.close(() => {
    if (process.env.NODE_ENV !== 'test') try { fs.unlinkSync(PID_FILE); } catch {}
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
