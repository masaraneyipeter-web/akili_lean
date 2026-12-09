import { create } from 'zustand';

export const useUi = create<{ floor: boolean; setFloor: (v: boolean) => void }>((set) => ({
  floor: false,
  setFloor: (floor) => {
    if (floor) {
      document.documentElement.requestFullscreen?.().catch(() => {
        /* not allowed (e.g. iframe) — the overlay still covers the viewport */
      });
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    set({ floor });
  },
}));
