import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { FileIcon, FileSearchIcon, FolderIcon, Loader2Icon, SearchIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { projectContentSearch, projectEnvironment } from "../../state/projects";
import { Button } from "../ui/button";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { Kbd } from "../ui/kbd";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_FOCUS_RING_CLASS, KANBAN_TOGGLE_SM_CLASS } from "./kanbanUiClasses";

export type ProjectSearchMode = "files" | "contents";

interface SearchResultRow {
  readonly id: string;
  readonly path: string;
  readonly lineNumber?: number | undefined;
  readonly kind: "file" | "directory" | "match";
  readonly preview?: string | undefined;
}

export interface KanbanProjectSearchOverlayProps {
  readonly lang: KanbanLang;
  readonly mode: ProjectSearchMode;
  readonly onChangeMode: (mode: ProjectSearchMode) => void;
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly onOpenFile: (relativePath: string, lineNumber?: number) => void;
  readonly onClose: () => void;
}

export function KanbanProjectSearchOverlay({
  lang,
  mode,
  onChangeMode,
  environmentId,
  cwd,
  onOpenFile,
  onClose,
}: KanbanProjectSearchOverlayProps) {
  const [query, setQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [results, setResults] = useState<readonly SearchResultRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- focuses input whenever overlay opens or mode switches
  useEffect(() => {
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, [mode]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- runs debounced project file/content search RPC
  useEffect(() => {
    const seq = ++requestSeqRef.current;
    const trimmed = mode === "files" ? query.trim() : query;
    if (mode === "contents" && trimmed.length === 0) {
      setResults([]);
      setErrorText(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorText(null);
    const timer = window.setTimeout(() => {
      if (mode === "files") {
        void executeAtomQuery(
          appAtomRegistry,
          projectEnvironment.searchEntries({
            environmentId,
            input: {
              cwd,
              query: trimmed,
              limit: 30,
            },
          }),
          { label: "Quick open files", reportFailure: false, refresh: false },
        )
          .then((res) => {
            if (requestSeqRef.current !== seq) return;
            if (res._tag !== "Success") {
              setResults([]);
              setErrorText(tk(lang, "Gagal mencari file", "File search failed"));
              setLoading(false);
              return;
            }
            const rows: SearchResultRow[] = (res.value.entries ?? []).map((entry) => ({
              id: `${entry.kind}:${entry.path}`,
              path: entry.path,
              kind: entry.kind === "directory" ? "directory" : "file",
            }));
            setResults(rows);
            setHighlightIdx(0);
            setLoading(false);
          })
          .catch(() => {
            if (requestSeqRef.current !== seq) return;
            setResults([]);
            setErrorText(tk(lang, "Gagal mencari file", "File search failed"));
            setLoading(false);
          });
      } else {
        void executeAtomQuery(
          appAtomRegistry,
          projectContentSearch({
            environmentId,
            input: {
              cwd,
              query: trimmed,
              limit: 40,
              caseSensitive,
              wholeWord: false,
              useRegex,
            },
          }),
          { label: "Search file contents", reportFailure: false, refresh: false },
        )
          .then((res) => {
            if (requestSeqRef.current !== seq) return;
            if (res._tag !== "Success") {
              setResults([]);
              setErrorText(tk(lang, "Gagal mencari isi file", "Content search failed"));
              setLoading(false);
              return;
            }
            const rows: SearchResultRow[] = (res.value.matches ?? []).map((m, i) => ({
              id: `${m.path}:${m.lineNumber}:${i}`,
              path: m.path,
              lineNumber: m.lineNumber,
              kind: "match",
              preview: m.lineContent.trim(),
            }));
            setResults(rows);
            setHighlightIdx(0);
            setLoading(false);
          })
          .catch(() => {
            if (requestSeqRef.current !== seq) return;
            setResults([]);
            setErrorText(tk(lang, "Gagal mencari isi file", "Content search failed"));
            setLoading(false);
          });
      }
    }, mode === "files" ? 120 : 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [mode, query, caseSensitive, useRegex, environmentId, cwd, lang]);

  const safeIdx = results.length > 0 ? Math.min(highlightIdx, results.length - 1) : 0;

  const activateRow = (row: SearchResultRow) => {
    if (row.kind === "directory") return;
    onOpenFile(row.path, row.lineNumber);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === "files"
          ? tk(lang, "Cari file cepat (Ctrl+P)", "Quick Open files (Ctrl+P)")
          : tk(lang, "Cari teks dalam file (Ctrl+Shift+F)", "Search in files (Ctrl+Shift+F)")
      }
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className={cn(DIALOG_BACKDROP_CLASS, "absolute inset-0 z-[70] flex items-start justify-center p-6 pt-16")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          } else if (e.key === "ArrowDown" && results.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            setHighlightIdx((i) => (i + 1) % results.length);
          } else if (e.key === "ArrowUp" && results.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            setHighlightIdx((i) => (i - 1 + results.length) % results.length);
          } else if (e.key === "Enter" && results.length > 0) {
            const target = results[safeIdx];
            if (target) {
              e.preventDefault();
              e.stopPropagation();
              activateRow(target);
            }
          }
        }}
        className={cn(DIALOG_SURFACE_CLASS, "flex max-h-[68%] w-full max-w-xl flex-col overflow-hidden")}
      >
        {/* Mode tabs + close */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
          <ToggleGroup
            aria-label={tk(lang, "Mode pencarian proyek", "Project search mode")}
            variant="segmented"
            size="segmented"
            value={[mode]}
            onValueChange={(values) => {
              const next = values[0];
              if (next === "files" || next === "contents") onChangeMode(next);
            }}
          >
            <Toggle value="files" className={cn(KANBAN_TOGGLE_SM_CLASS, "h-6 gap-1.5")}>
              <FileIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "File", "Files")}</span>
              <Kbd className="h-4 min-w-4 text-[9px]">⌘P</Kbd>
            </Toggle>
            <Toggle value="contents" className={cn(KANBAN_TOGGLE_SM_CLASS, "h-6 gap-1.5")}>
              <FileSearchIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "Isi File", "In Files")}</span>
              <Kbd className="h-4 min-w-4 text-[9px]">⇧⌘F</Kbd>
            </Toggle>
          </ToggleGroup>
          <Button
            size="icon-xs"
            variant="ghost-muted"
            onClick={onClose}
            aria-label={tk(lang, "Tutup pencarian", "Close search")}
          >
            <XIcon aria-hidden="true" className="size-3.5" />
          </Button>
        </div>

        {/* Input */}
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-3.5 py-2.5">
          {loading ? (
            <Loader2Icon aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
          ) : (
            <SearchIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          )}
          <input
            ref={inputRef}
            type="text"
            aria-label={
              mode === "files"
                ? tk(lang, "Cari nama atau path file", "Search file name or path")
                : tk(lang, "Cari teks dalam file", "Search text in files")
            }
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            spellCheck={false}
            autoComplete="off"
            placeholder={
              mode === "files"
                ? tk(lang, "Ketik nama atau path file…", "Type a file name or path…")
                : tk(lang, "Ketik teks yang ingin dicari…", "Type text to search in project files…")
            }
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-placeholder"
          />
          {mode === "contents" ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-pressed={caseSensitive}
                onClick={() => setCaseSensitive((v) => !v)}
                aria-label={tk(lang, "Sensitif huruf besar/kecil", "Case sensitive")}
                className={cn(
                  "rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors",
                  KANBAN_FOCUS_RING_CLASS,
                  caseSensitive
                    ? "border-ring bg-accent text-foreground"
                    : "border-input text-muted-foreground hover:text-foreground",
                )}
              >
                {"Aa"}
              </button>
              <button
                type="button"
                aria-pressed={useRegex}
                onClick={() => setUseRegex((v) => !v)}
                aria-label={tk(lang, "Gunakan Regex", "Use regular expression")}
                className={cn(
                  "rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors",
                  KANBAN_FOCUS_RING_CLASS,
                  useRegex
                    ? "border-ring bg-accent text-foreground"
                    : "border-input text-muted-foreground hover:text-foreground",
                )}
              >
                {".*"}
              </button>
            </div>
          ) : null}
        </div>

        {/* Results */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
          {errorText ? (
            <div className="px-3 py-4 text-center text-xs text-destructive-foreground">{errorText}</div>
          ) : results.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              {mode === "contents" && query.length === 0
                ? tk(lang, "Mulai mengetik untuk mencari isi file…", "Start typing to search file contents…")
                : loading
                  ? tk(lang, "Mencari…", "Searching…")
                  : tk(lang, "Tidak ada hasil yang cocok", "No matching results")}
            </div>
          ) : (
            results.map((row, idx) => {
              const active = idx === safeIdx;
              return (
                <button
                  key={row.id}
                  type="button"
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => activateRow(row)}
                  disabled={row.kind === "directory"}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2.5 py-1.5 text-left text-2xs transition-colors",
                    KANBAN_FOCUS_RING_CLASS,
                    active ? "bg-accent text-foreground" : "text-foreground/85 hover:bg-accent/55",
                    row.kind === "directory" && "cursor-default opacity-70",
                  )}
                >
                  {row.kind === "directory" ? (
                    <FolderIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-info" />
                  ) : (
                    <FileIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-mono font-medium">{row.path}</span>
                      {row.lineNumber !== undefined ? (
                        <span className="shrink-0 rounded-sm bg-muted px-1 py-0 font-mono text-[10px] tabular-nums text-muted-foreground">
                          {`:${row.lineNumber}`}
                        </span>
                      ) : null}
                    </span>
                    {row.preview ? (
                      <span className="mt-0.5 block truncate font-mono text-[10px] text-muted-foreground">
                        {row.preview}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
