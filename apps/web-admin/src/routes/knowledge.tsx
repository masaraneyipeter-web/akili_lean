import type { AdminArticle, KnowledgeBase } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, Dialog, DialogContent, DialogFooter, Empty, Input, Label, Segmented, Select, Table, Td, Textarea, Th, Tr, cn, timeAgo, toast } from '@akili/ui';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, Bot, CheckCircle2, Circle, Database, FileText, Globe, Loader2, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { HealthBadge, LockNote, Mono, OrgTag } from '../components/bits';
import { FormRow, Section, TextRow } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionCell, useVersioned } from '../components/versioning';
import { LIVE } from '../lib/live';
import { useAdmin, useScope } from '../store';

function articleState(a: AdminArticle) {
  if (a.meta.status === 'draft') return a.status === 'review' ? { label: 'In review', tone: 'info' as const } : { label: 'Draft', tone: 'note' as const };
  return { label: 'Published', tone: 'good' as const };
}

export function KnowledgePage() {
  const kbs = useAdmin((s) => s.knowledgeBases);
  const articles = useAdmin((s) => s.articles);
  const agents = useAdmin((s) => s.aiAgents);
  const { inScope } = useScope();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [kb, setKb] = useState('all');
  const [ingestFor, setIngestFor] = useState<string | null>(null);
  const visibleKbs = kbs.filter((k) => inScope(k.organizationId));
  const rows = articles.filter((a) => inScope(a.organizationId) && (kb === 'all' || a.kbId === kb) && (!q || `${a.name} ${a.excerpt}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Page
      title="Knowledge"
      description="Knowledge bases ground the AI and power agent suggestions. Only published article versions are retrieved; every AI answer cites the version it used."
      wide
      actions={
        LIVE ? undefined : (
          <Button size="sm" variant="primary" onClick={() => setIngestFor((visibleKbs.find((k) => k.status === 'stale') ?? visibleKbs[0] ?? kbs[0]).id)}>
            <Upload />
            Ingest from URL or document
          </Button>
        )
      }
    >
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        {visibleKbs.map((k) => {
          const usedBy = agents.filter((a) => a.knowledgeBaseIds.includes(k.id));
          return (
            <Card key={k.id} className="flex flex-col">
              <div className="flex items-start gap-3 p-4 pb-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-fg">
                  <Database className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-fg">{k.name}</span>
                    {k.status === 'healthy' ? <HealthBadge status="pass">Fresh</HealthBadge> : <HealthBadge status="warn">Stale · re-ingest</HealthBadge>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                    <OrgTag id={k.organizationId} short />
                    <span>{k.languages.map((l) => l.toUpperCase()).join(' · ')}</span>
                  </div>
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-2 border-y border-border px-4 py-2.5 text-center">
                <div>
                  <dt className="text-[11px] text-muted">Articles</dt>
                  <dd className="text-[15px] font-semibold tabular text-fg">{k.articleCount}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted">{LIVE ? 'Languages' : 'Chunks'}</dt>
                  <dd className="text-[15px] font-semibold tabular text-fg">{LIVE ? k.languages.length : k.chunks.toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-muted">{LIVE ? 'Last change' : 'Last ingest'}</dt>
                  <dd className={cn('text-[13px] font-medium', k.status === 'stale' ? 'text-warn' : 'text-fg')}>{timeAgo(k.lastIngest)}</dd>
                </div>
              </dl>
              <div className="flex flex-1 items-end justify-between gap-2 px-4 py-2.5">
                <span className="min-w-0 text-xs text-muted">
                  <span className="block truncate" title={k.source}>{k.source}</span>
                  <span className="flex items-center gap-1">
                    <Bot className="size-3" aria-hidden />
                    {usedBy.length ? `Grounds ${usedBy.map((a) => a.name).join(', ')}` : 'Not used by an AI agent'}
                  </span>
                </span>
                {!LIVE && (
                  <Button size="xs" variant={k.status === 'stale' ? 'primary' : 'secondary'} onClick={() => setIngestFor(k.id)}>
                    <Upload />
                    Ingest
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
            <Input aria-label="Search articles" placeholder="Search articles" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <Select aria-label="Knowledge base" value={kb} onChange={(e) => setKb(e.target.value)} className="w-52">
            <option value="all">All knowledge bases</option>
            {visibleKbs.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </Select>
          <span className="ml-auto text-xs text-muted">{rows.length} articles shown</span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Article</Th>
              <Th>Knowledge base</Th>
              <Th>Status</Th>
              <Th className="text-right">Views</Th>
              <Th className="text-right">Helpful</Th>
              <Th className="text-right">AI cited · 30 d</Th>
              <Th>Version</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => {
              const st = articleState(a);
              return (
                <Tr key={a.id} className="cursor-pointer" onClick={() => navigate({ to: `/knowledge/${a.id}` })}>
                  <Td className="max-w-sm">
                    <Link to={`/knowledge/${a.id}`} className="text-[13px] font-medium text-fg hover:underline" onClick={(e) => e.stopPropagation()}>
                      {a.name}
                    </Link>
                    <span className="block truncate text-xs text-muted">{a.excerpt}</span>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-fg">
                    {kbs.find((k) => k.id === a.kbId)?.name}
                    <Badge tone="outline" className="ml-1.5">
                      {a.language.toUpperCase()}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </Td>
                  <Td className="text-right text-[13px] tabular text-fg">{a.views.toLocaleString()}</Td>
                  <Td className="text-right text-[13px] tabular text-fg">{Math.round(a.helpful * 100)}%</Td>
                  <Td className="text-right text-[13px] tabular text-fg">{a.citations30d.toLocaleString()}</Td>
                  <Td>
                    <VersionCell meta={a.meta} />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      {ingestFor && <IngestDialog initialKb={ingestFor} onClose={() => setIngestFor(null)} />}
    </Page>
  );
}

/* ----------------------------------------------------------------- ingest */

const STAGES = [
  { key: 'fetch', label: 'Fetching', detail: (n: number) => `${n} pages / files retrieved` },
  { key: 'parse', label: 'Parsing & cleaning', detail: () => 'Navigation, cookie banners and duplicates removed' },
  { key: 'pii', label: 'PII scan', detail: () => 'Card numbers, IDs and phone numbers redacted before storage' },
  { key: 'chunk', label: 'Chunking', detail: (n: number) => `${n * 14} chunks · ~400 tokens each` },
  { key: 'embed', label: 'Embedding', detail: () => 'gw-embed/standard · cell eu-1' },
  { key: 'index', label: 'Indexing', detail: () => 'Available to retrieval for new conversations' },
];

function IngestDialog({ initialKb, onClose }: { initialKb: string; onClose: () => void }) {
  const kbs = useAdmin((s) => s.knowledgeBases);
  const updateKb = useAdmin((s) => s.updateKb);
  const log = useAdmin((s) => s.log);
  const [mode, setMode] = useState<'url' | 'document'>('url');
  const [kbId, setKbId] = useState(initialKb);
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<string>('');
  const [stage, setStage] = useState(-1);
  const [pct, setPct] = useState(0);
  const items = useRef(0);
  const ids = { kb: useId(), url: useId(), file: useId() };
  const kb = kbs.find((k) => k.id === kbId) as KnowledgeBase;
  const running = stage >= 0 && stage < STAGES.length;
  const done = stage >= STAGES.length;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setPct((p) => {
        const np = p + 4 + Math.random() * 9;
        if (np >= 100) {
          setStage((s) => s + 1);
          return 0;
        }
        return np;
      });
    }, 90);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (!done) return;
    const n = items.current;
    updateKb(kb.id, { lastIngest: Date.now(), chunks: kb.chunks + n * 14, articleCount: kb.articleCount + Math.ceil(n / 3), status: 'healthy' });
    log({ action: 'knowledge.ingested', objectType: 'Knowledge base', objectId: kb.id, objectName: kb.name, organizationId: kb.organizationId, changes: [{ field: 'Source', before: '—', after: mode === 'url' ? url : file }, { field: 'Chunks', before: String(kb.chunks), after: String(kb.chunks + n * 14) }] });
    toast(`Ingestion complete · ${kb.name}`, { body: `${n * 14} chunks indexed. New conversations can use them now.`, tone: 'good' });
  }, [done]);

  const valid = mode === 'url' ? /^https?:\/\/\S+\.\S+/.test(url) : !!file;
  const overall = done ? 100 : stage < 0 ? 0 : Math.round(((stage + pct / 100) / STAGES.length) * 100);
  return (
    <Dialog open onOpenChange={(o) => !o && !running && onClose()}>
      <DialogContent title="Ingest knowledge" description="Content is fetched, cleaned, PII-scanned, chunked and embedded in the tenant’s cell. Nothing is deployed." className="w-[580px]">
        {stage < 0 ? (
          <div className="space-y-3">
            <Segmented
              label="Source type"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'url', label: <span className="inline-flex items-center gap-1.5"><Globe className="size-3.5" aria-hidden />Website URL</span> },
                { value: 'document', label: <span className="inline-flex items-center gap-1.5"><FileText className="size-3.5" aria-hidden />Document</span> },
              ]}
            />
            <div>
              <Label htmlFor={ids.kb}>Into knowledge base</Label>
              <Select id={ids.kb} value={kbId} onChange={(e) => setKbId(e.target.value)}>
                {kbs.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </Select>
            </div>
            {mode === 'url' ? (
              <div>
                <Label htmlFor={ids.url}>Help centre URL</Label>
                <Input id={ids.url} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://help.mlima.co.za/claims" className="font-mono" autoFocus />
                <p className="mt-1 text-xs text-muted">Crawls up to 200 pages under this path. robots.txt is respected.</p>
              </div>
            ) : (
              <div>
                <Label htmlFor={ids.file}>Document</Label>
                <label htmlFor={ids.file} className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-border px-4 py-6 text-center hover:bg-surface-2">
                  <Upload className="size-5 text-muted" aria-hidden />
                  <span className="text-[13px] font-medium text-fg">{file || 'Choose a PDF, DOCX or HTML file'}</span>
                  <span className="text-xs text-muted">Up to 50 MB. Policy wordings and runbooks work well.</span>
                </label>
                <input id={ids.file} type="file" accept=".pdf,.docx,.html,.htm,.md,.txt" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? '')} />
                {!file && (
                  <button type="button" className="mt-1 cursor-pointer text-xs text-primary hover:underline" onClick={() => setFile('Mlima-Motor-Policy-Wording-2026.pdf')}>
                    Use sample: Mlima-Motor-Policy-Wording-2026.pdf
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center justify-between text-[13px]">
              <span className="min-w-0 truncate font-medium text-fg">
                {mode === 'url' ? url : file} → {kb.name}
              </span>
              <span className="tabular text-muted">{overall}%</span>
            </div>
            <div className="mb-4 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100} aria-label="Ingestion progress">
              <div className="h-full rounded-full bg-primary transition-[width] duration-150" style={{ width: `${overall}%` }} />
            </div>
            <ol className="space-y-2">
              {STAGES.map((s, i) => (
                <li key={s.key} className="flex items-start gap-2.5">
                  {i < stage || done ? <CheckCircle2 className="mt-px size-4 shrink-0 text-good" aria-hidden /> : i === stage ? <Loader2 className="mt-px size-4 shrink-0 animate-spin text-primary" aria-hidden /> : <Circle className="mt-px size-4 shrink-0 text-faint" aria-hidden />}
                  <span>
                    <span className={cn('block text-[13px]', i <= stage || done ? 'font-medium text-fg' : 'text-muted')}>{s.label}</span>
                    {(i < stage || done) && <span className="block text-xs text-muted">{s.detail(items.current)}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {done && <p className="mt-3 rounded-md bg-good-soft px-3 py-2 text-xs text-good">Indexed and live for retrieval. Job id <Mono>ing_{kb.id.slice(3)}_{Date.now().toString(36).slice(-5)}</Mono></p>}
          </div>
        )}
        <DialogFooter>
          {stage < 0 ? (
            <>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!valid}
                onClick={() => {
                  items.current = mode === 'url' ? 24 + Math.floor(Math.random() * 40) : 3 + Math.floor(Math.random() * 4);
                  setStage(0);
                }}
              >
                <Upload />
                Start ingestion
              </Button>
            </>
          ) : (
            <Button variant={done ? 'primary' : 'secondary'} disabled={running} onClick={onClose}>
              {running ? 'Ingesting…' : 'Done'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ----------------------------------------------------------------- editor */

export function ArticleEditorPage() {
  const { articleId } = useParams({ strict: false }) as { articleId: string };
  const { form, patch, dirty, reset, entity } = useVersioned('articles', articleId);
  const kbs = useAdmin((s) => s.knowledgeBases);
  const agents = useAdmin((s) => s.aiAgents);
  const langId = useId();
  if (!form || !entity) {
    return (
      <Page title="Article not found">
        <Empty icon={<BookOpen />} title="This article doesn’t exist" />
      </Page>
    );
  }
  const a = form;
  const kb = kbs.find((k) => k.id === a.kbId);
  const setSec = (i: number, p: Partial<AdminArticle['body'][number]>) => patch({ body: a.body.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const move = (i: number, d: -1 | 1) => {
    const b = [...a.body];
    [b[i], b[i + d]] = [b[i + d], b[i]];
    patch({ body: b });
  };
  const st = articleState(entity);
  const grounded = agents.filter((g) => g.knowledgeBaseIds.includes(a.kbId));
  return (
    <Page
      loadKey={`article-${articleId}`}
      eyebrow={
        <Link to="/knowledge" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="size-3.5" aria-hidden />
          Knowledge
        </Link>
      }
      title={
        <span className="flex flex-wrap items-center gap-3">
          {a.name}
          <Badge tone={st.tone}>{st.label}</Badge>
        </span>
      }
      description={`${kb?.name ?? ''} · ${a.language.toUpperCase()}`}
    >
      <VersionBar kind="articles" id={a.id} form={{ ...form, status: 'published' }} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Section title="Article" icon={<FileText />}>
            <TextRow label="Title" value={a.name} onChange={(v) => patch({ name: v })} />
            <FormRow label="Summary" htmlFor="art-ex" hint="Shown in search and used as the retrieval abstract.">
              <Textarea id="art-ex" rows={2} value={a.excerpt} onChange={(e) => patch({ excerpt: e.target.value })} className="max-w-2xl" />
            </FormRow>
            <FormRow label="Language" htmlFor={langId}>
              <Select id={langId} value={a.language} onChange={(e) => patch({ language: e.target.value })} className="w-40">
                {['en', 'sw', 'fr', 'zu', 'af', 'yo', 'ha'].map((l) => (
                  <option key={l} value={l}>
                    {l.toUpperCase()}
                  </option>
                ))}
              </Select>
            </FormRow>
          </Section>
          <Section
            title="Sections"
            description="Each section is retrieved and cited independently, e.g. “§2 Timelines”."
            icon={<BookOpen />}
            bodyClassName="py-3 space-y-3"
            actions={
              <Button size="sm" onClick={() => patch({ body: [...a.body, { heading: 'New section', text: '' }] })}>
                <Plus />
                Add section
              </Button>
            }
          >
            {a.body.map((s, i) => (
              <div key={i} className="rounded-lg border border-border p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="w-7 text-xs font-semibold tabular text-faint">§{i + 1}</span>
                  <Input aria-label={`Section ${i + 1} heading`} value={s.heading} onChange={(e) => setSec(i, { heading: e.target.value })} className="h-8 flex-1 font-medium" />
                  <Button size="xs" variant="ghost" aria-label={`Move section ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button size="xs" variant="ghost" aria-label={`Move section ${i + 1} down`} disabled={i === a.body.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button size="xs" variant="ghost" aria-label={`Remove section ${i + 1}`} disabled={a.body.length === 1} onClick={() => patch({ body: a.body.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </div>
                <Textarea aria-label={`Section ${i + 1} text`} rows={3} value={s.text} onChange={(e) => setSec(i, { text: e.target.value })} className="text-[13px] leading-relaxed" />
              </div>
            ))}
          </Section>
        </div>
        <aside className="space-y-4">
          <Card>
            <CardHeader title="Performance · 30 days" />
            <CardBody className="space-y-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted">Views</span>
                <span className="font-medium tabular text-fg">{a.views.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Marked helpful</span>
                <span className="font-medium tabular text-fg">{Math.round(a.helpful * 100)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Cited in AI answers</span>
                <span className="font-medium tabular text-fg">{a.citations30d.toLocaleString()}</span>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Grounds these AI agents" />
            <CardBody className="space-y-1.5">
              {grounded.length ? (
                grounded.map((g) => (
                  <Link key={g.id} to={`/ai/agents/${g.id}`} className="flex items-center gap-2 text-[13px] text-primary hover:underline">
                    <Bot className="size-3.5" aria-hidden />
                    {g.name} · {g.promptName}@{g.pinnedVersion}
                  </Link>
                ))
              ) : (
                <span className="text-xs text-muted">No AI agent uses this knowledge base.</span>
              )}
            </CardBody>
          </Card>
          <LockNote title="Drafts never reach customers">
            The AI retrieves only the live version. Publishing re-embeds the changed sections within seconds; answers cite <Mono>{a.id}@v{entity.meta.liveVersion || entity.meta.version}</Mono>.
          </LockNote>
        </aside>
      </div>
    </Page>
  );
}
