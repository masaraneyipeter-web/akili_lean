import { Card, CardHeader, Input, Select, Switch, cn } from '@akili/ui';
import { Check } from 'lucide-react';
import { useId, type ReactNode } from 'react';

/** A card holding a settings section. */
export function Section({
  title,
  description,
  actions,
  children,
  className,
  icon,
  bodyClassName,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} actions={actions} icon={icon} className="border-b border-border pb-3" />
      <div className={cn('px-4 py-1', bodyClassName)}>{children}</div>
    </Card>
  );
}

/** Settings-style two-column row: label + hint on the left, control on the right. */
export function FormRow({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-2 border-b border-border py-3.5 last:border-0 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-6', className)}>
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-[13px] font-medium text-fg">
            {label}
          </label>
        ) : (
          <div className="text-[13px] font-medium text-fg">{label}</div>
        )}
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function TextRow({ label, hint, value, onChange, placeholder, mono, disabled }: { label: string; hint?: ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; disabled?: boolean }) {
  const id = useId();
  return (
    <FormRow label={label} hint={hint} htmlFor={id}>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn('max-w-md', mono && 'font-mono text-[13px]')} disabled={disabled} />
    </FormRow>
  );
}

export function SwitchRow({ label, hint, checked, onChange, disabled, after }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; after?: ReactNode }) {
  const id = useId();
  return (
    <FormRow label={label} hint={hint} htmlFor={id}>
      <div className="flex items-center gap-3">
        <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
        <span className="text-xs text-muted">{checked ? 'On' : 'Off'}</span>
        {after}
      </div>
    </FormRow>
  );
}

export function SelectRow<T extends string>({ label, hint, value, onChange, options, disabled }: { label: string; hint?: ReactNode; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; disabled?: boolean }) {
  const id = useId();
  return (
    <FormRow label={label} hint={hint} htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className="max-w-md" disabled={disabled}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </FormRow>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1, suffix, label, className, id }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; label: string; className?: string; id?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <Input
        id={id}
        type="number"
        aria-label={label}
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
        className="w-20 tabular"
      />
      {suffix && <span className="text-xs text-muted">{suffix}</span>}
    </span>
  );
}

/** Toggle chip used for multi-select of small sets (channels, statuses, days). */
export function ToggleChip({ checked, onChange, children, disabled, title }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      title={title}
      onClick={() => onChange(!checked)}
      className={cn(
        'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-3.5',
        checked ? 'border-primary/50 bg-primary-soft text-primary-soft-fg' : 'border-border bg-surface text-muted hover:border-border-strong hover:text-fg',
      )}
    >
      <span className={cn('inline-flex size-3.5 items-center justify-center rounded-[3px] border', checked ? 'border-primary bg-primary text-primary-fg' : 'border-border-strong')} aria-hidden>
        {checked && <Check className="!size-2.5" strokeWidth={3} />}
      </span>
      {children}
    </button>
  );
}

/** Radio-card choice (e.g. routing strategy). */
export function ChoiceCards<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; title: string; description: string; icon?: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left transition-colors',
              on ? 'border-primary bg-primary-soft/60 ring-1 ring-primary/30' : 'border-border hover:border-border-strong hover:bg-surface-2',
            )}
          >
            <span className={cn('mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border', on ? 'border-primary' : 'border-border-strong')} aria-hidden>
              {on && <span className="size-2 rounded-full bg-primary" />}
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg [&_svg]:size-3.5 [&_svg]:text-muted">
                {o.icon}
                {o.title}
              </span>
              <span className="mt-0.5 block text-xs text-muted">{o.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A labelled range slider with value readout. */
export function Slider({ value, onChange, min, max, step, label, format = (v) => v.toFixed(2), marks }: { value: number; onChange: (v: number) => void; min: number; max: number; step: number; label: string; format?: (v: number) => string; marks?: { at: number; label: string }[] }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex-1">
        <input id={id} type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full cursor-pointer accent-[var(--primary)]" />
        {marks && (
          <div className="relative h-4 text-[10px] text-faint" aria-hidden>
            {marks.map((m) => (
              <span key={m.label} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((m.at - min) / (max - min)) * 100}%` }}>
                {m.label}
              </span>
            ))}
          </div>
        )}
      </div>
      <output htmlFor={id} className="w-14 rounded-md border border-border bg-surface-2 px-2 py-1 text-center text-sm font-semibold tabular text-fg">
        {format(value)}
      </output>
    </div>
  );
}
