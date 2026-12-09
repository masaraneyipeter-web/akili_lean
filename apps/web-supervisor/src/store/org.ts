import { ORG_IDS, organizations, type OrgId } from '@akili/testing';
import { create } from 'zustand';

export type OrgFilter = 'all' | OrgId;
const KEY = 'akili-supervisor-org';

function initial(): OrgFilter {
  try {
    const v = localStorage.getItem(KEY);
    if (v && (ORG_IDS as readonly string[]).includes(v)) return v as OrgId;
  } catch {
    /* ignore */
  }
  return 'all';
}

export const useOrgFilter = create<{ org: OrgFilter; setOrg: (o: OrgFilter) => void }>((set) => ({
  org: initial(),
  setOrg: (org) => {
    try {
      localStorage.setItem(KEY, org);
    } catch {
      /* ignore */
    }
    set({ org });
  },
}));

export const orgLabel = (o: OrgFilter) => (o === 'all' ? 'All organisations' : organizations.find((x) => x.id === o)?.name ?? 'Unknown organisation');

/** The org ids currently in scope. */
export function useOrgIds(): readonly string[] {
  const org = useOrgFilter((s) => s.org);
  return org === 'all' ? ORG_IDS : [org];
}

export const inScope = (ids: readonly string[], orgId: string | undefined) => !orgId || ids.includes(orgId);
