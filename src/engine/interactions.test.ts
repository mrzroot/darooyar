import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRegimenOffline, searchDrugs } from './interactions.ts';
import { analyzeRegimenWithGemini } from './gemini.ts';
import type { SelectedDrug } from './types.ts';

function makeSelected(drugId: string, faName: string, timesPerDay: 1 | 2 | 3 = 1): SelectedDrug {
  return {
    id: `sel-${drugId}`,
    drugId,
    faName,
    timesPerDay,
  };
}

describe('searchDrugs', () => {
  it('finds drugs by Persian brand aliases and Arabic characters', () => {
    const plavix = searchDrugs('پلاویکس');
    assert.ok(plavix.some((d) => d.id === 'clopidogrel'));

    const gelofen = searchDrugs('ژلوفن');
    assert.ok(gelofen.some((d) => d.id === 'ibuprofen'));

    const arabicQuery = searchDrugs('كلوپيدوگرل');
    assert.ok(arabicQuery.some((d) => d.id === 'clopidogrel'));
  });
});

describe('analyzeRegimenOffline', () => {
  it('detects major interactions for clopidogrel+omeprazole, warfarin+ibuprofen, and nitroglycerin+sildenafil', () => {
    const cardio = analyzeRegimenOffline([
      makeSelected('clopidogrel', 'کلوپیدوگرل'),
      makeSelected('omeprazole', 'امپرازول'),
    ]);
    assert.ok(cardio.interactions.some((i) => i.id === 'clopidogrel-omeprazole' && i.severity === 'major'));

    const bleeding = analyzeRegimenOffline([
      makeSelected('warfarin', 'وارفارین'),
      makeSelected('ibuprofen', 'ایبوپروفن'),
    ]);
    assert.ok(bleeding.interactions.some((i) => i.id === 'warfarin-ibuprofen' && i.severity === 'major'));

    const cardiacDanger = analyzeRegimenOffline([
      makeSelected('nitroglycerin', 'نیتروگلیسیرین'),
      makeSelected('sildenafil', 'سیلدنافیل'),
    ]);
    assert.ok(
      cardiacDanger.interactions.some(
        (i) => i.id === 'nitroglycerin-sildenafil' && i.severity === 'major',
      ),
    );
  });

  it('separates levothyroxine from iron and calcium in the daily schedule with spacing tips', () => {
    const report = analyzeRegimenOffline([
      makeSelected('levothyroxine', 'لووتیروکسین'),
      makeSelected('iron', 'قرص آهن'),
      makeSelected('calcium', 'کلسیم'),
    ]);

    assert.ok(report.spacingTips.length >= 2);
    assert.ok(report.schedule.fasting.some((item) => item.faName === 'لووتیروکسین'));
    assert.ok(!report.schedule.fasting.some((item) => item.faName === 'قرص آهن'));
    assert.ok(!report.schedule.fasting.some((item) => item.faName === 'کلسیم'));
    assert.ok(report.schedule.noon.some((item) => item.faName === 'کلسیم'));
    assert.ok(report.schedule.evening.some((item) => item.faName === 'قرص آهن'));
  });

  it('returns zero interactions for a safe regimen', () => {
    const safe = analyzeRegimenOffline([
      makeSelected('acetaminophen', 'استامینوفن'),
      makeSelected('vitamin_d', 'ویتامین D3'),
    ]);
    assert.equal(safe.interactions.length, 0);
  });
});

describe('multi-dose spacing', () => {
  const slotsOf = (report: ReturnType<typeof analyzeRegimenOffline>, faName: string) =>
    Object.entries(report.schedule).filter(([, items]) => items.some((i) => i.faName === faName)).map(([slot]) => slot);

  it('keeps every calcium and iron dose away from fasting levothyroxine', () => {
    const report = analyzeRegimenOffline([
      makeSelected('levothyroxine', 'لووتیروکسین'),
      makeSelected('calcium', 'کلسیم', 3),
      makeSelected('iron', 'قرص آهن', 2),
    ]);
    for (const name of ['کلسیم', 'قرص آهن']) {
      const slots = slotsOf(report, name);
      assert.ok(!slots.includes('fasting') && !slots.includes('morning'), `${name} in ${slots}`);
    }
  });

  it('warns instead of claiming separation when iron and calcium share a slot', () => {
    const report = analyzeRegimenOffline([makeSelected('calcium', 'کلسیم', 3), makeSelected('iron', 'قرص آهن', 2)]);
    assert.ok(report.spacingTips.some((t) => t.startsWith('هشدار')));
    assert.ok(!report.spacingTips.some((t) => t.includes('نوبت‌های جدا')));
  });
});

describe('drugs outside the offline database', () => {
  it('does not present an unknown drug as interaction-free', () => {
    const report = analyzeRegimenOffline([
      makeSelected('warfarin', 'وارفارین'),
      { id: 'custom-1', faName: 'داروی ناشناخته', timesPerDay: 1 },
    ]);
    assert.equal(report.interactions.length, 0);
    assert.ok(!report.summary.includes('تداخل مهمی یافت نشد'), report.summary);
    assert.ok(report.summary.includes('داروی ناشناخته'), report.summary);
    assert.ok(report.summary.includes('در این پایگاه نیست'), report.summary);
    // the UI must not style this result as an all-clear
    assert.deepEqual(report.uncheckedDrugNames, ['داروی ناشناخته']);
  });

  it('still names unknown drugs when known interactions are found', () => {
    const report = analyzeRegimenOffline([
      makeSelected('warfarin', 'وارفارین'),
      makeSelected('ibuprofen', 'ایبوپروفن'),
      { id: 'custom-1', faName: 'داروی ناشناخته', timesPerDay: 1 },
    ]);
    assert.ok(report.interactions.length > 0);
    assert.ok(report.summary.includes('داروی ناشناخته'), report.summary);
  });
});

describe('analyzeRegimenWithGemini', () => {
  it('sends the API key in the x-goog-api-key header, not in the URL', async () => {
    const realFetch = globalThis.fetch;
    let calledUrl = '';
    let calledHeaders: Record<string, string> = {};
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calledUrl = String(url);
      calledHeaders = init.headers as Record<string, string>;
      const text = JSON.stringify({ summary: 'ok', interactions: [], spacingTips: [] });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
    }) as typeof fetch;
    try {
      const selected = [makeSelected('warfarin', 'وارفارین')];
      await analyzeRegimenWithGemini({
        apiKey: ' test-key-123 ',
        selected,
        offlineReport: analyzeRegimenOffline(selected),
      });
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.ok(!calledUrl.includes('test-key-123'), calledUrl);
    assert.ok(!calledUrl.includes('key='), calledUrl);
    assert.ok(calledUrl.endsWith('/models/gemini-2.5-flash:generateContent'), calledUrl);
    assert.equal(calledHeaders['x-goog-api-key'], 'test-key-123');
  });
});
