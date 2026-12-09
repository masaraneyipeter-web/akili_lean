import { create } from 'zustand';

type DialogKind = null | 'palette' | 'shortcuts' | 'break' | 'transfer' | 'park' | 'reject' | 'escalate' | 'ticket' | 'stepup';

interface Ui {
  dialog: DialogKind;
  dialogFor?: string;
  contextTab: string;
  kbQuery: string;
  open: (d: Exclude<DialogKind, null>, forId?: string) => void;
  close: () => void;
  setContextTab: (t: string) => void;
  searchKb: (q: string) => void;
}

export const useUi = create<Ui>((set) => ({
  dialog: null,
  contextTab: 'handover',
  kbQuery: '',
  open: (dialog, dialogFor) => set({ dialog, dialogFor }),
  close: () => set({ dialog: null, dialogFor: undefined }),
  setContextTab: (contextTab) => set({ contextTab }),
  searchKb: (kbQuery) => set({ kbQuery, contextTab: 'knowledge' }),
}));
