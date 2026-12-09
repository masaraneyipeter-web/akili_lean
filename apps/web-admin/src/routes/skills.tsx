import type { Skill } from '@akili/testing';
import { Badge, Button, Card, Dialog, DialogContent, DialogFooter, Input, Label, Select, Table, Td, Textarea, Th, Tr, toast } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { Languages, Lock, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { LockNote } from '../components/bits';
import { Page } from '../components/page';
import { SectionDiff, VersionCell } from '../components/versioning';
import { diffEntities, stripMeta } from '../lib/diff';
import { newId } from '../lib/live';
import { useAdmin } from '../store';

const CAT: Record<Skill['category'], { label: string; tone: 'info' | 'ai' | 'serious' | 'neutral' }> = {
  product: { label: 'Product', tone: 'info' },
  channel: { label: 'Channel', tone: 'neutral' },
  compliance: { label: 'Compliance', tone: 'serious' },
  language: { label: 'Language', tone: 'ai' },
};

function Distribution({ d }: { d: Skill['distribution'] }) {
  const max = Math.max(...d, 1);
  return (
    <span className="inline-flex items-end gap-1" role="img" aria-label={`Agents by proficiency: ${d.map((n, i) => `level ${i + 1}: ${n}`).join(', ')}`}>
      {d.map((n, i) => (
        <span key={i} className="flex flex-col items-center gap-0.5">
          <span className="w-4 rounded-sm bg-primary/70" style={{ height: `${Math.max(2, (n / max) * 22)}px` }} />
          <span className="text-[10px] tabular text-faint">{i + 1}</span>
        </span>
      ))}
    </span>
  );
}

export function SkillsPage() {
  const skills = useAdmin((s) => s.skills);
  const queues = useAdmin((s) => s.queues);
  const [edit, setEdit] = useState<Skill | 'new' | null>(null);
  const cats: Skill['category'][] = ['product', 'compliance', 'channel', 'language'];
  return (
    <Page
      title="Skills"
      description="Skills and proficiency (1–5) drive routing. Queues require skills at a minimum proficiency; overflow steps can relax product skills over time — never language."
      actions={
        <Button size="sm" variant="primary" onClick={() => setEdit('new')}>
          <Plus />
          Add skill
        </Button>
      }
    >
      <LockNote title="Language is a hard skill" className="mb-4">
        A customer writing in isiZulu is only ever offered to an agent with isiZulu. Overflow can lower product proficiency or drop a product skill, but language requirements are never relaxed.
      </LockNote>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Skill</Th>
              <Th>Category</Th>
              <Th>Agents by proficiency</Th>
              <Th className="text-right">Agents</Th>
              <Th>Required by queues</Th>
              <Th>Version</Th>
              <Th />
            </tr>
          </thead>
          {cats.map((c) => (
            <tbody key={c}>
              {skills
                .filter((s) => s.category === c)
                .map((s) => {
                  const qs = queues.filter((q) => q.skills.some((x) => x.skillId === s.id));
                  return (
                    <Tr key={s.id}>
                      <Td>
                        <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
                          {s.category === 'language' && <Languages className="size-3.5 text-ai" aria-hidden />}
                          {s.name}
                        </span>
                        <span className="block max-w-80 text-xs text-muted">{s.description}</span>
                      </Td>
                      <Td>
                        <Badge tone={CAT[s.category].tone}>
                          {s.category === 'language' && <Lock aria-hidden />}
                          {CAT[s.category].label}
                        </Badge>
                      </Td>
                      <Td>
                        <Distribution d={s.distribution} />
                      </Td>
                      <Td className="text-right text-[13px] tabular text-fg">{s.agents}</Td>
                      <Td className="max-w-64 text-xs">
                        {qs.length ? (
                          <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                            {qs.map((q) => (
                              <Link key={q.id} to={`/queues/${q.id}`} className="text-primary hover:underline">
                                {q.name}
                              </Link>
                            ))}
                          </span>
                        ) : (
                          <span className="text-faint">{s.category === 'language' ? 'Matched from conversation language' : 'Not required by any queue'}</span>
                        )}
                      </Td>
                      <Td>
                        <VersionCell meta={s.meta} />
                      </Td>
                      <Td className="text-right">
                        <Button size="xs" variant="ghost" onClick={() => setEdit(s)}>
                          Edit
                        </Button>
                      </Td>
                    </Tr>
                  );
                })}
            </tbody>
          ))}
        </Table>
      </Card>
      {edit && <SkillDialog skill={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function SkillDialog({ skill, onClose }: { skill: Skill | null; onClose: () => void }) {
  const publish = useAdmin((s) => s.publish);
  const create = useAdmin((s) => s.createEntity);
  const [name, setName] = useState(skill?.name ?? '');
  const [category, setCategory] = useState<Skill['category']>(skill?.category ?? 'product');
  const [description, setDescription] = useState(skill?.description ?? '');
  const ids = { n: useId(), c: useId(), d: useId() };
  const changes = skill ? diffEntities(stripMeta(skill), stripMeta({ ...skill, name, category, description })) : [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={skill ? `Edit skill · ${skill.name}` : 'Add skill'} description={skill ? `Publishing creates v${skill.meta.version + 1}. Agent proficiencies are kept.` : 'Assign proficiency to agents from their profile or in bulk from the supervisor console.'}>
        <div className="space-y-3">
          <div>
            <Label htmlFor={ids.n}>Name</Label>
            <Input id={ids.n} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div>
            <Label htmlFor={ids.c}>Category</Label>
            <Select id={ids.c} value={category} onChange={(e) => setCategory(e.target.value as Skill['category'])} disabled={skill?.category === 'language'}>
              {Object.entries(CAT).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
            {category === 'language' && <p className="mt-1 text-xs text-muted">Language skills are hard requirements and are never relaxed by overflow.</p>}
          </div>
          <div>
            <Label htmlFor={ids.d}>Description</Label>
            <Textarea id={ids.d} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          {skill && <SectionDiff changes={changes} empty="No changes yet." />}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || (!!skill && !changes.length)}
            onClick={() => {
              if (skill) {
                const v = publish('skills', skill.id, { ...skill, name, category, description });
                toast(`${name} published · v${v}`, { body: 'Live in seconds · no deployment', tone: 'good' });
              } else {
                create('skills', { id: newId('sk'), name: name.trim(), category, description, agents: 0, distribution: [0, 0, 0, 0, 0] }, true);
                toast(`Skill “${name.trim()}” added`, { body: 'Published v1. Assign it to agents to make it routable.', tone: 'good' });
              }
              onClose();
            }}
          >
            {skill ? `Publish v${skill.meta.version + 1}` : 'Add skill'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
