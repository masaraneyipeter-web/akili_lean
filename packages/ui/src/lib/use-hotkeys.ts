import { useEffect, useRef } from 'react';

/**
 * Keyboard shortcuts. Combos are written like "ctrl+shift+a", "alt+1", "?", "escape".
 * Ctrl also matches Cmd on macOS. Shortcuts with a modifier fire inside inputs;
 * bare keys (like "?") never fire while typing.
 */
export type HotkeyMap = Record<string, (e: KeyboardEvent) => void>;

function matches(combo: string, e: KeyboardEvent) {
  const parts = combo.toLowerCase().split('+');
  const key = parts.pop()!;
  const want = { ctrl: parts.includes('ctrl'), shift: parts.includes('shift'), alt: parts.includes('alt') };
  const ctrl = e.ctrlKey || e.metaKey;
  if (want.ctrl !== ctrl || want.alt !== e.altKey) return false;
  // '?' implies shift on most layouts — don't require an explicit shift for it
  if (key !== '?' && want.shift !== e.shiftKey) return false;
  const k = e.key.toLowerCase();
  if (k === key) return true;
  // Alt+digit on some layouts produces a symbol; fall back to code
  if (/^[0-9]$/.test(key) && e.code === `Digit${key}`) return true;
  if (/^[a-z]$/.test(key) && e.code === `Key${key.toUpperCase()}`) return true;
  if (key === ']' && e.code === 'BracketRight') return true;
  if (key === '[' && e.code === 'BracketLeft') return true;
  return false;
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

export function useHotkeys(map: HotkeyMap, enabled = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      for (const [combo, fn] of Object.entries(ref.current)) {
        const hasMod = /ctrl|alt/.test(combo);
        if (!hasMod && isTyping(e)) continue;
        if (matches(combo, e)) {
          e.preventDefault();
          fn(e);
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
