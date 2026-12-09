import { Empty, buttonVariants } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { Compass } from 'lucide-react';

export function NotFound() {
  return (
    <div className="p-6">
      <Empty icon={<Compass />} title="This settings page doesn’t exist">
        <p>It may have moved. Press Ctrl+K to search every settings page.</p>
        <Link to="/" className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mt-3' })}>
          Back to overview
        </Link>
      </Empty>
    </div>
  );
}

/** Live mode: a screen this deployment has no backend for yet. The nav item stays; no sample data is shown. */
export function NotAvailable({ title }: { title: string }) {
  return (
    <div className="mx-auto w-full max-w-[1400px] p-6">
      <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
      <Empty icon={<Compass />} title="Not available in this deployment yet" className="mt-6 rounded-lg border border-dashed border-border">
        <p>This screen needs a part of AKILI that this deployment does not run yet. Nothing here is sample data: it stays empty until it is supported.</p>
        <Link to="/" className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mt-3' })}>
          Back to overview
        </Link>
      </Empty>
    </div>
  );
}
