import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { PRESET_PROFILES } from './engine/drugs.ts';
import { analyzeRegimenWithGemini } from './engine/gemini.ts';
import {
  TIME_SLOT_META,
  analyzeRegimenOffline,
  findDrugById,
  searchDrugs,
} from './engine/interactions.ts';
import type { AnalysisReport, Drug, SelectedDrug } from './engine/types.ts';

const API_KEY_STORAGE_KEY = 'darooyar_gemini_key';

const SEVERITY_LABELS = {
  major: 'تداخل مهم (هشدار جدی)',
  moderate: 'نیازمند احتیاط و فاصله زمانی',
  minor: 'نکته قابل توجه',
} as const;

function toPersianDigits(value: number): string {
  return String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export default function App() {
  const savedKey = typeof window !== 'undefined' ? localStorage.getItem(API_KEY_STORAGE_KEY) ?? '' : '';

  const [query, setQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedDrugs, setSelectedDrugs] = useState<SelectedDrug[]>([]);

  const [apiKey, setApiKey] = useState(savedKey);
  const [rememberKey, setRememberKey] = useState(Boolean(savedKey));
  const [showSettings, setShowSettings] = useState(false);

  const [imageData, setImageData] = useState<{
    name: string;
    base64: string;
    mimeType: string;
  } | null>(null);

  const [report, setReport] = useState<(AnalysisReport & { extractedDrugNames?: string[] }) | null>(
    null,
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const hasApiKey = apiKey.trim().length > 0;

  useEffect(() => {
    const sampleId = new URLSearchParams(window.location.search).get('sample');
    if (sampleId) {
      applyPreset(sampleId);
    }
  }, []);

  const searchResults = useMemo(() => searchDrugs(query), [query]);

  const handleApiKeyChange = (value: string) => {
    setApiKey(value);
    if (rememberKey) {
      if (value.trim()) {
        localStorage.setItem(API_KEY_STORAGE_KEY, value.trim());
      } else {
        localStorage.removeItem(API_KEY_STORAGE_KEY);
      }
    }
  };

  const handleRememberToggle = (checked: boolean) => {
    setRememberKey(checked);
    if (checked && apiKey.trim()) {
      localStorage.setItem(API_KEY_STORAGE_KEY, apiKey.trim());
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  };

  const addCatalogDrug = (drug: Drug) => {
    if (selectedDrugs.some((item) => item.drugId === drug.id)) {
      setQuery('');
      setShowDropdown(false);
      return;
    }
    setSelectedDrugs((prev) => [
      ...prev,
      {
        id: `${drug.id}-${Date.now()}`,
        drugId: drug.id,
        faName: drug.faName,
        enName: drug.enName,
        timesPerDay: drug.defaultTimesPerDay,
        dosageNote: '',
      },
    ]);
    setQuery('');
    setShowDropdown(false);
    setErrorMsg(null);
  };

  const addCustomDrug = () => {
    const clean = query.trim();
    if (!clean) return;
    setSelectedDrugs((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        faName: clean,
        timesPerDay: 1,
        dosageNote: '',
      },
    ]);
    setQuery('');
    setShowDropdown(false);
    setErrorMsg(null);
  };

  const applyPreset = (presetId: string) => {
    const preset = PRESET_PROFILES.find((p) => p.id === presetId);
    if (!preset) return;

    const items: SelectedDrug[] = [];
    for (const entry of preset.items) {
      const drug = findDrugById(entry.drugId);
      if (!drug) continue;
      items.push({
        id: `${drug.id}-${Date.now()}-${Math.random()}`,
        drugId: drug.id,
        faName: drug.faName,
        enName: drug.enName,
        timesPerDay: entry.timesPerDay ?? drug.defaultTimesPerDay,
        dosageNote: entry.dosageNote ?? '',
      });
    }
    setSelectedDrugs(items);
    setErrorMsg(null);
    setReport(analyzeRegimenOffline(items));
  };

  const updateDrug = (id: string, patch: Partial<SelectedDrug>) => {
    setSelectedDrugs((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeDrug = (id: string) => {
    setSelectedDrugs((prev) => prev.filter((item) => item.id !== id));
  };

  const handleImageSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('لطفاً فقط تصویر نسخه یا جعبه دارو (JPG, PNG, WebP) انتخاب کنید.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex === -1) return;
      setImageData({
        name: file.name,
        base64: dataUrl.slice(commaIndex + 1),
        mimeType: file.type,
      });
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    setErrorMsg(null);
    if (selectedDrugs.length === 0 && !imageData) {
      setErrorMsg('لطفاً حداقل یک دارو اضافه کنید یا عکس نسخه را بارگذاری کنید.');
      return;
    }

    if (imageData && !hasApiKey) {
      setErrorMsg('برای خواندن عکس نسخه یا جعبه دارو، وارد کردن کلید Gemini API در تنظیمات ضروری است.');
      setShowSettings(true);
      return;
    }

    const offlineReport = analyzeRegimenOffline(selectedDrugs);
    if (selectedDrugs.length > 0) {
      setReport(offlineReport);
    }

    if (!hasApiKey) {
      return;
    }

    setIsAnalyzing(true);
    try {
      const hybrid = await analyzeRegimenWithGemini({
        apiKey,
        selected: selectedDrugs,
        imageBase64: imageData?.base64,
        imageMimeType: imageData?.mimeType,
        offlineReport,
      });
      setReport(hybrid);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در تحلیل هوشمند با Gemini.';
      setErrorMsg(
        selectedDrugs.length > 0
          ? `${message} (نتایج پایگاه دارویی داخلی همچنان در پایین نمایش داده شده است.)`
          : message,
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleClear = () => {
    setSelectedDrugs([]);
    setImageData(null);
    setReport(null);
    setErrorMsg(null);
    setQuery('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const hasMajor = report?.interactions.some((i) => i.severity === 'major') ?? false;

  return (
    <div className="app-shell">
      <div className="print-header">
        <strong>برنامه مصرف روزانه دارو — دارویار خانواده</strong>
      </div>

      <header className="site-header no-print">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            +
          </div>
          <div>
            <h1 className="brand-title">دارویار خانواده</h1>
            <p className="brand-subtitle">تداخل‌سنج دارویی و برنامه‌ریز ساده مصرف روزانه برای خانواده</p>
          </div>
        </div>

        <div className="header-actions">
          <a href="../" className="btn" style={{ textDecoration: 'none' }}>
            معرفی پروژه
          </a>
          <span className={`mode-pill ${hasApiKey ? 'hybrid' : ''}`}>
            <span className="mode-dot" />
            {hasApiKey ? 'حالت ترکیبی + Gemini' : 'پایگاه آفلاین (خصوصی)'}
          </span>
          <button type="button" className="btn" onClick={() => setShowSettings((p) => !p)}>
            {showSettings ? 'بستن تنظیمات' : 'اتصال Gemini API'}
          </button>
        </div>
      </header>

      <div className="disclaimer-bar">
        <span>⚕️</span>
        <span>
          <strong>هشدار مهم پزشکی:</strong> این برنامه صرفاً برای آگاهی‌رسانی و نظم‌دهی مصرف داروها است. هرگز داروی تجویزشده توسط پزشک (به‌ویژه داروهای قلب، فشار خون، تیروئید و ضدانعقاد) را بدون مشورت پزشک یا داروساز قطع یا کم نکنید.
        </span>
      </div>

      {showSettings && (
        <section className="card settings-panel no-print" aria-label="تنظیمات اتصال Gemini">
          <div className="settings-header">
            <h2>اتصال اختیاری به Gemini API (برای داروهای خارج از لیست و خواندن عکس نسخه)</h2>
            <button type="button" className="btn btn-sm" onClick={() => setShowSettings(false)}>
              بستن
            </button>
          </div>
          <p className="settings-note">
            پایگاه داروهای رایج ایران همیشه به‌صورت آفلاین و رایگان روی همین صفحه کار می‌کند. با وارد کردن کلید Gemini می‌توانید عکس نسخه یا جعبه داروها را هم بررسی کنید.
          </p>
          <div className="api-input-row">
            <input
              type="password"
              className="text-input ltr"
              placeholder="AIzaSy..."
              value={apiKey}
              onChange={(e) => handleApiKeyChange(e.target.value)}
              aria-label="کلید Gemini API"
            />
            {apiKey && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setApiKey('');
                  localStorage.removeItem(API_KEY_STORAGE_KEY);
                }}
              >
                حذف کلید
              </button>
            )}
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={rememberKey}
              onChange={(e) => handleRememberToggle(e.target.checked)}
            />
            <span>ذخیره کلید در مرورگر همین دستگاه</span>
          </label>
        </section>
      )}

      <section className="card no-print">
        <div className="presets-row">
          <span className="presets-label">تست سریع با نمونه‌های رایج خانواده:</span>
          {PRESET_PROFILES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="btn btn-sm"
              onClick={() => applyPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <label className="section-label" htmlFor="drug-search-input">
          جستجو و افزودن دارو (نام فارسی، انگلیسی یا اسم تجاری مثل ژلوفن، پلاویکس، گلوکوفاژ)
        </label>
        <div
          className="search-wrapper"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setShowDropdown(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && showDropdown) {
              e.preventDefault();
              searchInputRef.current?.focus();
              setShowDropdown(false);
            }
          }}
        >
          <input
            ref={searchInputRef}
            id="drug-search-input"
            type="text"
            className="text-input"
            placeholder="مثلاً: لووتیروکسین، آسپرین، پلاویکس، امپرازول، قرص آهن..."
            value={query}
            onFocus={() => setShowDropdown(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowDropdown(true);
            }}
          />

          {showDropdown && (
            <div className="search-results" role="group" aria-label="نتایج جستجو">
              {searchResults.map((drug) => (
                <button
                  key={drug.id}
                  type="button"
                  className="search-item"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    searchInputRef.current?.focus();
                    addCatalogDrug(drug);
                  }}
                >
                  <span className="search-item-main">
                    <span className="search-item-name">{drug.faName}</span>
                    <span className="search-item-sub">
                      {drug.enName} — {drug.mealNoteFa}
                    </span>
                  </span>
                  <span className="search-item-cat">{drug.categoryFa}</span>
                </button>
              ))}
              {query.trim().length > 1 && (
                <button
                  type="button"
                  className="search-item"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    searchInputRef.current?.focus();
                    addCustomDrug();
                  }}
                >
                  <span className="search-item-main">
                    <span className="search-item-name">افزودن «{query.trim()}» به‌عنوان داروی سفارشی</span>
                    <span className="search-item-sub">
                      در جدول روزانه قرار می‌گیرد (بررسی تداخل داروهای خارج از لیست با Gemini انجام می‌شود)
                    </span>
                  </span>
                  <span className="search-item-cat">سفارشی</span>
                </button>
              )}
            </div>
          )}
        </div>

        {selectedDrugs.length === 0 ? (
          <div className="empty-picker">
            هنوز دارویی اضافه نشده است. از کادر بالا نام داروها را جستجو کنید یا یکی از نمونه‌های آماده را بزنید.
          </div>
        ) : (
          <div className="selected-list">
            {selectedDrugs.map((item) => (
              <div key={item.id} className="selected-row">
                <div>
                  <span className="selected-name">{item.faName}</span>
                  {item.enName && <span className="selected-en">{item.enName}</span>}
                </div>

                <div className="freq-group" role="group" aria-label="تعداد مصرف در روز">
                  {([1, 2, 3] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={`freq-btn ${item.timesPerDay === count ? 'active' : ''}`}
                      onClick={() => updateDrug(item.id, { timesPerDay: count })}
                    >
                      {toPersianDigits(count)} بار
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  className="dose-input"
                  placeholder="مقدار (مثلاً نصف قرص)"
                  value={item.dosageNote ?? ''}
                  onChange={(e) => updateDrug(item.id, { dosageNote: e.target.value })}
                  aria-label={`دوز ${item.faName}`}
                />

                <button type="button" className="btn btn-sm" onClick={() => removeDrug(item.id)}>
                  حذف
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="input-footer">
          <div className="upload-area">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={handleImageSelect}
            />
            <button type="button" className="btn" onClick={() => fileInputRef.current?.click()}>
              بارگذاری عکس نسخه / جعبه دارو
            </button>
            {imageData ? (
              <span className="image-chip">
                <span>📎 {imageData.name}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setImageData(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                >
                  حذف
                </button>
              </span>
            ) : (
              <span className="upload-hint">
                {hasApiKey
                  ? 'آماده خواندن تصویر با Gemini'
                  : 'خواندن عکس نسخه نیازمند کلید Gemini است'}
              </span>
            )}
          </div>

          <div className="action-buttons">
            {(selectedDrugs.length > 0 || report || imageData) && (
              <button type="button" className="btn" onClick={handleClear}>
                پاک کردن لیست
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={isAnalyzing}
              onClick={handleAnalyze}
            >
              {isAnalyzing ? 'در حال بررسی هوشمند...' : 'بررسی تداخل‌ها و ساخت برنامه روزانه'}
            </button>
          </div>
        </div>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}
      </section>

      {report && (
        <main aria-live="polite">
          {report.extractedDrugNames && report.extractedDrugNames.length > 0 && (
            <div className="extracted-banner">
              <strong>داروهای تشخیص‌داده‌شده از تصویر:</strong> {report.extractedDrugNames.join('، ')}
            </div>
          )}

          <section
            className={`card summary-banner ${
              hasMajor
                ? 'has-major'
                : report.interactions.length === 0 &&
                    (report.engineUsed === 'hybrid' || report.uncheckedDrugNames.length === 0)
                  ? 'safe'
                  : ''
            }`}
          >
            <h2 className="summary-title">
              <span>نتیجه بررسی تداخل دارویی</span>
              <span className="source-badge">
                {report.engineUsed === 'hybrid'
                  ? 'پایگاه داخلی + Gemini AI'
                  : 'پایگاه داخلی دارویار'}
              </span>
            </h2>
            <p className="block-text">{report.summary}</p>
          </section>

          {report.interactions.length > 0 && (
            <>
              <h3 className="section-heading">
                <span>تداخل‌های شناسایی‌شده ({toPersianDigits(report.interactions.length)} مورد)</span>
              </h3>
              {report.interactions.map((interaction) => (
                <article key={interaction.id} className={`interaction-card ${interaction.severity}`}>
                  <div className="interaction-header">
                    <span className={`badge ${interaction.severity}`}>
                      {SEVERITY_LABELS[interaction.severity]}
                    </span>
                    <span className="source-badge">
                      {interaction.source === 'gemini' ? 'Gemini AI' : 'پایگاه داخلی'}
                    </span>
                  </div>

                  <div className="pair-label">
                    {interaction.drugNamesFa
                      ? `${interaction.drugNamesFa[0]} + ${interaction.drugNamesFa[1]}`
                      : interaction.drugs.join(' + ')}
                    {' — '}
                    {interaction.titleFa}
                  </div>

                  <p className="block-label">چرا تداخل دارند؟</p>
                  <p className="block-text">{interaction.mechanismFa}</p>

                  <div className="action-box">
                    <strong>چه باید کرد؟ </strong>
                    {interaction.actionFa}
                  </div>
                </article>
              ))}
            </>
          )}

          {report.spacingTips.length > 0 && (
            <section className="spacing-box">
              <h3>نکات کلیدی فاصله زمانی و تغذیه</h3>
              <ul>
                {report.spacingTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </section>
          )}

          {selectedDrugs.length > 0 && (
            <>
              <div className="section-heading">
                <span>برنامه مصرف روزانه (مناسب چاپ برای درِ یخچال)</span>
                <button type="button" className="btn btn-sm no-print" onClick={() => window.print()}>
                  چاپ برنامه روزانه / PDF
                </button>
              </div>

              <div className="schedule-grid">
                {TIME_SLOT_META.map((slot) => {
                  const items = report.schedule[slot.key];
                  return (
                    <section key={slot.key} className="slot-card">
                      <div className="slot-header">
                        <h4 className="slot-title">{slot.label}</h4>
                        <span className="slot-hint">{slot.hint}</span>
                      </div>
                      {items.length === 0 ? (
                        <p className="slot-empty">دارویی برای این نوبت ثبت نشده است.</p>
                      ) : (
                        items.map((item) => (
                          <div key={item.id} className="slot-item">
                            <div className="slot-item-top">
                              <span className="slot-item-name">{item.faName}</span>
                              {item.dosageNote && (
                                <span className="slot-item-dose">{item.dosageNote}</span>
                              )}
                            </div>
                            <p className="slot-item-note">{item.mealNoteFa}</p>
                          </div>
                        ))
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </main>
      )}
    </div>
  );
}
