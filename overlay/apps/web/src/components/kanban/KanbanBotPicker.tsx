import { BotIcon, CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { type KanbanLang, tk } from "./kanbanI18n";
import type { ThreebotBotProfile } from "./kanbanThreebot";
import { KANBAN_FLOATING_SURFACE_CLASS, KANBAN_FOCUS_RING_CLASS } from "./kanbanUiClasses";

export interface KanbanBotPickerProps {
  readonly lang: KanbanLang;
  readonly bots: readonly ThreebotBotProfile[];
  readonly value: string | null | undefined;
  readonly onChange: (bot: ThreebotBotProfile | null) => void;
  readonly disabled?: boolean;
  readonly compact?: boolean;
  readonly placement?: "top" | "bottom";
  readonly className?: string;
}

export function KanbanBotPicker({
  lang,
  bots,
  value,
  onChange,
  disabled = false,
  compact = true,
  placement = "bottom",
  className,
}: KanbanBotPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selectedBot = value ? bots.find((b) => b.slug === value) ?? null : null;

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = bots.filter(
      (bot) =>
        !q ||
        bot.name.toLowerCase().includes(q) ||
        bot.slug.toLowerCase().includes(q) ||
        bot.label.toLowerCase().includes(q),
    );
    return [null, ...filtered] as readonly (ThreebotBotProfile | null)[];
  }, [bots, query]);

  const safeIdx = options.length > 0 ? Math.min(highlightIdx, options.length - 1) : 0;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses search input when opened and closes on outside click
  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => searchRef.current?.focus());
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const selectOption = (bot: ThreebotBotProfile | null) => {
    onChange(bot);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  };

  return (
    <div ref={rootRef} className={cn("relative min-w-0", className)}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setQuery("");
          setHighlightIdx(0);
        }}
        className={cn(
          "inline-flex w-full min-w-0 items-center justify-between gap-1.5 rounded-[var(--control-radius)] border border-input bg-background not-dark:bg-clip-padding text-foreground shadow-xs/5 transition-[background-color,border-color] hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-55 dark:bg-input/32 dark:hover:bg-input/56",
          KANBAN_FOCUS_RING_CLASS,
          compact ? "h-7 px-2 text-2xs" : "h-7.5 px-2.5 text-xs",
          open && "border-ring bg-accent/50",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {selectedBot ? (
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: selectedBot.color || "#3b82f6" }}
            />
          ) : (
            <BotIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
          )}
          <span className={cn("truncate font-medium", !selectedBot && "text-muted-foreground")}>
            {selectedBot ? selectedBot.name : tk(lang, "Tanpa Bot", "No Bot")}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            "size-3 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          data-bot-picker-content=""
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              e.stopPropagation();
              setHighlightIdx((i) => (i + 1) % options.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              e.stopPropagation();
              setHighlightIdx((i) => (i - 1 + options.length) % options.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              const target = options[safeIdx];
              selectOption(target ?? null);
            }
          }}
          className={cn(
            KANBAN_FLOATING_SURFACE_CLASS,
            "absolute left-0 z-[80] flex w-56 max-w-[calc(100vw-2rem)] flex-col overflow-hidden",
            placement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-1.5">
            <SearchIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
            <input
              ref={searchRef}
              type="text"
              aria-label={tk(lang, "Cari bot Threebot", "Search Threebot bots")}
              value={query}
              onChange={(e) => {
                setQuery(e.currentTarget.value);
                setHighlightIdx(0);
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder={tk(lang, "Cari bot Threebot…", "Search Threebot bots…")}
              className="w-full bg-transparent text-2xs text-foreground outline-none placeholder:text-placeholder"
            />
          </div>

          <div className="max-h-56 overflow-y-auto overscroll-contain p-1">
            {options.map((bot, idx) => {
              const isSelected = bot === null ? !value : value === bot.slug;
              const isHighlighted = idx === safeIdx;
              const metaParts: string[] = [];
              if (bot && bot.skills.length > 0) {
                metaParts.push(`${bot.skills.length} skill`);
              }
              if (bot && bot.memory) metaParts.push("mem");
              return (
                <button
                  key={bot ? bot.slug : "__none__"}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(bot);
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-2xs transition-colors",
                    KANBAN_FOCUS_RING_CLASS,
                    isHighlighted
                      ? "bg-accent text-foreground"
                      : "text-foreground/85 hover:bg-accent/55",
                  )}
                >
                  {bot ? (
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: bot.color || "#3b82f6" }}
                    />
                  ) : (
                    <BotIcon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium">
                        {bot ? bot.name : tk(lang, "Tanpa Bot (model saja)", "No Bot (model only)")}
                      </span>
                      {metaParts.length > 0 ? (
                        <Badge variant="success" size="sm" className="shrink-0 font-normal">
                          {metaParts.join(", ")}
                        </Badge>
                      ) : null}
                    </span>
                    {bot?.label ? (
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {bot.label}
                      </span>
                    ) : null}
                  </span>
                  {isSelected ? (
                    <CheckIcon aria-hidden="true" className="size-3 shrink-0 text-foreground" />
                  ) : null}
                </button>
              );
            })}
            {options.length === 1 && query.trim().length > 0 ? (
              <div className="px-2 py-2 text-center text-[10px] text-muted-foreground">
                {tk(lang, "Bot tidak ditemukan", "No matching bot")}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
