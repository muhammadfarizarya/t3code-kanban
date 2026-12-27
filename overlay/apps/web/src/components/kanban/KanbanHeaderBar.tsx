import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { RefObject } from "react";
import {
  BellIcon,
  BellOffIcon,
  FocusIcon,
  FolderKanbanIcon,
  KanbanSquareIcon,
  ListIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  TagIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { type KanbanLang, tk } from "./kanbanI18n";
import type {
  KanbanCollection,
  KanbanLangPref,
  KanbanPrefs,
  KanbanScopeFilter,
  KanbanViewMode,
} from "./kanbanStorage";
import { collectionStatusLabel, shortenHost } from "./kanbanTypes";
import type { BacklogSyncAnchor, BacklogSyncPhase } from "./kanbanBacklogSync";
import { KanbanSyncButton } from "./KanbanSyncButton";
import { KanbanUpdateBadge } from "./KanbanUpdateBadge";

export interface KanbanHeaderEnvironment {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly connection: { readonly phase: string };
}

export interface KanbanHeaderProjectOption {
  readonly key: string;
  readonly project: EnvironmentProject;
  readonly hostLabel: string;
}

export interface KanbanHeaderBarProps {
  readonly lang: KanbanLang;
  readonly prefs: KanbanPrefs;
  readonly updatePrefs: (patch: Partial<KanbanPrefs>) => void;
  readonly search: string;
  readonly setSearch: (value: string) => void;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly environments: readonly KanbanHeaderEnvironment[];
  readonly envCounts: ReadonlyMap<string, number>;
  readonly activeProjects: readonly KanbanHeaderProjectOption[];
  readonly collections: readonly KanbanCollection[];
  readonly addingCollection: boolean;
  readonly setAddingCollection: (value: boolean) => void;
  readonly colName: string;
  readonly setColName: (value: string) => void;
  readonly onCreateCollection: () => void;
  readonly onCycleCollectionStatus: (id: string) => void;
  readonly onDeleteCollection: (id: string) => void;
  readonly onOpenNewTask: () => void;
  readonly todoCollapsedCount: number;
  readonly syncAnchors: readonly BacklogSyncAnchor[];
  readonly syncPhase: BacklogSyncPhase;
  readonly lastSyncedAt: string | null;
  readonly lastSyncError: string | null;
  readonly onSelectSyncAnchor: (projectKey: string) => void;
  readonly onSyncNow: () => void;
  readonly onExportBacklog: () => void;
  readonly onImportBacklog: (file: File) => void;
  readonly onOpenManagePipelineColumns?: () => void;
  readonly hiddenPipelineThreadCount?: number;
}

export function KanbanHeaderBar({
  lang,
  prefs,
  updatePrefs,
  search,
  setSearch,
  searchInputRef,
  environments,
  envCounts,
  activeProjects,
  collections,
  addingCollection,
  setAddingCollection,
  colName,
  setColName,
  onCreateCollection,
  onCycleCollectionStatus,
  onDeleteCollection,
  onOpenNewTask,
  todoCollapsedCount,
  syncAnchors,
  syncPhase,
  lastSyncedAt,
  lastSyncError,
  onSelectSyncAnchor,
  onSyncNow,
  onExportBacklog,
  onImportBacklog,
  onOpenManagePipelineColumns,
  hiddenPipelineThreadCount = 0,
}: KanbanHeaderBarProps) {
  const focusMode = prefs.focusMode === true;

  const cycleLang = () => {
    const next: KanbanLangPref = lang === "en" ? "id" : "en";
    updatePrefs({ lang: next });
  };

  return (
    <>
      <WorkspacePageHeader
        electron={isElectron}
        className="justify-between border-b border-border/70 bg-background/95"
      >
        <div className="flex min-w-0 items-center gap-3 [-webkit-app-region:no-drag]">
          <div className="flex min-w-0 items-center gap-2">
            <KanbanSquareIcon className="size-4 shrink-0 text-primary" />
            <span className="truncate text-sm font-semibold tracking-tight text-foreground">
              {tk(lang, "Papan Kanban", "Project Kanban")}
            </span>
          </div>
          <div className="inline-flex items-center rounded-lg bg-muted/60 p-0.5">
            {(
              [
                ["board", tk(lang, "Papan", "Board"), KanbanSquareIcon],
                ["pipeline", tk(lang, "Pipeline", "Pipeline"), WorkflowIcon],
                ["projects", tk(lang, "Proyek", "Projects"), FolderKanbanIcon],
                ["list", tk(lang, "Daftar", "List"), ListIcon],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => updatePrefs({ view: mode as KanbanViewMode })}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                  prefs.view === mode
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 [-webkit-app-region:no-drag]">
          <KanbanUpdateBadge langOverride={lang} />

          <KanbanSyncButton
            lang={lang}
            anchors={syncAnchors}
            selectedProjectKey={prefs.backlogSyncProjectKey ?? ""}
            phase={syncPhase}
            lastSyncedAt={lastSyncedAt}
            lastError={lastSyncError}
            onSelectAnchor={onSelectSyncAnchor}
            onSyncNow={onSyncNow}
            onExportJson={onExportBacklog}
            onImportJson={onImportBacklog}
          />

          <div className="relative flex items-center">
            <SearchIcon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              aria-label={tk(
                lang,
                "Cari thread, proyek, atau todo (/)",
                "Search threads, projects, or todos (/)",
              )}
              placeholder={tk(lang, "Cari thread, proyek…", "Search threads, projects…")}
              className="h-7.5 w-40 rounded-lg border border-transparent bg-muted/50 pl-8 pr-2.5 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-border focus:bg-card sm:w-52"
            />
          </div>

          <button
            type="button"
            onClick={cycleLang}
            aria-label={tk(lang, "Ganti bahasa ke English", "Switch language to Bahasa Indonesia")}
            className="inline-flex h-7 items-center rounded-md border border-border/70 bg-muted/40 px-1.5 font-mono text-2xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {lang.toUpperCase()}
          </button>

          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={
              prefs.notifyOnReview
                ? tk(lang, "Suara notifikasi aktif", "Completion chime enabled")
                : tk(lang, "Suara notifikasi mati", "Completion chime muted")
            }
            onClick={() => updatePrefs({ notifyOnReview: !prefs.notifyOnReview })}
          >
            {prefs.notifyOnReview ? (
              <BellIcon className="size-3.5 text-foreground" />
            ) : (
              <BellOffIcon className="size-3.5 text-muted-foreground" />
            )}
          </Button>

          <Button
            size="xs"
            aria-label={tk(lang, "Tugas baru (N)", "New task (N)")}
            onClick={onOpenNewTask}
          >
            <PlusIcon className="size-3.5" />
            {tk(lang, "Tugas baru", "New task")}
          </Button>
        </div>
      </WorkspacePageHeader>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-background/90 px-4 py-2 backdrop-blur-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-muted/55 p-0.5 text-2xs">
            {(
              [
                ["human", tk(lang, "Manual", "Manual")],
                ["all", tk(lang, "Semua", "All")],
                ["auto", tk(lang, "Otomatis", "Auto")],
              ] as const
            ).map(([scope, label]) => (
              <button
                key={scope}
                type="button"
                onClick={() => updatePrefs({ scope: scope as KanbanScopeFilter })}
                className={cn(
                  "rounded-md px-2 py-0.5 font-medium transition-all",
                  prefs.scope === scope
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="h-3.5 w-px bg-border/70" />

          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => updatePrefs({ envFilter: "ALL", projectFilter: "ALL" })}
              className={cn(
                "rounded-md px-2 py-1 text-2xs transition-colors",
                prefs.envFilter === "ALL"
                  ? "bg-primary/10 font-medium text-primary"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              {tk(lang, "Semua host", "All hosts")}
            </button>
            {environments.map((env) => {
              const cnt = envCounts.get(env.environmentId) ?? 0;
              return (
                <button
                  key={env.environmentId}
                  type="button"
                  onClick={() =>
                    updatePrefs({
                      envFilter: prefs.envFilter === env.environmentId ? "ALL" : env.environmentId,
                      projectFilter: "ALL",
                    })
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-2xs transition-colors",
                    prefs.envFilter === env.environmentId
                      ? "bg-primary/10 font-medium text-primary"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      env.connection.phase === "connected"
                        ? "bg-success"
                        : "bg-muted-foreground/45",
                    )}
                  />
                  <span>{shortenHost(env.label)}</span>
                  <span className="tabular-nums opacity-65">{cnt}</span>
                </button>
              );
            })}
          </div>

          <select
            value={prefs.projectFilter}
            onChange={(e) => updatePrefs({ projectFilter: e.currentTarget.value })}
            className="h-6.5 rounded-md border border-border/70 bg-muted/35 px-2 text-2xs text-foreground outline-none transition-colors hover:bg-muted/60"
          >
            <option value="ALL">{tk(lang, "Semua proyek", "All projects")}</option>
            {activeProjects
              .filter(
                (p) => prefs.envFilter === "ALL" || p.project.environmentId === prefs.envFilter,
              )
              .map((p) => (
                <option key={p.key} value={p.key}>
                  {`${p.project.title} · ${shortenHost(p.hostLabel)}`}
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {collections.map((c) => {
            const active = prefs.collectionFilter === c.id;
            return (
              <span
                key={c.id}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs transition-colors",
                  active
                    ? "bg-primary/12 text-foreground"
                    : "bg-muted/50 text-muted-foreground hover:text-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => updatePrefs({ collectionFilter: active ? "ALL" : c.id })}
                  className="inline-flex items-center gap-1"
                >
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="font-medium">{c.name}</span>
                  <span className="tabular-nums opacity-65">{c.threadKeys.length}</span>
                </button>
                <button
                  type="button"
                  aria-label={tk(lang, "Ganti status grup", "Cycle collection status")}
                  onClick={() => onCycleCollectionStatus(c.id)}
                  className="rounded bg-background/70 px-1 text-2xs hover:text-foreground"
                >
                  {collectionStatusLabel(c.status, lang)}
                </button>
                <button
                  type="button"
                  aria-label={tk(lang, "Hapus grup", "Delete collection")}
                  onClick={() => onDeleteCollection(c.id)}
                  className="opacity-55 hover:opacity-100"
                >
                  <XIcon className="size-2.5" />
                </button>
              </span>
            );
          })}

          {addingCollection ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={colName}
                onChange={(e) => setColName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onCreateCollection();
                  if (e.key === "Escape") setAddingCollection(false);
                }}
                placeholder={tk(lang, "Nama grup, mis. Backlog", "Tag name, e.g. Sprint 1")}
                className="h-6.5 w-32 rounded-md border border-ring bg-card px-2 text-2xs outline-none"
              />
              <Button size="xs" onClick={onCreateCollection}>
                {tk(lang, "Simpan", "Save")}
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingCollection(true)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
            >
              <TagIcon className="size-2.5" />
              {tk(lang, "Grup", "Tag")}
            </button>
          )}

          <button
            type="button"
            onClick={() => updatePrefs({ hideStale48h: !prefs.hideStale48h })}
            className={cn(
              "rounded-md px-2 py-1 text-2xs transition-colors",
              prefs.hideStale48h
                ? "bg-primary/10 font-medium text-primary"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            {prefs.hideStale48h
              ? tk(lang, "Aktif 48j", "Active 48h")
              : tk(lang, "Semua umur", "All ages")}
          </button>

          {prefs.view === "board" ? (
            <button
              type="button"
              onClick={() => updatePrefs({ focusMode: !focusMode })}
              aria-label={tk(
                lang,
                "Mode fokus: hanya tampilkan kolom Berjalan dan Perlu Ditinjau",
                "Focus mode: show only Running and Needs Review columns",
              )}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs transition-colors",
                focusMode
                  ? "bg-primary/12 font-medium text-primary"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <FocusIcon className="size-3" />
              {tk(lang, "Fokus", "Focus")}
            </button>
          ) : null}

          {prefs.view === "pipeline" && onOpenManagePipelineColumns ? (
            <button
              type="button"
              onClick={onOpenManagePipelineColumns}
              className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/50 px-2 py-1 text-2xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
            >
              <SlidersHorizontalIcon className="size-3" />
              <span>{tk(lang, "Kelola kolom", "Manage columns")}</span>
              {hiddenPipelineThreadCount > 0 ? (
                <span className="rounded bg-warning/15 px-1 py-0 text-[10px] font-semibold text-warning tabular-nums">
                  {hiddenPipelineThreadCount}
                </span>
              ) : null}
            </button>
          ) : null}

          {(prefs.view === "board" || prefs.view === "pipeline") &&
          !focusMode &&
          !prefs.showTodoColumn ? (
            <button
              type="button"
              onClick={() => updatePrefs({ showTodoColumn: true })}
              className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-2xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <PanelLeftOpenIcon className="size-3" />
              {todoCollapsedCount > 0
                ? tk(lang, `Todo (${todoCollapsedCount})`, `Todo (${todoCollapsedCount})`)
                : tk(lang, "Tampilkan Todo", "Show Todo")}
            </button>
          ) : null}
        </div>
      </div>
    </>
  );
}
