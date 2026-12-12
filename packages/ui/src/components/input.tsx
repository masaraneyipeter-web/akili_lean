import {
  Children, cloneElement, forwardRef, isValidElement, useId,
  type InputHTMLAttributes, type LabelHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../lib/cn';

const field =
  'w-full rounded-md border border-border bg-surface px-2.5 text-sm text-fg placeholder:text-faint shadow-[inset_0_1px_0_rgb(0_0_0/0.02)] transition-colors hover:border-border-strong focus-visible:border-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/25 disabled:opacity-60';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(field, 'h-8', className)} {...p} />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...p }, ref) => <textarea ref={ref} className={cn(field, 'py-2 leading-relaxed', className)} {...p} />,
);
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...p }, ref) => (
    <select
      ref={ref}
      className={cn(
        field,
        'h-8 appearance-none bg-[length:14px] bg-[right_8px_center] bg-no-repeat pr-7',
        "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%237d8793%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')]",
        className,
      )}
      {...p}
    >
      {children}
    </select>
  ),
);
Select.displayName = 'Select';

export function Label({ className, ...p }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('mb-1 block text-xs font-medium text-muted', className)} {...p} />;
}

export function Field({
  label,
  hint,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  // Without an explicit htmlFor, a single control child is linked to the label automatically,
  // so assistive technology (and tests) find every field by its visible label.
  const auto = useId();
  const only = !htmlFor && Children.count(children) === 1 && isValidElement<{ id?: string }>(children) ? children : null;
  const id = htmlFor ?? (only ? (only.props.id ?? auto) : undefined);
  const child = only && !only.props.id ? cloneElement(only, { id }) : children;
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      {child}
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}
