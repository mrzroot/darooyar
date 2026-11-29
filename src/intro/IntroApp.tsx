import { useEffect, useMemo, useState } from 'react';
import { DRUGS, INTERACTIONS, PRESET_PROFILES } from '../engine/drugs.ts';
import {
  TIME_SLOT_META,
  analyzeRegimenOffline,
  findDrugById,
  normalizeQuery,
  searchDrugs,
} from '../engine/interactions.ts';
import type { SelectedDrug } from '../engine/types.ts';

type ThemeMode = 'system' | 'light' | 'dark';

const LAB_DRUG_IDS = [
  'levothyroxine',
  'clopidogrel',
  'omeprazole',
  'pantoprazole',
  'iron',
  'calcium',
  'warfarin',
  'ibuprofen',
  'aspirin',
  'atorvastatin',
];

const STORY_STEPS = [
  {
    title: '۱. نسخه خام قلب و معده',
    drugIds: ['clopidogrel', 'omeprazole', 'aspirin', 'atorvastatin'],
    note: 'پلاویکس همراه امپرازول تجویز شده که اثر محافظتی پلاویکس را کم می‌کند.',
  },
  {
    title: '۲. افزودن مکمل و تیروئید',
    drugIds: ['levothyroxine', 'clopidogrel', 'omeprazole', 'iron', 'calcium'],
    note: 'کلسیم، آهن و امپرازول هم‌زمان با لووتیروکسین جذب آن را مختل می‌کنند.',
  },
  {
    title: '۳. جایگزینی معده با پنتوپرازول',
    drugIds: ['levothyroxine', 'clopidogrel', 'pantoprazole', 'iron', 'calcium'],
    note: 'پنتوپرازول تداخل بسیار کمتری با پلاویکس دارد و به نوبت عصر می‌رود.',
  },
  {
    title: '۴. جداسازی نوبت‌ها در روز',
    drugIds: ['levothyroxine', 'clopidogrel', 'pantoprazole', 'iron', 'calcium', 'atorvastatin'],
    note: 'لووتیروکسین ناشتا، کلسیم ظهر، آهن عصر و آتورواستاتین شب چیده شدند.',
  },
];

const SEARCH_PRESETS = [
  { id: 'brand', label: 'نام تجاری ژلوفن', q: 'ژلوفن' },
  { id: 'arabic', label: 'پلاویکس با حروف عربی', q: 'پلاويكس' },
  { id: 'thyroid', label: 'قرص تیروئید', q: 'قرص تیروئید' },
  { id: 'english', label: 'نام انگلیسی Metformin', q: 'Metformin' },
];

const LAYERS = [
  {
    id: 'search',
    tab: 'لایه ۰۱ · جستجوی دوزبانه و نام تجاری',
    title: 'یافتن سریع دارو با اسم فارسی، انگلیسی یا اسم برند رایج در ایران',
    body: 'بیماران معمولاً به جای «ایبوپروفن» می‌گویند «ژلوفن» یا به جای «کلوپیدوگرل» می‌گویند «پلاویکس». موتور جستجو هم حروف عربی «ك/ي» و نیم‌فاصله را نرمال می‌کند و هم روی نام‌های تجاری جستجو می‌زند.',
    code: "searchDrugs('پلاويكس') -> [Clopidogrel / کلوپیدوگرل (پلاویکس)]",
  },
  {
    id: 'interactions',
    tab: 'لایه ۰۲ · بررسی تداخل‌های بالینی و جذبی',
    title: 'تفکیک هشدارهای خطرناک از تداخل‌های قابل مدیریت با فاصله زمانی',
    body: 'موتور آفلاین بین ۲۵ جفت تداخل مهم (مثل نیتروگلیسیرین+سیلدنافیل یا وارفارین+مسکن‌ها) و تداخل‌های جذبی (مثل لووتیروکسین با آهن و کلسیم) تفاوت می‌گذارد و به جای ترساندن کاربر، اقدام عملی و امن ارائه می‌دهد.',
    code: 'analyzeRegimenOffline(selected) -> { interactions, spacingTips, schedule }',
  },
  {
    id: 'schedule',
    tab: 'لایه ۰۳ · چیدمان خودکار ۵ نوبته + حالت Gemini',
    title: 'ساخت برنامه چاپی برای درِ یخچال + خواندن عکس نسخه با کلید خودتان',
    body: 'لووتیروکسین در نوبت ناشتا می‌ماند و کلسیم، آهن یا پنتوپرازول خودکار به نوبت ظهر و عصر منتقل می‌شوند. با وارد کردن کلید اختیاری Gemini، داروهای خارج از لیست ۲۹تایی و عکس نسخه هم بررسی می‌شوند.',
    code: 'analyzeRegimenWithGemini({ apiKey, selected, imageBase64, offlineReport })',
  },
];

function nextThemeMode(mode: ThemeMode): ThemeMode {
  if (mode === 'system') return 'light';
  if (mode === 'light') return 'dark';
  return 'system';
}

function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function toFa(n: number): string {
  return String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

function revealHiddenChars(text: string): string {
  return text
    .replace(/\u200C/g, '⟨نیم‌فاصله⟩')
    .replace(/ك/g, '⟨ك عربی⟩')
    .replace(/[يى]/g, '⟨ي عربی⟩');
}

export default function IntroApp() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('mrz-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'system';
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [dialTick, setDialTick] = useState(0);

  // Live Drug Lab
  const [storyStep, setStoryStep] = useState(0);
  const [labDrugIds, setLabDrugIds] = useState<string[]>(STORY_STEPS[0].drugIds);
  const [isPlayingStory, setIsPlayingStory] = useState(false);

  // Layer Inspector
  const [activeLayerId, setActiveLayerId] = useState('search');

  // Persian/Bilingual Search Lab
  const [searchQuery, setSearchQuery] = useState(SEARCH_PRESETS[0].q);

  // Privacy mode toggle
  const [privacyMode, setPrivacyMode] = useState<'offline' | 'hybrid'>('offline');

  useEffect(() => {
    const resolved = resolveTheme(themeMode);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-mode', themeMode);
    document.documentElement.style.colorScheme = resolved;
  }, [themeMode]);

  useEffect(() => {
    if (!isPlayingStory) return;
    if (storyStep >= STORY_STEPS.length - 1) {
      setIsPlayingStory(false);
      return;
    }
    const timer = setTimeout(() => {
      const next = storyStep + 1;
      setStoryStep(next);
      setLabDrugIds(STORY_STEPS[next].drugIds);
    }, 1700);
    return () => clearTimeout(timer);
  }, [isPlayingStory, storyStep]);

  const handleToggleTheme = () => {
    const next = nextThemeMode(themeMode);
    try {
      if (next === 'system') localStorage.removeItem('mrz-theme');
      else localStorage.setItem('mrz-theme', next);
    } catch {
      // ignore
    }
    const docWithVT = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };
    if (docWithVT.startViewTransition) {
      docWithVT.startViewTransition(() => setThemeMode(next));
    } else {
      setThemeMode(next);
    }
  };

  const toggleLabDrug = (id: string) => {
    setIsPlayingStory(false);
    setLabDrugIds((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  const liveReport = useMemo(() => {
    const selected: SelectedDrug[] = [];
    for (const id of labDrugIds) {
      const d = findDrugById(id);
      if (!d) continue;
      selected.push({
        id: `lab-${d.id}`,
        drugId: d.id,
        faName: d.faName,
        enName: d.enName,
        timesPerDay: d.defaultTimesPerDay,
      });
    }
    return analyzeRegimenOffline(selected);
  }, [labDrugIds]);

  const searchLabResult = useMemo(() => {
    const normalized = normalizeQuery(searchQuery);
    const matches = searchDrugs(searchQuery);
    return { normalized, matches };
  }, [searchQuery]);

  const activeLayer = LAYERS.find((l) => l.id === activeLayerId) ?? LAYERS[0];

  return (
    <>
      <header className="topbar">
        <a href="#top" className="brand">
          <svg className="brand-svg" viewBox="0 0 40 40" aria-hidden="true">
            <rect width="40" height="40" rx="11" fill="#0b4f54" />
            <rect x="17" y="9" width="6" height="22" rx="2" fill="#f6be65" />
            <rect x="9" y="17" width="22" height="6" rx="2" fill="#9bf0de" />
          </svg>
          <span className="brand-fa">دارویار خانواده</span>
          <span className="brand-en">darooyar</span>
        </a>

        <button
          type="button"
          className="menu-toggle"
          aria-label="منوی بخش‌ها"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          =
        </button>

        <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="بخش‌های صفحه">
          <a href="#lab" onClick={() => setMenuOpen(false)}>
            آزمایشگاه زنده
          </a>
          <a href="#how" onClick={() => setMenuOpen(false)}>
            روش کار
          </a>
          <a href="#persian" onClick={() => setMenuOpen(false)}>
            جستجوی فارسی
          </a>
          <a href="#privacy" onClick={() => setMenuOpen(false)}>
            حریم خصوصی
          </a>
          <a href="#honesty" onClick={() => setMenuOpen(false)}>
            صداقت و مقایسه
          </a>
          <a href="#faq" onClick={() => setMenuOpen(false)}>
            پرسش‌ها
          </a>
        </nav>

        <div className="top-actions">
          <a href="app/" className="pill-btn primary">
            باز کردن ابزار
          </a>
          <a
            href="https://github.com/mrzroot/darooyar"
            target="_blank"
            rel="noreferrer"
            className="pill-btn"
          >
            GitHub
          </a>
          <button
            type="button"
            className="mrz-tt"
            onClick={handleToggleTheme}
            title={`حالت پوسته: ${themeMode}`}
            aria-label="تغییر پوسته"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
            </svg>
          </button>
        </div>
      </header>

      <main id="top" className="shell">
        <aside className="rr-signal">
          <div>
            <p className="rr-kicker">دارویار خانواده · ساعت زیستی و تداخل‌سنج دارو</p>
            <p className="rr-promise">تداخل‌های خطرناک و فاصلهٔ زمانی قرص‌های خانواده را در چند ثانیه ببینید</p>
            <a href="#lab" className="rr-start">
              آزمایشگاه تداخل دارو را در مرورگر امتحان کنید ↓
            </a>
          </div>
          <div className="rr-visual" aria-hidden="true">
            <svg viewBox="0 0 360 92" width="320" height="82" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="26" y="20" width="66" height="50" rx="14" stroke="#9bf0de" />
              <path d="M59 20v50" stroke="#9bf0de" />
              <path d="M98 45h48" stroke="#f6be65" strokeDasharray="5 5" />
              <circle cx="180" cy="45" r="24" stroke="#ff7b6b" fill="rgba(255,123,107,0.18)" />
              <path d="M180 33v13l8 6" stroke="#ffcbc4" strokeWidth="2.6" />
              <path d="M210 45h48" stroke="#5ce0a8" strokeDasharray="5 5" />
              <rect x="264" y="18" width="70" height="54" rx="10" stroke="#5ce0a8" />
              <path d="M278 34h42M278 46h42M278 58h28" stroke="#eaf6f4" />
            </svg>
            <div className="rr-steps">
              <span>لیست دارو</span>
              <span>بررسی تداخل</span>
              <span>برنامه چاپی</span>
            </div>
          </div>
        </aside>

        <section className="hero">
          <div>
            <p className="eyebrow">
              <span className="stamp-tag">v1.0.0 · MIT</span>
              <span>پایگاه دارویی ایران · آفلاین + Gemini اختیاری</span>
            </p>
            <h1 className="hero-h1">
              داروها را بچین.
              <em>تداخل‌ها را پیش از مصرف ببین.</em>
            </h1>
            <p className="hero-lede">
              پدر و مادر یا خودتان چند قرص مختلف می‌خورید و نمی‌دانید کدام با هم تداخل دارند یا باید ناشتا و بعد از غذا خورده شوند؟ <b>دارویار خانواده</b> تداخل‌های مهم را به فارسی ساده هشدار می‌دهد و یک جدول ۵ نوبتهٔ آمادهٔ چاپ می‌سازد.
            </p>
            <div className="analogy-box">
              مثل این است که یک <b>داروساز صبور</b> داروهای روی میزتان را به ۵ نوبت ناشتا تا شب تقسیم کند و با خط قرمز بگوید: «این دو تا را هم‌زمان نخورید!»
            </div>
            <div className="hero-ctas">
              <a href="app/" className="cta-btn ink">
                باز کردن ابزار کامل
              </a>
              <a href="#lab" className="cta-btn">
                امتحان در آزمایشگاه زنده
              </a>
              <a
                href="https://github.com/mrzroot/darooyar"
                target="_blank"
                rel="noreferrer"
                className="cta-btn"
              >
                کد در گیت‌هاب
              </a>
            </div>
            <div className="spec-pills">
              <span className="spec-pill">{toFa(DRUGS.length)} داروی رایج ایران</span>
              <span className="spec-pill">{toFa(INTERACTIONS.length)} قانون تداخل</span>
              <span className="spec-pill">جداسازی خودکار جذب</span>
              <span className="spec-pill">جدول قابل چاپ برای یخچال</span>
              <span className="spec-pill">۴ تست خودکار</span>
            </div>
          </div>

          <div className="dial-stage" key={dialTick}>
            <div className="dial-head">
              <span className="dial-badge">چیدمان خودکار ۲۴ ساعته (نمای تزئینی)</span>
              <button
                type="button"
                className="replay-btn"
                onClick={() => setDialTick((t) => t + 1)}
              >
                پخش دوبارهٔ چیدمان ↻
              </button>
            </div>
            <div className="dial-slots">
              <div className="dial-slot">
                <span className="dial-time">ناشتا (۷ صبح)</span>
                <span>لووتیروکسین ۵۰</span>
                <span className="dial-pill safe">با آب ساده</span>
              </div>
              <div className="dial-slot">
                <span className="dial-time">ظهر (۱۳:۳۰)</span>
                <span>کلسیم-دی + ویتامین D3</span>
                <span className="dial-pill space">فاصله ۴ ساعته</span>
              </div>
              <div className="dial-slot">
                <span className="dial-time">عصر (۱۷:۳۰)</span>
                <span>قرص آهن (ففول)</span>
                <span className="dial-pill space">دور از چای و کلسیم</span>
              </div>
              <div className="dial-slot">
                <span className="dial-time">شب (۲۲:۰۰)</span>
                <span>آتورواستاتین ۲۰</span>
                <span className="dial-pill safe">قبل از خواب</span>
              </div>
            </div>
            <div className="dial-foot">
              <span>۳ نسخه آماده برای تست فوری داخل ابزار</span>
              <span>۱۰۰٪ آفلاین برای پایگاه داخلی</span>
            </div>
          </div>
        </section>

        <section className="one-sentence" aria-label="در یک جمله">
          <span className="kick">در یک جمله</span>
          <p>
            دارویار <mark>نظم‌دهندهٔ امن مصرف داروهای خانواده است</mark>: تداخل‌های جدی (مثل وارفارین و مسکن) را هشدار می‌دهد و قرص‌های رقیب جذب (مثل تیروئید، آهن و کلسیم) را خودکار در ساعات جداگانه می‌چیند.
          </p>
        </section>

        <section className="sec">
          <div className="grid-3">
            <article className="card">
              <h3>مسکن خودسرانه کنار داروی قلب</h3>
              <p>
                یک قرص ژلوفن یا دیکلوفناک ساده کنار وارفارین یا آسپرین می‌تواند خطر خون‌ریزی معده را چند برابر کند؛ خیلی‌ها این تداخل را نمی‌دانند.
              </p>
            </article>
            <article className="card">
              <h3>بلعیدن همه قرص‌ها یک‌جا</h3>
              <p>
                اگر لووتیروکسین، قرص آهن و کلسیم را با هم بخورید، مکمل‌ها جلوی جذب داروی تیروئید را می‌گیرند و آزمایش تیروئید مختل می‌ماند.
              </p>
            </article>
            <article className="card">
              <h3>فراموشی سالمندان در طول روز</h3>
              <p>
                نوشته‌های ریز روی جعبه داروها خوانا نیست؛ یک برگهٔ بزرگ ۵ نوبته روی درِ یخچال اشتباه‌های دارویی خانواده را کم می‌کند.
              </p>
            </article>
          </div>

          <div className="glossary-grid">
            <div className="gloss-item">
              <strong>تداخل مهم (Major)</strong>
              ترکیبی که ممکن است عارضه جدی ایجاد کند یا اثر یک داروی حیاتی را از بین ببرد و نیاز به بررسی پزشک دارد.
            </div>
            <div className="gloss-item">
              <strong>تداخل جذبی (فاصله زمانی)</strong>
              داروها خودشان دشمن هم نیستند، اما اگر هم‌زمان خورده شوند یکی مانع جذب دیگری در معده می‌شود (نیازمند ۲ تا ۴ ساعت فاصله).
            </div>
            <div className="gloss-item">
              <strong>جستجوی نام تجاری</strong>
              یعنی حتی اگر فقط اسم جعبه را بلد باشید (مثل «پلاویکس»، «گلوکوفاژ» یا «ففول»)، ابزار داروی اصلی را می‌شناسد.
            </div>
          </div>
        </section>

        {/* 01 LIVE INTERACTIVE MEDICATION LAB */}
        <section id="lab" className="sec">
          <div className="sec-head">
            <span className="sec-num">01</span>
            <h2 className="sec-title">امتحان کنید: داروها را روشن/خاموش کنید و برنامه را زنده ببینید</h2>
            <p className="sec-lede">
              این آزمایشگاه مستقیماً موتور واقعی <code>analyzeRegimenOffline</code> را اجرا می‌کند. روی نام داروها کلیک کنید یا داستان ۴ مرحله‌ای را پخش کنید تا تداخل‌ها و جدول ۵ نوبته در لحظه تغییر کنند.
            </p>
          </div>

          <div className="lab-shell">
            <div className="lab-toolbar">
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="cta-btn ink"
                  style={{ padding: '8px 16px', fontSize: '13px' }}
                  onClick={() => {
                    setStoryStep(0);
                    setLabDrugIds(STORY_STEPS[0].drugIds);
                    setIsPlayingStory(true);
                  }}
                >
                  ▶ پخش داستان تنظیم نسخه
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => {
                    setIsPlayingStory(false);
                    setStoryStep(0);
                    setLabDrugIds(STORY_STEPS[0].drugIds);
                  }}
                >
                  بازنشانی
                </button>
              </div>
              <a href={`app/?sample=${PRESET_PROFILES[0].id}`} className="pill-btn">
                باز کردن در ابزار کامل ←
              </a>
            </div>

            <div className="story-steps">
              {STORY_STEPS.map((s, idx) => (
                <button
                  key={s.title}
                  type="button"
                  className={`step-pill ${storyStep === idx ? 'active' : ''}`}
                  onClick={() => {
                    setIsPlayingStory(false);
                    setStoryStep(idx);
                    setLabDrugIds(s.drugIds);
                  }}
                >
                  {s.title}
                </button>
              ))}
            </div>

            <div className="drug-chips">
              {LAB_DRUG_IDS.map((id) => {
                const drug = findDrugById(id);
                if (!drug) return null;
                const active = labDrugIds.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`drug-chip ${active ? 'on' : ''}`}
                    onClick={() => toggleLabDrug(id)}
                  >
                    {active ? '✓ ' : '+ '}
                    {drug.faName}
                  </button>
                );
              })}
            </div>

            <div className="lab-split">
              <div className="term-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                  <span>تعداد دارو: <b>{toFa(labDrugIds.length)}</b></span>
                  <span>تداخل یافت‌شده: <b>{toFa(liveReport.interactions.length)}</b></span>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: '#cde8e4' }}>
                  {liveReport.summary}
                </p>
                {liveReport.interactions.length === 0 ? (
                  <div className="mini-alert minor">
                    ✓ در این ترکیب، تداخل خطرناکی بین داروهای پایگاه داخلی یافت نشد.
                  </div>
                ) : (
                  liveReport.interactions.map((inter) => (
                    <div key={inter.id} className={`mini-alert ${inter.severity}`}>
                      <b>
                        {inter.drugNamesFa ? `${inter.drugNamesFa[0]} + ${inter.drugNamesFa[1]}` : inter.titleFa}
                      </b>
                      <div style={{ opacity: 0.9, marginTop: '3px' }}>{inter.actionFa}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="schedule-mini">
                {TIME_SLOT_META.map((slot) => {
                  const items = liveReport.schedule[slot.key];
                  return (
                    <div key={slot.key} className="schedule-row">
                      <strong>{slot.label}: </strong>
                      {items.length === 0 ? (
                        <span style={{ color: 'var(--muted)' }}>—</span>
                      ) : (
                        items.map((item) => item.faName).join('، ')
                      )}
                    </div>
                  );
                })}
                {liveReport.spacingTips.length > 0 && (
                  <div className="ab-card" style={{ background: 'var(--amber-soft)', marginTop: '4px' }}>
                    <b>نکته فاصله زمانی:</b> {liveReport.spacingTips[0]}
                  </div>
                )}
              </div>
            </div>

            <div className="ab-grid">
              <div className="ab-card bad">
                <b>مصرف هم‌زمان بدون بررسی:</b> امپرازول می‌تواند اثر پلاویکس را کم کند و خوردن کلسیم/آهن کنار لووتیروکسین جذب داروی تیروئید را پایین می‌آورد.
              </div>
              <div className="ab-card good">
                <b>با چیدمان دارویار:</b> جایگزینی پنتوپرازول با نظر پزشک مطرح می‌شود و لووتیروکسین ناشتا با ۴ ساعت فاصله از کلسیم و آهن در جدول چاپی قرار می‌گیرد.
              </div>
            </div>
          </div>
        </section>

        {/* 02 HOW IT WORKS */}
        <section id="how" className="sec">
          <div className="sec-head">
            <span className="sec-num">02</span>
            <h2 className="sec-title">چطور کار می‌کند؟</h2>
            <p className="sec-lede">
              سه‌لایهٔ موتور دارویار برای خانواده‌ها طراحی شده تا هم جستجو راحت باشد و هم نتیجه به جدول عملی تبدیل شود.
            </p>
          </div>

          <div className="grid-4">
            <article className="card">
              <h3>۰۱ افزودن داروها</h3>
              <p>نام فارسی، انگلیسی یا اسم برند را می‌نویسید یا با Gemini عکس نسخه می‌دهید.</p>
            </article>
            <article className="card">
              <h3>۰۲ تنظیم نوبت و دوز</h3>
              <p>تعداد مصرف در روز (۱ تا ۳ بار) و یادداشت دوز مثل «نصف قرص» را ثبت می‌کنید.</p>
            </article>
            <article className="card">
              <h3>۰۳ کشف تداخل‌ها</h3>
              <p>هشدارهای مهم، متوسط و تداخل‌های جذبی به فارسی ساده و بدون اصطلاحات سنگین می‌آیند.</p>
            </article>
            <article className="card">
              <h3>۰۴ چاپ جدول روزانه</h3>
              <p>برنامه ۵ نوبته از ناشتا تا شب را با یک دکمه چاپ می‌کنید یا PDF می‌گیرید.</p>
            </article>
          </div>

          <div className="layer-tabs">
            {LAYERS.map((layer) => (
              <button
                key={layer.id}
                type="button"
                className={`step-pill ${activeLayerId === layer.id ? 'active' : ''}`}
                onClick={() => setActiveLayerId(layer.id)}
              >
                {layer.tab}
              </button>
            ))}
          </div>

          <div className="layer-detail">
            <h3 style={{ margin: '0 0 6px', color: '#f6be65' }}>{activeLayer.title}</h3>
            <p style={{ margin: '0 0 10px', fontSize: '14px', color: '#dcf2ef' }}>
              {activeLayer.body}
            </p>
            <code style={{ fontSize: '12.5px', color: '#5ce0a8' }} dir="ltr">
              {activeLayer.code}
            </code>
          </div>
        </section>

        {/* 03 PERSIAN & BRAND SEARCH LAB */}
        <section id="persian" className="sec">
          <div className="sec-head">
            <span className="sec-num">03</span>
            <h2 className="sec-title">آزمایشگاه زندهٔ جستجوی فارسی، عربی و نام تجاری</h2>
            <p className="sec-lede">
              خیلی از کاربران اسم علمی دارو را نمی‌دانند یا با کیبورد عربی تایپ می‌کنند. همین‌جا موتور واقعی <code>normalizeQuery</code> و <code>searchDrugs</code> را امتحان کنید.
            </p>
          </div>

          <div className="lab-shell">
            <div className="story-steps">
              {SEARCH_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`step-pill ${searchQuery === p.q ? 'active' : ''}`}
                  onClick={() => setSearchQuery(p.q)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              className="persian-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="نام دارو یا برند را بنویسید (مثلاً ژلوفن، پلاويكس، Metformin)..."
              aria-label="جستجوی آزمایشی دارو"
            />

            <div className="pipeline-stages">
              <div className="stage-box">
                <h4>۱. ورودی خام کاربر</h4>
                <div>{revealHiddenChars(searchQuery) || '—'}</div>
              </div>
              <div className="stage-box">
                <h4>۲. رشتهٔ نرمال‌سازی‌شده</h4>
                <div>{searchLabResult.normalized || '—'}</div>
              </div>
              <div className="stage-box">
                <h4>۳. داروهای پیداشده ({toFa(searchLabResult.matches.length)})</h4>
                {searchLabResult.matches.length === 0 ? (
                  <span className="token-chip">در لیست ۲۹تایی نبود (قابل افزودن به‌صورت سفارشی)</span>
                ) : (
                  searchLabResult.matches.slice(0, 4).map((d) => (
                    <span key={d.id} className="token-chip">
                      {d.faName} · {d.categoryFa}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 04 PRIVACY */}
        <section id="privacy" className="sec">
          <div className="sec-head">
            <span className="sec-num">04</span>
            <h2 className="sec-title">حریم خصوصی و امنیت پزشکی</h2>
            <p className="sec-lede">
              سابقهٔ دارویی خانواده اطلاعات شخصی است؛ به همین دلیل در حالت پیش‌فرض هیچ چیز از دستگاه خارج نمی‌شود.
            </p>
          </div>

          <div className="lab-shell">
            <div className="story-steps">
              <button
                type="button"
                className={`step-pill ${privacyMode === 'offline' ? 'active' : ''}`}
                onClick={() => setPrivacyMode('offline')}
              >
                پایگاه آفلاین (پیش‌فرض · خصوصی)
              </button>
              <button
                type="button"
                className={`step-pill ${privacyMode === 'hybrid' ? 'active' : ''}`}
                onClick={() => setPrivacyMode('hybrid')}
              >
                حالت ترکیبی + Gemini (اختیاری)
              </button>
            </div>

            {privacyMode === 'offline' ? (
              <div className="ab-card good">
                <b>مسیر داده:</b> لیست داروها ← بررسی در حافظه مرورگر شما با ۲۹ دارو و ۲۵ تداخل ← ساخت جدول ۵ نوبته. <b>بدون نیاز به اینترنت یا حساب کاربری.</b>
              </div>
            ) : (
              <div className="ab-card" style={{ background: 'var(--amber-soft)' }}>
                <b>مسیر داده:</b> لیست داروها یا عکس نسخه ← ارسال مستقیم از مرورگر شما به Google Gemini با کلید API خودتان ← ادغام تداخل‌های جدید با پایگاه آفلاین.
              </div>
            )}
          </div>
        </section>

        {/* 05 HONESTY & COMPARISON */}
        <section id="honesty" className="sec">
          <div className="sec-head">
            <span className="sec-num">05</span>
            <h2 className="sec-title">صداقت فنی، محدودیت‌ها و مقایسه</h2>
            <p className="sec-lede">
              این بخش دقیقاً نشان می‌دهد پایگاه داخلی تا کجا پوشش دارد و کجاها باید به پزشک یا داروساز مراجعه کرد.
            </p>
          </div>

          <div className="honesty-banner">
            <b>شفافیت پزشکی و فنی:</b> ۴ تست خودکار با <code>node --test</code> روی جستجوی برند و عربی، تشخیص تداخل‌های اصلی، جداسازی لووتیروکسین/آهن/کلسیم و رژیم ایمن پاس شده‌اند. اما این پایگاه فعلاً شامل ۲۹ داروی پرمصرف است و خواندن عکس نسخه با کلید زنده Gemini تست نشده است.
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>بخش</th>
                  <th>وضعیت بررسی</th>
                  <th>توضیح</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>پایگاه آفلاین ({toFa(DRUGS.length)} دارو / {toFa(INTERACTIONS.length)} تداخل)</td>
                  <td><span className="status-tag pass">۴ از ۴ تست پاس</span></td>
                  <td>اجراشده با <code>node --test src/engine/interactions.test.ts</code></td>
                </tr>
                <tr>
                  <td>بیلد چندصفحه‌ای TypeScript + Vite</td>
                  <td><span className="status-tag pass">بیلد موفق</span></td>
                  <td><code>tsc --noEmit</code> و خروجی مجزا برای <code>/</code> و <code>/app/</code></td>
                </tr>
                <tr>
                  <td>داروهای خارج از لیست و عکس نسخه (Gemini)</td>
                  <td><span className="status-tag warn">کدنویسی‌شده · آزموده‌نشده با کلید زنده</span></td>
                  <td>نیازمند کلید Gemini API کاربر؛ دقت OCR روی دست‌خط پزشکان تضمین‌شده نیست</td>
                </tr>
                <tr>
                  <td>تغییر دوز یا قطع داروی حیاتی</td>
                  <td><span className="status-tag limit">هرگز انجام ندهید</span></td>
                  <td>قطع خودسرانه داروهای قلب، فشار، دیابت یا ضدانعقاد خطرناک است</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ویژگی</th>
                  <th>خواندن بروشور کاغذی</th>
                  <th>اپ‌های یادآور انگلیسی</th>
                  <th className="us">دارویار خانواده</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>جستجو با نام تجاری ایران (ژلوفن، پلاویکس...)</th>
                  <td>✗</td>
                  <td>✗</td>
                  <td className="us">✓</td>
                </tr>
                <tr>
                  <th>تشخیص تداخل و فاصله ۴ ساعتهٔ جذب</th>
                  <td>~ <small>پراکنده و تخصصی</small></td>
                  <td>✗ <small>فقط آلارم ساعت</small></td>
                  <td className="us">✓ <small>جداسازی خودکار نوبت‌ها</small></td>
                </tr>
                <tr>
                  <th>برنامه ساده و درشت چاپی برای یخچال</th>
                  <td>✗</td>
                  <td>✗</td>
                  <td className="us">✓ <small>ناشتا تا شب + چاپ / PDF</small></td>
                </tr>
                <tr>
                  <th>بدون اکانت و قابل استفاده آفلاین</th>
                  <td>✓</td>
                  <td>✗</td>
                  <td className="us">✓</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 06 FAQ */}
        <section id="faq" className="sec">
          <div className="sec-head">
            <span className="sec-num">06</span>
            <h2 className="sec-title">پرسش‌های رایج</h2>
          </div>

          <div className="faq-list">
            <details className="faq-item">
              <summary>اگر تداخل مهمی دیدم یعنی فوراً دارو را قطع کنم؟</summary>
              <p>
                خیر! هرگز داروی قلب، فشار خون، رقیق‌کننده خون، دیابت یا تیروئید را خودسرانه قطع نکنید. هشدار را به پزشک یا داروساز نشان دهید تا در صورت نیاز جایگزین امن‌تر (مثل پنتوپرازول به جای امپرازول یا مسکن مناسب) بدهد.
              </p>
            </details>
            <details className="faq-item">
              <summary>اگر دارویی ۲ یا ۳ بار در روز مصرف شود در جدول چه می‌شود؟</summary>
              <p>
                در ابزار اصلی می‌توانید برای هر دارو تعداد مصرف (۱، ۲ یا ۳ بار در روز) و مقدار دوز (مثلاً «نصف قرص») را مشخص کنید تا در نوبت‌های صبح، ظهر و شب با دستور غذایی مناسب قرار بگیرد.
              </p>
            </details>
            <details className="faq-item">
              <summary>آیا می‌توانم از عکس جعبه داروها یا نسخه استفاده کنم؟</summary>
              <p>
                بله، با وارد کردن کلید اختیاری Gemini API در بخش تنظیمات ابزار، می‌توانید عکس نسخه یا جعبه داروها را بارگذاری کنید تا نام داروها استخراج و بررسی شوند.
              </p>
            </details>
            <details className="faq-item">
              <summary>آیا اطلاعات دارویی بیمار جایی ذخیره می‌شود؟</summary>
              <p>
                خیر؛ فهرست داروها فقط در حافظه موقت صفحه است و با بستن مرورگر پاک می‌شود.
              </p>
            </details>
          </div>
        </section>

        <section className="closing-cta">
          <h2>برنامهٔ دارویی خانواده را همین الان مرتب کنید</h2>
          <p className="sec-lede" style={{ margin: '0 auto 18px' }}>
            بدون نیاز به ثبت‌نام؛ داروها را اضافه کنید، تداخل‌ها را ببینید و برگه را برای یخچال چاپ کنید.
          </p>
          <a href="app/" className="cta-btn ink">
            ورود به دارویار خانواده ←
          </a>
        </section>

        <footer className="footer">
          <div>
            <b>دارویار خانواده</b> · MIT ·{' '}
            <a href="https://github.com/mrzroot/darooyar" target="_blank" rel="noreferrer">
              GitHub
            </a>{' '}
            · <a href="app/">ابزار</a>
          </div>
          <div>
            ساخته‌شده توسط{' '}
            <a href="https://mrzroot.github.io/" target="_blank" rel="noreferrer">
              محمدرضا زارع (M-R-Z)
            </a>
          </div>
        </footer>
      </main>
    </>
  );
}
