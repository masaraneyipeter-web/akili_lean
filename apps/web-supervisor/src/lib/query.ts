import { simFetch } from '@akili/testing';
import { useQuery } from '@tanstack/react-query';

/**
 * Seed read for a page (the snapshot half of snapshot-then-delta). Wrapped in
 * simFetch so the skeleton shows briefly on first visit; cached afterwards.
 */
export function useSeed<T>(key: string, value: T) {
  return useQuery({ queryKey: ['seed', key], queryFn: () => simFetch(value), staleTime: Infinity });
}
