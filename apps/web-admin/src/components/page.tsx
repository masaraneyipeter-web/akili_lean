import { simFetch } from '@akili/testing';
import { Card, PageHeader, Skeleton, cn } from '@akili/ui';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/** Read-only fixture data, fetched through the simulated network (skeletons on first load). */
export function useFixture<T>(key: string, value: T, base = 300) {
  return useQuery({ queryKey: ['fixture', key], queryFn: () => simFetch(value, base), staleTime: Infinity });
}

/** First visit to a page shows a brief skeleton while "config" loads from svc-config. */
function usePageLoad(key: string) {
  return useQuery({ queryKey: ['page', key], queryFn: () => simFetch(true, 220), staleTime: Infinity });
}

export function Page({
  title,
  description,
  actions,
  eyebrow,
  children,
  className,
  wide,
  loadKey,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  children: ReactNode;
  className?: string;
  wide?: boolean;
  loadKey?: string;
}) {
  const q = usePageLoad(loadKey ?? (typeof title === 'string' ? title : 'page'));
  return (
    <div className={cn('mx-auto w-full p-6', wide ? 'max-w-[1600px]' : 'max-w-[1400px]', className)}>
      <PageHeader title={title} description={description} actions={actions} eyebrow={eyebrow} />
      {q.isLoading ? <PageSkeleton /> : children}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-6 w-16" />
          </Card>
        ))}
      </div>
      <Card className="space-y-3 p-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </Card>
    </div>
  );
}
