const TelegramBot = require("node-telegram-bot-api");
const axios = require("axios");
const fs = require("fs");

// =====================
// ENV (خیلی مهم برای Railway)
// =====================
const TOKEN = process.env.BOT_TOKEN;
const HF_TOKEN = process.env.HF_TOKEN;

// اگر توکن نبود، بات اجرا نشه
if (!TOKEN) {
  console.log("❌ BOT_TOKEN is missing");
  process.exit(1);
}

// =====================
// BOT INIT
// =====================
const bot = new TelegramBot(TOKEN, { polling: true });

console.log("🖤 BOT IS ONLINE");

// =====================
// AI MODEL
// =====================
const MODEL =
  "https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium";

// =====================
// DATABASE
// =====================
const DB_FILE = "./db.json";

let db = { users: {} };

if (fs.existsSync(DB_FILE)) {
  db = JSON.parse(fs.readFileSync(DB_FILE));
}

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getUser(id) {
  if (!db.users[id]) {
    db.users[id] = {
      coins: 1000,
      xp: 0,
      level: 1,
      inventory: [],
      lastDaily: 0,
      memory: [],
    };
  }
  return db.users[id];
}

// =====================
// LEVEL SYSTEM
// =====================
function addXP(user) {
  user.xp += 10;

  if (user.xp >= user.level * 100) {
    user.level++;
    user.xp = 0;
    return true;
  }
  return false;
}

// =====================
// NFT SHOP
// =====================
const nftShop = [
  { id: 1, name: "🗡 Blood Blade", price: 300 },
  { id: 2, name: "🧛 Dark Cloak", price: 500 },
  { id: 3, name: "💀 Skull Crown", price: 800 },
];

// =====================
// AI FUNCTION
// =====================
async function askAI(userId, text) {
  const user = getUser(userId);

  user.memory.push(text);
  if (user.memory.length > 10) user.memory.shift();

  try {
    const res = await axios.post(
      MODEL,
      { inputs: user.memory.join("\n") },
      {
        headers: {
          Authorization: `Bearer ${HF_TOKEN}`,
        },
      }
    );

    return res.data?.[0]?.generated_text || "AI no response";
  } catch (err) {
    return "❌ AI error";
  }
}

// =====================
// START
// =====================
bot.onText(/\/start/, (msg) => {
  getUser(msg.chat.id);

  bot.sendMessage(
    msg.chat.id,
    `🖤 GOTH BOT ONLINE

Commands:
/daily
/profile
/shop
/buy 1
/fight`
  );
});

// =====================
// DAILY
// =====================
bot.onText(/\/daily/, (msg) => {
  const user = getUser(msg.chat.id);

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  if (now - user.lastDaily < day) {
    return bot.sendMessage(msg.chat.id, "⛔ Already claimed");
  }

  user.coins += 200;
  user.lastDaily = now;

  saveDB();

  bot.sendMessage(msg.chat.id, "🎁 +200 coins");
});

// =====================
// PROFILE
// =====================
bot.onText(/\/profile/, (msg) => {
  const u = getUser(msg.chat.id);

  bot.sendMessage(
    msg.chat.id,
    `🧛 PROFILE

💰 Coins: ${u.coins}
⭐ Level: ${u.level}
📈 XP: ${u.xp}`
  );
});

// =====================
// SHOP
// =====================
bot.onText(/\/shop/, (msg) => {
  let text = "🛒 SHOP\n\n";

  nftShop.forEach((item) => {
    text += `${item.id}. ${item.name} - ${item.price}\n`;
  });

  text += "\nBuy: /buy 1";

  bot.sendMessage(msg.chat.id, text);
});

// =====================
// BUY
// =====================
bot.onText(/\/buy (\d+)/, (msg, match) => {
  const user = getUser(msg.chat.id);
  const id = parseInt(match[1]);

  const item = nftShop.find((i) => i.id === id);

  if (!item) return bot.sendMessage(msg.chat.id, "❌ Not found");

  if (user.coins < item.price) {
    return bot.sendMessage(msg.chat.id, "❌ Not enough coins");
  }

  user.coins -= item.price;
  user.inventory.push(item);

  saveDB();

  bot.sendMessage(msg.chat.id, `✅ Bought ${item.name}`);
});

// =====================
// FIGHT
// =====================
bot.onText(/\/fight/, (msg) => {
  const user = getUser(msg.chat.id);

  const damage = Math.floor(Math.random() * 120);
  const reward = Math.floor(damage / 2);

  user.coins += reward;

  saveDB();

  bot.sendMessage(
    msg.chat.id,
    `⚔️ Fight

💥 Damage: ${damage}
💰 +${reward}`
  );
});

// =====================
// MESSAGE + AI
// =====================
bot.on("message", async (msg) => {
  const user = getUser(msg.chat.id);
  const text = msg.text;

  if (!text || text.startsWith("/")) return;

  const leveledUp = addXP(user);
  const reply = await askAI(msg.chat.id, text);

  saveDB();

  bot.sendMessage(
    msg.chat.id,
    reply + (leveledUp ? "\n🔥 LEVEL UP!" : "")
  );
});