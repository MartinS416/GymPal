import { describe, expect, it } from '@jest/globals';

import { formatWeightInput, lbToKg, parseWeightKg } from '@/lib/units';

describe('the weight field', () => {
  it('stores pounds at the precision the rest of the app shows', () => {
    // The field accepts a decimal pad, so a second decimal is possible. Once
    // saved, the value has to read back as the same number, not 132.3 after a
    // remount.
    const kg = parseWeightKg('132.25', 'imperial');

    expect(kg).toBe(lbToKg(132.3));
    expect(formatWeightInput(kg as number, 'imperial')).toBe('132.3');
  });

  it('keeps kilograms exact, because plates come in quarters', () => {
    const kg = parseWeightKg('61.25', 'metric');

    expect(kg).toBe(61.25);
    expect(formatWeightInput(kg as number, 'metric')).toBe('61.25');
  });

  it('treats an empty field as no weight', () => {
    expect(parseWeightKg('', 'metric')).toBeNull();
    expect(parseWeightKg('   ', 'imperial')).toBeNull();
  });

  it('accepts a comma as the decimal separator', () => {
    expect(parseWeightKg('60,5', 'metric')).toBe(60.5);
  });

  it('keeps invalid text for the set validation to reject', () => {
    expect(Number.isNaN(parseWeightKg('heavy', 'metric'))).toBe(true);
  });
});
