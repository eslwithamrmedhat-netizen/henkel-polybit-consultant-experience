import { useEffect } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { isNative } from '@/native/platform';
import { useStore, type ThemeSetting } from '@/store/store';

/**
 * Day and night versions of the app. "auto" follows the phone's light / dark setting
 * (which iOS can switch at sunset). index.html applies the same choice before first paint.
 */
export type Theme = 'day' | 'night';

const BAR: Record<Theme, string> = { day: '#f3f2ef', night: '#08080a' };

export function resolveTheme(setting: ThemeSetting | undefined): Theme {
  if (setting === 'day' || setting === 'night') return setting;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night';
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t === 'day' ? 'light' : 'dark');
  // iOS app: dark status bar text in Day, light in Night.
  if (isNative()) StatusBar.setStyle({ style: t === 'day' ? Style.Light : Style.Dark }).catch(() => undefined);
}

export function useTheme(): Theme {
  const setting = useStore((s) => s.settings.theme);
  const theme = resolveTheme(setting);
  useEffect(() => {
    applyTheme(theme);
    if (setting === 'day' || setting === 'night' || typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(prefers-color-scheme: light)');
    const on = () => applyTheme(resolveTheme(setting));
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [setting, theme]);
  return theme;
}
