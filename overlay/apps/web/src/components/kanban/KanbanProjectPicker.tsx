import { CheckIcon, ChevronDownIcon, FolderIcon, SearchIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_FOCUS_RING_CLASS } from "./kanbanUiClasses";

export interface KanbanProjectPickerOption {
  readonly key: string;
  readonly projectTitle: string;
  readonly shortHost: string;
  readonly workspaceRoot?: string | null | undefined;
  readonly label: string;
}

export interface KanbanProjectPickerProps {
  readonly lang: KanbanLang;
  readonly options: readonly KanbanProjectPickerOption[];
  readonly value: string;
  readonly onChange: (projectKey: string) => void;
  readonly disabled?: boolean;
  readonly compact?: boolean;
  readonly placement?: "top" | "bottom";
  readonly ariaLabel?: string;
  readonly className?: string;
}

export function KanbanProjectPicker({
  lang,
  options,
  value,
  onChange,
  disabled = false,
  compact = false,
  placement = "top",
  ariaLabel,
  className,
}: KanbanProjectPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = options.find((opt) => opt.key === value) ?? options[0] ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.projectTitle.toLowerCase().includes(q) ||
        opt.shortHost.toLowerCase().includes(q) ||
        opt.label.toLowerCase().includes(q) ||
        (opt.workspaceRoot?.toLowerCase().includes(q) ?? false),
    );
  }, [options, query]);

  const safeIdx = filtered.length > 0 ? Math.min(highlightIdx, filtered.length - 1) : 0;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses search input when popover opens
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => searchRef.current?.focus());
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const selectOption = (opt: KanbanProjectPickerOption) => {
    onChange(opt.key);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (disabled) return;
        setOpen(next);
        if (next) {
          setQuery("");
          setHighlightIdx(0);
        }
      }}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={ariaLabel ?? tk(lang, "Pilih proyek", "Select project")}
            className={cn(
              "inline-flex w-full min-w-0 items-center justify-between gap-1.5 rounded-[var(--control-radius)] border border-input bg-background text-foreground not-dark:bg-clip-padding shadow-xs/5 transition-[background-color,border-color] hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-55 dark:bg-input/32 dark:hover:bg-input/56",
              KANBAN_FOCUS_RING_CLASS,
              compact ? "h-6.5 px-2 text-2xs" : "h-7.5 px-2.5 text-xs",
              open && "border-ring bg-accent/50",
              className,
            )}
          />
        }
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <FolderIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
          <span
            className={cn("truncate font-medium", !selected && "text-muted-foreground")}
          >
            {selected ? selected.projectTitle : tk(lang, "Pilih proyek", "Select project")}
          </span>
          {selected?.shortHost ? (
            <span className="shrink-0 text-2xs text-placeholder">{selected.shortHost}</span>
          ) : null}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            "size-3 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </PopoverTrigger>

      <PopoverPopup
        side={placement}
        align="start"
        width="sm"
        padding="none"
        data-project-picker-content=""
      >
        <div
          role="listbox"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            } else if (e.key === "ArrowDown" && filtered.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setHighlightIdx((i) => (i + 1) % filtered.length);
            } else if (e.key === "ArrowUp" && filtered.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setHighlightIdx((i) => (i - 1 + filtered.length) % filtered.length);
            } else if (e.key === "Enter" && filtered.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              const target = filtered[safeIdx];
              if (target) selectOption(target);
            }
          }}
          className="flex flex-col overflow-hidden"
        >
          <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-1.5">
            <SearchIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
            <input
              ref={searchRef}
              type="text"
              aria-label={tk(lang, "Cari proyek", "Search projects")}
              value={query}
              onChange={(e) => {
                setQuery(e.currentTarget.value);
                setHighlightIdx(0);
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder={tk(lang, "Cari proyek atau host…", "Search project or host…")}
              className="w-full bg-transparent text-2xs text-foreground outline-none placeholder:text-placeholder"
            />
          </div>

          <div className="max-h-56 overflow-y-auto overscroll-contain p-1">
            {filtered.map((opt, idx) => {
              const isSelected = selected?.key === opt.key;
              const isHighlighted = idx === safeIdx;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(opt);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-2xs transition-colors",
                    KANBAN_FOCUS_RING_CLASS,
                    isHighlighted
                      ? "bg-accent text-foreground"
                      : "text-foreground/85 hover:bg-accent/55",
                  )}
                >
                  <FolderIcon
                    aria-hidden="true"
                    className="size-3 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{opt.projectTitle}</span>
                      {opt.shortHost ? (
                        <span className="shrink-0 text-[10px] text-placeholder">
                          {opt.shortHost}
                        </span>
                      ) : null}
                    </span>
                    {opt.workspaceRoot ? (
                      <span className="block truncate font-mono text-[10px] text-muted-foreground">
                        {opt.workspaceRoot}
                      </span>
                    ) : null}
                  </span>
                  {isSelected ? (
                    <CheckIcon aria-hidden="true" className="size-3 shrink-0 text-foreground" />
                  ) : null}
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <div className="px-2 py-2 text-center text-[10px] text-muted-foreground">
                {tk(lang, "Proyek tidak ditemukan", "No matching project")}
              </div>
            ) : null}
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
