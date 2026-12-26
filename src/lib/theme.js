// Each person picks their own look: Mist, Glow or Classic, light or dark, colors, font, and what's on their Today page.
// Saved on this phone right away and on your account, so it follows you to other devices.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../supabase.js';
import { tell } from './native.js';
import { LOOK_DEFAULTS, applyLook, fontFor, lookById, readable } from './looks.js';

export const ACCENTS = [
  { id: 'honey', name: 'Honey', hex: '#ffb45c' },
  { id: 'sunflower', name: 'Sunflower', hex: '#ffcf5c' },
  { id: 'coral', name: 'Coral', hex: '#ff8f7a' },
  { id: 'rose', name: 'Rose', hex: '#ff86b8' },
  { id: 'lilac', name: 'Lilac', hex: '#bba9ff' },
  { id: 'sky', name: 'Sky', hex: '#7cc4ff' },
  { id: 'mint', name: 'Mint', hex: '#6fd39a' },
  { id: 'cocoa', name: 'Cocoa', hex: '#c08a5b' },
];
export const MODES = [
  { id: 'auto', name: 'Match phone' },
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Dark' },
];

const KEY = 'pupplus.theme';
// Also: tabNames, and the Today page's order, hidden and buttonsOff (see homeLayout.js).
const DEFAULT = { mode: 'auto', accent: ACCENTS[0].hex, ...LOOK_DEFAULTS };
let theme = (() => {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULT;
  }
})();
const ls = new Set();

export const useThemePrefs = () =>
  useSyncExternalStore(
    (l) => {
      ls.add(l);
      return () => ls.delete(l);
    },
    () => theme
  );

export function setTheme(changes, { save = true } = {}) {
  theme = { ...theme, ...changes };
  try {
    localStorage.setItem(KEY, JSON.stringify(theme));
  } catch {
    /* ignore */
  }
  ls.forEach((l) => l());
  if (save && supabase) supabase.auth.updateUser({ data: { pupTheme: theme } }).catch(() => {});
}

/** Called after sign-in: use the look saved on the account, if there is one. */
export function adoptAccountTheme(user) {
  const t = user && user.user_metadata && user.user_metadata.pupTheme;
  if (t && Object.keys(t).some((k) => JSON.stringify(t[k]) !== JSON.stringify(theme[k]))) setTheme(t, { save: false });
}

const toRgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lum = (rgb) =>
  rgb
    .map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    })
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const toHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** 'mist' or 'glow', or null in Classic (which keeps its original layout). */
export function useSkin() {
  const { look } = useThemePrefs();
  return lookById(look).id === 'classic' ? null : lookById(look).id;
}

export function useApplyTheme() {
  const t = useThemePrefs();
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = t.mode === 'dark' || (t.mode === 'auto' && mq.matches);
      const root = document.documentElement;
      root.dataset.theme = dark ? 'dark' : 'light';
      const rgb = toRgb(/^#[0-9a-f]{6}$/i.test(t.accent) ? t.accent : DEFAULT.accent);
      root.style.setProperty('--paw', toHex(rgb));
      root.style.setProperty('--paw-edge', toHex(rgb.map((v) => v * 0.72)));
      root.style.setProperty('--paw-ink', lum(rgb) > 0.4 ? toHex(rgb.map((v) => v * 0.17)) : '#ffffff');
      // In light mode a pale accent needs a darker shade for text on the page.
      const classicText = lum(rgb) > 0.35 ? rgb.map((v) => v * 0.62) : rgb;
      root.style.setProperty('--paw-text', toHex(dark ? rgb : lookById(t.look).id === 'classic' ? classicText : readable(rgb, lum)));
      root.dataset.tabnames = t.tabNames ? 'on' : 'off';
      applyLook(t, dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [t]);
  // The iPhone app's widgets, Lock Screen cards and watch follow along (ios/, Theme.swift).
  const native = JSON.stringify({ look: lookById(t.look).id, mode: t.mode, accent: /^#[0-9a-f]{6}$/i.test(t.accent) ? t.accent : DEFAULT.accent, font: fontFor(t).id, corners: t.corners, backdrop: t.backdrop });
  useEffect(() => {
    const wait = setTimeout(() => tell('theme.set', { theme: JSON.parse(native) }), 400);
    return () => clearTimeout(wait);
  }, [native]);
}
