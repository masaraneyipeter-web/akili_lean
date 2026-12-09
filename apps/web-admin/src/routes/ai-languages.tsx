import type { LanguageMode, LanguageRegistryEntry, Tier } from '@akili/testing';
import { languageRegistry, tierEffectiveText, tierEffectiveVoice } from '@akili/testing';
import { Badge, Card, Segmented, Table, Td, Th, TierPill, Tooltip, Tr, cn, tierLabel } from '@akili/ui';
import { Info, Lock, Mic, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { LockNote } from '../components/bits';
import { Page } from '../components/page';
import { VersionBar, useVersioned } from '../components/versioning';
import { useAdmin } from '../store';

const INDIGENOUS = new Set(['sw', 'zu', 'am', 'so', 'xh', 'yo', 'ha', 'ig', 'sn', 'nr', 'nso']);
const ENTITLED_INDIGENOUS = 'sw';

const tierDesc: Record<Tier, string> = {
  T1: 'Production-grade in this modality. Native LLM, RAG and knowledge. Standard thresholds.',
  T2: 'Good, with a named limitation (accent gap, one voice). Native path with documented compensation.',
  T3: 'Detect → translate to a pivot → reason → translate back. Thresholds raised; escalate sooner.',
  T4: 'No reliable capability. AI must not attempt resolution — acknowledges from a human-authored phrase bank and routes.',
};

export function LanguagesPage() {
  const orgs = useAdmin((s) => s.orgs);
  const scope = useAdmin((s) => s.orgScope);
  const [org, setOrg] = useState(scope === 'all' ? 'org_nyota' : scope);
  const policyId = `lp_${org.replace('org_', '')}`;
  const { form, patch, dirty, reset } = useVersioned('languages', policyId);
  if (!form) return null;

  const modeFor = (l: LanguageRegistryEntry): LanguageMode => form.modes[l.code] ?? 'off';
  const aiBlocked = (l: LanguageRegistryEntry) =>
    tierEffectiveText(l) === 'T4' ? 'Text tier is T4 — the AI must not attempt resolution. Human routing only.' : INDIGENOUS.has(l.code) && l.code !== ENTITLED_INDIGENOUS ? 'Not entitled — the Growth plan includes one indigenous language at T1 text (Swahili). Human routing still works.' : undefined;

  return (
    <Page
      title="Languages"
      description="The platform’s per-modality tier registry, and which languages each organisation serves. Digital channels read the effective text tier; voice reads the worst of text, STT and TTS."
      actions={<Segmented label="Organisation" value={org} onChange={setOrg} options={orgs.map((o) => ({ value: o.id, label: o.short }))} />}
    >
      <VersionBar kind="languages" id={policyId} form={form} dirty={dirty} onReset={reset} />
      <div className="mb-4 grid gap-2 md:grid-cols-4">
        {(['T1', 'T2', 'T3', 'T4'] as Tier[]).map((t) => (
          <Card key={t} className="p-3">
            <div className="flex items-center gap-2">
              <TierPill tier={t} />
              <span className="text-[13px] font-semibold text-fg">{tierLabel[t]}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">{tierDesc[t]}</p>
          </Card>
        ))}
      </div>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th rowSpan={2}>Language</Th>
              <Th colSpan={2} className="border-b-0 text-center">
                Digital (MVP)
              </Th>
              <Th colSpan={3} className="border-b-0 bg-surface-2/60 text-center">
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="size-3" aria-hidden />
                  Voice
                  <Badge tone="outline" className="normal-case tracking-normal">
                    V1 — voice not in MVP
                  </Badge>
                </span>
              </Th>
              <Th rowSpan={2}>Roadmap</Th>
              <Th rowSpan={2} className="min-w-[280px]">
                Served by {orgs.find((o) => o.id === org)?.short}
              </Th>
            </tr>
            <tr>
              <Th>Text</Th>
              <Th>
                <span className="text-fg">Effective · text</span>
              </Th>
              <Th className="bg-surface-2/60">STT</Th>
              <Th className="bg-surface-2/60">TTS</Th>
              <Th className="bg-surface-2/60">Effective · voice</Th>
            </tr>
          </thead>
          <tbody>
            {languageRegistry.map((l) => {
              const mode = modeFor(l);
              const blocked = aiBlocked(l);
              const ev = tierEffectiveVoice(l);
              return (
                <Tr key={l.code}>
                  <Td>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-fg">{l.name}</span>
                      <span className="font-mono text-[11px] text-faint">{l.code}</span>
                      {l.rtl && <Badge tone="outline">RTL</Badge>}
                      {l.note && (
                        <Tooltip content={l.note}>
                          <button className="text-faint hover:text-fg" aria-label={`Note: ${l.note}`}>
                            <Info className="size-3.5" />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </Td>
                  <Td>
                    <TierPill tier={l.tier_text} />
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-1.5">
                      <TierPill tier={tierEffectiveText(l)} />
                      <span className="text-[11px] text-muted">{tierLabel[tierEffectiveText(l)]}</span>
                    </span>
                  </Td>
                  <Td className="bg-surface-2/40 opacity-70">
                    <TierPill tier={l.tier_stt} />
                  </Td>
                  <Td className="bg-surface-2/40 opacity-70">
                    <span className="inline-flex items-center gap-1">
                      <TierPill tier={l.tier_tts} />
                      {l.tier_tts === 'T4' && l.tier_stt !== 'T4' && (
                        <Tooltip content={`Voice-blocked solely by synthesis. TTS source: ${l.ttsSource}`}>
                          <Volume2 className="size-3 text-faint" aria-label="Voice blocked by synthesis" />
                        </Tooltip>
                      )}
                    </span>
                  </Td>
                  <Td className="bg-surface-2/40 opacity-70">
                    <TierPill tier={ev} />
                  </Td>
                  <Td className="text-xs text-muted">{l.target ? `${l.target}${l.targetDate ? ` · ${l.targetDate}` : ''}` : '—'}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <Segmented
                        size="xs"
                        label={`${l.name} mode`}
                        value={mode}
                        onChange={(v) => {
                          if (v === 'ai_and_human' && blocked) return;
                          const modes = { ...form.modes };
                          if (v === 'off') delete modes[l.code];
                          else modes[l.code] = v;
                          patch({ modes });
                        }}
                        options={[
                          { value: 'ai_and_human', label: <span className={cn(blocked && 'opacity-40')}>{blocked && <Lock className="mr-0.5 inline size-2.5" aria-hidden />}AI + human</span> },
                          { value: 'human_only', label: 'Human only' },
                          { value: 'off', label: 'Off' },
                        ]}
                      />
                      {blocked && (
                        <Tooltip content={blocked}>
                          <button className="text-faint hover:text-fg" aria-label={`Why AI is unavailable: ${blocked}`}>
                            <Lock className="size-3.5" />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <LockNote title="The registry is platform-owned">Tiers are re-validated each quarter by an automated capability probe. Targets are roadmap only and are never consulted at runtime. A tenant override needs an architecture decision record.</LockNote>
        <LockNote title="T4 enforcement">If a conversation’s effective tier is T4, the AI acknowledges in that language from a curated phrase bank and routes with the language as a hard skill. A Swahili chat is fully AI-serviceable (T1 text); a Swahili call is human-only until synthesis exists.</LockNote>
      </div>
    </Page>
  );
}
