import { create } from 'zustand';

export interface Decision {
  status: 'approved' | 'denied';
  at: number;
  reason?: string;
  note?: string;
}

interface ApprovalStore {
  decisions: Record<string, Decision>;
  decide: (id: string, d: Decision) => void;
  undo: (id: string) => void;
}

export const useApprovals = create<ApprovalStore>((set) => ({
  decisions: {},
  decide: (id, d) => set((s) => ({ decisions: { ...s.decisions, [id]: d } })),
  undo: (id) =>
    set((s) => {
      const next = { ...s.decisions };
      delete next[id];
      return { decisions: next };
    }),
}));

interface EscalationStore {
  acknowledged: Record<string, number>;
  owners: Record<string, string>;
  acknowledge: (id: string) => void;
  unacknowledge: (id: string) => void;
  assign: (id: string, owner: string | undefined) => void;
}

export const useEscalationState = create<EscalationStore>((set) => ({
  acknowledged: {},
  owners: {},
  acknowledge: (id) => set((s) => ({ acknowledged: { ...s.acknowledged, [id]: Date.now() } })),
  unacknowledge: (id) =>
    set((s) => {
      const next = { ...s.acknowledged };
      delete next[id];
      return { acknowledged: next };
    }),
  assign: (id, owner) =>
    set((s) => {
      const next = { ...s.owners };
      if (owner) next[id] = owner;
      else delete next[id];
      return { owners: next };
    }),
}));
