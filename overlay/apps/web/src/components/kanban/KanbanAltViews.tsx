/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { PencilIcon, PlusIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { type KanbanLang, tk } from "./kanbanI18n";
import { type EnrichedThread, type ProjectSummaryEntry, formatAge } from "./kanbanTypes";
import { KANBAN_CARD_CLASS, KANBAN_FOCUS_RING_CLASS } from "./kanbanUiClasses";

export interface KanbanProjectsViewProps {
  readonly lang: KanbanLang;
  readonly projectSummaries: readonly ProjectSummaryEntry[];
  readonly previewKey: string | null;
  readonly editingThreadKey: string | null;
  readonly onNewThread: (projectRef: ScopedProjectRef) => void;
  readonly onSelectPreview: (key: string) => void;
  readonly onOpenFull: (item: EnrichedThread) => void;
  readonly onStartRename: (key: string) => void;
  readonly onCommitRename: (item: EnrichedThread, title: string) => void;
  readonly onCancelRename: () => void;
}

export function KanbanProjectsView({
  lang,
  projectSummaries,
  previewKey,
  editingThreadKey,
  onNewThread,
  onSelectPreview,
  onOpenFull,
  onStartRename,
  onCommitRename,
  onCancelRename,
}: KanbanProjectsViewProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {projectSummaries.map((proj) => {
          const runCnt = proj.items.filter((i) => i.isWorking).length;
          const prCnt = proj.items.reduce((s, i) => s + i.openPrCount, 0);
          const errCnt = proj.items.filter((i) => i.isError || i.needsInput).length;
          return (
            <section
              key={proj.key}
              className={cn(KANBAN_CARD_CLASS, "flex flex-col gap-2.5 p-3.5")}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: proj.color }}
                  />
                  <span className="truncate text-sm font-semibold text-foreground">
                    {proj.title}
                  </span>
                  <Badge variant="secondary" size="sm" className="font-normal">
                    {proj.shortHost}
                  </Badge>
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => onNewThread(scopeProjectRef(proj.environmentId, proj.projectId))}
                >
                  <PlusIcon aria-hidden="true" className="size-3" />
                  {tk(lang, "Thread baru", "New thread")}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
                {runCnt > 0 ? (
                  <Badge variant="info" size="sm" className="tabular-nums">
                    {tk(lang, `Berjalan ${runCnt}`, `Running ${runCnt}`)}
                  </Badge>
                ) : null}
                {prCnt > 0 ? (
                  <Badge variant="warning" size="sm" className="tabular-nums">
                    {`Open PR ${prCnt}`}
                  </Badge>
                ) : null}
                {errCnt > 0 ? (
                  <Badge variant="error" size="sm" className="tabular-nums">
                    {tk(lang, `Perhatian ${errCnt}`, `Attention ${errCnt}`)}
                  </Badge>
                ) : null}
                <span className="tabular-nums">
                  {tk(lang, `${proj.items.length} aktif`, `${proj.items.length} active`)}
                </span>
              </div>

              <div className="flex flex-col divide-y divide-border/60 border-t border-border/60 pt-1">
                {proj.items.slice(0, 6).map((item) => {
                  const isEditingRow = editingThreadKey === item.key;
                  return (
                    <div
                      key={item.key}
                      onClick={() => {
                        if (!isEditingRow) onSelectPreview(item.key);
                      }}
                      onDoubleClick={() => {
                        if (!isEditingRow) onOpenFull(item);
                      }}
                      className={cn(
                        "group/proj-row flex cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1.5 text-xs transition-colors hover:bg-accent/55 hover:text-foreground",
                        previewKey === item.key ? "bg-accent text-foreground" : "",
                      )}
                    >
                      {isEditingRow ? (
                        <input
                          autoFocus
                          dir="auto"
                          aria-label={tk(lang, "Edit judul thread", "Edit thread title")}
                          defaultValue={item.thread.title}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                          onFocus={(e) => e.currentTarget.select()}
                          onBlur={(e) => onCommitRename(item, e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              onCommitRename(item, e.currentTarget.value);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              onCancelRename();
                            }
                          }}
                          className={cn(
                            "min-w-0 flex-1 rounded-md border border-ring bg-background px-1.5 py-0.5 text-xs font-medium text-foreground",
                            KANBAN_FOCUS_RING_CLASS,
                          )}
                        />
                      ) : (
                        <span className="flex min-w-0 items-center gap-1.5 truncate">
                          {item.isWorking ? (
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 animate-status-pulse rounded-full bg-info"
                            />
                          ) : item.isError || item.needsInput ? (
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full bg-warning"
                            />
                          ) : null}
                          <span className="truncate font-medium">{item.thread.title}</span>
                        </span>
                      )}
                      <span
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isEditingRow ? (
                          <Button
                            size="icon-tiny"
                            variant="ghost-muted"
                            aria-label={tk(lang, "Ubah nama thread", "Rename thread")}
                            onClick={() => onStartRename(item.key)}
                            className="hidden group-hover/proj-row:inline-flex"
                          >
                            <PencilIcon aria-hidden="true" className="size-3" />
                          </Button>
                        ) : null}
                        <span className="text-2xs tabular-nums text-muted-foreground">
                          {formatAge(item.ageHours, lang)}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export interface KanbanListViewProps {
  readonly lang: KanbanLang;
  readonly items: readonly EnrichedThread[];
  readonly stale3dCandidates: readonly EnrichedThread[];
  readonly selectedKeys: ReadonlySet<string>;
  readonly previewKey: string | null;
  readonly editingThreadKey: string | null;
  readonly onSelectStale3d: () => void;
  readonly onBatchSettle: () => void;
  readonly onToggleSelectKey: (key: string) => void;
  readonly onSelectPreview: (key: string) => void;
  readonly onOpenFull: (item: EnrichedThread) => void;
  readonly onStartRename: (key: string) => void;
  readonly onCommitRename: (item: EnrichedThread, title: string) => void;
  readonly onCancelRename: () => void;
  readonly onSettle: (item: EnrichedThread) => void;
}

export function KanbanListView({
  lang,
  items,
  stale3dCandidates,
  selectedKeys,
  previewKey,
  editingThreadKey,
  onSelectStale3d,
  onBatchSettle,
  onToggleSelectKey,
  onSelectPreview,
  onOpenFull,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onSettle,
}: KanbanListViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xs/5">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-3.5 py-2 text-xs">
          <span className="tabular-nums text-muted-foreground">
            {tk(
              lang,
              `${items.length} aktif, ${selectedKeys.size} dipilih`,
              `${items.length} active, ${selectedKeys.size} selected`,
            )}
          </span>
          <div className="flex items-center gap-1.5">
            <Button size="xs" variant="outline" onClick={onSelectStale3d}>
              {tk(
                lang,
                `Pilih >3h (${stale3dCandidates.length})`,
                `Select >3d (${stale3dCandidates.length})`,
              )}
            </Button>
            <Button size="xs" disabled={selectedKeys.size === 0} onClick={onBatchSettle}>
              {tk(lang, "Arsipkan pilihan", "Archive selected")}
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto">
          {items.map((item) => {
            const checked = selectedKeys.has(item.key);
            const isEditingRow = editingThreadKey === item.key;
            return (
              <div
                key={item.key}
                onClick={() => {
                  if (!isEditingRow) onSelectPreview(item.key);
                }}
                onDoubleClick={() => {
                  if (!isEditingRow) onOpenFull(item);
                }}
                className={cn(
                  "group/list-row grid cursor-pointer grid-cols-[24px_minmax(0,1.6fr)_180px_72px_108px] items-center gap-3 px-3.5 py-2 text-xs transition-colors hover:bg-accent/45",
                  previewKey === item.key ? "bg-accent" : "",
                )}
              >
                <input
                  type="checkbox"
                  aria-label={tk(
                    lang,
                    `Pilih ${item.thread.title || "thread"}`,
                    `Select ${item.thread.title || "thread"}`,
                  )}
                  checked={checked}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleSelectKey(item.key)}
                  className={cn("size-3.5 rounded accent-primary", KANBAN_FOCUS_RING_CLASS)}
                />
                {isEditingRow ? (
                  <input
                    autoFocus
                    dir="auto"
                    aria-label={tk(lang, "Edit judul thread", "Edit thread title")}
                    defaultValue={item.thread.title}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => onCommitRename(item, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        onCommitRename(item, e.currentTarget.value);
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        onCancelRename();
                      }
                    }}
                    className={cn(
                      "min-w-0 rounded-md border border-ring bg-background px-1.5 py-0.5 text-xs font-medium text-foreground",
                      KANBAN_FOCUS_RING_CLASS,
                    )}
                  />
                ) : (
                  <span className="truncate font-medium text-foreground">{item.thread.title}</span>
                )}
                <span className="flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.projectColor }}
                  />
                  <span className="truncate">{item.projectTitle}</span>
                  <span className="shrink-0 text-2xs text-placeholder">{item.shortHost}</span>
                </span>
                <span className="text-right tabular-nums text-muted-foreground">
                  {formatAge(item.ageHours, lang)}
                </span>
                <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    size="icon-xs"
                    variant="ghost-muted"
                    aria-label={tk(lang, "Ubah nama thread", "Rename thread")}
                    onClick={() => onStartRename(item.key)}
                  >
                    <PencilIcon aria-hidden="true" className="size-3" />
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => onSettle(item)}>
                    {tk(lang, "Arsip", "Archive")}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
