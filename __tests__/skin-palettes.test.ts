import { describe, expect, it } from '@jest/globals';

import {
  SEIGAIHA_PATTERN,
  SKINS,
  skinById,
  type SkinPalette,
} from '@/skins/skins';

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

function blend(foreground: string, alpha: number, background: string): string {
  const front = foreground.replace('#', '');
  const back = background.replace('#', '');
  const channels = [0, 2, 4].map((offset) => {
    const f = Number.parseInt(front.slice(offset, offset + 2), 16);
    const b = Number.parseInt(back.slice(offset, offset + 2), 16);
    return Math.round(f * alpha + b * (1 - alpha));
  });
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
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
    for (const surface of ['background', 'surface', 'surfaceMuted', 'field', 'tabBar'] as const) {
      expect(contrast(skin.text, skin[surface])).toBeGreaterThanOrEqual(7);
      expect(contrast(skin.textSecondary, skin[surface])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(skin.textTertiary, skin[surface])).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(skin.textOnInverted, skin.inverted)).toBeGreaterThanOrEqual(7);
    expect(contrast(skin.onAccent, skin.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(skin.onAccentSoft, skin.accentSoft)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the requested palette inventory unique', () => {
    const ids = SKINS.map((skin) => skin.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        'mono',
        'cupertino',
        'orchard',
        'sunrise',
        'seigaiha',
        'cappuccino',
        'synthwave',
        'aurora',
      ])
    );
  });

  it('gives Seigaiha the layered wave motif', () => {
    const seigaiha = skinById('seigaiha');
    expect(seigaiha.pattern).toBe('seigaiha');
    expect(seigaiha.isDark).toBe(false);
  });

  it('keeps canvas text readable over the seigaiha motif', () => {
    const skin = skinById('seigaiha');
    const layer = SEIGAIHA_PATTERN.layerOpacity;
    const outerLine = SEIGAIHA_PATTERN.outerRingOpacity * layer;
    const innerLine = SEIGAIHA_PATTERN.innerRingOpacity * layer;
    const shadow = SEIGAIHA_PATTERN.shadowOpacity * layer;

    for (const canvas of skin.gradient ?? [skin.background]) {
      const fan = blend(skin.surfaceMuted, layer, canvas);
      const backgrounds = [
        canvas,
        fan,
        blend(skin.chart, outerLine, fan),
        blend(skin.chart, innerLine, fan),
        blend(skin.text, shadow, fan),
      ];
      for (const background of backgrounds) {
        expect(contrast(skin.textSecondary, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(skin.textTertiary, background)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps the synthwave sunset endpoint legible', () => {
    const synthwave = skinById('synthwave');
    const endpoint = synthwave.gradient?.[1];
    expect(endpoint).toBeDefined();
    if (!endpoint) return;

    expect(contrast(synthwave.textTertiary, endpoint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(synthwave.danger, endpoint)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(synthwave.accent, endpoint)).toBeGreaterThanOrEqual(3);
  });
});
