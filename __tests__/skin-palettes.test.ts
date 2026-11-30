import { describe, expect, it } from '@jest/globals';

import { SKINS, type SkinPalette } from '@/skins/skins';

const SOLID_COLOUR_KEYS = [
  'background',
  'surface',
  'surfaceMuted',
  'field',
  'text',
  'textSecondary',
  'textTertiary',
  'textOnInverted',
  'border',
  'borderStrong',
  'inverted',
  'danger',
  'dangerBright',
  'dangerSurface',
  'accent',
  'onAccent',
  'accentSoft',
  'onAccentSoft',
  'tabBar',
  'chart',
  'chartGrid',
  'calendarActive',
  'calendarInactive',
] as const satisfies readonly (keyof SkinPalette)[];

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

describe('the skin palettes', () => {
  it.each(SKINS)('$name defines every solid colour and style', (skin) => {
    for (const key of SOLID_COLOUR_KEYS) {
      expect(skin[key]).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(skin.glow).toHaveLength(4);
    expect(skin.gradient === null || skin.gradient.length === 2).toBe(true);
  });

  it.each(SKINS)('$name keeps type readable on every surface', (skin) => {
    for (const surface of ['background', 'surface', 'surfaceMuted', 'tabBar'] as const) {
      expect(contrast(skin.text, skin[surface])).toBeGreaterThanOrEqual(7);
      expect(contrast(skin.textSecondary, skin[surface])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(skin.textTertiary, skin[surface])).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(skin.textOnInverted, skin.inverted)).toBeGreaterThanOrEqual(7);
    expect(contrast(skin.onAccent, skin.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(skin.onAccentSoft, skin.accentSoft)).toBeGreaterThanOrEqual(4.5);
  });
});
