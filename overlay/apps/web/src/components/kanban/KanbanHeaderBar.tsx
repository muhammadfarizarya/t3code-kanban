import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { RefObject } from "react";
import {
  BellIcon,
  BellOffIcon,
  FocusIcon,
  FolderKanbanIcon,
  GanttChartIcon,
  KanbanSquareIcon,
  ListIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  TagIcon,
  TerminalSquareIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { type KanbanLang, tk } from "./kanbanI18n";
import {
  getActiveProjectFilters,
  type KanbanCollection,
  type KanbanLangPref,
  type KanbanPrefs,
  type KanbanScopeFilter,
  type KanbanViewMode,
} from "./kanbanStorage";
import { collectionStatusLabel, shortenHost } from "./kanbanTypes";
import {
  KANBAN_FOCUS_RING_CLASS,
  KANBAN_TOGGLE_MD_CLASS,
  KANBAN_TOGGLE_SM_CLASS,
} from "./kanbanUiClasses";
import type { BacklogSyncAnchor, BacklogSyncPhase } from "./kanbanBacklogSync";
import {
  KanbanProjectMultiPicker,
  type KanbanProjectPickerOption,
} from "./KanbanProjectPicker";
import { KanbanScheduledTasksButton } from "./KanbanScheduledTasksButton";
import type { ScopedScheduledTask } from "./kanbanCron";
import { KanbanSyncButton } from "./KanbanSyncButton";
import { KanbanUpdateBadge } from "./KanbanUpdateBadge";
import { KanbanUsageButton } from "./KanbanUsageButton";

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
  readonly scheduledTasks?: readonly ScopedScheduledTask[];
  readonly onOpenScheduledTasks?: () => void;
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
  readonly terminalOpen?: boolean;
  readonly terminalActiveCount?: number;
  readonly onToggleTerminal?: () => void;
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
  scheduledTasks = [],
  onOpenScheduledTasks,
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
  terminalOpen = false,
  terminalActiveCount = 0,
  onToggleTerminal,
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
        className="surface-glass justify-between border-b border-border"
      >
        <div className="flex min-w-0 items-center gap-3 [-webkit-app-region:no-drag]">
          <div className="flex min-w-0 items-center gap-2">
            <KanbanSquareIcon className="size-4 shrink-0 text-foreground" aria-hidden="true" />
            <span className="truncate text-sm font-semibold tracking-tight text-foreground">
              {tk(lang, "Papan Kanban", "Project Kanban")}
            </span>
          </div>
          <ToggleGroup
            aria-label={tk(lang, "Mode tampilan Kanban", "Kanban view mode")}
            variant="segmented"
            size="segmented"
            value={[prefs.view]}
            onValueChange={(values) => {
              const next = values[0];
              if (next) updatePrefs({ view: next as KanbanViewMode });
            }}
          >
            {(
              [
                ["board", tk(lang, "Papan", "Board"), KanbanSquareIcon],
                ["pipeline", tk(lang, "Pipeline", "Pipeline"), WorkflowIcon],
                ["projects", tk(lang, "Proyek", "Projects"), FolderKanbanIcon],
                ["list", tk(lang, "Daftar", "List"), ListIcon],
                ["gantt", tk(lang, "Gantt", "Gantt"), GanttChartIcon],
              ] as const
            ).map(([mode, label, Icon]) => (
              <Toggle key={mode} value={mode} className={KANBAN_TOGGLE_MD_CLASS}>
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </Toggle>
            ))}
          </ToggleGroup>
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

          <KanbanUsageButton lang={lang} />

          {onToggleTerminal ? (() => {
            const isMac =
              typeof navigator !== "undefined" &&
              /mac/i.test(
                (
                  navigator as Navigator & {
                    readonly userAgentData?: { readonly platform?: string };
                  }
                ).userAgentData?.platform ??
                  navigator.platform ??
                  navigator.userAgent ??
                  "",
              );
            const terminalShortcut = isMac ? "Cmd+`" : "Ctrl+`";
            return (
              <Tooltip>
                <TooltipTrigger
                  delay={200}
                  closeDelay={80}
                  render={
                    <Button
                      size="icon-xs"
                      variant={terminalOpen ? "secondary" : "outline"}
                      aria-pressed={terminalOpen}
                      aria-label={tk(
                        lang,
                        `Global Terminal (${terminalShortcut})`,
                        `Global Terminal (${terminalShortcut})`,
                      )}
                      onClick={onToggleTerminal}
                      className="relative"
                    />
                  }
                >
                  <TerminalSquareIcon
                    aria-hidden="true"
                    className={cn(
                      "size-3.5",
                      terminalOpen ? "text-foreground" : "text-muted-foreground",
                    )}
                  />
                  {terminalActiveCount > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-success ring-2 ring-background"
                    />
                  ) : null}
                </TooltipTrigger>
                <TooltipPopup side="bottom">
                  {terminalActiveCount > 0
                    ? tk(
                        lang,
                        `Global Terminal (${terminalActiveCount} aktif, ${terminalShortcut})`,
                        `Global Terminal (${terminalActiveCount} active, ${terminalShortcut})`,
                      )
                    : tk(
                        lang,
                        `Global Terminal (${terminalShortcut})`,
                        `Global Terminal (${terminalShortcut})`,
                      )}
                </TooltipPopup>
              </Tooltip>
            );
          })() : null}

          {onOpenScheduledTasks ? (
            <KanbanScheduledTasksButton
              lang={lang}
              tasks={scheduledTasks}
              onClick={onOpenScheduledTasks}
            />
          ) : null}

          <Tooltip>
            <TooltipTrigger
              delay={200}
              closeDelay={80}
              render={
                <Button
                  size="icon-xs"
                  variant="outline"
                  aria-label={
                    prefs.notifyOnReview
                      ? tk(lang, "Suara notifikasi aktif", "Completion chime enabled")
                      : tk(lang, "Suara notifikasi mati", "Completion chime muted")
                  }
                  onClick={() => updatePrefs({ notifyOnReview: !prefs.notifyOnReview })}
                />
              }
            >
              {prefs.notifyOnReview ? (
                <BellIcon aria-hidden="true" className="size-3.5 text-foreground" />
              ) : (
                <BellOffIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              )}
            </TooltipTrigger>
            <TooltipPopup side="bottom">
              {prefs.notifyOnReview
                ? tk(lang, "Suara notifikasi aktif", "Completion chime enabled")
                : tk(lang, "Suara notifikasi mati", "Completion chime muted")}
            </TooltipPopup>
          </Tooltip>

          <div className="relative flex w-40 items-center sm:w-52">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 z-10 size-3.5 text-muted-foreground"
            />
            <Input
              ref={searchInputRef}
              type="search"
              size="compact"
              name="kanban-search"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              aria-label={tk(
                lang,
                "Cari thread, proyek, atau todo (/)",
                "Search threads, projects, or todos (/)",
              )}
              placeholder={tk(lang, "Cari thread, proyek…", "Search threads, projects…")}
              className="[&_input]:pl-8"
            />
          </div>

          <Button
            size="xs"
            variant="outline"
            onClick={cycleLang}
            aria-label={tk(lang, "Ganti bahasa ke English", "Switch language to Bahasa Indonesia")}
          >
            {lang.toUpperCase()}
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

      <div className="surface-glass flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ToggleGroup
            aria-label={tk(lang, "Cakupan thread", "Thread scope")}
            variant="segmented"
            size="segmented"
            value={[prefs.scope]}
            onValueChange={(values) => {
              const next = values[0];
              if (next) updatePrefs({ scope: next as KanbanScopeFilter });
            }}
          >
            {(
              [
                ["human", tk(lang, "Manual", "Manual")],
                ["all", tk(lang, "Semua", "All")],
                ["auto", tk(lang, "Otomatis", "Auto")],
              ] as const
            ).map(([scope, label]) => (
              <Toggle key={scope} value={scope} className={KANBAN_TOGGLE_SM_CLASS}>
                {label}
              </Toggle>
            ))}
          </ToggleGroup>

          <div className="h-3.5 w-px bg-border" aria-hidden="true" />

          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() =>
                updatePrefs({ envFilter: "ALL", projectFilter: "ALL", projectFilters: [] })
              }
              className={cn(
                "rounded-md px-2 py-1 text-2xs transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                prefs.envFilter === "ALL"
                  ? "bg-accent font-medium text-foreground"
                  : "text-muted-foreground hover:bg-accent/55 hover:text-foreground",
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
                      projectFilters: [],
                    })
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-2xs transition-colors",
                    KANBAN_FOCUS_RING_CLASS,
                    prefs.envFilter === env.environmentId
                      ? "bg-accent font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent/55 hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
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

          <KanbanProjectMultiPicker
            lang={lang}
            compact
            placement="bottom"
            ariaLabel={tk(lang, "Filter proyek", "Filter by project")}
            className="w-auto max-w-64"
            values={getActiveProjectFilters(prefs)}
            onChange={(nextKeys) =>
              updatePrefs({
                projectFilters: nextKeys,
                projectFilter: nextKeys.length === 1 ? nextKeys[0]! : "ALL",
              })
            }
            options={activeProjects
              .filter(
                (p) => prefs.envFilter === "ALL" || p.project.environmentId === prefs.envFilter,
              )
              .map(
                (p): KanbanProjectPickerOption => ({
                  key: p.key,
                  projectTitle: p.project.title,
                  shortHost: shortenHost(p.hostLabel),
                  workspaceRoot: p.project.workspaceRoot,
                  label: `${p.project.title} (${shortenHost(p.hostLabel)})`,
                }),
              )}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {collections.map((c) => {
            const active = prefs.collectionFilter === c.id;
            return (
              <span
                key={c.id}
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-2xs transition-colors",
                  active
                    ? "border-border bg-accent text-foreground"
                    : "border-transparent bg-muted/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => updatePrefs({ collectionFilter: active ? "ALL" : c.id })}
                  className={cn("inline-flex items-center gap-1 rounded-sm", KANBAN_FOCUS_RING_CLASS)}
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="font-medium">{c.name}</span>
                  <span className="tabular-nums opacity-65">{c.threadKeys.length}</span>
                </button>
                <button
                  type="button"
                  aria-label={tk(lang, "Ganti status grup", "Cycle collection status")}
                  onClick={() => onCycleCollectionStatus(c.id)}
                  className={cn(
                    "rounded-sm bg-background/80 px-1 text-2xs hover:text-foreground",
                    KANBAN_FOCUS_RING_CLASS,
                  )}
                >
                  {collectionStatusLabel(c.status, lang)}
                </button>
                <button
                  type="button"
                  aria-label={tk(lang, "Hapus grup", "Delete collection")}
                  onClick={() => onDeleteCollection(c.id)}
                  className={cn("rounded-sm opacity-60 hover:opacity-100", KANBAN_FOCUS_RING_CLASS)}
                >
                  <XIcon aria-hidden="true" className="size-2.5" />
                </button>
              </span>
            );
          })}

          {addingCollection ? (
            <div className="inline-flex items-center gap-1">
              <div className="w-36">
                <Input
                  type="text"
                  size="compact"
                  autoFocus
                  aria-label={tk(lang, "Nama grup baru", "New tag name")}
                  value={colName}
                  onChange={(e) => setColName(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onCreateCollection();
                    if (e.key === "Escape") setAddingCollection(false);
                  }}
                  placeholder={tk(lang, "Nama grup…", "Tag name…")}
                />
              </div>
              <Button size="xs" onClick={onCreateCollection}>
                {tk(lang, "Simpan", "Save")}
              </Button>
            </div>
          ) : (
            <Button size="xs" variant="ghost-muted" onClick={() => setAddingCollection(true)}>
              <TagIcon aria-hidden="true" className="size-3" />
              {tk(lang, "Grup", "Tag")}
            </Button>
          )}

          <Button
            size="xs"
            variant={prefs.hideStale48h ? "secondary" : "ghost-muted"}
            onClick={() => updatePrefs({ hideStale48h: !prefs.hideStale48h })}
          >
            {prefs.hideStale48h
              ? tk(lang, "Aktif 48j", "Active 48h")
              : tk(lang, "Semua umur", "All ages")}
          </Button>

          {prefs.view === "board" ? (
            <Button
              size="xs"
              variant={focusMode ? "secondary" : "ghost-muted"}
              onClick={() => updatePrefs({ focusMode: !focusMode })}
              aria-label={tk(
                lang,
                "Mode fokus: hanya tampilkan kolom Berjalan dan Perlu Ditinjau",
                "Focus mode: show only Running and Needs Review columns",
              )}
            >
              <FocusIcon aria-hidden="true" className="size-3" />
              {tk(lang, "Fokus", "Focus")}
            </Button>
          ) : null}

          {prefs.view === "pipeline" && onOpenManagePipelineColumns ? (
            <Button size="xs" variant="outline" onClick={onOpenManagePipelineColumns}>
              <SlidersHorizontalIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "Kelola kolom", "Manage columns")}</span>
              {hiddenPipelineThreadCount > 0 ? (
                <Badge variant="warning" size="sm" className="ml-0.5 tabular-nums">
                  {hiddenPipelineThreadCount}
                </Badge>
              ) : null}
            </Button>
          ) : null}

          {(prefs.view === "board" || prefs.view === "pipeline") &&
          !focusMode &&
          !prefs.showTodoColumn ? (
            <Button
              size="xs"
              variant="secondary"
              onClick={() => updatePrefs({ showTodoColumn: true })}
            >
              <PanelLeftOpenIcon aria-hidden="true" className="size-3" />
              {todoCollapsedCount > 0
                ? tk(lang, `Todo (${todoCollapsedCount})`, `Todo (${todoCollapsedCount})`)
                : tk(lang, "Tampilkan Todo", "Show Todo")}
            </Button>
          ) : null}

          {(prefs.view === "board" || prefs.view === "pipeline") &&
          !focusMode &&
          !prefs.showScheduledColumn ? (
            <Button
              size="xs"
              variant="secondary"
              onClick={() => updatePrefs({ showScheduledColumn: true })}
            >
              <PanelLeftOpenIcon aria-hidden="true" className="size-3" />
              {scheduledTasks.length > 0
                ? tk(
                    lang,
                    `Terjadwal (${scheduledTasks.filter((s) => s.task.enabled).length})`,
                    `Scheduled (${scheduledTasks.filter((s) => s.task.enabled).length})`,
                  )
                : tk(lang, "Terjadwal", "Scheduled")}
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}
