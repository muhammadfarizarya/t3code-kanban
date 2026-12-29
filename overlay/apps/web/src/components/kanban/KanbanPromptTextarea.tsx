import { useAtomValue } from "@effect/atom-react";
import {
  resolveProviderSkillsForCwd,
  resolveProviderSlashCommandsForCwd,
} from "@t3tools/client-runtime/providerSkills";
import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import {
  BookOpenIcon,
  FileIcon,
  FolderIcon,
  Loader2Icon,
  TerminalIcon,
} from "lucide-react";
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { cn } from "~/lib/utils";
import { deriveProviderInstanceEntries } from "../../providerInstances";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { projectEnvironment } from "../../state/projects";
import { environmentServerConfigsAtom } from "../../state/server";
import { Badge } from "../ui/badge";
import { Kbd } from "../ui/kbd";
import { type KanbanLang, tk } from "./kanbanI18n";
import type { ThreebotBotSkill } from "./kanbanThreebot";
import { KANBAN_FLOATING_SURFACE_CLASS, KANBAN_FOCUS_RING_CLASS } from "./kanbanUiClasses";

export type PromptTriggerKind = "/" | "$" | "@";

export interface DetectedPromptTrigger {
  readonly kind: PromptTriggerKind;
  readonly query: string;
  readonly start: number;
  readonly end: number;
}

export interface PromptSuggestionItem {
  readonly id: string;
  readonly kind: "command" | "skill" | "file" | "directory";
  readonly label: string;
  readonly description?: string | undefined;
  readonly insertText: string;
  readonly source?: string | undefined;
}

/**
 * Detects an active `/`, `$`, or `@` autocomplete trigger right before the caret.
 * Must start at position 0 or immediately after whitespace/opening punctuation so
 * emails (`user@domain.com`) and URLs (`https://a/b`) never trigger popups.
 */
export function detectPromptTrigger(
  text: string,
  caret: number,
): DetectedPromptTrigger | null {
  if (caret < 0 || caret > text.length) return null;
  const before = text.slice(0, caret);
  let start = caret;
  while (start > 0 && !/[\s([{"']/.test(before[start - 1]!)) {
    start -= 1;
  }
  const token = before.slice(start);
  if (token.length === 0) return null;
  const first = token[0];
  if (first !== "/" && first !== "$" && first !== "@") return null;
  const query = token.slice(1);
  // Ignore bare double-slash comments or URL-like tokens
  if (first === "/" && query.startsWith("/")) return null;
  return {
    kind: first,
    query,
    start,
    end: caret,
  };
}

export interface KanbanPromptTextareaProps {
  readonly lang: KanbanLang;
  readonly value: string;
  readonly onValueChange: (next: string) => void;
  readonly environmentId: EnvironmentId | null;
  readonly cwd: string | null;
  readonly modelSelection?: ModelSelection | null | undefined;
  readonly threebotSkills?: readonly ThreebotBotSkill[] | undefined;
  readonly enableSideChatCommands?: boolean | undefined;
  readonly textareaRef?: RefObject<HTMLTextAreaElement | null> | undefined;
  readonly menuPlacement?: "top" | "bottom" | undefined;
  readonly placeholder?: string | undefined;
  readonly rows?: number | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
  readonly containerClassName?: string | undefined;
  readonly onPaste?: ((event: ClipboardEvent<HTMLTextAreaElement>) => void) | undefined;
  readonly onKeyDown?: ((event: KeyboardEvent<HTMLTextAreaElement>) => void) | undefined;
  readonly onResize?: ((el: HTMLTextAreaElement) => void) | undefined;
}

const FILE_SEARCH_LIMIT = 20;
const FILE_SEARCH_DEBOUNCE_MS = 140;

export function KanbanPromptTextarea({
  lang,
  value,
  onValueChange,
  environmentId,
  cwd,
  modelSelection = null,
  threebotSkills = [],
  enableSideChatCommands = false,
  textareaRef: externalRef,
  menuPlacement = "bottom",
  placeholder,
  rows = 3,
  autoFocus = false,
  disabled = false,
  className,
  containerClassName,
  onPaste,
  onKeyDown,
  onResize,
}: KanbanPromptTextareaProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = externalRef ?? internalRef;
  const serverConfigs = useAtomValue(environmentServerConfigsAtom);

  const [trigger, setTrigger] = useState<DetectedPromptTrigger | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [fileItems, setFileItems] = useState<readonly PromptSuggestionItem[]>([]);
  const [fileLoading, setFileLoading] = useState(false);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const requestSeqRef = useRef(0);

  const serverConfig = environmentId ? serverConfigs.get(environmentId) : undefined;
  const providerEntries = useMemo(
    () => deriveProviderInstanceEntries(serverConfig?.providers ?? []),
    [serverConfig?.providers],
  );

  const targetProviderEntry = useMemo(() => {
    if (modelSelection) {
      const matched = providerEntries.find((e) => e.instanceId === modelSelection.instanceId);
      if (matched) return matched;
    }
    return providerEntries.find((e) => e.enabled) ?? providerEntries[0] ?? null;
  }, [providerEntries, modelSelection]);

  const { skillItems, commandItems } = useMemo(() => {
    const skillMap = new Map<string, PromptSuggestionItem>();
    const cmdMap = new Map<string, PromptSuggestionItem>();

    // Collect skills from the active provider first, then all enabled providers for completeness
    const entriesToScan = targetProviderEntry
      ? [targetProviderEntry, ...providerEntries.filter((e) => e.instanceId !== targetProviderEntry.instanceId && e.enabled)]
      : providerEntries;

    for (const entry of entriesToScan) {
      const skills = resolveProviderSkillsForCwd(entry.snapshot, cwd);
      for (const s of skills) {
        if (!s.enabled && s.enabled !== undefined) continue;
        if (s.userInvocable === false) continue;
        const key = s.name.toLowerCase();
        if (!skillMap.has(key)) {
          skillMap.set(key, {
            id: `skill:${s.name}`,
            kind: "skill",
            label: s.displayName ? `${s.name} (${s.displayName})` : s.name,
            description: s.shortDescription ?? s.description,
            insertText: s.name,
            source: entry.displayName,
          });
        }
      }

      if (!targetProviderEntry || entry.instanceId === targetProviderEntry.instanceId) {
        const cmds = resolveProviderSlashCommandsForCwd(entry.snapshot, cwd);
        for (const cmd of cmds) {
          const key = cmd.name.toLowerCase();
          if (!cmdMap.has(key)) {
            cmdMap.set(key, {
              id: `cmd:${cmd.name}`,
              kind: "command",
              label: `/${cmd.name}`,
              description: cmd.description,
              insertText: `/${cmd.name}`,
              source: entry.displayName,
            });
          }
        }
      }
    }

    if (enableSideChatCommands) {
      if (!cmdMap.has("btw")) {
        cmdMap.set("btw", {
          id: "builtin:btw",
          kind: "command",
          label: "/btw",
          description: tk(
            lang,
            "Tanya sampingan di side chat tanpa mengganggu thread utama",
            "Ask a quick side question without interrupting the main thread",
          ),
          insertText: "/btw",
          source: "T3 Code",
        });
      }
      if (!cmdMap.has("side")) {
        cmdMap.set("side", {
          id: "builtin:side",
          kind: "command",
          label: "/side",
          description: tk(
            lang,
            "Buka side chat (alias /btw)",
            "Open a side chat (alias of /btw)",
          ),
          insertText: "/side",
          source: "T3 Code",
        });
      }
    }

    // Add Threebot bot skills (always available even without provider scan)
    for (const s of threebotSkills) {
      const key = s.slug.toLowerCase();
      if (!skillMap.has(key)) {
        const firstLine = s.summary
          .split(/\r?\n/)
          .map((l) => l.replace(/^[#\s>-]+/, "").trim())
          .find((l) => l.length > 0);
        skillMap.set(key, {
          id: `threebot-skill:${s.slug}`,
          kind: "skill",
          label: s.slug,
          description: firstLine,
          insertText: s.slug,
          source: "Threebot",
        });
      }
    }

    return {
      skillItems: [...skillMap.values()].sort((a, b) => a.insertText.localeCompare(b.insertText)),
      commandItems: [...cmdMap.values()].sort((a, b) => a.label.localeCompare(b.label)),
    };
  }, [providerEntries, targetProviderEntry, cwd, threebotSkills, enableSideChatCommands, lang]);

  // Live file/folder search when `@` trigger is active
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- queries projectEnvironment.searchEntries with debounce for @ file/folder autocomplete
  useEffect(() => {
    if (!trigger || trigger.kind !== "@" || !environmentId || !cwd || dismissedAt === trigger.start) {
      setFileItems([]);
      setFileLoading(false);
      return;
    }
    const seq = ++requestSeqRef.current;
    const query = trigger.query;
    setFileLoading(true);
    const timer = window.setTimeout(() => {
      void executeAtomQuery(
        appAtomRegistry,
        projectEnvironment.searchEntries({
          environmentId,
          input: {
            cwd,
            query,
            limit: FILE_SEARCH_LIMIT,
          },
        }),
        { label: "Search files for Kanban prompt", reportFailure: false, refresh: false },
      )
        .then((res) => {
          if (requestSeqRef.current !== seq) return;
          if (res._tag !== "Success") {
            setFileItems([]);
            setFileLoading(false);
            return;
          }
          const entries = res.value.entries ?? [];
          setFileItems(
            entries.map((entry) => {
              const isDir = entry.kind === "directory";
              const cleanPath = entry.path.replace(/\\/g, "/");
              const normalized = isDir && !cleanPath.endsWith("/") ? `${cleanPath}/` : cleanPath;
              return {
                id: `${entry.kind}:${normalized}`,
                kind: isDir ? "directory" : "file",
                label: normalized,
                insertText: `@${normalized}`,
              };
            }),
          );
          setFileLoading(false);
        })
        .catch(() => {
          if (requestSeqRef.current === seq) {
            setFileItems([]);
            setFileLoading(false);
          }
        });
    }, FILE_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [trigger, environmentId, cwd, dismissedAt]);

  const activeItems = useMemo((): readonly PromptSuggestionItem[] => {
    if (!trigger || dismissedAt === trigger.start) return [];
    const q = trigger.query.trim().toLowerCase();
    if (trigger.kind === "@") {
      return fileItems;
    }
    if (trigger.kind === "$") {
      return skillItems
        .filter(
          (item) =>
            !q ||
            item.insertText.toLowerCase().includes(q) ||
            item.label.toLowerCase().includes(q) ||
            (item.description?.toLowerCase().includes(q) ?? false),
        )
        .map((item) => ({ ...item, insertText: `$${item.insertText}` }))
        .slice(0, 20);
    }
    // `/` shows slash commands + skills
    const merged: PromptSuggestionItem[] = [
      ...commandItems,
      ...skillItems.map((s) => ({
        ...s,
        id: `slash-${s.id}`,
        label: `/${s.insertText}`,
        insertText: `/${s.insertText}`,
      })),
    ];
    return merged
      .filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          (item.description?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 24);
  }, [trigger, dismissedAt, fileItems, skillItems, commandItems]);

  const isMenuOpen =
    trigger !== null &&
    dismissedAt !== trigger.start &&
    (activeItems.length > 0 || (trigger.kind === "@" && fileLoading));

  const safeHighlightIdx = activeItems.length > 0 ? Math.min(highlightIdx, activeItems.length - 1) : 0;

  const updateTriggerFromEl = (el: HTMLTextAreaElement) => {
    const caret = el.selectionStart ?? el.value.length;
    const detected = detectPromptTrigger(el.value, caret);
    setTrigger(detected);
    if (!detected) {
      setDismissedAt(null);
      setHighlightIdx(0);
    } else if (!trigger || trigger.start !== detected.start || trigger.kind !== detected.kind) {
      setDismissedAt(null);
      setHighlightIdx(0);
    }
  };

  const applySuggestion = (item: PromptSuggestionItem) => {
    if (!trigger) return;
    const before = value.slice(0, trigger.start);
    const after = value.slice(trigger.end);
    const suffix = after.startsWith(" ") || after.startsWith("\n") ? "" : " ";
    const inserted = `${item.insertText}${suffix}`;
    const nextValue = `${before}${inserted}${after}`;
    const nextCaret = before.length + inserted.length;
    onValueChange(nextValue);
    setTrigger(null);
    setDismissedAt(null);
    setHighlightIdx(0);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
      onResize?.(el);
    });
  };

  return (
    <div className={cn("relative w-full", containerClassName)}>
      <textarea
        ref={textareaRef}
        rows={rows}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onPaste={onPaste}
        onChange={(e) => {
          const el = e.currentTarget;
          onValueChange(el.value);
          updateTriggerFromEl(el);
          onResize?.(el);
        }}
        onClick={(e) => updateTriggerFromEl(e.currentTarget)}
        onKeyUp={(e) => {
          if (
            e.key === "ArrowUp" ||
            e.key === "ArrowDown" ||
            e.key === "Enter" ||
            e.key === "Tab" ||
            e.key === "Escape"
          ) {
            return;
          }
          updateTriggerFromEl(e.currentTarget);
        }}
        onBlur={() => {
          // Small delay lets mouse click on a suggestion run before closing
          window.setTimeout(() => setTrigger(null), 140);
        }}
        onKeyDown={(e) => {
          if (isMenuOpen) {
            if (e.key === "ArrowDown" && activeItems.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setHighlightIdx((i) => (i + 1) % activeItems.length);
              return;
            }
            if (e.key === "ArrowUp" && activeItems.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setHighlightIdx((i) => (i - 1 + activeItems.length) % activeItems.length);
              return;
            }
            if ((e.key === "Enter" || e.key === "Tab") && activeItems.length > 0) {
              const target = activeItems[safeHighlightIdx];
              if (target) {
                e.preventDefault();
                e.stopPropagation();
                applySuggestion(target);
                return;
              }
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              if (trigger) setDismissedAt(trigger.start);
              return;
            }
          }
          onKeyDown?.(e);
        }}
        className={className}
      />

      {isMenuOpen && trigger ? (
        <div
          role="listbox"
          className={cn(
            KANBAN_FLOATING_SURFACE_CLASS,
            "absolute left-0 z-[70] flex max-h-60 w-full min-w-56 flex-col overflow-hidden",
            menuPlacement === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          )}
        >
          <div className="flex shrink-0 items-center justify-between border-b border-border px-2.5 py-1.5 text-[10px] font-medium text-muted-foreground">
            <span>
              {trigger.kind === "@"
                ? tk(lang, "File & Folder", "Files & Folders")
                : trigger.kind === "$"
                  ? tk(lang, "Skills", "Skills")
                  : tk(lang, "Perintah & Skills", "Commands & Skills")}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Kbd className="h-4 min-w-4 px-1 text-[9px]">↑↓</Kbd>
              <Kbd className="h-4 min-w-4 px-1 text-[9px]">↵</Kbd>
              <Kbd className="h-4 min-w-4 px-1 text-[9px]">Esc</Kbd>
            </span>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain p-1">
            {trigger.kind === "@" && fileLoading && activeItems.length === 0 ? (
              <div className="flex items-center gap-1.5 px-2.5 py-2 text-2xs text-muted-foreground">
                <Loader2Icon aria-hidden="true" className="size-3 animate-spin" />
                <span>{tk(lang, "Mencari file…", "Searching files…")}</span>
              </div>
            ) : null}
            {activeItems.map((item, idx) => {
              const active = idx === safeHighlightIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestion(item);
                  }}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-2xs transition-colors",
                    KANBAN_FOCUS_RING_CLASS,
                    active ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/55",
                  )}
                >
                  <span className="mt-0.5 shrink-0 opacity-85" aria-hidden="true">
                    {item.kind === "directory" ? (
                      <FolderIcon className="size-3 text-info" />
                    ) : item.kind === "file" ? (
                      <FileIcon className="size-3" />
                    ) : item.kind === "skill" ? (
                      <BookOpenIcon className="size-3 text-success" />
                    ) : (
                      <TerminalIcon className="size-3 text-foreground" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-mono font-medium text-foreground">
                        {item.label}
                      </span>
                      {item.source ? (
                        <Badge variant="secondary" size="sm" className="shrink-0 font-normal">
                          {item.source}
                        </Badge>
                      ) : null}
                    </span>
                    {item.description ? (
                      <span className="mt-0.5 block truncate text-[10px] text-muted-foreground/85">
                        {item.description}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
