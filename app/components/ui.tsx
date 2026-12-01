'use client';

/**
 * PartyHub's UI components, built on React Aria Components (https://react-aria.adobe.com) and styled with Tailwind.
 * React Aria handles keyboard, focus, screen readers and touch; these wrappers only add the PartyHub look.
 * State styles use React Aria's data attributes (data-hovered, data-pressed, data-selected, data-focus-visible…).
 */

import { parseDate, parseTime, type CalendarDate, type Time } from '@internationalized/date';
import { useEffect, useId } from 'react';
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  Checkbox as AriaCheckbox,
  CheckboxGroup as AriaCheckboxGroup,
  DateInput,
  DatePicker as AriaDatePicker,
  DateSegment,
  Dialog,
  DialogTrigger,
  FieldError,
  Group,
  Heading,
  Input,
  Label,
  Link as AriaLink,
  ListBox,
  ListBoxItem,
  Modal as AriaModal,
  ModalOverlay,
  NumberField as AriaNumberField,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  Text,
  TextArea,
  TextField as AriaTextField,
  TimeField as AriaTimeField,
  ToggleButton,
  ToggleButtonGroup,
  type ButtonProps as AriaButtonProps,
  type CheckboxGroupProps as AriaCheckboxGroupProps,
  type CheckboxProps as AriaCheckboxProps,
  type Key,
  type LinkProps as AriaLinkProps,
  type TabListProps,
  type TabPanelProps,
  type TabProps,
  type TabsProps,
  type TextFieldProps as AriaTextFieldProps,
  type ToggleButtonGroupProps,
} from 'react-aria-components';
import { button, cx, type ButtonSize, type ButtonVariant } from '@/lib/ui';

/**
 * A date and a time joined into one control with one label and one error line: the date takes two thirds, the time
 * one third. With `showTime` off (e.g. all-day events) only the date is shown.
 */
export function DateTimeField({
  label,
  date,
  time,
  onDateChange,
  onTimeChange,
  minDate,
  isRequired,
  showTime = true,
  className,
}: {
  label: React.ReactNode;
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  minDate?: string;
  isRequired?: boolean;
  showTime?: boolean;
  className?: string;
}) {
  const id = useId();
  const parsed = toDate(date);
  const min = toDate(minDate ?? '');
  const focus = 'relative data-focus-within:z-10 data-focus-within:outline-2 data-focus-within:outline-offset-1 data-focus-within:outline-accent';
  return (
    <div role="group" aria-labelledby={id} className={cx(fieldClass, className)}>
      <span id={id} className={labelClass}>
        {label}
      </span>
      {/* The fields use `contents`, so their inputs and error messages sit directly in this grid. */}
      <div className="grid grid-cols-3 gap-y-1 [&>.field-error~.field-error]:hidden">
        <AriaDatePicker
          aria-label="Date"
          value={parsed}
          onChange={(d: CalendarDate | null) => onDateChange(d ? d.toString() : '')}
          minValue={min ?? undefined}
          isRequired={isRequired}
          className="contents"
        >
          <Group
            className={cx(
              inputClass,
              focus,
              'flex items-center gap-1 py-1.5',
              showTime ? 'col-span-2 rounded-r-none' : 'col-span-3',
            )}
          >
            <DateInput className="flex flex-1">{(segment) => <DateSegment segment={segment} className={segmentClass} />}</DateInput>
            <AriaButton aria-label="Open calendar" className="cursor-pointer rounded px-1 outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent data-hovered:bg-surface-hover">
              📅
            </AriaButton>
          </Group>
          <FieldError className={cx(errorClass, 'field-error order-last col-span-3')} />
          <CalendarPopover />
        </AriaDatePicker>
        {showTime && (
          <AriaTimeField
            aria-label="Time"
            value={toTime(time)}
            onChange={(t: Time | null) => onTimeChange(t ? t.toString().slice(0, 5) : '')}
            hourCycle={24}
            isRequired={isRequired}
            className="contents"
          >
            <DateInput className={cx(inputClass, focus, '-ml-px flex rounded-l-none py-1.5')}>
              {(segment) => <DateSegment segment={segment} className={segmentClass} />}
            </DateInput>
            <FieldError className={cx(errorClass, 'field-error order-last col-span-3')} />
          </AriaTimeField>
        )}
      </div>
    </div>
  );
}

/* ---------- Shared class strings ---------- */

export const inputClass =
  'w-full min-w-0 rounded-lg border border-line bg-black/25 px-2.5 py-2 text-white outline-none placeholder:text-white/45 data-focused:outline-2 data-focused:outline-offset-1 data-focused:outline-accent data-invalid:border-danger data-disabled:opacity-50';
const labelClass = 'text-sm font-medium text-white/85';
const hintClass = 'text-sm text-white/65';
const errorClass = 'text-sm text-danger';
const fieldClass = 'flex min-w-0 flex-col gap-1';
const popoverClass =
  'min-w-(--trigger-width) overflow-auto rounded-lg border border-line bg-surface p-1 text-white shadow-xl outline-none';
const itemClass =
  'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 outline-none data-focused:bg-surface-hover data-hovered:bg-surface-hover';

/* ---------- Buttons and links ---------- */

export function Button({
  variant = 'default',
  size = 'md',
  className,
  ...props
}: AriaButtonProps & { variant?: ButtonVariant; size?: ButtonSize; className?: string }) {
  return <AriaButton {...props} className={cx(button(variant, size), className)} />;
}

/** A link. `variant` makes it look like a button; without it, it is an underlined text link. */
export function Link({
  variant,
  size = 'md',
  className,
  ...props
}: AriaLinkProps & { variant?: ButtonVariant; size?: ButtonSize; className?: string }) {
  return (
    <AriaLink
      {...props}
      className={cx(
        variant
          ? button(variant, size)
          : 'cursor-pointer underline outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent',
        className,
      )}
    />
  );
}

/* ---------- Modal ---------- */

/**
 * A modal dialog. Pass a `title`, or only a `label` when the content brings its own heading (such as tabs).
 * Don't render a Modal inside a React Aria collection (Tabs, ListBox…): collections render their children twice.
 */
export function Modal({
  title,
  label,
  onClose,
  children,
  wide,
  dismissable = true,
}: {
  title?: React.ReactNode;
  label?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  dismissable?: boolean;
}) {
  // React Aria closes on Escape while focus is inside the dialog. If a button that was just pressed becomes disabled,
  // focus falls back to the page; still close on Escape then.
  useEffect(() => {
    if (!dismissable) return;
    const onKey = (e: KeyboardEvent) => {
      const lost = document.activeElement === document.body || document.activeElement === null;
      // Leave it alone while a popover (e.g. "Invite more") is open on top of the dialog.
      if (e.key === 'Escape' && lost && !document.querySelector('[data-trigger]')) onClose();
    };
    // Capture phase: check focus before a popover inside the dialog handles Escape and moves focus away.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [dismissable, onClose]);

  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => !open && onClose()}
      isDismissable={dismissable}
      isKeyboardDismissDisabled={!dismissable}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <AriaModal
        className={cx(
          'max-h-full overflow-y-auto rounded-xl border border-line bg-surface text-white shadow-2xl outline-none',
          wide ? 'w-full max-w-2xl' : 'w-full max-w-lg',
        )}
      >
        <Dialog className="relative p-5 outline-none" aria-label={label}>
          {title !== undefined && (
            <Heading slot="title" className="mb-3 pr-10 text-3xl font-bold">
              {title}
            </Heading>
          )}
          {dismissable && (
            <AriaButton
              onPress={onClose}
              aria-label="Close"
              className="absolute top-4 right-4 cursor-pointer rounded-md px-1 text-3xl leading-none text-white outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent data-hovered:bg-surface-hover"
            >
              ×
            </AriaButton>
          )}
          {children}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}

/* ---------- Text inputs ---------- */

export function TextField({
  label,
  description,
  placeholder,
  multiline,
  rows = 4,
  className,
  inputClassName,
  ...props
}: AriaTextFieldProps & {
  label?: React.ReactNode;
  description?: React.ReactNode;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <AriaTextField {...props} className={cx(fieldClass, className)}>
      {label && <Label className={labelClass}>{label}</Label>}
      {multiline ? (
        <TextArea rows={rows} placeholder={placeholder} className={cx(inputClass, 'resize-y', inputClassName)} />
      ) : (
        <Input placeholder={placeholder} className={cx(inputClass, inputClassName)} />
      )}
      {description && (
        <Text slot="description" className={hintClass}>
          {description}
        </Text>
      )}
      <FieldError className={errorClass} />
    </AriaTextField>
  );
}

/** A number input with an optional currency; `value` is NaN when empty. */
export function NumberField({
  label,
  description,
  currency,
  placeholder,
  value,
  onChange,
  className,
}: {
  label: React.ReactNode;
  description?: React.ReactNode;
  currency?: string;
  placeholder?: string;
  value: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  return (
    <AriaNumberField
      value={value}
      onChange={onChange}
      minValue={0}
      maxValue={100000}
      step={0.01}
      formatOptions={
        currency
          ? { style: 'currency', currency, minimumFractionDigits: Number.isInteger(value) || Number.isNaN(value) ? 0 : 2, maximumFractionDigits: 2 }
          : undefined
      }
      className={cx(fieldClass, className)}
    >
      <Label className={labelClass}>{label}</Label>
      <Input placeholder={placeholder} className={inputClass} />
      {description && (
        <Text slot="description" className={hintClass}>
          {description}
        </Text>
      )}
      <FieldError className={errorClass} />
    </AriaNumberField>
  );
}

/* ---------- Checkboxes ---------- */

export function Checkbox({ children, className, ...props }: Omit<AriaCheckboxProps, 'children'> & { children?: React.ReactNode; className?: string }) {
  return (
    <AriaCheckbox {...props} className={cx('group inline-flex cursor-pointer items-center gap-2 data-disabled:cursor-default data-disabled:opacity-60', className)}>
      <span
        aria-hidden
        className="flex size-4.5 shrink-0 items-center justify-center rounded-sm border-2 border-white/50 text-xs leading-none font-bold text-ink group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-accent group-data-hovered:border-white/80 group-data-selected:border-accent group-data-selected:bg-accent group-data-invalid:border-danger"
      >
        <span className="hidden group-data-selected:inline">✓</span>
      </span>
      {children}
    </AriaCheckbox>
  );
}

export function CheckboxGroup({
  label,
  className,
  children,
  ...props
}: Omit<AriaCheckboxGroupProps, 'children'> & { label?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <AriaCheckboxGroup {...props} className={cx(fieldClass, className)}>
      {label && <Label className={labelClass}>{label}</Label>}
      {children}
    </AriaCheckboxGroup>
  );
}

/* ---------- Chips (toggle buttons) ---------- */

export function ChipGroup({ label, className, ...props }: ToggleButtonGroupProps & { label: string; className?: string }) {
  return <ToggleButtonGroup aria-label={label} {...props} className={cx('flex flex-wrap items-center gap-1.5', className)} />;
}

/** Joined toggle buttons (a segmented control): no gaps, rounded only at the outer ends. */
export function SegmentedGroup({ label, className, ...props }: ToggleButtonGroupProps & { label: string; className?: string }) {
  return <ToggleButtonGroup aria-label={label} {...props} className={cx('inline-flex', className)} />;
}

export function Segment({ id, children }: { id: Key; children: React.ReactNode }) {
  return (
    <ToggleButton
      id={id}
      className={({ isSelected }) =>
        cx(
          button(isSelected ? 'selected' : 'default'),
          // Overlap neighbouring borders; the selected or focused segment sits on top so its border shows in full.
          'relative rounded-none not-first:-ml-px first:rounded-l-lg last:rounded-r-lg data-focus-visible:z-20 data-selected:z-10',
        )
      }
    >
      {children}
    </ToggleButton>
  );
}

export function Chip({ id, className, children }: { id: Key; className: string | ((selected: boolean) => string); children: React.ReactNode }) {
  return (
    <ToggleButton
      id={id}
      className={({ isSelected }) =>
        cx(
          'outline-none data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-accent',
          typeof className === 'function' ? className(isSelected) : className,
        )
      }
    >
      {children}
    </ToggleButton>
  );
}

/* ---------- Selects ---------- */

export interface Option<K extends string = string> {
  id: K;
  label: React.ReactNode;
  textValue?: string;
  description?: React.ReactNode;
}

function OptionItem({ option, check }: { option: Option; check: 'radio' | 'checkbox' }) {
  return (
    <ListBoxItem id={option.id} textValue={option.textValue ?? (typeof option.label === 'string' ? option.label : option.id)} className={cx(itemClass, 'group items-start')}>
      <span
        aria-hidden
        className={cx(
          'mt-1 flex size-4 shrink-0 items-center justify-center border-2 border-white/50 text-xs leading-none font-bold text-ink group-data-selected:border-accent group-data-selected:bg-accent',
          check === 'radio' ? 'rounded-full' : 'rounded-sm',
        )}
      >
        <span className="hidden group-data-selected:inline">{check === 'radio' ? '' : '✓'}</span>
      </span>
      <span className="flex flex-col">
        <span>{option.label}</span>
        {option.description && <span className="text-sm text-white/65">{option.description}</span>}
      </span>
    </ListBoxItem>
  );
}

const selectTriggerClass = (active?: boolean) =>
  cx(button(), 'data-pressed:bg-surface-hover', active && 'border-accent!');

/** A form select with a visible label. */
export function Select<K extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: React.ReactNode;
  options: Option<K>[];
  value: K;
  onChange: (value: K) => void;
  className?: string;
}) {
  return (
    <AriaSelect
      value={value}
      onChange={(k) => k != null && onChange(k as K)}
      className={cx(fieldClass, className)}
    >
      <Label className={labelClass}>{label}</Label>
      <AriaButton className={cx(inputClass, 'flex cursor-pointer items-center justify-between gap-2 text-left data-focus-visible:outline-2 data-focus-visible:outline-accent')}>
        <SelectValue className="truncate" />
        <span aria-hidden>▾</span>
      </AriaButton>
      <Popover className={popoverClass}>
        <ListBox className="outline-none">
          {options.map((o) => (
            <ListBoxItem key={o.id} id={o.id} textValue={o.textValue ?? String(o.label)} className={cx(itemClass, 'data-selected:font-bold')}>
              {o.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

/** A compact filter dropdown (button + popover list). `multiple` allows picking several; an empty selection means "all". */
export function FilterSelect<K extends string>(
  props: {
    label: string; // accessible name
    options: Option<K>[];
    active?: boolean;
    trigger: React.ReactNode;
    footer?: React.ReactNode;
  } & ({ multiple: true; value: K[]; onChange: (value: K[]) => void } | { multiple?: false; value: K; onChange: (value: K) => void }),
) {
  const { label, options, active, trigger } = props;
  const common = {
    'aria-label': label,
    className: 'relative',
  };
  const body = (
    <>
      <AriaButton className={selectTriggerClass(active)}>
        {trigger} <span aria-hidden>▾</span>
      </AriaButton>
      <Popover placement="bottom end" className={cx(popoverClass, 'min-w-56')}>
        <ListBox className="flex flex-col outline-none">
          {options.map((o) => (
            <OptionItem key={o.id} option={o} check={props.multiple ? 'checkbox' : 'radio'} />
          ))}
        </ListBox>
        {props.footer}
      </Popover>
    </>
  );
  if (props.multiple) {
    const { value, onChange } = props;
    return (
      <AriaSelect {...common} selectionMode="multiple" value={value} onChange={(keys) => onChange([...(keys as Key[])] as K[])}>
        {body}
      </AriaSelect>
    );
  }
  const { value, onChange } = props;
  return (
    <AriaSelect {...common} value={value} onChange={(k) => k != null && onChange(k as K)}>
      {body}
    </AriaSelect>
  );
}

/* ---------- Popover ---------- */

/** A button that opens a small non-modal dialog next to it (closes on outside click or Escape). */
export function PopoverButton({
  trigger,
  label,
  variant,
  size,
  onOpenChange,
  className,
  children,
}: {
  trigger: React.ReactNode;
  label: string; // accessible name of the dialog
  variant?: ButtonVariant;
  size?: ButtonSize;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <DialogTrigger onOpenChange={onOpenChange}>
      <Button variant={variant} size={size}>
        {trigger}
      </Button>
      <Popover placement="bottom start" className={cx(popoverClass, 'w-80 p-3', className)}>
        <Dialog aria-label={label} className="outline-none">
          {children}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/* ---------- Tabs ---------- */

export function Tabs(props: TabsProps) {
  return <AriaTabs {...props} />;
}
export function TabList<T extends object>({ className, ...props }: TabListProps<T> & { className?: string }) {
  return <AriaTabList {...props} className={cx('flex gap-1', className)} />;
}
export function Tab({ className, ...props }: TabProps & { className?: string }) {
  return (
    <AriaTab
      {...props}
      className={cx(
        'cursor-pointer border-b-2 border-transparent px-2 pt-0.5 pb-1.5 text-lg font-bold text-white/65 outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent data-hovered:text-white data-selected:border-accent data-selected:text-white',
        className,
      )}
    />
  );
}
export function TabPanel({ className, ...props }: TabPanelProps & { className?: string }) {
  return <AriaTabPanel {...props} className={cx('outline-none', className)} />;
}

/* ---------- Date and time ---------- */

const segmentClass =
  'rounded px-0.5 tabular-nums outline-none data-focused:bg-accent data-focused:text-ink data-placeholder:text-white/45';

/** A date field with a calendar popover. Value is a 'YYYY-MM-DD' string ('' when empty). */
export function DatePicker({
  label,
  value,
  onChange,
  minValue,
  isRequired,
  className,
}: {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  minValue?: string;
  isRequired?: boolean;
  className?: string;
}) {
  const parsed = toDate(value);
  const min = toDate(minValue ?? '');
  return (
    <AriaDatePicker
      value={parsed}
      onChange={(d: CalendarDate | null) => onChange(d ? d.toString() : '')}
      minValue={min ?? undefined}
      isRequired={isRequired}
      className={cx(fieldClass, className)}
    >
      <Label className={labelClass}>{label}</Label>
      <Group className={cx(inputClass, 'flex items-center gap-1 py-1.5 data-focus-within:outline-2 data-focus-within:outline-offset-1 data-focus-within:outline-accent')}>
        <DateInput className="flex flex-1">{(segment) => <DateSegment segment={segment} className={segmentClass} />}</DateInput>
        <AriaButton aria-label="Open calendar" className="cursor-pointer rounded px-1 outline-none data-focus-visible:outline-2 data-focus-visible:outline-accent data-hovered:bg-surface-hover">
          📅
        </AriaButton>
      </Group>
      <FieldError className={errorClass} />
      <CalendarPopover />
    </AriaDatePicker>
  );
}

/** The month calendar shown from a date field's 📅 button. */
function CalendarPopover() {
  return (
    <Popover className={cx(popoverClass, 'p-3')}>
      <Dialog className="outline-none">
        <Calendar>
          <header className="mb-2 flex items-center justify-between gap-2">
            <AriaButton slot="previous" className={button('subtle', 'sm')}>
              ‹
            </AriaButton>
            <Heading className="text-base font-bold" />
            <AriaButton slot="next" className={button('subtle', 'sm')}>
              ›
            </AriaButton>
          </header>
          <CalendarGrid className="border-separate border-spacing-0.5 [&_th]:text-xs [&_th]:font-medium [&_th]:text-white/65">
            {(date) => (
              <CalendarCell
                date={date}
                className="flex size-9 cursor-pointer items-center justify-center rounded-md text-sm outline-none data-disabled:opacity-30 data-focus-visible:outline-2 data-focus-visible:outline-accent data-hovered:bg-surface-hover data-outside-month:hidden data-selected:bg-accent data-selected:text-ink"
              />
            )}
          </CalendarGrid>
        </Calendar>
      </Dialog>
    </Popover>
  );
}

/** A 24-hour time field. Value is an 'HH:mm' string ('' when empty). */
export function TimeField({
  label,
  value,
  onChange,
  isRequired,
  className,
}: {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  isRequired?: boolean;
  className?: string;
}) {
  return (
    <AriaTimeField
      value={toTime(value)}
      onChange={(t: Time | null) => onChange(t ? t.toString().slice(0, 5) : '')}
      hourCycle={24}
      isRequired={isRequired}
      className={cx(fieldClass, className)}
    >
      <Label className={labelClass}>{label}</Label>
      <DateInput className={cx(inputClass, 'flex py-1.5 data-focus-within:outline-2 data-focus-within:outline-offset-1 data-focus-within:outline-accent')}>
        {(segment) => <DateSegment segment={segment} className={segmentClass} />}
      </DateInput>
      <FieldError className={errorClass} />
    </AriaTimeField>
  );
}

function toDate(value: string): CalendarDate | null {
  try {
    return value ? parseDate(value) : null;
  } catch {
    return null;
  }
}

function toTime(value: string): Time | null {
  try {
    return value ? parseTime(value) : null;
  } catch {
    return null;
  }
}
