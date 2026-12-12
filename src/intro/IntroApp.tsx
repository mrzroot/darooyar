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
import VitalPulseCanvas from './VitalPulseCanvas.tsx';

type ThemeMode = 'system' | 'light' | 'dark';

const HERO_PILL_IDS = [
  'clopidogrel',
  'omeprazole',
  'pantoprazole',
  'warfarin',
  'ibuprofen',
  'levothyroxine',
  'calcium',
  'iron',
];

const STORY_STEPS = [
  {
    title: '۱. پلاویکس + امپرازول',
    ids: ['clopidogrel', 'omeprazole', 'aspirin'],
  },
  {
    title: '۲. افزودن تیروئید و مکمل',
    ids: ['levothyroxine', 'clopidogrel', 'omeprazole', 'calcium', 'iron'],
  },
  {
    title: '۳. جایگزینی ایمن پنتوپرازول',
    ids: ['levothyroxine', 'clopidogrel', 'pantoprazole', 'calcium', 'iron'],
  },
  {
    title: '۴. مدار کامل ۲۴ ساعته',
    ids: ['levothyroxine', 'clopidogrel', 'pantoprazole', 'calcium', 'iron', 'atorvastatin'],
  },
];

const SEARCH_PRESETS = [
  { label: 'ژلوفن (برند)', q: 'ژلوفن' },
  { label: 'پلاويكس (عربی)', q: 'پلاويكس' },
  { label: 'قرص تیروئید', q: 'قرص تیروئید' },
  { label: 'Metformin', q: 'Metformin' },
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

function revealHidden(text: string): string {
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

  const [heroDrugIds, setHeroDrugIds] = useState<string[]>([
    'clopidogrel',
    'omeprazole',
    'levothyroxine',
    'calcium',
  ]);
  const [storyIdx, setStoryIdx] = useState(0);
  const [scheduleDrugIds, setScheduleDrugIds] = useState<string[]>(STORY_STEPS[0].ids);
  const [isPlaying, setIsPlaying] = useState(false);
  const [searchQuery, setSearchQuery] = useState(SEARCH_PRESETS[0].q);

  useEffect(() => {
    const resolved = resolveTheme(themeMode);
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-mode', themeMode);
    document.documentElement.style.colorScheme = resolved;
  }, [themeMode]);

  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.rv'));
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    els.forEach((el, idx) => {
      (el as HTMLElement).style.setProperty('--i', String(idx % 6));
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    if (storyIdx >= STORY_STEPS.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      const next = storyIdx + 1;
      setStoryIdx(next);
      setScheduleDrugIds(STORY_STEPS[next].ids);
    }, 1600);
    return () => clearTimeout(timer);
  }, [isPlaying, storyIdx]);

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

  const heroReport = useMemo(() => {
    const items: SelectedDrug[] = heroDrugIds
      .map((id) => findDrugById(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .map((d) => ({
        id: `h-${d.id}`,
        drugId: d.id,
        faName: d.faName,
        enName: d.enName,
        timesPerDay: d.defaultTimesPerDay,
      }));
    return analyzeRegimenOffline(items);
  }, [heroDrugIds]);

  const conflictPairs = useMemo(
    () => heroReport.interactions.map((i) => i.drugs),
    [heroReport.interactions],
  );

  const scheduleReport = useMemo(() => {
    const items: SelectedDrug[] = scheduleDrugIds
      .map((id) => findDrugById(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .map((d) => ({
        id: `s-${d.id}`,
        drugId: d.id,
        faName: d.faName,
        enName: d.enName,
        timesPerDay: d.defaultTimesPerDay,
      }));
    return analyzeRegimenOffline(items);
  }, [scheduleDrugIds]);

  const searchLab = useMemo(() => {
    const normalized = normalizeQuery(searchQuery);
    const matches = searchDrugs(searchQuery);
    return { normalized, matches };
  }, [searchQuery]);

  const toggleHeroDrug = (id: string) => {
    setHeroDrugIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="rail-layout">
      {/* STICKY RIGHT TIMELINE RAIL (Distinct from gharardad-khan's topbar) */}
      <aside className="rail">
        <a href="#top" className="brand-lockup">
          <svg className="brand-svg" viewBox="0 0 36 36" aria-hidden="true">
            <rect width="36" height="36" rx="10" fill="#0b4f54" />
            <rect x="15" y="7" width="6" height="22" rx="2" fill="#f6be65" />
            <rect x="7" y="15" width="22" height="6" rx="2" fill="#9bf0de" />
          </svg>
          <span>دارویار</span>
        </a>

        <nav className="rail-nav" aria-label="بخش‌های معرفی">
          <a href="#top" className="rail-link">
            مدار ۲۴ ساعته
          </a>
          <a href="#schedule" className="rail-link">
            جدول درِ یخچال
          </a>
          <a href="#search-lab" className="rail-link">
            جستجوی فارسی
          </a>
          <a href="#honesty" className="rail-link">
            صداقت و آزمون
          </a>
          <a href="#faq" className="rail-link">
            پرسش‌ها
          </a>
        </nav>

        <div className="rail-controls">
          <a href="app/" className="rail-cta">
            باز کردن ابزار
          </a>
          <div className="rail-sub-row">
            <a
              href="https://github.com/mrzroot/darooyar"
              target="_blank"
              rel="noreferrer"
              className="rail-gh"
            >
              GitHub
            </a>
            <button
              type="button"
              className="mrz-tt"
              onClick={handleToggleTheme}
              title={`پوسته: ${themeMode}`}
              aria-label="تغییر پوسته"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      <main className="content-col">
        {/* FULL-BLEED INTERACTIVE VITAL PULSE HERO */}
        <section id="top" className="orbit-hero">
          <VitalPulseCanvas
            conflictCount={conflictPairs.length}
            drugCount={heroDrugIds.length}
          />

          <div className="hero-grid">
            <div className="hero-copy">
              <div className="hero-badge">
                <span>{toFa(DRUGS.length)} داروی ایران · {toFa(INTERACTIONS.length)} تداخل · آفلاین</span>
              </div>

              <h1 className="hero-title">
                داروها را بچین.
                <em>ریتم آرام سلامت را حفظ کن.</em>
              </h1>

              <p className="hero-lede">
                روی قرص‌های پنل روبه‌رو بزنید: اگر تداخل داشته باشند موج نبض پس‌زمینه هشدار می‌دهد و وقتی ترکیب ایمن شود ریتم آرام و سبز برمی‌گردد.
              </p>

              <div className="cta-row">
                <a href="app/" className="cta-btn ink">
                  ساخت برنامه دارویی ←
                </a>
                <a href={`app/?sample=${PRESET_PROFILES[0].id}`} className="cta-btn">
                  نمونه سالمند قلبی
                </a>
              </div>

              <span className="canvas-hint">
                نشانگر را بین کپسول‌های شناور حرکت دهید یا روی پس‌زمینه کلیک کنید
              </span>
            </div>

            {/* LIVE INTERACTIVE GLASS CONTROL */}
            <div className="hero-glass">
              <div className="glass-head">
                <span>آزمایش زندهٔ مدار و تداخل (موتور واقعی)</span>
                <span>{toFa(heroReport.interactions.length)} تداخل</span>
              </div>

              <div className="pill-selector">
                {HERO_PILL_IDS.map((id) => {
                  const drug = findDrugById(id);
                  if (!drug) return null;
                  const on = heroDrugIds.includes(id);
                  const inConflict = conflictPairs.some(([a, b]) => a === id || b === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`med-pill ${inConflict ? 'conflict' : on ? 'on' : ''}`}
                      onClick={() => toggleHeroDrug(id)}
                    >
                      {on ? '✓ ' : '+ '}
                      {drug.faName.split('(')[0].trim()}
                    </button>
                  );
                })}
              </div>

              {heroReport.interactions.length === 0 ? (
                <div className="live-alert safe">
                  ✓ بین داروهای انتخاب‌شده تداخل جدی یا متوسطی در پایگاه داخلی دیده نشد.
                </div>
              ) : (
                heroReport.interactions.slice(0, 3).map((inter) => (
                  <div key={inter.id} className={`live-alert ${inter.severity}`}>
                    <b>
                      {inter.drugNamesFa ? `${inter.drugNamesFa[0]} + ${inter.drugNamesFa[1]}` : inter.titleFa}
                    </b>
                    <div style={{ marginTop: '2px', opacity: 0.9 }}>{inter.actionFa}</div>
                  </div>
                ))
              )}

              {heroReport.spacingTips.length > 0 && (
                <div className="live-alert moderate">
                  <b>فاصله زمانی:</b> {heroReport.spacingTips[0]}
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="inner-main">
          {/* 5-SLOT FRIDGE DOOR SCHEDULE SIMULATOR */}
          <section id="schedule" className="sec rv">
            <h2 className="sec-h">برنامه ۵ نوبتهٔ درِ یخچال — داستان تنظیم نسخه</h2>
            <p className="sec-p">
              ببینید چطور با جایگزینی «امپرازول» با «پنتوپرازول» و جدا کردن «کلسیم» و «آهن» از «لووتیروکسین ناشتا»، تداخل هم کم می‌شود و هم جذب داروها کامل می‌ماند.
            </p>

            <div className="fridge-card">
              <div className="story-bar">
                <button
                  type="button"
                  className="story-btn active"
                  onClick={() => {
                    setStoryIdx(0);
                    setScheduleDrugIds(STORY_STEPS[0].ids);
                    setIsPlaying(true);
                  }}
                >
                  ▶ پخش گام‌به‌گام
                </button>
                {STORY_STEPS.map((s, idx) => (
                  <button
                    key={s.title}
                    type="button"
                    className={`story-btn ${storyIdx === idx ? 'active' : ''}`}
                    onClick={() => {
                      setIsPlaying(false);
                      setStoryIdx(idx);
                      setScheduleDrugIds(s.ids);
                    }}
                  >
                    {s.title}
                  </button>
                ))}
              </div>

              <div className="slot-grid-5">
                {TIME_SLOT_META.map((slot) => {
                  const items = scheduleReport.schedule[slot.key];
                  return (
                    <div key={slot.key} className="slot-col">
                      <h3>{slot.label.split('(')[0].trim()}</h3>
                      {items.length === 0 ? (
                        <span style={{ opacity: 0.5 }}>—</span>
                      ) : (
                        items.map((item) => (
                          <div key={item.id} className="slot-drug">
                            {item.faName.split('(')[0].trim()}
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* BILINGUAL BRAND SEARCH LAB */}
          <section id="search-lab" className="sec rv">
            <h2 className="sec-h">جستجوی نام تجاری، فارسی و عربی</h2>
            <p className="sec-p">
              کاربران در خانه به جای اسم علمی دنبال «ژلوفن»، «پلاویکس» یا «قرص تیروئید» می‌گردند. موتور <code>searchDrugs</code> در لحظه هر دو را می‌شناسد.
            </p>

            <div className="search-lab">
              <div className="pill-selector">
                {SEARCH_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`med-pill ${searchQuery === p.q ? 'on' : ''}`}
                    onClick={() => setSearchQuery(p.q)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                className="search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="جستجوی دارو"
              />

              <div className="pipeline-3">
                <div className="stage-box">
                  <h3>۱. ورودی خام</h3>
                  <div>{revealHidden(searchQuery) || '—'}</div>
                </div>
                <div className="stage-box">
                  <h3>۲. رشتهٔ نرمال‌شده</h3>
                  <div>{searchLab.normalized || '—'}</div>
                </div>
                <div className="stage-box">
                  <h3>۳. داروهای یافت‌شده ({toFa(searchLab.matches.length)})</h3>
                  <div>
                    {searchLab.matches.slice(0, 3).map((m) => m.faName).join(' · ') ||
                      'در لیست ۲۹تایی نبود'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* HONESTY & PRIVACY */}
          <section id="honesty" className="sec rv">
            <h2 className="sec-h">صداقت پزشکی، حریم خصوصی و آزمون‌ها</h2>
            <p className="sec-p">
              هرگز داروی قلب، فشار خون، دیابت، تیروئید یا رقیق‌کننده‌های خون را خودسرانه قطع نکنید. این ابزار صرفاً آگاهی‌رسان و نظم‌دهندهٔ برنامه روزانه است.
            </p>

            <div className="table-wrap" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>بخش</th>
                    <th>وضعیت</th>
                    <th>توضیح</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>پایگاه آفلاین ({toFa(DRUGS.length)} دارو / {toFa(INTERACTIONS.length)} تداخل)</td>
                    <td><span className="tag-pass">۴ از ۴ تست پاس</span></td>
                    <td>تست‌شده با <code>node --test src/engine/interactions.test.ts</code></td>
                  </tr>
                  <tr>
                    <td>جستجو و برنامه ۵ نوبته</td>
                    <td><span className="tag-pass">۱۰۰٪ محلی و خصوصی</span></td>
                    <td>بدون نیاز به اینترنت، اکانت یا ارسال لیست داروها</td>
                  </tr>
                  <tr>
                    <td>خواندن عکس نسخه و داروهای خارج از لیست</td>
                    <td><span className="tag-warn">اختیاری با کلید Gemini</span></td>
                    <td>با کلید کاربر کار می‌کند؛ دقت خواندن دست‌خط پزشکان تضمین‌شده نیست</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid-3">
              <article className="card">
                <h3>پایگاه آفلاین</h3>
                <p>شامل ۲۹ داروی پرمصرف در ایران و ۲۵ تداخل مهم بالینی و جذبی.</p>
              </article>
              <article className="card">
                <h3>فاصله زمانی خودکار</h3>
                <p>جدا کردن لووتیروکسین ناشتا از کلسیم، قرص آهن و داروهای معده.</p>
              </article>
              <article className="card">
                <h3>چاپ خوانا</h3>
                <p>جدول ۵ نوبتهٔ درشت و تمیز آمادهٔ چاپ برای چسباندن روی درِ یخچال.</p>
              </article>
            </div>
          </section>

          <section id="faq" className="sec rv">
            <h2 className="sec-h">پرسش‌های رایج</h2>
            <div className="faq-list">
              <details className="faq-item">
                <summary>اگر دارویی در پایگاه ۲۹تایی نبود چه کنم؟</summary>
                <p>می‌توانید نامش را سفارشی به جدول اضافه کنید و با کلید اختیاری Gemini تداخلش را هم بسنجید.</p>
              </details>
              <details className="faq-item">
                <summary>آیا داده‌های بیمار جایی ذخیره می‌شود؟</summary>
                <p>خیر؛ همه چیز فقط در مرورگر خودتان اجرا می‌شود و با بستن صفحه پاک می‌شود.</p>
              </details>
            </div>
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
        </div>
      </main>
    </div>
  );
}
