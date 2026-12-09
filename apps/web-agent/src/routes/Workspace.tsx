import { Dialog, DialogContent } from '@akili/ui';
import { useState } from 'react';
import { ContextPane } from '../components/ContextPane';
import { Interaction } from '../components/Interaction';
import { WorkList } from '../components/WorkList';
import { useDesk } from '../store';

/** Fixed five-region shell (Part VIII §8.3.1). Regions do not move; density does. */
export function Workspace() {
  const conv = useDesk((s) => s.conversations.find((c) => c.id === s.activeId && c.state !== 'offered'));
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="flex h-full min-h-0">
      <WorkList />
      <Interaction conv={conv} onOpenContext={() => setDrawer(true)} />
      <div className="hidden xl:flex">
        <ContextPane conv={conv} />
      </div>
      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogContent side="right" title="Customer context" className="p-0 [&>div:last-child]:p-0">
          <div className="flex h-full [&>aside]:w-full [&>aside]:border-0">
            <ContextPane conv={conv} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
