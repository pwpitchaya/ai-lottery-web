const delay = (ms = 220) => new Promise((resolve) => window.setTimeout(resolve, ms));

const clone = (value) => JSON.parse(JSON.stringify(value));

const seedDraws = [
  { id: "draw-1", round: "งวดล่าสุด", drawDate: "2026-05-18", number3: "591", number2: "91", laoSet: "5-9-1" },
  { id: "draw-2", round: "ย้อนหลัง 1", drawDate: "2026-05-15", number3: "793", number2: "93", laoSet: "7-9-3" },
  { id: "draw-3", round: "ย้อนหลัง 2", drawDate: "2026-05-12", number3: "196", number2: "96", laoSet: "1-9-6" },
  { id: "draw-4", round: "ย้อนหลัง 3", drawDate: "2026-05-09", number3: "798", number2: "98", laoSet: "7-9-8" },
  { id: "draw-5", round: "ย้อนหลัง 4", drawDate: "2026-05-06", number3: "263", number2: "63", laoSet: "2-6-3" },
  { id: "draw-6", round: "ย้อนหลัง 5", drawDate: "2026-05-03", number3: "268", number2: "68", laoSet: "2-6-8" },
];

const seedUserNumbers = [
  {
    id: "buy-1",
    number: "591",
    type: "3 ตัว",
    amount: 120,
    date: "2026-05-18",
    note: "ชุดเด่น VIP",
    status: "รอตรวจ",
  },
  {
    id: "buy-2",
    number: "91",
    type: "2 ตัว",
    amount: 80,
    date: "2026-05-18",
    note: "ท้าย 2 ตัว",
    status: "รอตรวจ",
  },
];

let draws = clone(seedDraws);
let userNumbers = clone(seedUserNumbers);
let adminSession = null;
const ADMIN_EMAIL = "admin@vip-lao.local";
const ADMIN_PASSWORD = "vip1234";
const ADMIN_TOKEN_KEY = "vip-lao-admin-token";

function normalizeDraw(draw) {
  const number3 = String(draw.number3 || draw.number || "").replace(/\D/g, "").slice(0, 3);
  const number2 = String(draw.number2 || number3.slice(-2)).replace(/\D/g, "").slice(0, 2);
  return {
    id: draw.id || crypto.randomUUID(),
    round: draw.round || "งวดใหม่",
    drawDate: draw.drawDate || new Date().toISOString().slice(0, 10),
    number3,
    number2,
    number: number3,
    laoSet: draw.laoSet || number3.split("").join("-"),
  };
}

function normalizeUserNumber(item) {
  return {
    id: item.id || crypto.randomUUID(),
    number: String(item.number || "").replace(/\D/g, "").slice(0, item.type === "2 ตัว" ? 2 : 3),
    type: item.type || "3 ตัว",
    amount: Number(item.amount || 0),
    date: item.date || new Date().toISOString().slice(0, 10),
    note: item.note || "",
    status: item.status || "รอตรวจ",
  };
}

function getStats() {
  const totalAmount = userNumbers.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const pending = userNumbers.filter((item) => item.status === "รอตรวจ").length;
  return {
    draws: draws.length,
    userNumbers: userNumbers.length,
    totalAmount,
    pending,
    lastDraw: normalizeDraw(draws[0] || {}),
  };
}

function createToken() {
  const issuedAt = Date.now();
  return `mock-admin.${issuedAt}.${signToken(issuedAt)}`;
}

function signToken(issuedAt) {
  const input = `${ADMIN_EMAIL}:${issuedAt}:${ADMIN_PASSWORD}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function isValidToken(token) {
  const [prefix, issuedAt, signature] = String(token || "").split(".");
  if (prefix !== "mock-admin" || !issuedAt || !signature) return false;
  const isExpired = Date.now() - Number(issuedAt) > 1000 * 60 * 60 * 8;
  return !isExpired && signature === signToken(issuedAt);
}

function requireAdmin(token) {
  if (!adminSession || !token || token !== adminSession.token || !isValidToken(token)) {
    throw new Error("Unauthorized admin session");
  }
}

function restoreSessionFromStorage() {
  const token = window.sessionStorage.getItem(ADMIN_TOKEN_KEY);
  if (!isValidToken(token)) {
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    return null;
  }
  adminSession = {
    id: "admin-1",
    name: "VIP Admin",
    email: ADMIN_EMAIL,
    role: "admin",
    token,
  };
  return adminSession;
}

export const mockBackend = {
  provider: "Mock Backend",

  async loginAdmin(email, password) {
    await delay();
    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      const token = createToken();
      adminSession = {
        id: "admin-1",
        name: "VIP Admin",
        email,
        role: "admin",
        token,
      };
      window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      return clone(adminSession);
    }
    throw new Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  },

  async logoutAdmin() {
    await delay(120);
    adminSession = null;
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    return true;
  },

  getAdminSession() {
    if (!adminSession) restoreSessionFromStorage();
    return adminSession ? clone(adminSession) : null;
  },

  verifyAdminToken(token) {
    if (!adminSession) restoreSessionFromStorage();
    return Boolean(adminSession && token && token === adminSession.token && isValidToken(token));
  },

  async listDraws() {
    await delay();
    return clone(draws.map(normalizeDraw));
  },

  replaceDraws(nextDraws) {
    draws = clone(nextDraws.map(normalizeDraw));
    return clone(draws);
  },

  async createDraw(payload, token) {
    await delay();
    requireAdmin(token);
    const next = normalizeDraw(payload);
    draws = [next, ...draws];
    return clone(next);
  },

  async updateDraw(id, payload, token) {
    await delay();
    requireAdmin(token);
    draws = draws.map((draw) => (draw.id === id ? normalizeDraw({ ...draw, ...payload, id }) : draw));
    return clone(draws.find((draw) => draw.id === id));
  },

  async deleteDraw(id, token) {
    await delay();
    requireAdmin(token);
    draws = draws.filter((draw) => draw.id !== id);
    return true;
  },

  async listUserNumbers() {
    await delay();
    return clone(userNumbers.map(normalizeUserNumber));
  },

  replaceUserNumbers(nextItems) {
    userNumbers = clone(nextItems.map(normalizeUserNumber));
    return clone(userNumbers);
  },

  async createUserNumber(payload, token) {
    await delay();
    if (token) requireAdmin(token);
    const next = normalizeUserNumber(payload);
    userNumbers = [next, ...userNumbers];
    return clone(next);
  },

  async updateUserNumber(id, payload, token) {
    await delay();
    if (token) requireAdmin(token);
    userNumbers = userNumbers.map((item) => (item.id === id ? normalizeUserNumber({ ...item, ...payload, id }) : item));
    return clone(userNumbers.find((item) => item.id === id));
  },

  async deleteUserNumber(id, token) {
    await delay();
    requireAdmin(token);
    userNumbers = userNumbers.filter((item) => item.id !== id);
    return true;
  },

  async getAdminStats(token) {
    await delay();
    requireAdmin(token);
    return clone(getStats());
  },
};
