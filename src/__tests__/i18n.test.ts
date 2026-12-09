import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';

describe('i18n strict bilingual parity & zero-Hinglish enforcement', () => {
  it('maintains 100% key parity between English and Hindi dictionaries', () => {
    const enKeys = Object.keys(en).sort();
    const hiKeys = Object.keys(hi).sort();

    expect(enKeys).toEqual(hiKeys);
    expect(enKeys.length).toBeGreaterThan(100);
  });

  it('contains zero empty or whitespace-only values in either locale', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length, `Empty English translation for ${key}`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(hi)) {
      expect(value.trim().length, `Empty Hindi translation for ${key}`).toBeGreaterThan(0);
    }
  });

  it('contains zero Romanized Hindi (Hinglish) words in the English dictionary', () => {
    const forbiddenHinglish =
      /\b(udhaar|khata|aaya|bik gaya|likh do|kacha|parchi|baaki|chuka|becha|dokan|dukaan|paisa)\b/i;

    const offending: string[] = [];
    for (const [key, value] of Object.entries(en)) {
      if (key === 'appName') continue;
      if (forbiddenHinglish.test(value)) {
        offending.push(`${key}: "${value}"`);
      }
    }
    expect(offending).toEqual([]);
  });

  it('uses Devanagari script in Hindi headings and customer-support labels', () => {
    const devanagariRegex = /[\u0900-\u097F]/;
    expect(devanagariRegex.test(hi.deskTitle)).toBe(true);
    expect(devanagariRegex.test(hi.tabCustomerSupport)).toBe(true);
    expect(devanagariRegex.test(hi.authSignInTab)).toBe(true);
    expect(devanagariRegex.test(hi.gstTitle)).toBe(true);
  });
});
