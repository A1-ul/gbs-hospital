import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_LANGUAGES } from '../src/i18n/translations.js';
import { PHRASE_LOOKUP, PHRASE_CATALOG_COUNT } from '../src/i18n/phraseCatalog.js';
import { translateTextValue } from '../src/i18n/domTranslator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

test('1. All 9 non-English languages build complete phrase lookup dictionaries merged with translations.js', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 10);
  assert.ok(PHRASE_CATALOG_COUNT >= 120, `Expected >=120 curated clinical/UI phrases, got ${PHRASE_CATALOG_COUNT}`);

  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang.code === 'en') continue;
    const dict = PHRASE_LOOKUP[lang.code];
    assert.ok(dict instanceof Map, `Missing PHRASE_LOOKUP map for ${lang.code}`);
    assert.ok(dict.size >= 200, `Expected >=200 translated entries for ${lang.code}, got ${dict.size}`);
  }
});

test('2. Core clinical, billing, action, and module phrases translate accurately across all 10 languages', () => {
  assert.equal(translateTextValue('Patient', 'fr'), 'Patient');
  assert.equal(translateTextValue('Cancel', 'fr'), 'Annuler');
  assert.equal(translateTextValue('Cancel', 'es'), 'Cancelar');
  assert.equal(translateTextValue('Cancel', 'ar'), 'إلغاء');
  assert.equal(translateTextValue('Cancel', 'sw'), 'Ghairi');
  assert.equal(translateTextValue('Cancel', 'tw'), 'Twa mu');
  assert.equal(translateTextValue('Cancel', 'de'), 'Abbrechen');
  assert.equal(translateTextValue('Cancel', 'hi'), 'रद्द करें');
  assert.equal(translateTextValue('Cancel', 'zh'), '取消');

  assert.equal(translateTextValue('Laboratory', 'fr'), 'Laboratoire');
  assert.equal(translateTextValue('Pharmacy', 'ar'), 'الصيدلية');
  assert.equal(translateTextValue('Clock In / Out', 'zh'), '考勤打卡');
  assert.equal(translateTextValue('Balance Due', 'es'), 'Saldo pendiente');
  assert.equal(translateTextValue('English', 'en'), 'English');
});

test('3. Trailing punctuation (*, :, ->) and compound labels translate cleanly while preserving formatting', () => {
  assert.equal(translateTextValue('First Name *', 'fr'), 'Prénom *');
  assert.equal(translateTextValue('Phone Number:', 'es'), 'Número de teléfono:');
  assert.equal(translateTextValue('See List →', 'de'), 'Liste ansehen →');
  assert.equal(translateTextValue('Laboratory • Pharmacy', 'fr'), 'Laboratoire • Pharmacie');
  assert.equal(translateTextValue('  Status  ', 'zh'), '  状态  ');
});

test('4. Dynamic identifiers, emails, MRNs, numbers, and blood types are never altered by translation', () => {
  const protectedSamples = [
    'MRN-2026-000145',
    'TEN-2026-000012',
    'INV-998877',
    'doctor@gbs.com',
    'https://gbs-hospital-system.onrender.com',
    '1,245.50',
    'O+',
    'AB-',
  ];
  for (const sample of protectedSamples) {
    for (const lang of ['fr', 'es', 'ar', 'sw', 'tw', 'de', 'hi', 'zh']) {
      assert.equal(
        translateTextValue(sample, lang),
        sample,
        `Protected value "${sample}" must not be altered in ${lang}`
      );
    }
  }
});

test('5. All 15 dedicated Frontend/src/modules/*.jsx dashboards subscribe to useLocale and LocaleContext runs full-DOM translation', () => {
  const modulesRoot = path.join(FRONTEND_ROOT, 'src', 'modules');
  const jsxFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.jsx')) jsxFiles.push(full);
    }
  };
  walk(modulesRoot);
  assert.equal(jsxFiles.length, 15, `Expected 15 module views, found ${jsxFiles.length}`);

  for (const file of jsxFiles) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(
      src.includes('useLocale'),
      `Module view missing useLocale(): ${path.relative(FRONTEND_ROOT, file)}`
    );
  }

  const localeCtx = fs.readFileSync(path.join(FRONTEND_ROOT, 'src', 'context', 'LocaleContext.jsx'), 'utf8');
  assert.ok(localeCtx.includes('applyDomTranslation'), 'LocaleContext must call applyDomTranslation');
  assert.ok(localeCtx.includes('startDomTranslationObserver'), 'LocaleContext must mount startDomTranslationObserver');
});
