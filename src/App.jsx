import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import heroImage from "./assets/hero.png";
import { mockBackend } from "./services/mockBackend";
import {
  AlertCircle,
  BarChart3,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Database,
  Download,
  Flame,
  History,
  Home,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Target,
  Ticket,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  WalletCards,
  X,
} from "lucide-react";

const LOGO_SRC = "/logo.png";

const pages = [
  { id: "dashboard", label: "Dashboard", icon: Home, emoji: "🏠" },
  { id: "history", label: "เลขย้อนหลัง", icon: History, emoji: "🧾" },
  { id: "stats", label: "สถิติ", icon: BarChart3, emoji: "📊" },
  { id: "predict", label: "ทำนาย", icon: Sparkles, emoji: "✨" },
  { id: "wallet", label: "โพยซื้อ", icon: Ticket, emoji: "🎟️" },
  { id: "admin", label: "Admin", icon: ShieldCheck, emoji: "👑" },
];

const buyStatuses = ["รอตรวจ", "ถูก", "ไม่ถูก"];
const buyTypes = ["3 ตัว", "2 ตัว", "เลขเด่น"];

function cleanDigits(value, limit = 3) {
  return String(value).replace(/\D/g, "").slice(0, limit);
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed) {
  let state = seed || 1;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyDigitCounts() {
  return Array.from({ length: 10 }, (_, digit) => ({
    digit: String(digit),
    count: 0,
    percent: 0,
  }));
}

function countByPosition(numbers) {
  return [0, 1, 2].map((position) => {
    const counts = emptyDigitCounts();
    numbers.forEach((number) => {
      counts[Number(number[position])].count += 1;
    });
    const max = Math.max(1, ...counts.map((item) => item.count));
    return counts
      .map((item) => ({ ...item, percent: clampPercent((item.count / max) * 100) }))
      .sort((a, b) => b.count - a.count || Number(a.digit) - Number(b.digit));
  });
}

function countOverallDigits(numbers) {
  const counts = emptyDigitCounts();
  numbers.forEach((number) => {
    number.split("").forEach((digit) => {
      counts[Number(digit)].count += 1;
    });
  });
  const max = Math.max(1, ...counts.map((item) => item.count));
  return counts
    .map((item) => ({ ...item, percent: clampPercent((item.count / max) * 100) }))
    .sort((a, b) => b.count - a.count || Number(a.digit) - Number(b.digit));
}

function pairTopDigits(groups) {
  const tens = groups[1].slice(0, 4).map((item) => item.digit);
  const units = groups[2].slice(0, 4).map((item) => item.digit);
  const pairs = [];
  tens.forEach((a) => units.forEach((b) => pairs.push(a + b)));
  return [...new Set(pairs)].slice(0, 8);
}

function createFrequencyPrediction(numbers, positionCounts, overallCounts) {
  // Frequency Probability: ใช้เลขที่ออกบ่อยในแต่ละหลักมาประกอบเป็นเลขแนะนำ
  const combos = [];
  positionCounts[0].slice(0, 4).forEach((hundred) => {
    positionCounts[1].slice(0, 4).forEach((ten) => {
      positionCounts[2].slice(0, 4).forEach((unit) => {
        const number = `${hundred.digit}${ten.digit}${unit.digit}`;
        const rawScore = hundred.count + ten.count + unit.count;
        combos.push({ number, rawScore });
      });
    });
  });
  const maxScore = Math.max(1, ...combos.map((item) => item.rawScore));
  const prominentDigits = overallCounts.slice(0, 5).map((item) => item.digit);
  return {
    name: "Frequency Probability",
    badge: "เลขที่ออกบ่อย",
    accent: "emerald",
    digits: prominentDigits,
    twoDigits: pairTopDigits(positionCounts),
    threeDigits: combos
      .map((item) => ({ ...item, score: clampPercent((item.rawScore / maxScore) * 96) }))
      .sort((a, b) => b.rawScore - a.rawScore || a.number.localeCompare(b.number))
      .slice(0, 8),
  };
}

function createMarkovPrediction(numbers, positionCounts) {
  // Markov Transition: มองแพตเทิร์นการเปลี่ยนจากงวดหนึ่งไปงวดถัดไปในแต่ละตำแหน่ง
  const transitions = Array.from({ length: 3 }, () => ({}));
  for (let index = 0; index < numbers.length - 1; index += 1) {
    const current = numbers[index];
    const next = numbers[index + 1];
    for (let position = 0; position < 3; position += 1) {
      const from = current[position];
      const to = next[position];
      transitions[position][from] ??= emptyDigitCounts().reduce((acc, item) => {
        acc[item.digit] = 0;
        return acc;
      }, {});
      transitions[position][from][to] += 1;
    }
  }

  const latest = numbers[numbers.length - 1] || "000";
  const choices = [0, 1, 2].map((position) => {
    const row = transitions[position][latest[position]];
    if (!row) return positionCounts[position].slice(0, 4);
    return Object.entries(row)
      .map(([digit, count]) => ({ digit, count }))
      .sort((a, b) => b.count - a.count || Number(a.digit) - Number(b.digit))
      .slice(0, 4);
  });

  const combos = [];
  choices[0].forEach((hundred) => {
    choices[1].forEach((ten) => {
      choices[2].forEach((unit) => {
        combos.push({
          number: `${hundred.digit}${ten.digit}${unit.digit}`,
          rawScore: hundred.count + ten.count + unit.count,
        });
      });
    });
  });
  const maxScore = Math.max(1, ...combos.map((item) => item.rawScore));
  return {
    name: "Markov Transition",
    badge: "แนวโน้มเปลี่ยนหลัก",
    accent: "sky",
    digits: choices.flatMap((group) => group.slice(0, 2).map((item) => item.digit)).slice(0, 5),
    twoDigits: [...new Set(combos.map((item) => item.number.slice(1)))].slice(0, 8),
    threeDigits: combos
      .map((item) => ({ ...item, score: clampPercent(54 + (item.rawScore / maxScore) * 42) }))
      .sort((a, b) => b.rawScore - a.rawScore || a.number.localeCompare(b.number))
      .slice(0, 8),
  };
}

function createMonteCarloPrediction(numbers, overallCounts) {
  // Monte Carlo: จำลองการสุ่มซ้ำจำนวนมาก โดยถ่วงน้ำหนักจากความถี่เลขย้อนหลัง
  const seed = hashString(numbers.join("|"));
  const random = seededRandom(seed);
  const weightedPool = overallCounts.flatMap((item) =>
    Array.from({ length: Math.max(1, item.count + 1) }, () => item.digit),
  );
  const generated = new Map();
  for (let index = 0; index < 1600; index += 1) {
    let number = "";
    for (let digitIndex = 0; digitIndex < 3; digitIndex += 1) {
      number += weightedPool[Math.floor(random() * weightedPool.length)];
    }
    generated.set(number, (generated.get(number) || 0) + 1);
  }
  const maxScore = Math.max(1, ...generated.values());
  const ranked = [...generated.entries()]
    .map(([number, rawScore]) => ({
      number,
      rawScore,
      score: clampPercent(48 + (rawScore / maxScore) * 48),
    }))
    .sort((a, b) => b.rawScore - a.rawScore || a.number.localeCompare(b.number));

  return {
    name: "Monte Carlo / Historical",
    badge: "สุ่มถ่วงน้ำหนัก",
    accent: "cyan",
    digits: overallCounts.slice(0, 5).map((item) => item.digit),
    twoDigits: [...new Set(ranked.map((item) => item.number.slice(1)))].slice(0, 8),
    threeDigits: ranked.slice(0, 8),
  };
}

function createCombinedPrediction(theories, overallCounts) {
  const scoreMap = new Map();
  theories.forEach((theory, theoryIndex) => {
    theory.threeDigits.forEach((item, index) => {
      const base = item.score + (12 - index) * (3 - theoryIndex);
      scoreMap.set(item.number, (scoreMap.get(item.number) || 0) + base);
    });
  });
  const max = Math.max(1, ...scoreMap.values());
  return {
    digits: overallCounts.slice(0, 6).map((item) => item.digit),
    threeDigits: [...scoreMap.entries()]
      .map(([number, rawScore]) => ({ number, score: clampPercent((rawScore / max) * 98) }))
      .sort((a, b) => b.score - a.score || a.number.localeCompare(b.number))
      .slice(0, 10),
  };
}

function analyzeDraws(draws) {
  const validNumbers = draws
    .map((draw) => draw.number)
    .filter((number) => /^\d{3}$/.test(number))
    .reverse();
  const positionCounts = countByPosition(validNumbers);
  const overallCounts = countOverallDigits(validNumbers);
  const coldByPosition = positionCounts.map((group) =>
    [...group].sort((a, b) => a.count - b.count || Number(a.digit) - Number(b.digit)),
  );
  const frequency = createFrequencyPrediction(validNumbers, positionCounts, overallCounts);
  const markov = createMarkovPrediction(validNumbers, positionCounts);
  const monteCarlo = createMonteCarloPrediction(validNumbers, overallCounts);
  const theories = [frequency, markov, monteCarlo];

  return {
    validNumbers,
    positionCounts,
    overallCounts,
    coldByPosition,
    theories,
    combined: createCombinedPrediction(theories, overallCounts),
  };
}

function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const csv = [headers.join(","), ...rows.map((row) => headers.map((header) => escapeCell(row[header])).join(","))].join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function pageFromPath() {
  return window.location.pathname === "/admin" ? "admin" : "dashboard";
}

export default function App() {
  const [activePage, setActivePage] = useState(pageFromPath);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [draws, setDraws] = useState([]);
  const [buys, setBuys] = useState([]);
  const [adminSession, setAdminSession] = useState(() => mockBackend.getAdminSession());
  const [isBackendLoading, setIsBackendLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [isCalculating, setIsCalculating] = useState(false);

  const analysis = useMemo(() => analyzeDraws(draws), [draws]);
  const validDrawCount = analysis.validNumbers.length;
  const totalAmount = buys.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const notify = (type, message) => {
    setToast({ id: Date.now(), type, message });
    window.setTimeout(() => setToast(null), 3200);
  };

  const navigatePage = (page) => {
    const nextPath = page === "admin" ? "/admin" : "/";
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const refreshBackendData = async () => {
    setIsBackendLoading(true);
    try {
      const [nextDraws, nextBuys] = await Promise.all([mockBackend.listDraws(), mockBackend.listUserNumbers()]);
      setDraws(nextDraws);
      setBuys(nextBuys);
    } finally {
      setIsBackendLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    Promise.all([mockBackend.listDraws(), mockBackend.listUserNumbers()]).then(([nextDraws, nextBuys]) => {
      if (!isMounted) return;
      setDraws(nextDraws);
      setBuys(nextBuys);
      setIsBackendLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => setActivePage(pageFromPath());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const setDrawsFromBackend = (updater) => {
    setDraws((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      mockBackend.replaceDraws(next);
      return next;
    });
  };

  const setBuysFromBackend = (updater) => {
    setBuys((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      mockBackend.replaceUserNumbers(next);
      return next;
    });
  };

  const runCalculation = () => {
    if (validDrawCount < 3) {
      notify("error", "ต้องใส่เลขย้อนหลังอย่างน้อย 3 งวดก่อนคำนวณ");
      return;
    }
    setIsCalculating(true);
    window.setTimeout(() => {
      setIsCalculating(false);
      navigatePage("predict");
      notify("success", "คำนวณสูตรวันนี้เรียบร้อยแล้ว");
    }, 650);
  };

  const dashboardStats = [
    {
      label: "งวดย้อนหลัง",
      value: `${validDrawCount} งวด`,
      detail: validDrawCount >= 6 ? "ข้อมูลพร้อมวิเคราะห์" : "แนะนำ 6 งวดขึ้นไป",
      icon: History,
      emoji: "🧾",
      tone: "from-cyan-300/20 via-sky-300/10 to-blue-400/10",
    },
    {
      label: "เลขออกบ่อยที่สุด",
      value: analysis.overallCounts[0]?.digit ?? "-",
      detail: `${analysis.overallCounts[0]?.count ?? 0} ครั้งจากทุกหลัก`,
      icon: Flame,
      emoji: "🔥",
      tone: "from-teal-300/20 via-emerald-300/10 to-cyan-400/10",
    },
    {
      label: "เลขที่ไม่ค่อยออก",
      value: [...analysis.overallCounts].sort((a, b) => a.count - b.count)[0]?.digit ?? "-",
      detail: "โซนเลขเย็นรวมทุกหลัก",
      icon: TrendingDown,
      emoji: "❄️",
      tone: "from-sky-300/20 via-cyan-300/10 to-indigo-400/10",
    },
    {
      label: "เลขแนะนำวันนี้",
      value: analysis.combined.threeDigits[0]?.number ?? "---",
      detail: `${analysis.combined.threeDigits[0]?.score ?? 0}% probability score`,
      icon: Target,
      emoji: "🎯",
      tone: "from-teal-200/20 via-emerald-300/10 to-cyan-400/10",
    },
    {
      label: "โพยที่ซื้อ",
      value: `${buys.length} รายการ`,
      detail: `ยอดรวม ${totalAmount.toLocaleString("th-TH")} บาท`,
      icon: WalletCards,
      emoji: "💎",
      tone: "from-blue-300/20 via-cyan-300/10 to-teal-400/10",
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#03131d] text-slate-50">
      <BackgroundGlow />
      <MobileHeader
        activePage={activePage}
        setActivePage={navigatePage}
        isOpen={isMobileOpen}
        setIsOpen={setIsMobileOpen}
      />
      <div className="mx-auto flex w-full max-w-[1480px] gap-5 px-4 py-4 sm:px-6 lg:px-8">
        <Sidebar activePage={activePage} setActivePage={navigatePage} />
        <main className="min-w-0 flex-1 pb-10 pt-16 lg:pt-0">
          <AnimatePresence mode="wait">
            {activePage === "dashboard" && (
              <DashboardPage
                key="dashboard"
                analysis={analysis}
                buys={buys}
                dashboardStats={dashboardStats}
                isCalculating={isCalculating}
                runCalculation={runCalculation}
                setActivePage={navigatePage}
              />
            )}
            {activePage === "history" && (
              <HistoryPage
                key="history"
                draws={draws}
                setDraws={setDrawsFromBackend}
                notify={notify}
                runCalculation={runCalculation}
                isCalculating={isCalculating}
                validDrawCount={validDrawCount}
              />
            )}
            {activePage === "stats" && <StatsPage key="stats" analysis={analysis} />}
            {activePage === "predict" && (
              <PredictionPage
                key="predict"
                analysis={analysis}
                isCalculating={isCalculating}
                runCalculation={runCalculation}
                validDrawCount={validDrawCount}
              />
            )}
            {activePage === "wallet" && (
              <WalletPage key="wallet" buys={buys} setBuys={setBuysFromBackend} notify={notify} totalAmount={totalAmount} />
            )}
            {activePage === "admin" && (
              <AdminPage
                key="admin"
                adminSession={adminSession}
                setAdminSession={setAdminSession}
                draws={draws}
                buys={buys}
                analysis={analysis}
                totalAmount={totalAmount}
                notify={notify}
                refreshBackendData={refreshBackendData}
                isBackendLoading={isBackendLoading}
              />
            )}
          </AnimatePresence>
        </main>
      </div>
      <Toast toast={toast} />
    </div>
  );
}

function BackgroundGlow() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(145deg,#03131d_0%,#062238_46%,#071a2e_100%)]" />
      <div className="absolute left-[-18%] top-[-16%] h-[34rem] w-[34rem] rounded-full bg-teal-300/20 blur-3xl" />
      <div className="absolute right-[-12%] top-[8%] h-[30rem] w-[30rem] rounded-full bg-sky-300/18 blur-3xl" />
      <div className="absolute bottom-[-18%] left-[24%] h-[32rem] w-[32rem] rounded-full bg-cyan-300/14 blur-3xl" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(125,211,252,0.13),transparent_34%)]" />
    </div>
  );
}

function Sidebar({ activePage, setActivePage }) {
  return (
    <aside className="sticky top-4 hidden h-[calc(100vh-2rem)] w-72 shrink-0 flex-col rounded-[28px] border border-white/10 bg-slate-950/70 p-4 shadow-2xl shadow-black/35 backdrop-blur-2xl lg:flex">
      <BrandBlock />
      <nav className="mt-8 space-y-2">
        {pages.map((page) => (
          <NavButton key={page.id} page={page} active={activePage === page.id} onClick={() => setActivePage(page.id)} />
        ))}
      </nav>
      <div className="mt-auto rounded-3xl border border-cyan-300/20 bg-cyan-300/10 p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-teal-200 to-sky-300 text-slate-950">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-cyan-100">🛡️ VIP Insight</p>
            <p className="text-xs leading-5 text-cyan-100/65">วิเคราะห์จากข้อมูลย้อนหลังเพื่อความบันเทิงเท่านั้น</p>
          </div>
        </div>
      </div>
    </aside>
  );
}

function MobileHeader({ activePage, setActivePage, isOpen, setIsOpen }) {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-slate-950/90 px-4 py-3 backdrop-blur-xl lg:hidden">
      <div className="flex items-center justify-between">
        <BrandInline />
        <IconButton label="เปิดเมนู" onClick={() => setIsOpen(true)}>
          <Menu className="h-5 w-5" />
        </IconButton>
      </div>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              className="h-full max-w-sm rounded-[28px] border border-white/10 bg-slate-950 p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <BrandInline />
                <IconButton label="ปิดเมนู" onClick={() => setIsOpen(false)}>
                  <X className="h-5 w-5" />
                </IconButton>
              </div>
              <nav className="mt-8 space-y-2">
                {pages.map((page) => (
                  <NavButton
                    key={page.id}
                    page={page}
                    active={activePage === page.id}
                    onClick={() => {
                      setActivePage(page.id);
                      setIsOpen(false);
                    }}
                  />
                ))}
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function BrandBlock() {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <BrandInline />
      <p className="mt-4 text-xs leading-6 text-slate-400">
        Premium Dashboard สำหรับวิเคราะห์หวยลาวพัฒนาด้วยสถิติและแบบจำลองความน่าจะเป็น
      </p>
    </div>
  );
}

function BrandInline() {
  return (
    <div className="flex items-center gap-3 text-left">
      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-teal-200 via-cyan-200 to-sky-300 p-1 shadow-lg shadow-cyan-500/20 ring-1 ring-white/20">
        <img className="h-full w-full rounded-xl object-cover" src={LOGO_SRC} alt="VIP Lao Insight logo" />
      </div>
      <div>
        <p className="text-sm font-black tracking-wide text-white">💠 VIP Lao Insight</p>
        <p className="text-xs text-cyan-100/70">หวยลาวพัฒนา</p>
      </div>
    </div>
  );
}

function NavButton({ page, active, onClick }) {
  const Icon = page.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-sm font-semibold transition duration-200 ${
        active
          ? "bg-gradient-to-r from-teal-200 via-cyan-200 to-sky-300 text-slate-950 shadow-lg shadow-cyan-500/20"
          : "text-slate-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      <span className="flex items-center gap-3">
        <Icon className="h-5 w-5" />
        <span className="text-base leading-none">{page.emoji}</span>
        {page.label}
      </span>
      <ChevronRight className={`h-4 w-4 transition ${active ? "translate-x-0" : "opacity-0 group-hover:opacity-100"}`} />
    </button>
  );
}

function PageMotion({ children }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
      {children}
    </motion.div>
  );
}

function DashboardPage({ analysis, buys, dashboardStats, isCalculating, runCalculation, setActivePage }) {
  return (
    <PageMotion>
      <div className="space-y-6">
        <Hero analysis={analysis} isCalculating={isCalculating} runCalculation={runCalculation} setActivePage={setActivePage} />
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {dashboardStats.map((item) => (
            <SummaryCard key={item.label} item={item} />
          ))}
        </section>
        <section className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
          <GlassPanel>
            <SectionHeader
              icon={Trophy}
              title="สรุปเลขเด่นรวม"
              subtitle="รวมคะแนนจาก Frequency, Markov และ Monte Carlo"
            />
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {analysis.combined.threeDigits.slice(0, 5).map((item, index) => (
                <PredictionTile key={item.number} item={item} index={index} compact />
              ))}
            </div>
          </GlassPanel>
          <GlassPanel>
            <SectionHeader icon={WalletCards} title="ภาพรวมโพยซื้อ" subtitle="ติดตามยอดเงินและสถานะล่าสุด" />
            {buys.length === 0 ? (
              <EmptyState title="ยังไม่มีโพยที่ซื้อ" text="เพิ่มรายการในหน้าโพยซื้อเพื่อดูภาพรวมยอดเงินและสถานะ" />
            ) : (
              <div className="mt-5 space-y-3">
                {buys.slice(0, 4).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/10">
                    <div>
                      <p className="text-lg font-black tracking-widest text-cyan-100">{item.number}</p>
                      <p className="text-xs text-slate-400">{item.type} • {Number(item.amount || 0).toLocaleString("th-TH")} บาท</p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </div>
            )}
          </GlassPanel>
        </section>
        <Disclaimer />
      </div>
    </PageMotion>
  );
}

function Hero({ analysis, isCalculating, runCalculation, setActivePage }) {
  const topNumber = analysis.combined.threeDigits[0]?.number || "---";
  return (
    <section className="relative overflow-hidden rounded-[30px] border border-cyan-200/10 bg-slate-950/68 shadow-2xl shadow-cyan-950/30 backdrop-blur-2xl">
      <img className="absolute inset-0 h-full w-full object-cover opacity-16 mix-blend-screen" src={heroImage} alt="" />
      <div className="absolute inset-0 bg-[linear-gradient(110deg,rgba(3,19,29,0.96)_0%,rgba(6,35,56,0.87)_52%,rgba(14,116,144,0.42)_100%)]" />
      <div className="relative grid gap-8 p-5 sm:p-8 xl:grid-cols-[1.1fr_0.75fr] xl:p-10">
        <div className="max-w-3xl">
          <Pill>💎 Premium Lao Lottery Dashboard</Pill>
          <h1 className="mt-5 text-4xl font-black leading-tight tracking-normal text-white sm:text-5xl xl:text-6xl">
            ✨ วิเคราะห์หวยลาวพัฒนา แบบ VIP Dashboard
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">
            กรอกเลขย้อนหลัง วิเคราะห์เลขออกบ่อย เลขเย็น และเลขแนะนำงวดถัดไปด้วย 3 ทฤษฎี พร้อมบันทึกโพยซื้อในเครื่อง
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <PrimaryButton onClick={runCalculation} disabled={isCalculating}>
              {isCalculating ? <Loader2 className="h-5 w-5 animate-spin" /> : <Calculator className="h-5 w-5" />}
              คำนวณสูตรวันนี้
            </PrimaryButton>
            <SecondaryButton onClick={() => setActivePage("history")}>
              <Plus className="h-5 w-5" />
              ใส่เลขย้อนหลัง
            </SecondaryButton>
          </div>
        </div>
        <div className="rounded-[28px] border border-cyan-200/15 bg-cyan-50/[0.06] p-5 shadow-2xl shadow-cyan-950/25 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.26em] text-cyan-100">🎯 Today Pick</p>
              <p className="mt-4 text-7xl font-black tracking-[0.14em] text-white">{topNumber}</p>
            </div>
            <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-3xl bg-gradient-to-br from-teal-200 to-sky-300 p-1 text-slate-950 shadow-lg shadow-cyan-400/20">
              <img className="h-full w-full rounded-2xl object-cover" src={LOGO_SRC} alt="VIP Lao Insight logo" />
            </div>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {analysis.combined.digits.slice(0, 6).map((digit) => (
              <div key={digit} className="rounded-2xl border border-white/10 bg-slate-950/60 p-3 text-center">
                <p className="text-xs text-slate-500">เด่น</p>
                <p className="text-2xl font-black text-cyan-100">{digit}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function HistoryPage({ draws, setDraws, notify, runCalculation, isCalculating, validDrawCount }) {
  const [newNumber, setNewNumber] = useState("");

  const addDraw = () => {
    if (!/^\d{3}$/.test(newNumber)) {
      notify("error", "กรุณากรอกเลขย้อนหลังให้ครบ 3 หลัก");
      return;
    }
    setDraws((current) => [
      { id: crypto.randomUUID(), round: "งวดใหม่", number: newNumber },
      ...current,
    ]);
    setNewNumber("");
    notify("success", "เพิ่มเลขย้อนหลังแล้ว");
  };

  const updateDraw = (id, field, value) => {
    setDraws((current) =>
      current.map((draw) => (draw.id === id ? { ...draw, [field]: field === "number" ? cleanDigits(value, 3) : value } : draw)),
    );
  };

  const removeDraw = (id) => {
    setDraws((current) => current.filter((draw) => draw.id !== id));
    notify("success", "ลบงวดที่เลือกแล้ว");
  };

  const clearDraws = () => {
    setDraws([]);
    notify("success", "ล้างข้อมูลย้อนหลังทั้งหมดแล้ว");
  };

  return (
    <PageMotion>
      <div className="space-y-6">
        <PageTitle
          icon={History}
          title="ใส่เลขย้อนหลังหวยลาวพัฒนา"
          subtitle="กรอกเลข 3 ตัว อย่างน้อย 3 งวด และแนะนำ 6 งวดขึ้นไปเพื่อให้การวิเคราะห์มีน้ำหนักมากขึ้น"
        />
        <section className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
          <GlassPanel>
            <SectionHeader icon={Calculator} title="เพิ่มข้อมูลงวด" subtitle="รับเฉพาะตัวเลข 3 หลักเท่านั้น" />
            <div className="mt-6 space-y-4">
              <TextInput
                value={newNumber}
                onChange={(event) => setNewNumber(cleanDigits(event.target.value, 3))}
                placeholder="เช่น 591"
                inputMode="numeric"
                maxLength={3}
              />
              <PrimaryButton onClick={addDraw} full>
                <Plus className="h-5 w-5" />
                เพิ่มงวด
              </PrimaryButton>
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm leading-7 text-slate-300">
                <p className="font-bold text-white">วิธีใช้งาน</p>
                <p>1. กรอกเลข 3 ตัวของงวดย้อนหลัง</p>
                <p>2. ใส่อย่างน้อย 3 งวด</p>
                <p>3. กดคำนวณสูตรวันนี้</p>
                <p>4. ดูผลลัพธ์ที่ Dashboard</p>
              </div>
              <ValidationNotice validDrawCount={validDrawCount} />
              <PrimaryButton onClick={runCalculation} disabled={isCalculating} full>
                {isCalculating ? <Loader2 className="h-5 w-5 animate-spin" /> : <Calculator className="h-5 w-5" />}
                คำนวณสูตรวันนี้
              </PrimaryButton>
            </div>
          </GlassPanel>
          <GlassPanel>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <SectionHeader icon={BarChart3} title="ผลสลากย้อนหลัง" subtitle="ข้อมูลถูกจัดการผ่าน mock backend service กลาง" />
              <DangerButton onClick={clearDraws} disabled={draws.length === 0}>
                <Trash2 className="h-4 w-4" />
                ล้างทั้งหมด
              </DangerButton>
            </div>
            <ResponsiveDrawTable draws={draws} updateDraw={updateDraw} removeDraw={removeDraw} />
          </GlassPanel>
        </section>
      </div>
    </PageMotion>
  );
}

function ResponsiveDrawTable({ draws, updateDraw, removeDraw }) {
  if (draws.length === 0) {
    return <EmptyState title="ยังไม่มีเลขย้อนหลัง" text="เพิ่มเลข 3 ตัวอย่างน้อย 3 งวดเพื่อเริ่มวิเคราะห์" />;
  }

  return (
    <div className="mt-6 overflow-hidden rounded-3xl border border-white/10">
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-white/10 text-left">
          <thead className="bg-white/[0.04] text-xs uppercase tracking-[0.18em] text-slate-400">
            <tr>
              <th className="px-5 py-4">งวด</th>
              <th className="px-5 py-4">เลข 3 ตัว</th>
              <th className="px-5 py-4">เลขท้าย 2 ตัว</th>
              <th className="px-5 py-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {draws.map((draw, index) => (
              <tr key={draw.id} className="bg-slate-950/30 transition hover:bg-white/[0.04]">
                <td className="px-5 py-4">
                  <TextInput value={draw.round || `งวดที่ ${index + 1}`} onChange={(event) => updateDraw(draw.id, "round", event.target.value)} small />
                </td>
                <td className="px-5 py-4">
                  <TextInput
                    value={draw.number}
                    onChange={(event) => updateDraw(draw.id, "number", event.target.value)}
                    inputMode="numeric"
                    maxLength={3}
                    small
                  />
                </td>
                <td className="px-5 py-4 text-2xl font-black tracking-widest text-cyan-100">{draw.number.slice(-2) || "--"}</td>
                <td className="px-5 py-4 text-right">
                  <IconButton label="ลบงวด" onClick={() => removeDraw(draw.id)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 p-3 md:hidden">
        {draws.map((draw, index) => (
          <div key={draw.id} className="rounded-2xl bg-slate-950/50 p-4 ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-400">รายการที่ {index + 1}</p>
              <IconButton label="ลบงวด" onClick={() => removeDraw(draw.id)}>
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <TextInput value={draw.round || ""} onChange={(event) => updateDraw(draw.id, "round", event.target.value)} small />
              <TextInput
                value={draw.number}
                onChange={(event) => updateDraw(draw.id, "number", event.target.value)}
                inputMode="numeric"
                maxLength={3}
                small
              />
            </div>
            <p className="mt-3 text-sm text-slate-400">
              เลขท้าย 2 ตัว: <span className="font-black text-cyan-100">{draw.number.slice(-2) || "--"}</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatsPage({ analysis }) {
  return (
    <PageMotion>
      <div className="space-y-6">
        <PageTitle icon={BarChart3} title="สถิติเลขออกบ่อยและเลขเย็น" subtitle="แยกหลักร้อย หลักสิบ หลักหน่วย และรวมทุกหลัก" />
        <section className="grid gap-6 xl:grid-cols-2">
          <FrequencyPanel title="รวมทุกหลัก" items={analysis.overallCounts} icon={Flame} tone="hot" />
          <GlassPanel>
            <SectionHeader icon={Trophy} title="Ranking Cards" subtitle="อันดับเลขที่มีน้ำหนักสูงสุดจากข้อมูลย้อนหลัง" />
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {analysis.overallCounts.slice(0, 10).map((item, index) => (
                <RankCard key={item.digit} item={item} index={index} />
              ))}
            </div>
          </GlassPanel>
        </section>
        <section className="grid gap-6 xl:grid-cols-3">
          {["หลักร้อย", "หลักสิบ", "หลักหน่วย"].map((title, index) => (
            <FrequencyPanel key={title} title={title} items={analysis.positionCounts[index]} icon={TrendingUp} tone="hot" />
          ))}
        </section>
        <section className="grid gap-6 xl:grid-cols-3">
          {["เลขเย็นหลักร้อย", "เลขเย็นหลักสิบ", "เลขเย็นหลักหน่วย"].map((title, index) => (
            <FrequencyPanel key={title} title={title} items={analysis.coldByPosition[index]} icon={TrendingDown} tone="cold" />
          ))}
        </section>
      </div>
    </PageMotion>
  );
}

function FrequencyPanel({ title, items, icon, tone }) {
  return (
    <GlassPanel>
      <SectionHeader icon={icon} title={title} subtitle={tone === "cold" ? "เลขที่ออกน้อย เรียงจากน้อยไปมาก" : "ความถี่เลข 0-9 พร้อม progress bar"} />
      <div className="mt-5 space-y-3">
        {items.map((item) => (
          <div key={item.digit} className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`grid h-10 w-10 place-items-center rounded-2xl text-lg font-black ${
                    tone === "cold" ? "bg-sky-300/15 text-sky-100" : "bg-cyan-300/15 text-cyan-100"
                  }`}
                >
                  {item.digit}
                </div>
                <div>
                  <p className="text-sm font-bold text-white">เลข {item.digit}</p>
                  <p className="text-xs text-slate-400">{item.count} ครั้ง</p>
                </div>
              </div>
              <p className="text-sm font-bold text-slate-300">{item.percent}%</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${tone === "cold" ? "bg-gradient-to-r from-sky-300 to-blue-300" : "bg-gradient-to-r from-teal-200 to-cyan-300"}`}
                style={{ width: `${Math.max(8, item.percent)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </GlassPanel>
  );
}

function PredictionPage({ analysis, isCalculating, runCalculation, validDrawCount }) {
  return (
    <PageMotion>
      <div className="space-y-6">
        <PageTitle
          icon={Sparkles}
          title="เลขที่ทำนายงวดถัดไป"
          subtitle="แยกผลแต่ละทฤษฎีพร้อม probability score และสรุปเลขเด่นรวม"
          action={
            <PrimaryButton onClick={runCalculation} disabled={isCalculating}>
              {isCalculating ? <Loader2 className="h-5 w-5 animate-spin" /> : <Calculator className="h-5 w-5" />}
              คำนวณใหม่
            </PrimaryButton>
          }
        />
        <ValidationNotice validDrawCount={validDrawCount} />
        {isCalculating ? (
          <LoadingPanel />
        ) : (
          <>
            <GlassPanel>
              <SectionHeader icon={Target} title="สรุปเลขเด่นรวม" subtitle="คะแนนรวมจาก 3 ทฤษฎีหลัก" />
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {analysis.combined.threeDigits.map((item, index) => (
                  <PredictionTile key={item.number} item={item} index={index} />
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {analysis.combined.digits.map((digit) => (
                  <Badge key={digit} tone="emerald">✨ เลขเด่น {digit}</Badge>
                ))}
              </div>
            </GlassPanel>
            <section className="grid gap-6 xl:grid-cols-3">
              {analysis.theories.map((theory) => (
                <TheoryPanel key={theory.name} theory={theory} />
              ))}
            </section>
            <Disclaimer />
          </>
        )}
      </div>
    </PageMotion>
  );
}

function TheoryPanel({ theory }) {
  return (
    <GlassPanel>
      <div className="flex items-start justify-between gap-4">
        <SectionHeader icon={Sparkles} title={theory.name} subtitle={theory.badge} />
        <Badge tone={theory.accent}>{theory.badge}</Badge>
      </div>
      <div className="mt-5">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">เลขเด่น 0-9</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {theory.digits.map((digit) => (
            <DigitChip key={digit} digit={digit} tone={theory.accent} />
          ))}
        </div>
      </div>
      <div className="mt-5">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">เลข 2 ตัวแนะนำ</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {theory.twoDigits.map((number) => (
            <Badge key={number} tone="slate">{number}</Badge>
          ))}
        </div>
      </div>
      <div className="mt-5 space-y-3">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">เลข 3 ตัวแนะนำ</p>
        {theory.threeDigits.map((item, index) => (
          <div key={item.number} className="rounded-2xl bg-white/[0.04] p-3 ring-1 ring-white/10">
            <div className="flex items-center justify-between">
              <p className="text-2xl font-black tracking-widest text-white">{item.number}</p>
              <p className="text-sm font-bold text-cyan-100">{item.score}%</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full bg-gradient-to-r from-teal-200 via-cyan-200 to-sky-300" style={{ width: `${item.score}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-500">อันดับ {index + 1}</p>
          </div>
        ))}
      </div>
    </GlassPanel>
  );
}

function WalletPage({ buys, setBuys, notify, totalAmount }) {
  const blankForm = {
    number: "",
    type: "3 ตัว",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    note: "",
    status: "รอตรวจ",
  };
  const [form, setForm] = useState(blankForm);
  const [editingId, setEditingId] = useState(null);

  const resetForm = () => {
    setForm(blankForm);
    setEditingId(null);
  };

  const saveBuy = () => {
    const limit = form.type === "2 ตัว" ? 2 : 3;
    const number = cleanDigits(form.number, limit);
    if (number.length !== limit) {
      notify("error", `กรุณากรอกเลข ${limit} หลักให้ครบ`);
      return;
    }
    if (!form.amount || Number(form.amount) <= 0) {
      notify("error", "กรุณากรอกจำนวนเงินให้ถูกต้อง");
      return;
    }

    const payload = {
      ...form,
      number,
      amount: Number(form.amount),
    };

    if (editingId) {
      setBuys((current) => current.map((item) => (item.id === editingId ? { ...item, ...payload } : item)));
      notify("success", "แก้ไขโพยซื้อแล้ว");
    } else {
      setBuys((current) => [{ ...payload, id: crypto.randomUUID() }, ...current]);
      notify("success", "บันทึกเลขที่ซื้อแล้ว");
    }
    resetForm();
  };

  const editBuy = (item) => {
    setEditingId(item.id);
    setForm({
      number: item.number,
      type: item.type,
      amount: String(item.amount),
      date: item.date,
      note: item.note || "",
      status: item.status,
    });
  };

  const removeBuy = (id) => {
    setBuys((current) => current.filter((item) => item.id !== id));
    notify("success", "ลบโพยซื้อแล้ว");
  };

  const changeStatus = (id, status) => {
    setBuys((current) => current.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  return (
    <PageMotion>
      <div className="space-y-6">
        <PageTitle
          icon={Ticket}
          title="บันทึกเลขที่ซื้อ"
          subtitle="เพิ่ม แก้ไข ลบ และเปลี่ยนสถานะโพยซื้อ โดยบันทึกผ่าน mock backend service"
        />
        <section className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
          <GlassPanel>
            <SectionHeader icon={Save} title={editingId ? "แก้ไขโพยซื้อ" : "เพิ่มเลขที่ซื้อ"} subtitle="รองรับเลข 2 ตัว 3 ตัว และเลขเด่น" />
            <div className="mt-6 grid gap-4">
              <TextInput value={form.number} onChange={(event) => setForm({ ...form, number: cleanDigits(event.target.value, form.type === "2 ตัว" ? 2 : 3) })} placeholder="เลข" inputMode="numeric" />
              <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value, number: "" })}>
                {buyTypes.map((type) => <option key={type}>{type}</option>)}
              </Select>
              <TextInput value={form.amount} onChange={(event) => setForm({ ...form, amount: cleanDigits(event.target.value, 7) })} placeholder="จำนวนเงิน" inputMode="numeric" />
              <TextInput value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} type="date" />
              <TextInput value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="หมายเหตุ" />
              <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                {buyStatuses.map((status) => <option key={status}>{status}</option>)}
              </Select>
              <div className="flex flex-col gap-3 sm:flex-row">
                <PrimaryButton onClick={saveBuy} full>
                  <Save className="h-5 w-5" />
                  {editingId ? "บันทึกการแก้ไข" : "เพิ่มรายการ"}
                </PrimaryButton>
                {editingId && (
                  <SecondaryButton onClick={resetForm}>
                    <X className="h-5 w-5" />
                    ยกเลิก
                  </SecondaryButton>
                )}
              </div>
            </div>
          </GlassPanel>
          <GlassPanel>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <SectionHeader icon={WalletCards} title="รายการโพยซื้อ" subtitle={`${buys.length} รายการ • ยอดรวม ${totalAmount.toLocaleString("th-TH")} บาท`} />
              <Badge tone="cyan">💾 Mock backend</Badge>
            </div>
            {buys.length === 0 ? (
              <EmptyState title="ยังไม่มีเลขที่ซื้อ" text="เพิ่มรายการด้านซ้ายเพื่อเริ่มจัดการโพยซื้อ" />
            ) : (
              <div className="mt-6 overflow-hidden rounded-3xl border border-white/10">
                <div className="hidden overflow-x-auto lg:block">
                  <table className="min-w-full divide-y divide-white/10 text-left">
                    <thead className="bg-white/[0.04] text-xs uppercase tracking-[0.16em] text-slate-400">
                      <tr>
                        <th className="px-5 py-4">เลข</th>
                        <th className="px-5 py-4">ประเภท</th>
                        <th className="px-5 py-4">จำนวนเงิน</th>
                        <th className="px-5 py-4">วันที่</th>
                        <th className="px-5 py-4">สถานะ</th>
                        <th className="px-5 py-4 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {buys.map((item) => (
                        <tr key={item.id} className="bg-slate-950/30 hover:bg-white/[0.04]">
                          <td className="px-5 py-4 text-2xl font-black tracking-widest text-cyan-100">{item.number}</td>
                          <td className="px-5 py-4 text-slate-300">{item.type}</td>
                          <td className="px-5 py-4 text-slate-300">{Number(item.amount).toLocaleString("th-TH")} บาท</td>
                          <td className="px-5 py-4 text-slate-300">{item.date}</td>
                          <td className="px-5 py-4">
                            <Select value={item.status} onChange={(event) => changeStatus(item.id, event.target.value)} small>
                              {buyStatuses.map((status) => <option key={status}>{status}</option>)}
                            </Select>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex justify-end gap-2">
                              <IconButton label="แก้ไข" onClick={() => editBuy(item)}><Pencil className="h-4 w-4" /></IconButton>
                              <IconButton label="ลบ" onClick={() => removeBuy(item.id)}><Trash2 className="h-4 w-4" /></IconButton>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-3 p-3 lg:hidden">
                  {buys.map((item) => (
                    <div key={item.id} className="rounded-2xl bg-slate-950/50 p-4 ring-1 ring-white/10">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-3xl font-black tracking-widest text-cyan-100">{item.number}</p>
                          <p className="mt-1 text-sm text-slate-400">{item.type} • {Number(item.amount).toLocaleString("th-TH")} บาท</p>
                          <p className="text-xs text-slate-500">{item.date} {item.note ? `• ${item.note}` : ""}</p>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-2">
                        <Select value={item.status} onChange={(event) => changeStatus(item.id, event.target.value)} small>
                          {buyStatuses.map((status) => <option key={status}>{status}</option>)}
                        </Select>
                        <IconButton label="แก้ไข" onClick={() => editBuy(item)}><Pencil className="h-4 w-4" /></IconButton>
                        <IconButton label="ลบ" onClick={() => removeBuy(item.id)}><Trash2 className="h-4 w-4" /></IconButton>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </GlassPanel>
        </section>
      </div>
    </PageMotion>
  );
}

function AdminPage({ adminSession, setAdminSession, draws, buys, analysis, totalAmount, notify, refreshBackendData, isBackendLoading }) {
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [drawForm, setDrawForm] = useState({
    round: "",
    drawDate: new Date().toISOString().slice(0, 10),
    number3: "",
    number2: "",
    laoSet: "",
  });
  const [editingDrawId, setEditingDrawId] = useState(null);
  const [buyForm, setBuyForm] = useState({
    number: "",
    type: "3 ตัว",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    note: "",
    status: "รอตรวจ",
  });
  const [editingBuyId, setEditingBuyId] = useState(null);
  const isAdminAuthorized = Boolean(adminSession?.token && mockBackend.verifyAdminToken(adminSession.token));

  const loginAdmin = async () => {
    setIsAuthLoading(true);
    try {
      const session = await mockBackend.loginAdmin(loginForm.email, loginForm.password);
      setAdminSession(session);
      notify("success", "เข้าสู่ระบบ Admin สำเร็จ");
    } catch (error) {
      notify("error", error.message);
    } finally {
      setIsAuthLoading(false);
    }
  };

  const logoutAdmin = async () => {
    await mockBackend.logoutAdmin();
    setAdminSession(null);
    notify("success", "ออกจากระบบ Admin แล้ว");
  };

  const resetDrawForm = () => {
    setEditingDrawId(null);
    setDrawForm({
      round: "",
      drawDate: new Date().toISOString().slice(0, 10),
      number3: "",
      number2: "",
      laoSet: "",
    });
  };

  const saveDraw = async () => {
    if (!/^\d{3}$/.test(drawForm.number3)) {
      notify("error", "กรุณากรอกเลข 3 ตัวให้ครบ");
      return;
    }
    if (!/^\d{2}$/.test(drawForm.number2 || drawForm.number3.slice(-2))) {
      notify("error", "กรุณากรอกเลข 2 ตัวให้ครบ");
      return;
    }
    const payload = {
      ...drawForm,
      number2: drawForm.number2 || drawForm.number3.slice(-2),
      laoSet: drawForm.laoSet || drawForm.number3.split("").join("-"),
    };
    if (editingDrawId) {
      await mockBackend.updateDraw(editingDrawId, payload, adminSession.token);
      notify("success", "แก้ไขผลหวยย้อนหลังแล้ว");
    } else {
      await mockBackend.createDraw(payload, adminSession.token);
      notify("success", "เพิ่มผลหวยย้อนหลังแล้ว");
    }
    resetDrawForm();
    await refreshBackendData();
  };

  const editDraw = (draw) => {
    setEditingDrawId(draw.id);
    setDrawForm({
      round: draw.round || "",
      drawDate: draw.drawDate || new Date().toISOString().slice(0, 10),
      number3: draw.number3 || draw.number || "",
      number2: draw.number2 || (draw.number || "").slice(-2),
      laoSet: draw.laoSet || "",
    });
  };

  const deleteDraw = async (id) => {
    await mockBackend.deleteDraw(id, adminSession.token);
    notify("success", "ลบผลหวยย้อนหลังแล้ว");
    await refreshBackendData();
  };

  const resetBuyForm = () => {
    setEditingBuyId(null);
    setBuyForm({
      number: "",
      type: "3 ตัว",
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      note: "",
      status: "รอตรวจ",
    });
  };

  const saveAdminBuy = async () => {
    const limit = buyForm.type === "2 ตัว" ? 2 : 3;
    if (cleanDigits(buyForm.number, limit).length !== limit) {
      notify("error", `กรุณากรอกเลข ${limit} หลักให้ครบ`);
      return;
    }
    if (!buyForm.amount || Number(buyForm.amount) <= 0) {
      notify("error", "กรุณากรอกจำนวนเงินให้ถูกต้อง");
      return;
    }
    const payload = { ...buyForm, number: cleanDigits(buyForm.number, limit), amount: Number(buyForm.amount) };
    if (editingBuyId) {
      await mockBackend.updateUserNumber(editingBuyId, payload, adminSession.token);
      notify("success", "แก้ไขข้อมูลเลขที่ผู้ใช้บันทึกแล้ว");
    } else {
      await mockBackend.createUserNumber(payload, adminSession.token);
      notify("success", "เพิ่มเลขผู้ใช้ในระบบกลางแล้ว");
    }
    resetBuyForm();
    await refreshBackendData();
  };

  const editAdminBuy = (item) => {
    setEditingBuyId(item.id);
    setBuyForm({
      number: item.number,
      type: item.type,
      amount: String(item.amount),
      date: item.date,
      note: item.note || "",
      status: item.status,
    });
  };

  const deleteAdminBuy = async (id) => {
    await mockBackend.deleteUserNumber(id, adminSession.token);
    notify("success", "ลบเลขที่ผู้ใช้บันทึกแล้ว");
    await refreshBackendData();
  };

  const updateAdminBuyStatus = async (id, status) => {
    await mockBackend.updateUserNumber(id, { status }, adminSession.token);
    await refreshBackendData();
  };

  const exportCsv = (type) => {
    const rows =
      type === "draws"
        ? draws.map((draw) => ({
            round: draw.round,
            drawDate: draw.drawDate,
            number3: draw.number3 || draw.number,
            number2: draw.number2 || (draw.number || "").slice(-2),
            laoSet: draw.laoSet,
          }))
        : buys.map((item) => ({
            number: item.number,
            type: item.type,
            amount: item.amount,
            date: item.date,
            note: item.note,
            status: item.status,
          }));
    downloadCsv(`vip-lao-${type}.csv`, rows);
    notify("success", `Export CSV ${type} แล้ว`);
  };

  if (!isAdminAuthorized) {
    return (
      <PageMotion>
        <section className="min-h-[calc(100vh-7rem)] rounded-[32px] border border-amber-300/20 bg-[linear-gradient(145deg,rgba(8,8,10,0.96),rgba(28,19,7,0.88),rgba(3,7,18,0.96))] p-5 shadow-2xl shadow-black/40 sm:p-8">
          <div className="mx-auto grid max-w-5xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <Badge tone="gold">👑 Admin Control Room</Badge>
              <h1 className="mt-5 text-4xl font-black leading-tight text-white sm:text-5xl">
                หลังบ้าน VIP สำหรับจัดการหวยลาวพัฒนา
              </h1>
              <p className="mt-5 max-w-xl text-sm leading-7 text-amber-100/70">
                Mock backend แยก service file พร้อมโครงสร้างที่ย้ายไป Supabase หรือ Firebase ได้ภายหลัง โดยไม่ใช้ localStorage เป็นข้อมูลกลาง
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <AdminMiniMetric icon={Database} label="Backend" value={mockBackend.provider} />
                <AdminMiniMetric icon={ShieldCheck} label="Role" value="Admin" />
                <AdminMiniMetric icon={Download} label="Export" value="CSV Ready" />
              </div>
            </div>
            <div className="rounded-[30px] border border-amber-200/20 bg-black/45 p-5 shadow-2xl backdrop-blur-xl sm:p-6">
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-amber-200 to-yellow-400 text-slate-950">
                  <Lock className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-white">Login Admin</h2>
                  <p className="text-sm text-amber-100/60">กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลเท่านั้น</p>
                </div>
              </div>
              <div className="mt-6 space-y-4">
                <AdminInput value={loginForm.email} onChange={(event) => setLoginForm({ ...loginForm, email: event.target.value })} placeholder="Admin email" />
                <AdminInput value={loginForm.password} onChange={(event) => setLoginForm({ ...loginForm, password: event.target.value })} placeholder="Password" type="password" />
                <GoldButton onClick={loginAdmin} disabled={isAuthLoading} full>
                  {isAuthLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-5 w-5" />}
                  เข้าสู่ระบบ Admin
                </GoldButton>
              </div>
            </div>
          </div>
        </section>
      </PageMotion>
    );
  }

  const adminStats = [
    { label: "ผลงวดย้อนหลัง", value: `${draws.length} งวด`, icon: CalendarDays },
    { label: "เลขผู้ใช้บันทึก", value: `${buys.length} รายการ`, icon: Users },
    { label: "ยอดเงินรวม", value: `${totalAmount.toLocaleString("th-TH")} บาท`, icon: WalletCards },
    { label: "เลขแนะนำ", value: analysis.combined.threeDigits[0]?.number || "---", icon: Target },
  ];

  return (
    <PageMotion>
      <div className="space-y-6">
        <section className="rounded-[32px] border border-amber-300/20 bg-[linear-gradient(145deg,rgba(8,8,10,0.96),rgba(30,21,8,0.88),rgba(4,9,20,0.96))] p-5 shadow-2xl shadow-black/35 sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <Badge tone="gold">👑 Admin Dashboard</Badge>
              <h1 className="mt-4 text-3xl font-black text-white sm:text-4xl">ระบบหลังบ้านหวยลาวพัฒนา</h1>
              <p className="mt-2 text-sm text-amber-100/65">
                จัดการข้อมูลกลางผ่าน mock backend service พร้อมย้ายไป Supabase/Firebase ได้
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <GoldButton onClick={() => exportCsv("draws")}><Download className="h-5 w-5" /> Export ผลหวย</GoldButton>
              <GoldButton onClick={() => exportCsv("buys")}><Download className="h-5 w-5" /> Export โพยผู้ใช้</GoldButton>
              <DarkButton onClick={logoutAdmin}><LogOut className="h-5 w-5" /> Logout</DarkButton>
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {adminStats.map((item) => (
              <AdminStatCard key={item.label} item={item} />
            ))}
          </div>
        </section>

        {isBackendLoading && <LoadingPanel />}

        <section className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
          <AdminPanel>
            <SectionHeader icon={CalendarDays} title={editingDrawId ? "แก้ไขผลหวยย้อนหลัง" : "เพิ่มผลหวยย้อนหลัง"} subtitle="วันที่ออกผล เลข 3 ตัว เลข 2 ตัว และชุดเลขลาวพัฒนา" emoji="📅" />
            <div className="mt-5 grid gap-4">
              <AdminInput value={drawForm.round} onChange={(event) => setDrawForm({ ...drawForm, round: event.target.value })} placeholder="ชื่องวด เช่น งวดล่าสุด" />
              <AdminInput value={drawForm.drawDate} onChange={(event) => setDrawForm({ ...drawForm, drawDate: event.target.value })} type="date" />
              <AdminInput value={drawForm.number3} onChange={(event) => setDrawForm({ ...drawForm, number3: cleanDigits(event.target.value, 3), number2: cleanDigits(event.target.value, 3).slice(-2) })} placeholder="เลข 3 ตัว" inputMode="numeric" maxLength={3} />
              <AdminInput value={drawForm.number2} onChange={(event) => setDrawForm({ ...drawForm, number2: cleanDigits(event.target.value, 2) })} placeholder="เลข 2 ตัว" inputMode="numeric" maxLength={2} />
              <AdminInput value={drawForm.laoSet} onChange={(event) => setDrawForm({ ...drawForm, laoSet: event.target.value })} placeholder="ชุดเลขลาวพัฒนา เช่น 5-9-1" />
              <div className="flex flex-col gap-3 sm:flex-row">
                <GoldButton onClick={saveDraw} full><Save className="h-5 w-5" /> {editingDrawId ? "บันทึกการแก้ไข" : "เพิ่มผลหวย"}</GoldButton>
                {editingDrawId && <DarkButton onClick={resetDrawForm}><X className="h-5 w-5" /> ยกเลิก</DarkButton>}
              </div>
            </div>
          </AdminPanel>

          <AdminPanel>
            <SectionHeader icon={Database} title="จัดการผลหวยย้อนหลัง" subtitle="เพิ่ม แก้ไข ลบ และ export เป็น CSV" emoji="🗂️" />
            <AdminDrawTable draws={draws} onEdit={editDraw} onDelete={deleteDraw} />
          </AdminPanel>
        </section>

        <section className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
          <AdminPanel>
            <SectionHeader icon={Users} title={editingBuyId ? "แก้ไขข้อมูลผู้ใช้" : "เพิ่มเลขผู้ใช้"} subtitle="จัดการเลขที่ผู้ใช้บันทึกจากระบบกลาง" emoji="👥" />
            <div className="mt-5 grid gap-4">
              <AdminInput value={buyForm.number} onChange={(event) => setBuyForm({ ...buyForm, number: cleanDigits(event.target.value, buyForm.type === "2 ตัว" ? 2 : 3) })} placeholder="เลข" inputMode="numeric" />
              <AdminSelect value={buyForm.type} onChange={(event) => setBuyForm({ ...buyForm, type: event.target.value, number: "" })}>
                {buyTypes.map((type) => <option key={type}>{type}</option>)}
              </AdminSelect>
              <AdminInput value={buyForm.amount} onChange={(event) => setBuyForm({ ...buyForm, amount: cleanDigits(event.target.value, 8) })} placeholder="จำนวนเงิน" inputMode="numeric" />
              <AdminInput value={buyForm.date} onChange={(event) => setBuyForm({ ...buyForm, date: event.target.value })} type="date" />
              <AdminInput value={buyForm.note} onChange={(event) => setBuyForm({ ...buyForm, note: event.target.value })} placeholder="หมายเหตุ" />
              <AdminSelect value={buyForm.status} onChange={(event) => setBuyForm({ ...buyForm, status: event.target.value })}>
                {buyStatuses.map((status) => <option key={status}>{status}</option>)}
              </AdminSelect>
              <div className="flex flex-col gap-3 sm:flex-row">
                <GoldButton onClick={saveAdminBuy} full><Save className="h-5 w-5" /> {editingBuyId ? "บันทึกการแก้ไข" : "เพิ่มข้อมูลผู้ใช้"}</GoldButton>
                {editingBuyId && <DarkButton onClick={resetBuyForm}><X className="h-5 w-5" /> ยกเลิก</DarkButton>}
              </div>
            </div>
          </AdminPanel>

          <AdminPanel>
            <SectionHeader icon={WalletCards} title="จัดการเลขที่ผู้ใช้บันทึก" subtitle="แก้ไข ลบ เปลี่ยนสถานะ และ export CSV" emoji="🎟️" />
            <AdminBuyTable buys={buys} onEdit={editAdminBuy} onDelete={deleteAdminBuy} onStatusChange={updateAdminBuyStatus} />
          </AdminPanel>
        </section>
      </div>
    </PageMotion>
  );
}

function AdminPanel({ children }) {
  return (
    <section className="rounded-[28px] border border-amber-300/18 bg-black/45 p-5 shadow-2xl shadow-black/30 backdrop-blur-2xl sm:p-6">
      {children}
    </section>
  );
}

function AdminStatCard({ item }) {
  const Icon = item.icon;
  return (
    <div className="rounded-3xl border border-amber-200/15 bg-gradient-to-br from-amber-200/14 via-yellow-500/8 to-black/20 p-5 shadow-xl">
      <div className="flex items-center justify-between">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-amber-200 to-yellow-400 text-slate-950">
          <Icon className="h-6 w-6" />
        </div>
        <span className="text-xl">👑</span>
      </div>
      <p className="mt-5 text-sm text-amber-100/60">{item.label}</p>
      <p className="mt-1 text-2xl font-black text-white">{item.value}</p>
    </div>
  );
}

function AdminMiniMetric({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl border border-amber-200/15 bg-black/35 p-4">
      <Icon className="h-5 w-5 text-amber-200" />
      <p className="mt-3 text-xs text-amber-100/55">{label}</p>
      <p className="text-sm font-black text-white">{value}</p>
    </div>
  );
}

function AdminDrawTable({ draws, onEdit, onDelete }) {
  if (draws.length === 0) {
    return <EmptyState title="ยังไม่มีผลหวยย้อนหลัง" text="เพิ่มผลงวดแรกจากฟอร์มด้านซ้าย" />;
  }
  return (
    <div className="mt-5 overflow-hidden rounded-3xl border border-amber-200/15">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-amber-200/10 text-left">
          <thead className="bg-amber-200/8 text-xs uppercase tracking-[0.16em] text-amber-100/60">
            <tr>
              <th className="px-4 py-4">วันที่</th>
              <th className="px-4 py-4">งวด</th>
              <th className="px-4 py-4">เลข 3 ตัว</th>
              <th className="px-4 py-4">เลข 2 ตัว</th>
              <th className="px-4 py-4">ชุดเลข</th>
              <th className="px-4 py-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-amber-200/10">
            {draws.map((draw) => (
              <tr key={draw.id} className="bg-black/20 hover:bg-amber-200/5">
                <td className="px-4 py-4 text-sm text-slate-300">{draw.drawDate || "-"}</td>
                <td className="px-4 py-4 text-sm text-slate-300">{draw.round}</td>
                <td className="px-4 py-4 text-2xl font-black tracking-widest text-amber-100">{draw.number3 || draw.number}</td>
                <td className="px-4 py-4 text-xl font-black tracking-widest text-yellow-200">{draw.number2 || (draw.number || "").slice(-2)}</td>
                <td className="px-4 py-4 text-sm text-slate-300">{draw.laoSet || "-"}</td>
                <td className="px-4 py-4">
                  <div className="flex justify-end gap-2">
                    <IconButton label="แก้ไขผลหวย" onClick={() => onEdit(draw)}><Pencil className="h-4 w-4" /></IconButton>
                    <IconButton label="ลบผลหวย" onClick={() => onDelete(draw.id)}><Trash2 className="h-4 w-4" /></IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminBuyTable({ buys, onEdit, onDelete, onStatusChange }) {
  if (buys.length === 0) {
    return <EmptyState title="ยังไม่มีเลขที่ผู้ใช้บันทึก" text="เพิ่มข้อมูลจากฟอร์มด้านซ้ายหรือรอผู้ใช้บันทึกเลข" />;
  }
  return (
    <div className="mt-5 overflow-hidden rounded-3xl border border-amber-200/15">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-amber-200/10 text-left">
          <thead className="bg-amber-200/8 text-xs uppercase tracking-[0.16em] text-amber-100/60">
            <tr>
              <th className="px-4 py-4">เลข</th>
              <th className="px-4 py-4">ประเภท</th>
              <th className="px-4 py-4">ยอดเงิน</th>
              <th className="px-4 py-4">วันที่</th>
              <th className="px-4 py-4">สถานะ</th>
              <th className="px-4 py-4">หมายเหตุ</th>
              <th className="px-4 py-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-amber-200/10">
            {buys.map((item) => (
              <tr key={item.id} className="bg-black/20 hover:bg-amber-200/5">
                <td className="px-4 py-4 text-2xl font-black tracking-widest text-amber-100">{item.number}</td>
                <td className="px-4 py-4 text-sm text-slate-300">{item.type}</td>
                <td className="px-4 py-4 text-sm text-slate-300">{Number(item.amount).toLocaleString("th-TH")} บาท</td>
                <td className="px-4 py-4 text-sm text-slate-300">{item.date}</td>
                <td className="px-4 py-4">
                  <AdminSelect value={item.status} onChange={(event) => onStatusChange(item.id, event.target.value)} small>
                    {buyStatuses.map((status) => <option key={status}>{status}</option>)}
                  </AdminSelect>
                </td>
                <td className="px-4 py-4 text-sm text-slate-400">{item.note || "-"}</td>
                <td className="px-4 py-4">
                  <div className="flex justify-end gap-2">
                    <IconButton label="แก้ไขข้อมูลผู้ใช้" onClick={() => onEdit(item)}><Pencil className="h-4 w-4" /></IconButton>
                    <IconButton label="ลบข้อมูลผู้ใช้" onClick={() => onDelete(item.id)}><Trash2 className="h-4 w-4" /></IconButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdminInput({ className = "", ...props }) {
  return (
    <input
      className={`w-full rounded-2xl border border-amber-200/15 bg-black/45 px-4 py-3 text-white outline-none transition placeholder:text-amber-100/35 focus:border-amber-200/60 focus:ring-4 focus:ring-amber-200/10 ${className}`}
      {...props}
    />
  );
}

function AdminSelect({ small = false, children, ...props }) {
  return (
    <select
      className={`w-full rounded-2xl border border-amber-200/15 bg-black/60 ${small ? "px-3 py-2 text-sm" : "px-4 py-3"} text-white outline-none transition focus:border-amber-200/60 focus:ring-4 focus:ring-amber-200/10`}
      {...props}
    >
      {children}
    </select>
  );
}

function GoldButton({ children, full = false, ...props }) {
  return (
    <button
      type="button"
      className={`${full ? "w-full" : ""} inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-400 px-4 py-2 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60`}
      {...props}
    >
      {children}
    </button>
  );
}

function DarkButton({ children, ...props }) {
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-amber-200/15 bg-black/45 px-4 py-2 text-sm font-bold text-amber-50 transition hover:bg-amber-200/10"
      {...props}
    >
      {children}
    </button>
  );
}

function SummaryCard({ item }) {
  const Icon = item.icon;
  return (
    <div className={`rounded-[26px] border border-white/10 bg-gradient-to-br ${item.tone} p-5 shadow-xl shadow-black/20 backdrop-blur-xl transition duration-200 hover:-translate-y-1 hover:border-white/20`}>
      <div className="flex items-center justify-between gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/10">
          <Icon className="h-6 w-6 text-white" />
        </div>
        <span className="text-lg leading-none">{item.emoji || "✨"}</span>
      </div>
      <p className="mt-5 text-sm text-slate-400">{item.label}</p>
      <p className="mt-1 text-2xl font-black text-white">{item.value}</p>
      <p className="mt-2 text-xs leading-5 text-slate-400">{item.detail}</p>
    </div>
  );
}

function PageTitle({ icon: Icon, title, subtitle, action, emoji = "💠" }) {
  return (
    <section className="rounded-[30px] border border-white/10 bg-slate-950/70 p-5 shadow-2xl shadow-black/25 backdrop-blur-2xl sm:p-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="grid h-13 w-13 shrink-0 place-items-center rounded-3xl bg-gradient-to-br from-teal-200 via-cyan-200 to-sky-300 text-slate-950 shadow-lg shadow-cyan-500/15">
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-normal text-white sm:text-3xl">
              <span className="mr-2">{emoji}</span>
              {title}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400 sm:text-base">{subtitle}</p>
          </div>
        </div>
        {action}
      </div>
    </section>
  );
}

function GlassPanel({ children }) {
  return (
    <section className="rounded-[28px] border border-white/10 bg-slate-950/64 p-5 shadow-2xl shadow-black/25 backdrop-blur-2xl sm:p-6">
      {children}
    </section>
  );
}

function SectionHeader({ icon: Icon, title, subtitle, emoji = "✨" }) {
  return (
    <div className="flex items-start gap-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-cyan-200/10 text-cyan-100 ring-1 ring-cyan-200/15">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <h2 className="text-xl font-black text-white">
          <span className="mr-2">{emoji}</span>
          {title}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

function PredictionTile({ item, index, compact = false }) {
  const tones = [
    "from-teal-200/24 via-cyan-300/12 to-sky-300/10",
    "from-emerald-300/18 via-teal-300/12 to-cyan-400/10",
    "from-sky-300/20 via-blue-300/12 to-teal-300/10",
  ];
  return (
    <div className={`rounded-3xl border border-white/10 bg-gradient-to-br ${tones[index % tones.length]} p-4 shadow-lg transition duration-200 hover:-translate-y-1 hover:border-white/20`}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">#{index + 1}</p>
        <p className="text-sm font-black text-cyan-100">{item.score}%</p>
      </div>
      <p className={`${compact ? "text-3xl" : "text-4xl"} mt-3 font-black tracking-[0.16em] text-white`}>{item.number}</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-900">
        <div className="h-full rounded-full bg-gradient-to-r from-teal-200 via-cyan-200 to-sky-300" style={{ width: `${item.score}%` }} />
      </div>
    </div>
  );
}

function RankCard({ item, index }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4 text-center">
      <p className="text-xs text-slate-500">อันดับ {index + 1}</p>
      <p className="mt-2 text-4xl font-black text-white">{item.digit}</p>
      <p className="mt-2 text-sm text-cyan-100">{item.count} ครั้ง</p>
    </div>
  );
}

function ValidationNotice({ validDrawCount }) {
  if (validDrawCount >= 6) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-cyan-300/20 bg-cyan-300/10 p-4 text-sm text-cyan-50">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
        <p>ข้อมูล {validDrawCount} งวด พร้อมวิเคราะห์ในระดับแนะนำ</p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-sky-300/20 bg-sky-300/10 p-4 text-sm text-sky-50">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
      <p>{validDrawCount < 3 ? "ต้องใส่อย่างน้อย 3 งวดก่อนคำนวณ" : "คำนวณได้แล้ว แต่แนะนำ 6 งวดขึ้นไปเพื่อให้ข้อมูลนิ่งขึ้น"}</p>
    </div>
  );
}

function LoadingPanel() {
  return (
    <GlassPanel>
      <div className="grid min-h-72 place-items-center text-center">
        <div>
          <Loader2 className="mx-auto h-12 w-12 animate-spin text-cyan-100" />
          <p className="mt-5 text-xl font-black text-white">กำลังคำนวณสูตรวันนี้</p>
          <p className="mt-2 text-sm text-slate-400">ประมวลผล Frequency, Markov และ Monte Carlo</p>
        </div>
      </div>
    </GlassPanel>
  );
}

function EmptyState({ title, text }) {
  return (
    <div className="mt-6 rounded-3xl border border-dashed border-white/15 bg-white/[0.03] p-8 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-white/10 text-slate-300">
        <AlertCircle className="h-7 w-7" />
      </div>
      <p className="mt-4 text-lg font-black text-white">{title}</p>
      <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
    </div>
  );
}

function Disclaimer() {
  return (
    <div className="rounded-[24px] border border-cyan-300/20 bg-cyan-300/10 p-4 text-sm leading-7 text-cyan-50">
      <span className="font-black">💡 หมายเหตุ:</span> เป็นการวิเคราะห์จากข้อมูลย้อนหลังเพื่อความบันเทิงเท่านั้น ไม่รับประกันผลลัพธ์
    </div>
  );
}

function Toast({ toast }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-3xl border border-white/10 bg-slate-950/90 p-4 text-sm text-white shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-start gap-3">
            <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-2xl ${toast.type === "error" ? "bg-rose-400/15 text-rose-200" : "bg-cyan-300/15 text-cyan-100"}`}>
              {toast.type === "error" ? <AlertCircle className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
            </div>
            <p className="leading-6">{toast.message}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PrimaryButton({ children, full = false, ...props }) {
  return (
    <button
      type="button"
      className={`${full ? "w-full" : ""} inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-200 via-cyan-200 to-sky-300 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 transition duration-200 hover:-translate-y-0.5 hover:shadow-cyan-400/30 disabled:pointer-events-none disabled:opacity-60`}
      {...props}
    >
      {children}
    </button>
  );
}

function SecondaryButton({ children, ...props }) {
  return (
    <button
      type="button"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-3 text-sm font-bold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-white/10"
      {...props}
    >
      {children}
    </button>
  );
}

function DangerButton({ children, ...props }) {
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-rose-300/20 bg-rose-400/10 px-4 py-2 text-sm font-bold text-rose-100 transition hover:bg-rose-400/15 disabled:pointer-events-none disabled:opacity-50"
      {...props}
    >
      {children}
    </button>
  );
}

function IconButton({ label, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="inline-grid h-10 w-10 place-items-center rounded-2xl border border-white/10 bg-white/[0.06] text-slate-200 transition hover:bg-white/12 hover:text-white"
      {...props}
    >
      {children}
    </button>
  );
}

function TextInput({ small = false, className = "", ...props }) {
  return (
    <input
      className={`w-full rounded-2xl border border-white/10 bg-slate-950/60 ${small ? "px-3 py-2 text-sm" : "px-4 py-3"} text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-200/60 focus:ring-4 focus:ring-cyan-300/10 ${className}`}
      {...props}
    />
  );
}

function Select({ small = false, children, ...props }) {
  return (
    <select
      className={`w-full rounded-2xl border border-white/10 bg-slate-950/80 ${small ? "px-3 py-2 text-sm" : "px-4 py-3"} text-white outline-none transition focus:border-cyan-200/60 focus:ring-4 focus:ring-cyan-300/10`}
      {...props}
    >
      {children}
    </select>
  );
}

function Pill({ children }) {
  return (
    <span className="inline-flex items-center rounded-full border border-cyan-200/20 bg-cyan-200/10 px-4 py-2 text-xs font-black uppercase tracking-[0.22em] text-cyan-50">
      {children}
    </span>
  );
}

function Badge({ children, tone = "slate" }) {
  const tones = {
    emerald: "bg-emerald-300/12 text-emerald-50 ring-emerald-300/20",
    cyan: "bg-cyan-300/12 text-cyan-50 ring-cyan-300/20",
    sky: "bg-sky-300/12 text-sky-50 ring-sky-300/20",
    gold: "bg-amber-300/12 text-amber-50 ring-amber-300/25",
    amber: "bg-cyan-300/12 text-cyan-50 ring-cyan-300/20",
    purple: "bg-sky-300/12 text-sky-50 ring-sky-300/20",
    slate: "bg-white/[0.06] text-slate-200 ring-white/10",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ring-1 ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  );
}

function DigitChip({ digit, tone }) {
  const tones = {
    emerald: "from-emerald-200 to-cyan-300",
    cyan: "from-cyan-200 to-sky-300",
    sky: "from-sky-200 to-blue-300",
    amber: "from-teal-200 to-cyan-300",
    purple: "from-sky-200 to-cyan-300",
  };
  return (
    <span className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${tones[tone] || tones.emerald} text-xl font-black text-slate-950 shadow-lg`}>
      {digit}
    </span>
  );
}

function StatusBadge({ status }) {
  const tone = {
    รอตรวจ: "bg-sky-300/12 text-sky-50 ring-sky-300/20",
    ถูก: "bg-cyan-300/12 text-cyan-50 ring-cyan-300/20",
    ไม่ถูก: "bg-rose-300/12 text-rose-100 ring-rose-300/20",
  }[status];
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ring-1 ${tone}`}>{status}</span>;
}
