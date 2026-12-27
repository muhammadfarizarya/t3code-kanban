import { CalendarIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_FOCUS_RING_CLASS, KANBAN_SELECT_CLASS } from "./kanbanUiClasses";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function normalizeIsoDate(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return undefined;
  let year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Heal accidental 2-digit years saved as 00xx (e.g. "0026-12-27" -> "2026-12-27")
  if (year >= 0 && year < 100) {
    year += 2000;
  }
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseIsoDateLocal(value: string | undefined | null): Date | null {
  const normalized = normalizeIsoDate(value);
  if (!normalized) return null;
  const match = ISO_DATE_RE.exec(normalized);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(0);
  date.setFullYear(year, month, day);
  date.setHours(0, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function formatIsoDateLocal(date: Date): string {
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayIsoDate(): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return formatIsoDateLocal(now);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const date = parseIsoDateLocal(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + deltaDays);
  return formatIsoDateLocal(date);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const a = parseIsoDateLocal(startIso);
  const b = parseIsoDateLocal(endIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function clampDateRange(
  startDate: string | undefined,
  dueDate: string | undefined,
  changed: "start" | "due",
): { readonly startDate?: string | undefined; readonly dueDate?: string | undefined } {
  const start = startDate?.trim() || undefined;
  const due = dueDate?.trim() || undefined;
  if (start && due && start > due) {
    return changed === "start" ? { startDate: start, dueDate: start } : { startDate: due, dueDate: due };
  }
  return {
    ...(start ? { startDate: start } : {}),
    ...(due ? { dueDate: due } : {}),
  };
}

export function isOverdueDate(dueDate: string | undefined | null, done = false): boolean {
  if (done || !dueDate) return false;
  const normalized = normalizeIsoDate(dueDate);
  return Boolean(normalized) && normalized! < todayIsoDate();
}

export function formatShortDateLabel(iso: string, _lang?: KanbanLang): string {
  const date = parseIsoDateLocal(iso);
  if (!date) return iso;
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = String(date.getFullYear()).padStart(4, "0");
  return `${d}-${m}-${y}`;
}

const DMY_DATE_RE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/;

export function parseDisplayDate(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (ISO_DATE_RE.test(trimmed)) {
    return normalizeIsoDate(trimmed);
  }
  const dmyMatch = DMY_DATE_RE.exec(trimmed);
  if (!dmyMatch) return undefined;
  const day = Number(dmyMatch[1]);
  const month = Number(dmyMatch[2]);
  let year = Number(dmyMatch[3]);
  if (dmyMatch[3]!.length === 2 || (year >= 0 && year < 100)) {
    year += 2000;
  }
  if (year < 1900 || year > 2100) return undefined;
  const candidate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return parseIsoDateLocal(candidate) ? candidate : undefined;
}

interface FormattedDateInputProps {
  readonly label: string;
  readonly value: string | undefined;
  readonly onChange: (iso: string | undefined) => void;
  readonly openPickerAriaLabel: string;
}

function FormattedDateInput({
  label,
  value,
  onChange,
  openPickerAriaLabel,
}: FormattedDateInputProps) {
  const [draft, setDraft] = useState(() => (value ? formatShortDateLabel(value) : ""));
  const [invalid, setInvalid] = useState(false);
  const nativeRef = useRef<HTMLInputElement | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps dd-MM-yyyy text in sync when value changes via quick chips or parent
  useEffect(() => {
    setDraft(value ? formatShortDateLabel(value) : "");
    setInvalid(false);
  }, [value]);

  const openNativePicker = () => {
    const el = nativeRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
        return;
      }
    } catch {
      // Fallback below for browsers rejecting showPicker()
    }
    el.click();
  };

  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          placeholder="dd-mm-yyyy"
          value={draft}
          onChange={(e) => {
            const raw = e.currentTarget.value;
            setDraft(raw);
            if (!raw.trim()) {
              setInvalid(false);
              onChange(undefined);
              return;
            }
            const parsed = parseDisplayDate(raw);
            if (parsed) {
              setInvalid(false);
              onChange(parsed);
            }
          }}
          onBlur={() => {
            const trimmed = draft.trim();
            if (!trimmed) {
              setInvalid(false);
              return;
            }
            const parsed = parseDisplayDate(trimmed);
            if (parsed) {
              setInvalid(false);
              setDraft(formatShortDateLabel(parsed));
              if (parsed !== value) onChange(parsed);
            } else {
              setInvalid(true);
            }
          }}
          className={cn(
            "h-7 w-full pr-7 pl-2 text-2xs tabular-nums",
            KANBAN_SELECT_CLASS,
            invalid && "border-destructive text-destructive-foreground",
          )}
        />
        <button
          type="button"
          onClick={openNativePicker}
          aria-label={openPickerAriaLabel}
          className={cn(
            "absolute right-1 inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
            KANBAN_FOCUS_RING_CLASS,
          )}
        >
          <CalendarIcon aria-hidden="true" className="size-3" />
        </button>
        <input
          ref={nativeRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={normalizeIsoDate(value) ?? ""}
          onChange={(e) => {
            const iso = normalizeIsoDate(e.currentTarget.value);
            onChange(iso);
            setDraft(iso ? formatShortDateLabel(iso) : "");
            setInvalid(false);
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 w-full opacity-0"
        />
      </div>
    </label>
  );
}

export function formatDateRangeLabel(
  startDate: string | undefined,
  dueDate: string | undefined,
  lang: KanbanLang,
): string {
  const start = normalizeIsoDate(startDate) ?? startDate;
  const due = normalizeIsoDate(dueDate) ?? dueDate;
  if (start && due) {
    if (start === due) return formatShortDateLabel(start, lang);
    return `${formatShortDateLabel(start, lang)} - ${formatShortDateLabel(due, lang)}`;
  }
  if (due) return tk(lang, `Tenggat ${formatShortDateLabel(due, lang)}`, `Due ${formatShortDateLabel(due, lang)}`);
  if (start) return tk(lang, `Mulai ${formatShortDateLabel(start, lang)}`, `Start ${formatShortDateLabel(start, lang)}`);
  return tk(lang, "Tanggal", "Dates");
}

export interface KanbanDateRangePickerProps {
  readonly lang: KanbanLang;
  readonly startDate?: string | undefined;
  readonly dueDate?: string | undefined;
  readonly onChange: (next: {
    readonly startDate?: string | undefined;
    readonly dueDate?: string | undefined;
  }) => void;
  readonly compact?: boolean;
  readonly placement?: "top" | "bottom";
  readonly placeholder?: string;
  readonly overdue?: boolean;
  readonly className?: string;
}

export function KanbanDateRangePicker({
  lang,
  startDate,
  dueDate,
  onChange,
  compact = false,
  placement = "bottom",
  placeholder,
  overdue = false,
  className,
}: KanbanDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const hasAny = Boolean(startDate || dueDate);
  const label = hasAny
    ? formatDateRangeLabel(startDate, dueDate, lang)
    : (placeholder ?? tk(lang, "Tanggal", "Dates"));

  const applyQuickDue = (offsetDays: number) => {
    const today = todayIsoDate();
    const target = addDaysIso(today, offsetDays);
    onChange({ startDate: startDate || today, dueDate: target });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={tk(lang, "Atur tanggal mulai dan tenggat", "Set start and due dates")}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-[var(--control-radius)] border shadow-xs/5 transition-colors",
              KANBAN_FOCUS_RING_CLASS,
              compact ? "h-6.5 px-2 text-2xs" : "h-7.5 px-2.5 text-2xs font-medium",
              overdue
                ? "border-destructive/35 bg-destructive/8 text-destructive-foreground dark:bg-destructive/16"
                : hasAny
                  ? "border-ring/50 bg-accent text-foreground"
                  : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              className,
            )}
          />
        }
      >
        <CalendarIcon aria-hidden="true" className="size-3 shrink-0" />
        <span className="truncate tabular-nums">{label}</span>
      </PopoverTrigger>

      <PopoverPopup
        side={placement}
        align="start"
        width="md"
        padding="compact"
        data-date-picker-content=""
      >
        <div className="flex flex-col gap-2.5 p-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {tk(lang, "Jadwal tugas", "Task schedule")}
            </span>
            {hasAny ? (
              <Button
                size="xs"
                variant="ghost-muted"
                onClick={() => {
                  onChange({ startDate: undefined, dueDate: undefined });
                  setOpen(false);
                }}
              >
                <XIcon aria-hidden="true" className="size-3" />
                {tk(lang, "Hapus", "Clear")}
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <FormattedDateInput
              label={tk(lang, "Mulai", "Start date")}
              value={startDate}
              openPickerAriaLabel={tk(lang, "Pilih tanggal mulai", "Choose start date")}
              onChange={(val) => onChange(clampDateRange(val, dueDate, "start"))}
            />
            <FormattedDateInput
              label={tk(lang, "Tenggat", "Due date")}
              value={dueDate}
              openPickerAriaLabel={tk(lang, "Pilih tanggal tenggat", "Choose due date")}
              onChange={(val) => onChange(clampDateRange(startDate, val, "due"))}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 border-t border-border pt-2">
            {(
              [
                [0, tk(lang, "Hari ini", "Today")],
                [1, tk(lang, "Besok", "Tomorrow")],
                [3, "+3d"],
                [7, "+1w"],
              ] as const
            ).map(([offset, chipLabel]) => (
              <button
                key={offset}
                type="button"
                onClick={() => applyQuickDue(offset)}
                className={cn(
                  "rounded-sm border border-input bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground dark:bg-input/32",
                  KANBAN_FOCUS_RING_CLASS,
                )}
              >
                {chipLabel}
              </button>
            ))}
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
