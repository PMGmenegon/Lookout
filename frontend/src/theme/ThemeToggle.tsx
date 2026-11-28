import { useTheme } from './useTheme';
import './theme.css';

export function ThemeToggle() {
  const { theme, enabled, toggleTheme } = useTheme();
  if (!enabled) return null;
  const light = theme === 'light';
  return (
    <button className="theme-toggle" type="button" onClick={toggleTheme}
      aria-label={light ? 'Ativar modo escuro' : 'Ativar modo claro'} aria-pressed={light}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {light ? <path d="M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z" /> : <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        </>}
      </svg>
    </button>
  );
}
