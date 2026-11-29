import { useEffect, useState } from 'react';

interface DrugExhibitSample {
  id: 'preset-cardiac' | 'preset-thyroid' | 'preset-warfarin';
  label: string;
  drugs: string[];
  alerts: Array<{
    id: string;
    label: string;
    summary: string;
    highlightedDrugs: number[];
  }>;
}

const EXHIBIT_SAMPLES: DrugExhibitSample[] = [
  {
    id: 'preset-cardiac',
    label: 'سالمند قلبی',
    drugs: [
      'آسپرین ۸۰ میلی‌گرم — ظهر با غذا',
      'کلوپیدوگرل (پلاویکس) ۷۵ — صبح',
      'امپرازول ۲۰ — معده',
      'لوزارتان ۲۵ و آتورواستاتین ۲۰',
    ],
    alerts: [
      {
        id: 'c1',
        label: 'تداخل مهم · پلاویکس + امپرازول',
        summary: 'امپرازول اثر محافظتی پلاویکس را کم می‌کند؛ جایگزینی با پنتوپرازول را بپرسید.',
        highlightedDrugs: [1, 2],
      },
      {
        id: 'c2',
        label: 'زمان‌بندی · آتورواستاتین',
        summary: 'بهتر است شب‌ها قبل از خواب مصرف شود.',
        highlightedDrugs: [3],
      },
      {
        id: 'c3',
        label: 'مراقبت معده · آسپرین',
        summary: 'حتماً همراه یا بلافاصله بعد از غذا بخورید.',
        highlightedDrugs: [0],
      },
    ],
  },
  {
    id: 'preset-thyroid',
    label: 'تیروئید و مکمل',
    drugs: [
      'لووتیروکسین ۵۰ — صبح ناشتا',
      'قرص آهن (ففول) — مکمل خونساز',
      'کلسیم-دی — مکمل استخوان',
      'ویتامین D3 — همراه ناهار',
    ],
    alerts: [
      {
        id: 't1',
        label: 'فاصله ۴ ساعته · تیروئید + کلسیم',
        summary: 'کلسیم جذب لووتیروکسین را کم می‌کند؛ کلسیم به نوبت ظهر منتقل شد.',
        highlightedDrugs: [0, 2],
      },
      {
        id: 't2',
        label: 'فاصله جذبی · آهن + کلسیم',
        summary: 'قرص آهن برای جذب کامل در نوبت عصر و دور از چای قرار گرفت.',
        highlightedDrugs: [1, 2],
      },
      {
        id: 't3',
        label: 'نکته غذایی · ویتامین D3',
        summary: 'همراه وعده اصلی غذا مثل ناهار بهتر جذب می‌شود.',
        highlightedDrugs: [3],
      },
    ],
  },
  {
    id: 'preset-warfarin',
    label: 'رقیق‌کننده و مسکن',
    drugs: [
      'وارفارین ۵ میلی‌گرم — رقیق‌کننده خون',
      'ایبوپروفن (ژلوفن) ۴۰۰ — مسکن',
      'متفورمین ۵۰۰ — قند خون',
    ],
    alerts: [
      {
        id: 'w1',
        label: 'هشدار جدی · وارفارین + ژلوفن',
        summary: 'خطر خون‌ریزی معده و اختلال انعقاد را به‌شدت بالا می‌برد.',
        highlightedDrugs: [0, 1],
      },
      {
        id: 'w2',
        label: 'زمان‌بندی · متفورمین',
        summary: 'وسط یا بلافاصله بعد از صبحانه و شام برای جلوگیری از دل‌درد.',
        highlightedDrugs: [2],
      },
    ],
  },
];

export default function IntroApp() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [activeSampleId, setActiveSampleId] = useState<DrugExhibitSample['id']>('preset-cardiac');
  const [selectedAlertIdx, setSelectedAlertIdx] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const activeSample = EXHIBIT_SAMPLES.find((s) => s.id === activeSampleId) ?? EXHIBIT_SAMPLES[0];
  const activeAlert = activeSample.alerts[selectedAlertIdx] ?? activeSample.alerts[0];

  const handleSelectSample = (id: DrugExhibitSample['id']) => {
    setActiveSampleId(id);
    setSelectedAlertIdx(0);
  };

  return (
    <div className="intro-layout">
      <header className="rail">
        <a href="#main" className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span className="hl" />
            <span className="short" />
          </span>
          <span>دارویار</span>
        </a>

        <nav className="rail-nav" aria-label="بخش‌های معرفی">
          <a href="#demo" className="rail-link">
            نمایش
          </a>
          <a href="#how" className="rail-link">
            روش کار
          </a>
          <a href="#results" className="rail-link">
            پوشش و آزمون
          </a>
          <a href="#questions" className="rail-link">
            پرسش‌ها
          </a>
        </nav>

        <div className="rail-footer">
          <div className="rail-footer-links">
            <a href="https://github.com/mrzroot/darooyar" target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href="https://mrzroot.github.io/#work" target="_blank" rel="noreferrer">
              پورتفولیو
            </a>
          </div>
          <button
            type="button"
            className="theme-btn"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          >
            {theme === 'light' ? 'پوستهٔ تیره' : 'پوستهٔ روشن'}
          </button>
        </div>
      </header>

      <main id="main" className="intro-main">
        <section id="demo" className="section hero-grid">
          <div>
            <h1 className="hero-title">
              داروها را بچین.
              <em>تداخل‌ها را پیش از مصرف ببین.</em>
            </h1>
            <p className="hero-subtitle">
              داروهای خود یا سالمندان خانواده را وارد کنید تا تداخل‌های مهم، فاصله زمانی درست (ناشتا، قبل/بعد غذا) و یک جدول ساده قابل چاپ برای درِ یخچال آماده شود.
            </p>
            <div className="cta-row">
              <a href="app/" className="button primary">
                باز کردن ابزار
              </a>
              <a href="#preview" className="button">
                امتحان نمونه
              </a>
            </div>
            <ul className="reassurance">
              <li>پایگاه آفلاین ایران</li>
              <li>بدون ثبت‌نام</li>
              <li>برنامه قابل چاپ</li>
            </ul>
          </div>

          <div id="preview" className="exhibit">
            <div className="exhibit-top">
              <span className="exhibit-label">از لیست دارو تا برنامه روزانه</span>
              <span className="exhibit-tag">نمونهٔ ساختگی</span>
            </div>

            <div className="sample-tabs" role="tablist" aria-label="انتخاب لیست داروی نمونه">
              {EXHIBIT_SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  role="tab"
                  aria-selected={sample.id === activeSample.id}
                  className={`sample-tab ${sample.id === activeSample.id ? 'active' : ''}`}
                  onClick={() => handleSelectSample(sample.id)}
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="exhibit-panels">
              <div className="glass-panel">
                <div className="panel-heading">داروهای مصرفی</div>
                <div className="source-lines">
                  {activeSample.drugs.map((drug, idx) => (
                    <div
                      key={idx}
                      className={`source-line ${
                        activeAlert.highlightedDrugs.includes(idx) ? 'highlighted' : ''
                      }`}
                    >
                      {drug}
                    </div>
                  ))}
                </div>
              </div>

              <div className="beam-connector" aria-hidden="true">
                <span className="beam-dot" />
              </div>

              <div className="glass-panel">
                <div className="panel-heading">تداخل و زمان‌بندی</div>
                <div className="result-rows">
                  {activeSample.alerts.map((alert, idx) => (
                    <button
                      key={alert.id}
                      type="button"
                      className={`result-row ${idx === selectedAlertIdx ? 'active' : ''}`}
                      onClick={() => setSelectedAlertIdx(idx)}
                    >
                      <span className="result-row-label">{alert.label}</span>
                      <span className="result-row-value">{alert.summary}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="exhibit-bottom">
              <span>یک ردیف از هشدارها را بزن تا داروهای مرتبط روشن شوند.</span>
              <a href={`app/?sample=${activeSample.id}`} className="exhibit-open-link">
                باز کردن همین نمونه ←
              </a>
            </div>
          </div>
        </section>

        <section id="how" className="section">
          <h2 className="sec-title">برای چیدن امن داروها، این سه کار کافی است</h2>
          <p className="sec-lead">
            مناسب خانواده‌ها و مراقبت از سالمندان؛ بدون نیاز به دانش داروسازی یا ثبت حساب کاربری.
          </p>

          <div className="steps-grid">
            <article className="step-card">
              <div className="step-badge">۱</div>
              <h3>نام داروها یا عکس نسخه را وارد کن</h3>
              <p>
                با اسم فارسی، انگلیسی یا نام تجاری (مثل ژلوفن و پلاویکس) جستجو کنید، یا با کلید Gemini عکس نسخه بفرستید.
              </p>
            </article>
            <article className="step-card">
              <div className="step-badge">۲</div>
              <h3>تداخل‌ها و فاصله زمانی را ببین</h3>
              <p>
                تداخل‌های جدی و تداخل‌های جذبی (مثل لووتیروکسین با آهن و کلسیم) با توضیح ساده و راه‌حل نمایش داده می‌شوند.
              </p>
            </article>
            <article className="step-card">
              <div className="step-badge">۳</div>
              <h3>برنامه روزانه را چاپ کن</h3>
              <p>
                جدول ۵ نوبته (ناشتا تا شب) با یادداشت قبل یا بعد از غذا ساخته می‌شود تا روی درِ یخچال نصب کنید.
              </p>
            </article>
          </div>
        </section>

        <section id="results" className="section results-grid">
          <div>
            <h2 className="sec-title">پایگاه داخلی و آزمون‌ها</h2>
            <p className="sec-lead">
              پایگاه آفلاین شامل ۲۹ داروی پرمصرف در ایران و ۲۵ قانون تداخل بالینی و جذبی است و ۴ تست خودکار روی جستجو، تداخل‌های اصلی و جداسازی لووتیروکسین/مکمل‌ها را با موفقیت گذرانده است.
            </p>
            <p className="caveat">
              هشدار پزشکی: این ابزار جایگزین پزشک یا داروساز نیست. هرگز داروهای قلب، فشار خون، دیابت، تیروئید یا رقیق‌کننده‌های خون را خودسرانه قطع نکنید.
            </p>
          </div>

          <div className="chart-card">
            <div className="bar-row">
              <div className="bar-meta">
                <span>تست‌های خودکار تداخل و زمان‌بندی</span>
                <span>۴ از ۴</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: '100%' }} />
              </div>
            </div>
            <div className="bar-row">
              <div className="bar-meta">
                <span>داروهای رایج و قوانین تداخل آفلاین</span>
                <span>۲۹ دارو / ۲۵ تداخل</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill baseline" style={{ width: '88%' }} />
              </div>
            </div>
            <p className="chart-caption">
              جستجوی دوزبانه (فارسی، انگلیسی و نام‌های تجاری) و جداسازی خودکار نوبت‌ها بدون ارسال داده
            </p>
          </div>
        </section>

        <section id="questions" className="section">
          <h2 className="sec-title">پرسش‌های رایج</h2>
          <div className="faq-list">
            <details className="faq-item">
              <summary>اگر دارویی در لیست ۲۹ داروی آفلاین نبود چه کار کنم؟</summary>
              <p>
                می‌توانید نام دارو را به‌صورت سفارشی به لیست و جدول مصرف روزانه اضافه کنید. اگر کلید Gemini API را در تنظیمات وارد کنید، هوش مصنوعی تداخل داروهای خارج از لیست را هم بررسی می‌کند.
              </p>
            </details>
            <details className="faq-item">
              <summary>چرا لووتیروکسین و قرص آهن یا کلسیم در نوبت‌های جداگانه قرار می‌گیرند؟</summary>
              <p>
                آهن و کلسیم در معده مانع جذب هورمون تیروئید می‌شوند؛ بنابراین موتور زمان‌بندی به‌طور خودکار لووتیروکسین را در نوبت ناشتا و مکمل‌ها را با فاصله حداقل ۴ ساعته در ظهر و عصر می‌گذارد.
              </p>
            </details>
            <details className="faq-item">
              <summary>اطلاعات داروهای خانواده جایی ذخیره می‌شود؟</summary>
              <p>
                خیر؛ فهرست داروها فقط در حافظه موقت صفحه قرار دارد و در حالت آفلاین هیچ درخواستی به بیرون ارسال نمی‌شود.
              </p>
            </details>
          </div>
        </section>

        <footer className="intro-footer">
          <a
            href="https://mrzroot.github.io/"
            target="_blank"
            rel="noreferrer"
            className="mrz-mark"
            aria-label="پورتفولیوی محمدرضا زارع"
          >
            MRZ
          </a>
          <div className="footer-links">
            <a href="app/">باز کردن ابزار</a>
            <a href="https://github.com/mrzroot/darooyar" target="_blank" rel="noreferrer">
              کد پروژه
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
