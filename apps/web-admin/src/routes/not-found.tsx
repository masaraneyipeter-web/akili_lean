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
