import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRegimenOffline, searchDrugs } from './interactions.ts';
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
