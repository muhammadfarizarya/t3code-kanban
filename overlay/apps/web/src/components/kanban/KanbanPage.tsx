/* oxlint-disable t3code/no-untranslated-copy -- community kanban frontend */
import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import {
  scopeThreadRef,
  scopedThreadKey,
} from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ScheduledTaskUpsertInput } from "@t3tools/contracts/scheduledTask";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { createModelSelection } from "@t3tools/shared/model";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useNavigate } from "@tanstack/react-router";
import { useMessages } from "gt-react";
import { CheckCheckIcon, CircleCheckIcon } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";

import { isEditableFocused } from "~/lib/editableFocus";
import { cn, newMessageId, newThreadId } from "~/lib/utils";
import { useComposerDraftStore } from "../../composerDraftStore";
import { requestConfirmDialog } from "../../confirmDialog";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useNowMinute } from "../../hooks/useNowMinute";
import { getClientSettings } from "../../hooks/useSettings";
import { useThreadActions } from "../../hooks/useThreadActions";
import { releaseComposerDraftUploads } from "../../lib/composerDraftUploads";
import {
  deriveProviderInstanceEntries,
  isProviderInstancePickerReady,
  resolveProjectDefaultProviderModelSelection,
} from "../../providerInstances";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { environmentAtomList, environmentIdsKey } from "../../state/environmentAtomList";
import { useEnvironments } from "../../state/environments";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { environmentServerConfigsAtom, serverEnvironment } from "../../state/server";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "../../types";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { toastManager } from "../ui/toast";
import { KanbanListView, KanbanProjectsView } from "./KanbanAltViews";
import { KANBAN_COLUMN_CLASS, KANBAN_TOGGLE_SM_CLASS } from "./kanbanUiClasses";
import {
  type KanbanStagedAttachment,
  deleteQueuedTodoAttachments,
  revokeKanbanAttachments,
  setQueuedTodoAttachments,
  takeQueuedTodoAttachments,
  uploadKanbanAttachmentsForTurn,
} from "./kanbanAttachments";
import { tk, useKanbanLang } from "./kanbanI18n";
import { KanbanHeaderBar } from "./KanbanHeaderBar";
import {
  type BacklogSyncAnchor,
  type BacklogSyncPhase,
  discoverBacklogAnchor,
  downloadBacklogJson,
  mergePipelineDefaults,
  mergeSyncedRecords,
  mergeThreadPipelines,
  mergeThreadSchedules,
  parseBacklogFile,
  syncKanbanBacklog,
  visibleCollections as filterVisibleCollections,
  visibleTodos as filterVisibleTodos,
} from "./kanbanBacklogSync";
import { loadLastKanbanModel } from "./KanbanModelPicker";
import { KanbanColumnPromptModal } from "./KanbanColumnPromptModal";
import type { ScopedScheduledTask } from "./kanbanCron";
import { KanbanEditTodoModal } from "./KanbanEditTodoModal";
import { KanbanNewTaskModal, type NewTaskDraftPayload } from "./KanbanNewTaskModal";
import { KanbanPipelineColumnsModal } from "./KanbanPipelineColumnsModal";
import {
  KanbanPipelineView,
  type PipelineColumnId,
  type PipelineDoneTab,
} from "./KanbanPipelineView";
import { KanbanGanttView } from "./KanbanGanttView";
import { KanbanGlobalTerminalDock, detectIsMac } from "./KanbanGlobalTerminalDock";
import { KanbanPreviewDrawer } from "./KanbanPreviewDrawer";
import { KanbanScheduledColumn } from "./KanbanScheduledColumn";
import {
  KanbanScheduledTasksModal,
  type ScheduledTaskDraftSeed,
} from "./KanbanScheduledTasksModal";
import { KanbanThreadCard, type ThreadCardStageBadge } from "./KanbanThreadCard";
import {
  type KanbanTaskPipeline,
  type PipelineDefaults,
  type PipelineStageConfig,
  type PipelineStageId,
  type ThreebotBotProfile,
  type ThreebotBotSkill,
  buildPipelineFromDefaults,
  buildStagePrompt,
  discoverThreebotBots,
  findColumnMeta,
  getFirstEnabledStage,
  getNextPipelineStage,
  getNextStageFromColumns,
  getOrderedStageColumns,
  normalizePipelineDefaults,
  shouldAutoAdvanceDirectStage,
  stageDefaultInteractionMode,
  stageLabel,
} from "./kanbanThreebot";
import { KanbanTodoColumn, type KanbanTodoEditPatch } from "./KanbanTodoColumn";
import {
  COLLECTION_COLORS,
  consumePendingKanbanPreview,
  createKanbanId,
  getActiveProjectFilters,
  loadKanbanCollections,
  loadKanbanPrefs,
  loadKanbanTodos,
  loadPipelineDefaults,
  loadThreadPipelines,
  loadThreadSchedules,
  notifyKanbanPrefsChanged,
  nowIsoString,
  playSoftNotificationTone,
  saveKanbanCollections,
  saveKanbanPrefs,
  saveKanbanTodos,
  savePipelineDefaults,
  saveThreadPipelines,
  saveThreadSchedules,
  subscribeKanbanPreviewRequest,
  type CollectionStatus,
  type KanbanCollection,
  type KanbanPrefs,
  type KanbanTaskSchedule,
  type KanbanTodoItem,
} from "./kanbanStorage";
import {
  type BoardColumnId,
  type EnrichedThread,
  type ProjectSummaryEntry,
  SEVEN_DAYS_MS,
  classifyThreadAttention,
  formatAge,
  hashColor,
  isAutomatedThread,
  shortenHost,
} from "./kanbanTypes";

const scheduledTasksListAtom = environmentAtomList(
  "kanban-scheduled-tasks-list",
  (environmentId) => serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

export function KanbanPage() {
  const navigate = useNavigate();
  const { environments } = useEnvironments();
  const projects = useProjects();
  const rawThreads = useVisibleThreadShells();
  const threadLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const nowIso = useNowMinute();
  const threadActions = useThreadActions();
  const handleNewThread = useNewThreadHandler();
  const startThreadTurn = useOrchestrationCommand(threadEnvironment.startTurn);
  const setThreadModelSelection = useOrchestrationCommand(threadEnvironment.setModelSelection, {
    reportFailure: false,
  });
  const setThreadInteractionMode = useOrchestrationCommand(threadEnvironment.setInteractionMode, {
    reportFailure: false,
  });
  const visitThreadCommand = useOrchestrationCommand(threadEnvironment.visit);
  const markThreadUnreadCommand = useOrchestrationCommand(threadEnvironment.markUnread);
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata);
  const deleteThreadCommand = useAtomCommand(threadEnvironment.delete, {
    reportFailure: false,
  });
  const m = useMessages();
  const upsertScheduledTaskCommand = useAtomCommand(serverEnvironment.upsertScheduledTask, {
    reportFailure: false,
  });
  const setScheduledTaskEnabledCommand = useAtomCommand(serverEnvironment.setScheduledTaskEnabled, {
    reportFailure: false,
  });
  const deleteScheduledTaskCommand = useAtomCommand(serverEnvironment.deleteScheduledTask, {
    reportFailure: false,
  });
  const runScheduledTaskNowCommand = useAtomCommand(serverEnvironment.runScheduledTaskNow, {
    reportFailure: false,
  });

  const [prefs, setPrefs] = useState<KanbanPrefs>(loadKanbanPrefs);
  const lang = useKanbanLang(prefs.lang);
  const [todos, setTodos] = useState<readonly KanbanTodoItem[]>(loadKanbanTodos);
  const [collections, setCollections] =
    useState<readonly KanbanCollection[]>(loadKanbanCollections);
  const [pipelineDefaults, setPipelineDefaults] =
    useState<PipelineDefaults>(loadPipelineDefaults);
  const [threadPipelines, setThreadPipelines] =
    useState<Record<string, KanbanTaskPipeline>>(loadThreadPipelines);
  const [threadSchedules, setThreadSchedules] =
    useState<Record<string, KanbanTaskSchedule>>(loadThreadSchedules);
  const [threebotBots, setThreebotBots] = useState<readonly ThreebotBotProfile[]>([]);
  const [pipelineDragOverCol, setPipelineDragOverCol] = useState<PipelineColumnId | null>(null);
  const [pipelineDoneTab, setPipelineDoneTab] = useState<PipelineDoneTab>("review");
  const [globalTerminalOpen, setGlobalTerminalOpen] = useState(false);
  const [globalTerminalActiveCount, setGlobalTerminalActiveCount] = useState(0);
  const [managingPipelineColumns, setManagingPipelineColumns] = useState(false);
  const [editingPromptStageId, setEditingPromptStageId] = useState<PipelineStageId | null>(null);
  const [syncPhase, setSyncPhase] = useState<BacklogSyncPhase>(() =>
    prefs.backlogSyncProjectKey ? "idle" : "off",
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const todosRef = useRef<readonly KanbanTodoItem[]>(todos);
  const collectionsRef = useRef<readonly KanbanCollection[]>(collections);
  const pipelineDefaultsRef = useRef<PipelineDefaults>(pipelineDefaults);
  const threadPipelinesRef = useRef<Record<string, KanbanTaskPipeline>>(threadPipelines);
  const threadSchedulesRef = useRef<Record<string, KanbanTaskSchedule>>(threadSchedules);
  const syncTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const autoAdvancedRef = useRef<Map<string, string>>(new Map());
  todosRef.current = todos;
  collectionsRef.current = collections;
  pipelineDefaultsRef.current = pipelineDefaults;
  threadPipelinesRef.current = threadPipelines;
  threadSchedulesRef.current = threadSchedules;
  const [search, setSearch] = useState("");
  const [dragOverCol, setDragOverCol] = useState<BoardColumnId | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set());

  const [addingTodo, setAddingTodo] = useState(false);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [managingScheduledTasks, setManagingScheduledTasks] = useState(false);
  const [editingScheduledTaskKey, setEditingScheduledTaskKey] = useState<string | null>(null);
  const [scheduledDraftSeed, setScheduledDraftSeed] = useState<ScheduledTaskDraftSeed | null>(null);

  const [addingCollection, setAddingCollection] = useState(false);
  const [col4Mode, setCol4Mode] = useState<"viewed" | "archived">("viewed");
  const [colName, setColName] = useState("");
  const [tagMenuThreadKey, setTagMenuThreadKey] = useState<string | null>(null);
  const [editingThreadKey, setEditingThreadKey] = useState<string | null>(null);
  const cardRenameHandledRef = useRef(false);
  const [previewKey, setPreviewKey] = useState<string | null>(() => consumePendingKanbanPreview());
  const prevRunningRef = useRef<ReadonlySet<string> | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to imperative notification clicks that request opening a thread in the kanban modal
  useEffect(() => {
    return subscribeKanbanPreviewRequest((threadKey) => {
      setAddingTodo(false);
      setPreviewKey(threadKey);
    });
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- capture-phase Cmd+` (macOS) / Ctrl+` (Windows/Linux) toggles Global Terminal even when Ghostty/xterm has focus
  useEffect(() => {
    const isMac = detectIsMac();
    const onToggleTerminalKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.shiftKey || previewKey !== null) {
        return;
      }
      const modMatch = isMac
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey;
      const keyMatch =
        event.code === "Backquote" ||
        event.code === "IntlBackslash" ||
        event.key === "`" ||
        event.key === "~";
      if (!modMatch || !keyMatch) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setGlobalTerminalOpen((v) => !v);
    };
    window.addEventListener("keydown", onToggleTerminalKey, { capture: true });
    return () => window.removeEventListener("keydown", onToggleTerminalKey, { capture: true });
  }, [previewKey]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers board-level N (new task) and / (focus search) keyboard shortcuts while no modal is open
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        addingTodo ||
        editingTodoId !== null ||
        managingScheduledTasks ||
        previewKey !== null ||
        editingThreadKey !== null ||
        addingCollection ||
        managingPipelineColumns ||
        editingPromptStageId !== null
      ) {
        return;
      }
      if (isEditableFocused()) return;
      if (event.key === "n" || event.key === "N") {
        event.preventDefault();
        setAddingTodo(true);
      } else if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    addingTodo,
    editingTodoId,
    managingScheduledTasks,
    previewKey,
    editingThreadKey,
    addingCollection,
    managingPipelineColumns,
    editingPromptStageId,
  ]);

  const updatePrefs = (patch: Partial<KanbanPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveKanbanPrefs(next);
      return next;
    });
    if (patch.lang !== undefined || patch.scope !== undefined) {
      window.setTimeout(() => notifyKanbanPrefsChanged(), 0);
    }
  };

  const envLabelMap = new Map<EnvironmentId, string>();
  for (const env of environments) {
    envLabelMap.set(env.environmentId, env.label);
  }

  const activeProjects = projects
    .filter((p) => p.archivedAt == null)
    .map((p) => ({
      project: p,
      key: `${p.environmentId}:${p.id}`,
      hostLabel: envLabelMap.get(p.environmentId) ?? "Local",
      color: hashColor(`${p.environmentId}:${p.id}`),
    }));

  const syncAnchors: BacklogSyncAnchor[] = activeProjects
    .filter((p) => Boolean(p.project.workspaceRoot))
    .map((p) => ({
      projectKey: p.key,
      environmentId: p.project.environmentId,
      cwd: p.project.workspaceRoot!,
      label: `${p.project.title} (${shortenHost(p.hostLabel)})`,
      isScratch: p.project.isScratch === true,
    }));

  const activeSyncAnchor =
    (prefs.backlogSyncProjectKey
      ? syncAnchors.find((a) => a.projectKey === prefs.backlogSyncProjectKey)
      : null) ?? null;
  const autoDiscoverRanRef = useRef(false);

  const runBacklogSync = async (
    anchor: BacklogSyncAnchor | null,
    opts?: { readonly writeIfChanged?: boolean; readonly silent?: boolean },
  ) => {
    if (!anchor) {
      setSyncPhase("off");
      setLastSyncError(null);
      return;
    }
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setSyncPhase("syncing");
    try {
      const snap = await syncKanbanBacklog({
        anchor,
        localTodos: todosRef.current,
        localCollections: collectionsRef.current,
        localPipelineDefaults: pipelineDefaultsRef.current,
        localThreadPipelines: threadPipelinesRef.current,
        localThreadSchedules: threadSchedulesRef.current,
        writeIfChanged: opts?.writeIfChanged ?? true,
      });
      todosRef.current = snap.todos;
      collectionsRef.current = snap.collections;
      setTodos(snap.todos);
      saveKanbanTodos(snap.todos);
      setCollections(snap.collections);
      saveKanbanCollections(snap.collections);
      if (snap.pipelineDefaults) {
        pipelineDefaultsRef.current = snap.pipelineDefaults;
        setPipelineDefaults(snap.pipelineDefaults);
        savePipelineDefaults(snap.pipelineDefaults);
      }
      const nextThreadPipelines = { ...snap.threadPipelines };
      threadPipelinesRef.current = nextThreadPipelines;
      setThreadPipelines(nextThreadPipelines);
      saveThreadPipelines(nextThreadPipelines);
      const nextThreadSchedules = { ...snap.threadSchedules };
      threadSchedulesRef.current = nextThreadSchedules;
      setThreadSchedules(nextThreadSchedules);
      saveThreadSchedules(nextThreadSchedules);
      setLastSyncedAt(snap.syncedAt);
      setLastSyncError(null);
      setSyncPhase("synced");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sync failed";
      setLastSyncError(msg);
      setSyncPhase("error");
      if (!opts?.silent) {
        toastManager.add({
          type: "error",
          title: tk(lang, "Sinkronisasi backlog gagal", "Backlog sync failed"),
          description: msg,
        });
      }
    } finally {
      syncInFlightRef.current = false;
    }
  };

  const scheduleBacklogSync = () => {
    if (!activeSyncAnchor) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    const anchor = activeSyncAnchor;
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void runBacklogSync(anchor, { writeIfChanged: true, silent: true });
    }, 600);
  };

  const activeSyncAnchorKey = activeSyncAnchor?.projectKey ?? "";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- auto-discovers sync anchor once projects load when sync has not been configured or explicitly disabled
  useEffect(() => {
    if (autoDiscoverRanRef.current) return;
    if (prefs.backlogSyncDisabled) return;
    if (activeSyncAnchor) {
      autoDiscoverRanRef.current = true;
      return;
    }
    if (syncAnchors.length === 0) return;
    autoDiscoverRanRef.current = true;
    let cancelled = false;
    void discoverBacklogAnchor(syncAnchors).then((found) => {
      if (cancelled || !found) return;
      updatePrefs({ backlogSyncProjectKey: found.projectKey, backlogSyncDisabled: false });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSyncAnchorKey, prefs.backlogSyncDisabled, syncAnchors.length]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pulls synced backlog when page opens, anchor changes, tab regains focus, or on 20s interval
  useEffect(() => {
    if (!activeSyncAnchor) {
      setSyncPhase("off");
      return;
    }
    void runBacklogSync(activeSyncAnchor, { writeIfChanged: true, silent: true });
    const onFocus = () => {
      void runBacklogSync(activeSyncAnchor, { writeIfChanged: true, silent: true });
    };
    const intervalId = window.setInterval(() => {
      if (document.hidden || syncInFlightRef.current) return;
      void runBacklogSync(activeSyncAnchor, { writeIfChanged: true, silent: true });
    }, 20_000);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSyncAnchorKey]);

  const activeProjectsDiscoveryKey = activeProjects
    .map((p) => `${p.key}:${p.project.workspaceRoot ?? ""}`)
    .join("|");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- probes project folders natively for Threebot .bot/bot.json metadata
  useEffect(() => {
    let cancelled = false;
    void discoverThreebotBots(
      activeProjects.map((p) => p.project),
      rawThreads,
    ).then((bots) => {
      if (!cancelled) setThreebotBots(bots);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProjectsDiscoveryKey]);

  const updatePipelineStageDefault = (
    stage: PipelineStageId,
    patch: Partial<PipelineStageConfig>,
  ) => {
    const cur = pipelineDefaultsRef.current;
    const prevStage = cur.stages[stage] ?? {
      enabled: true,
      botSlug: null,
      botName: null,
      modelSelection: null,
      interactionMode: stageDefaultInteractionMode(stage),
    };
    const next: PipelineDefaults = {
      columns: cur.columns,
      stages: {
        ...cur.stages,
        [stage]: {
          ...prevStage,
          ...patch,
        },
      },
      updatedAt: nowIsoString(),
    };
    pipelineDefaultsRef.current = next;
    setPipelineDefaults(next);
    savePipelineDefaults(next);
    scheduleBacklogSync();
  };

  const handleSavePipelineColumns = (nextDefaults: PipelineDefaults) => {
    const normalized = normalizePipelineDefaults({
      ...nextDefaults,
      updatedAt: nowIsoString(),
    });
    pipelineDefaultsRef.current = normalized;
    setPipelineDefaults(normalized);
    savePipelineDefaults(normalized);
    scheduleBacklogSync();
    toastManager.add({
      type: "success",
      title: tk(lang, "Kolom Pipeline diperbarui", "Pipeline columns updated"),
    });
  };

  const allThreebotSkills: readonly ThreebotBotSkill[] = (() => {
    const bySlug = new Map<string, ThreebotBotSkill>();
    for (const bot of threebotBots) {
      for (const skill of bot.skills) {
        if (!bySlug.has(skill.slug)) bySlug.set(skill.slug, skill);
      }
    }
    return [...bySlug.values()];
  })();

  const resolveExtraSkillsForColumn = (stageId: PipelineStageId): readonly ThreebotBotSkill[] => {
    const meta = findColumnMeta(pipelineDefaultsRef.current, stageId);
    const slugs = meta?.customSkillSlugs ?? [];
    if (slugs.length === 0) return [];
    const bySlug = new Map(allThreebotSkills.map((s) => [s.slug, s]));
    return slugs.map((slug) => bySlug.get(slug)).filter((s): s is ThreebotBotSkill => Boolean(s));
  };

  const setThreadPipelineEntry = (threadKey: string, nextPipeline: KanbanTaskPipeline) => {
    const nextMap = {
      ...threadPipelinesRef.current,
      [threadKey]: { ...nextPipeline, updatedAt: nowIsoString() },
    };
    threadPipelinesRef.current = nextMap;
    setThreadPipelines(nextMap);
    saveThreadPipelines(nextMap);
    scheduleBacklogSync();
  };

  const findThreebotBot = (slug: string | null | undefined): ThreebotBotProfile | null => {
    if (!slug) return null;
    return threebotBots.find((b) => b.slug === slug) ?? null;
  };

  const connectedEnvIds = environments
    .filter((env) => env.connection.phase === "connected")
    .map((env) => env.environmentId);
  const scheduledTaskQueries = useAtomValue(
    scheduledTasksListAtom(environmentIdsKey(connectedEnvIds)),
  );
  const scopedScheduledTasks: readonly ScopedScheduledTask[] = (() => {
    const out: ScopedScheduledTask[] = [];
    for (let i = 0; i < connectedEnvIds.length; i += 1) {
      const envId = connectedEnvIds[i]!;
      const query = scheduledTaskQueries[i];
      if (!query) continue;
      const data = AsyncResult.getOrElse(query, () => null);
      if (!data) continue;
      const env = environments.find((e) => e.environmentId === envId);
      const hostLabel = env?.label ?? envId;
      for (const task of data.tasks) {
        const proj = projects.find(
          (p) => p.environmentId === envId && p.id === task.projectId,
        );
        const projectTitle = proj?.title ?? task.projectId;
        out.push({
          key: `${envId}:${task.id}`,
          environmentId: envId,
          hostLabel,
          shortHost: shortenHost(hostLabel),
          projectTitle,
          projectColor: hashColor(projectTitle),
          task,
          timeZone: data.timeZone,
        });
      }
    }
    return out.sort((a, b) => {
      if (a.task.enabled !== b.task.enabled) return a.task.enabled ? -1 : 1;
      return a.task.title.localeCompare(b.task.title);
    });
  })();

  const handleOpenScheduledModal = (opts?: {
    readonly editKey?: string | null;
    readonly seed?: ScheduledTaskDraftSeed | null;
  }) => {
    setEditingScheduledTaskKey(opts?.editKey ?? null);
    setScheduledDraftSeed(opts?.seed ?? null);
    setManagingScheduledTasks(true);
  };

  const handleUpsertScheduledTask = async (
    environmentId: EnvironmentId,
    input: ScheduledTaskUpsertInput,
  ): Promise<boolean> => {
    const res = await upsertScheduledTaskCommand({ environmentId, input });
    if (res._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal menyimpan jadwal", "Could not save scheduled task"),
      });
      return false;
    }
    toastManager.add({
      type: "success",
      title: tk(lang, `Jadwal disimpan: ${input.title}`, `Schedule saved: ${input.title}`),
    });
    return true;
  };

  const handleSetScheduledTaskEnabled = async (
    item: ScopedScheduledTask,
    enabled: boolean,
  ) => {
    const res = await setScheduledTaskEnabledCommand({
      environmentId: item.environmentId,
      input: { id: item.task.id, enabled },
    });
    if (res._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal mengubah status jadwal", "Could not toggle scheduled task"),
      });
    }
  };

  const handleRunScheduledTaskNow = async (item: ScopedScheduledTask) => {
    const res = await runScheduledTaskNowCommand({
      environmentId: item.environmentId,
      input: { id: item.task.id },
    });
    if (res._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal menjalankan jadwal", "Could not run scheduled task"),
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: tk(lang, `Dijalankan: ${item.task.title}`, `Triggered: ${item.task.title}`),
    });
  };

  const handleDeleteScheduledTask = async (item: ScopedScheduledTask) => {
    const res = await deleteScheduledTaskCommand({
      environmentId: item.environmentId,
      input: { id: item.task.id },
    });
    if (res._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal menghapus jadwal", "Could not delete scheduled task"),
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: tk(lang, `Jadwal dihapus: ${item.task.title}`, `Deleted: ${item.task.title}`),
    });
  };

  const projectMap = new Map<
    string,
    { project: EnvironmentProject; hostLabel: string; color: string }
  >();
  const projectWorkspaceRoots = new Map<string, string>();
  for (const entry of activeProjects) {
    projectMap.set(entry.key, entry);
    if (entry.project.workspaceRoot) {
      projectWorkspaceRoots.set(entry.key, entry.project.workspaceRoot);
    }
  }

  const activeProjectFilters = getActiveProjectFilters(prefs);
  const activeProjectFilterSet = new Set(activeProjectFilters);

  const todoProjectOptions = activeProjects.map((p) => ({
    key: p.key,
    environmentId: p.project.environmentId,
    projectId: p.project.id,
    projectTitle: p.project.title,
    workspaceRoot: p.project.workspaceRoot ?? null,
    shortHost: shortenHost(p.hostLabel),
    label: `${p.project.title} (${shortenHost(p.hostLabel)})`,
  }));

  const defaultNewTaskProjectKey =
    (activeProjectFilters.find((k) => projectMap.has(k)) ?? "") ||
    activeProjects.find(
      (p) => prefs.envFilter === "ALL" || p.project.environmentId === prefs.envFilter,
    )?.key ||
    activeProjects[0]?.key ||
    "";

  const nowMs = Date.parse(nowIso);
  const enrichedThreads: EnrichedThread[] = [];
  for (const thread of rawThreads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const pEntry = projectMap.get(`${thread.environmentId}:${thread.projectId}`);
    const hostLabel = pEntry?.hostLabel ?? envLabelMap.get(thread.environmentId) ?? "Local";
    const isWorking = isThreadWorking(thread);
    const isSettled = thread.settledOverride === "settled";
    const isSnoozed = effectiveSnoozed(thread, { now: nowIso });
    const activityCandidates = [
      thread.latestRun?.completedAt,
      thread.latestRun?.startedAt,
      thread.latestRun?.requestedAt,
      thread.latestUserMessageAt,
      thread.updatedAt,
      thread.createdAt,
    ];
    let updatedMs = 0;
    for (const candidate of activityCandidates) {
      if (!candidate) continue;
      const parsed = Date.parse(candidate);
      if (Number.isFinite(parsed) && parsed > updatedMs) {
        updatedMs = parsed;
      }
    }
    if (updatedMs === 0) updatedMs = nowMs;
    const ageHours = Math.max(0, (nowMs - updatedMs) / 3_600_000);

    if ((isSettled || isSnoozed) && nowMs - updatedMs > SEVEN_DAYS_MS) {
      continue;
    }

    const openPrCount = thread.pullRequests.filter((pr) => pr.snapshot?.state === "open").length;
    const isAuto = isAutomatedThread(thread);
    const lastVisitedAt = resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      threadLastVisitedAtById[key],
    );
    const { isError, needsInput, isUnseenDone, isNeverVisitedDone, needsAttention } =
      classifyThreadAttention(thread, lastVisitedAt);
    const column: "running" | "confirm" | "viewed" | "archived" =
      isSettled || isSnoozed
        ? "archived"
        : isWorking
          ? "running"
          : needsAttention
            ? "confirm"
            : "viewed";

    enrichedThreads.push({
      key,
      thread,
      projectTitle: pEntry?.project.title ?? tk(lang, "Tanpa proyek", "Uncategorized"),
      projectColor: pEntry?.color ?? hashColor(String(thread.projectId)),
      workspaceRoot: pEntry?.project.workspaceRoot ?? null,
      hostLabel,
      shortHost: shortenHost(hostLabel),
      isWorking,
      isSettled,
      isSnoozed,
      isAuto,
      isUnseenDone,
      isNeverVisitedDone,
      needsInput,
      isError,
      openPrCount,
      updatedMs,
      ageHours,
      column,
    });
  }

  const comparePinnedThenRecent = (a: EnrichedThread, b: EnrichedThread) => {
    const pinDiff = Number(b.thread.pinnedAt !== null) - Number(a.thread.pinnedAt !== null);
    if (pinDiff !== 0) return pinDiff;
    return b.updatedMs - a.updatedMs;
  };

  enrichedThreads.sort(comparePinnedThenRecent);

  const runningSignature = enrichedThreads
    .filter((t) => t.column === "running")
    .map((t) => t.key)
    .join("|");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fires fallback toastManager notification only when native T3 in-app notifications are off so completions never double-toast
  useEffect(() => {
    const currentRunning = new Set(runningSignature ? runningSignature.split("|") : []);
    const nativeInAppHandlesIt =
      getClientSettings().inAppNotificationsEnabled &&
      document.visibilityState === "visible" &&
      document.hasFocus();
    if (prevRunningRef.current !== null && prefs.notifyOnReview && !nativeInAppHandlesIt) {
      for (const prevKey of prevRunningRef.current) {
        if (!currentRunning.has(prevKey)) {
          const item = enrichedThreads.find((t) => t.key === prevKey);
          if (item && item.column === "confirm") {
            const openCompletedModal = () => {
              setAddingTodo(false);
              setPreviewKey(item.key);
            };
            const toastId = toastManager.add({
              type: item.isError ? "error" : "info",
              title: item.isError
                ? tk(lang, "Thread berhenti karena error", "Thread failed")
                : tk(lang, "Selesai, menunggu tinjauan", "Completed, ready for review"),
              description: `${item.projectTitle}: ${item.thread.title}`,
              data: {
                hideCopyButton: true,
                onCardClick: () => {
                  toastManager.close(toastId);
                  openCompletedModal();
                },
              },
              actionProps: {
                children: tk(lang, "Lihat", "View"),
                onClick: () => {
                  toastManager.close(toastId);
                  openCompletedModal();
                },
              },
            });
            playSoftNotificationTone();
          }
        }
      }
    }
    prevRunningRef.current = currentRunning;
  }, [runningSignature, prefs.notifyOnReview, enrichedThreads, lang]);

  const visibleCollectionList = filterVisibleCollections(collections);
  const activeCollection =
    visibleCollectionList.find((c) => c.id === prefs.collectionFilter) ?? null;

  const q = search.trim().toLowerCase();
  const colKeys = activeCollection ? new Set(activeCollection.threadKeys) : null;
  const filteredThreads = enrichedThreads.filter((item) => {
    if (prefs.scope === "human" && item.isAuto) return false;
    if (prefs.scope === "auto" && !item.isAuto) return false;
    if (prefs.envFilter !== "ALL" && item.thread.environmentId !== prefs.envFilter) return false;
    if (
      activeProjectFilterSet.size > 0 &&
      !activeProjectFilterSet.has(`${item.thread.environmentId}:${item.thread.projectId}`)
    ) {
      return false;
    }
    if (colKeys && !colKeys.has(item.key)) return false;
    if (q) {
      const prText = item.thread.pullRequests.map((p) => `#${p.number}`).join(" ");
      const hay =
        `${item.thread.title} ${item.projectTitle} ${item.hostLabel} ${item.thread.branch ?? ""} ${prText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredTodos = filterVisibleTodos(todos).filter((todo) => {
    if (prefs.envFilter !== "ALL" && todo.environmentId !== prefs.envFilter) return false;
    if (
      activeProjectFilterSet.size > 0 &&
      !activeProjectFilterSet.has(`${todo.environmentId}:${todo.projectId}`)
    ) {
      return false;
    }
    if (q && !`${todo.title} ${todo.prompt} ${todo.projectTitle}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const runningItems = filteredThreads
    .filter((t) => t.column === "running")
    .sort(comparePinnedThenRecent);
  const confirmItems = filteredThreads
    .filter((t) => t.column === "confirm")
    .sort(comparePinnedThenRecent);
  const viewedItems = filteredThreads
    .filter(
      (t) =>
        t.column === "viewed" &&
        (!prefs.hideStale48h ||
          t.ageHours <= 48 ||
          t.openPrCount > 0 ||
          t.thread.pinnedAt !== null),
    )
    .sort(comparePinnedThenRecent);
  const archivedItems = filteredThreads
    .filter((t) => t.column === "archived")
    .sort(comparePinnedThenRecent);
  const stale3dCandidates = viewedItems.filter(
    (t) => t.ageHours > 72 && t.thread.pinnedAt === null && t.openPrCount === 0,
  );

  const openThread = (thread: EnvironmentThreadShell) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  };

  const handleRenameThread = async (item: EnrichedThread, rawTitle: string): Promise<boolean> => {
    const trimmed = rawTitle.trim();
    if (!trimmed) {
      toastManager.add({
        type: "warning",
        title: tk(lang, "Judul thread tidak boleh kosong", "Thread title cannot be empty"),
      });
      return false;
    }
    if (trimmed === item.thread.title.trim()) {
      return true;
    }
    const result = await updateThreadMetadata({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id, title: trimmed },
    });
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal mengubah nama", "Rename failed"),
        description: tk(
          lang,
          "Periksa koneksi host lalu coba lagi",
          "Check host connection and try again",
        ),
      });
      return false;
    }
    return true;
  };

  const startCardRename = (key: string) => {
    cardRenameHandledRef.current = false;
    setEditingThreadKey(key);
  };

  const cancelCardRename = () => {
    cardRenameHandledRef.current = true;
    setEditingThreadKey(null);
  };

  const commitCardRename = (item: EnrichedThread, rawTitle: string) => {
    if (cardRenameHandledRef.current) return;
    cardRenameHandledRef.current = true;
    setEditingThreadKey(null);
    void handleRenameThread(item, rawTitle);
  };

  const handleMarkThreadViewed = (item: EnrichedThread) => {
    const visitedAt = nowIsoString();
    useUiStateStore.getState().markThreadVisited(item.key, visitedAt);
    void visitThreadCommand({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id, visitedAt },
    });
  };

  const handleMarkThreadUnread = (item: EnrichedThread) => {
    void markThreadUnreadCommand({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id },
    });
  };

  const handleSettle = (item: EnrichedThread) => {
    void threadActions.settleThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
  };

  const handleUnsettle = (item: EnrichedThread) => {
    if (item.isSnoozed) {
      void threadActions.unsnoozeThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
    } else {
      void threadActions.unsettleThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
    }
  };

  const handleDeleteThread = async (item: EnrichedThread) => {
    const ref = scopeThreadRef(item.thread.environmentId, item.thread.id);
    const title = item.thread.title || tk(lang, "thread ini", "this thread");
    const promptText = [
      tk(lang, `Hapus thread "${title}"?`, `Delete thread "${title}"?`),
      tk(
        lang,
        "Riwayat percakapan thread ini akan dihapus permanen.",
        "This permanently clears its conversation history.",
      ),
    ].join("\n");
    const dialogResult = requestConfirmDialog(promptText, { variant: "destructive" });
    const confirmed = dialogResult
      ? await dialogResult
      : typeof window !== "undefined"
        ? window.confirm(promptText)
        : false;
    if (!confirmed) return;
    const result = await deleteThreadCommand({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id },
    });
    if (result._tag === "Success") {
      releaseComposerDraftUploads(ref);
      useComposerDraftStore.getState().clearDraftThread(ref);
      setPreviewKey((cur) => (cur === item.key ? null : cur));
      setSelectedKeys((cur) => {
        if (!cur.has(item.key)) return cur;
        const next = new Set(cur);
        next.delete(item.key);
        return next;
      });
      if (threadPipelinesRef.current[item.key]) {
        const nextPipelines = { ...threadPipelinesRef.current };
        delete nextPipelines[item.key];
        threadPipelinesRef.current = nextPipelines;
        setThreadPipelines(nextPipelines);
        saveThreadPipelines(nextPipelines);
      }
      if (threadSchedulesRef.current[item.key]) {
        const nextSchedules = { ...threadSchedulesRef.current };
        delete nextSchedules[item.key];
        threadSchedulesRef.current = nextSchedules;
        setThreadSchedules(nextSchedules);
        saveThreadSchedules(nextSchedules);
      }
      if (collectionsRef.current.some((c) => c.threadKeys.includes(item.key))) {
        const nowIso = nowIsoString();
        const nextCols = collectionsRef.current.map((c) =>
          c.threadKeys.includes(item.key)
            ? {
                ...c,
                threadKeys: c.threadKeys.filter((k) => k !== item.key),
                updatedAt: nowIso,
              }
            : c,
        );
        collectionsRef.current = nextCols;
        setCollections(nextCols);
        saveKanbanCollections(nextCols);
      }
      scheduleBacklogSync();
      toastManager.add({
        type: "success",
        title: tk(lang, "Thread dihapus permanen", "Thread deleted permanently"),
      });
    } else if (!isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal menghapus thread", "Could not delete thread"),
        description: thrownErrorMessage(error, m),
      });
    }
  };

  const handleTogglePin = (item: EnrichedThread) => {
    const ref = scopeThreadRef(item.thread.environmentId, item.thread.id);
    if (item.thread.pinnedAt !== null) {
      void threadActions.unpinThread(ref);
    } else {
      void threadActions.pinThread(ref);
    }
  };

  const handleBatchSettleStale = async () => {
    if (stale3dCandidates.length === 0) return;
    const count = stale3dCandidates.length;
    await Promise.all(
      stale3dCandidates.map(async (item) => {
        await threadActions.settleThread(scopeThreadRef(item.thread.environmentId, item.thread.id));
      }),
    );
    toastManager.add({
      type: "success",
      title: tk(
        lang,
        `Mengarsipkan ${count} thread >3 hari`,
        `Archived ${count} threads older than 3 days`,
      ),
    });
  };

  const handleBatchSelected = async () => {
    const targets = filteredThreads.filter((t) => selectedKeys.has(t.key));
    if (targets.length === 0) return;
    await Promise.all(
      targets.map(async (item) => {
        const ref = scopeThreadRef(item.thread.environmentId, item.thread.id);
        await threadActions.settleThread(ref);
      }),
    );
    setSelectedKeys(new Set());
    toastManager.add({
      type: "success",
      title: tk(
        lang,
        `Mengarsipkan ${targets.length} thread`,
        `Archived ${targets.length} threads`,
      ),
    });
  };

  const resolveDirectDispatchModel = (
    environmentId: EnvironmentId,
    project: EnvironmentProject | null,
    explicit: ModelSelection | null | undefined,
  ): ModelSelection | null => {
    const serverConfig = appAtomRegistry.get(environmentServerConfigsAtom).get(environmentId);
    const providers = serverConfig?.providers ?? [];
    const entries = deriveProviderInstanceEntries(providers);

    const isValidOnEnv = (sel: ModelSelection | null | undefined): sel is ModelSelection => {
      if (!sel || !sel.model) return false;
      if (entries.length === 0) return true;
      return entries.some(
        (e) =>
          e.instanceId === sel.instanceId &&
          (e.enabled || isProviderInstancePickerReady(e)) &&
          e.models.some((m) => m.slug === sel.model),
      );
    };

    if (isValidOnEnv(explicit)) return explicit;
    const saved = loadLastKanbanModel(environmentId);
    if (isValidOnEnv(saved)) return saved;

    const settings = serverConfig?.settings ?? DEFAULT_SERVER_SETTINGS;
    const projSettings = resolveProjectSettings(settings, project?.id ?? null, project);
    if (isValidOnEnv(projSettings.settings.defaultModelSelection)) {
      return projSettings.settings.defaultModelSelection;
    }

    const fallback = resolveProjectDefaultProviderModelSelection(
      providers,
      settings,
      project?.id ?? null,
    );
    if (isValidOnEnv(fallback)) return fallback;

    const firstReady = entries.find(
      (e) => (isProviderInstancePickerReady(e) || e.enabled) && e.models.length > 0,
    );
    if (firstReady) {
      const m = firstReady.models.find((x) => x.isDefault) ?? firstReady.models[0];
      if (m) return createModelSelection(firstReady.instanceId, m.slug);
    }
    return explicit ?? saved ?? null;
  };

  const dispatchDirectKanbanThread = async (input: {
    readonly environmentId: EnvironmentId;
    readonly projectId: ProjectId;
    readonly project: EnvironmentProject | null;
    readonly projectTitle: string;
    readonly title: string;
    readonly prompt: string;
    readonly modelSelection?: ModelSelection | null | undefined;
    readonly interactionMode?: "plan" | "default" | undefined;
    readonly attachments?: readonly KanbanStagedAttachment[] | undefined;
    readonly useWorktree?: boolean | undefined;
    readonly pipeline?: KanbanTaskPipeline | null | undefined;
  }): Promise<ReturnType<typeof newThreadId> | null> => {
    const attachments = input.attachments ?? [];
    const modelSelection = resolveDirectDispatchModel(
      input.environmentId,
      input.project,
      input.modelSelection,
    );
    if (!modelSelection) {
      revokeKanbanAttachments(attachments);
      toastManager.add({
        type: "error",
        title: tk(lang, "Tidak ada model tersedia di host ini", "No model available on this host"),
        description: tk(
          lang,
          "Periksa koneksi host atau pilih model secara manual",
          "Check host connection or select a model manually",
        ),
      });
      return null;
    }

    const serverConfig = appAtomRegistry.get(environmentServerConfigsAtom).get(input.environmentId);
    const settings = serverConfig?.settings ?? DEFAULT_SERVER_SETTINGS;
    const runtimeMode =
      resolveProjectSettings(settings, input.project?.id ?? null, input.project).settings
        .defaultRuntimeMode ?? DEFAULT_RUNTIME_MODE;
    const interactionMode = input.interactionMode ?? DEFAULT_INTERACTION_MODE;

    const threadId = newThreadId();
    const createdAt = nowIsoString();
    const cleanTitle = input.title.trim().slice(0, 80) || tk(lang, "Tugas Kanban", "Kanban task");
    const prepareWorktree =
      input.useWorktree && input.project?.workspaceRoot
        ? {
            prepareWorktree: {
              projectCwd: input.project.workspaceRoot,
              baseBranch: "HEAD",
            },
            runSetupScript: true,
          }
        : {};

    try {
      const uploadedAttachments = await uploadKanbanAttachmentsForTurn(
        input.environmentId,
        attachments,
        lang,
      );
      const result = await startThreadTurn({
        environmentId: input.environmentId,
        input: {
          threadId,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: input.prompt.trim() || cleanTitle,
            attachments: uploadedAttachments,
          },
          modelSelection,
          titleSeed: cleanTitle,
          runtimeMode,
          interactionMode,
          dispatchMode: "queue",
          bootstrap: {
            createThread: {
              projectId: input.projectId,
              title: cleanTitle,
              modelSelection,
              runtimeMode,
              interactionMode,
              branch: null,
              worktreePath: null,
              createdAt,
            },
            ...prepareWorktree,
          },
          createdAt,
        },
      });
      if (result._tag === "Failure") {
        toastManager.add({
          type: "error",
          title: tk(lang, "Gagal menjalankan tugas", "Failed to start task"),
          description: tk(
            lang,
            `Tidak bisa mengirim ke "${input.projectTitle}". Pastikan host terhubung.`,
            `Could not send to "${input.projectTitle}". Verify the host is connected.`,
          ),
        });
        return null;
      }
      for (const att of attachments) {
        if (att.type === "image" && att.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(att.previewUrl);
        }
      }
      if (input.pipeline) {
        const key = scopedThreadKey(scopeThreadRef(input.environmentId, threadId));
        setThreadPipelineEntry(key, {
          ...input.pipeline,
          stages: {
            ...input.pipeline.stages,
            [input.pipeline.activeStage]: {
              ...input.pipeline.stages[input.pipeline.activeStage],
              modelSelection,
              interactionMode,
            },
          },
        });
      }
      return threadId;
    } catch (err) {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal unggah atau kirim", "Upload or dispatch failed"),
        description:
          err instanceof Error
            ? err.message
            : tk(lang, "Silakan coba lagi", "Please try again"),
      });
      return null;
    }
  };

  const handleQueueNewTask = (payload: NewTaskDraftPayload) => {
    const title =
      payload.title ||
      (payload.attachments.length > 0
        ? tk(
            lang,
            `Lampiran: ${payload.attachments[0]!.name}`,
            `Attachment: ${payload.attachments[0]!.name}`,
          )
        : payload.prompt.slice(0, 48));
    if (!title) return;
    const proj = projectMap.get(payload.projectKey) ?? activeProjects[0];
    if (!proj) {
      revokeKanbanAttachments(payload.attachments);
      toastManager.add({
        type: "error",
        title: tk(
          lang,
          "Tambahkan minimal satu proyek di T3 terlebih dahulu",
          "Add at least one project in T3 first",
        ),
      });
      return;
    }
    const now = nowIsoString();
    const item: KanbanTodoItem = {
      id: createKanbanId("todo"),
      title,
      prompt: payload.prompt || title,
      environmentId: proj.project.environmentId,
      projectId: proj.project.id,
      projectTitle: proj.project.title,
      hostLabel: proj.hostLabel,
      priority: payload.priority,
      modelSelection: payload.modelSelection,
      useWorktree: payload.useWorktree === true,
      ...(payload.startDate ? { startDate: payload.startDate } : {}),
      ...(payload.dueDate ? { dueDate: payload.dueDate } : {}),
      ...(payload.pipeline ? { pipeline: payload.pipeline } : {}),
      createdAt: now,
      updatedAt: now,
    };
    if (payload.attachments.length > 0) {
      setQueuedTodoAttachments(item.id, payload.attachments);
    }
    const next = [item, ...todos];
    todosRef.current = next;
    setTodos(next);
    saveKanbanTodos(next);
    scheduleBacklogSync();
    setAddingTodo(false);
    updatePrefs({ showTodoColumn: true });
    toastManager.add({
      type: "success",
      title: tk(
        lang,
        `Ditambahkan ke Todo: ${title.slice(0, 24)}`,
        `Queued in Todo: ${title.slice(0, 24)}`,
      ),
    });
  };

  const handleUpdateTodo = (id: string, patch: KanbanTodoEditPatch) => {
    const now = nowIsoString();
    const next = todos.map((t) => {
      if (t.id !== id) return t;
      let nextPipeline = t.pipeline ?? null;
      if (patch.direct !== undefined) {
        if (patch.direct) {
          nextPipeline = nextPipeline
            ? { ...nextPipeline, direct: true, updatedAt: now }
            : buildPipelineFromDefaults(pipelineDefaultsRef.current, patch.prompt, now, true);
        } else if (nextPipeline) {
          nextPipeline = { ...nextPipeline, direct: false, updatedAt: now };
        }
      }
      return {
        ...t,
        title: patch.title,
        prompt: patch.prompt,
        priority: patch.priority,
        useWorktree: patch.useWorktree,
        ...(patch.environmentId ? { environmentId: patch.environmentId } : {}),
        ...(patch.projectId ? { projectId: patch.projectId } : {}),
        ...(patch.projectTitle ? { projectTitle: patch.projectTitle } : {}),
        ...(patch.startDate ? { startDate: patch.startDate } : { startDate: undefined }),
        ...(patch.dueDate ? { dueDate: patch.dueDate } : { dueDate: undefined }),
        pipeline: nextPipeline,
        updatedAt: now,
      };
    });
    todosRef.current = next;
    setTodos(next);
    saveKanbanTodos(next);
    scheduleBacklogSync();
  };

  const handleUpdateTodoSchedule = (
    todoId: string,
    nextDates: { readonly startDate?: string | undefined; readonly dueDate?: string | undefined },
  ) => {
    const now = nowIsoString();
    const next = todosRef.current.map((t) =>
      t.id === todoId
        ? {
            ...t,
            startDate: nextDates.startDate || undefined,
            dueDate: nextDates.dueDate || undefined,
            updatedAt: now,
          }
        : t,
    );
    todosRef.current = next;
    setTodos(next);
    saveKanbanTodos(next);
    scheduleBacklogSync();
  };

  const handleUpdateThreadSchedule = (
    threadKey: string,
    nextDates: { readonly startDate?: string | undefined; readonly dueDate?: string | undefined },
  ) => {
    const entry: KanbanTaskSchedule = {
      ...(nextDates.startDate ? { startDate: nextDates.startDate } : {}),
      ...(nextDates.dueDate ? { dueDate: nextDates.dueDate } : {}),
      updatedAt: nowIsoString(),
    };
    const nextMap = {
      ...threadSchedulesRef.current,
      [threadKey]: entry,
    };
    threadSchedulesRef.current = nextMap;
    setThreadSchedules(nextMap);
    saveThreadSchedules(nextMap);
    scheduleBacklogSync();
  };

  const handleLaunchNewTaskNow = async (payload: NewTaskDraftPayload) => {
    const proj = projectMap.get(payload.projectKey) ?? activeProjects[0];
    if (!proj) {
      revokeKanbanAttachments(payload.attachments);
      toastManager.add({
        type: "error",
        title: tk(
          lang,
          "Tambahkan minimal satu proyek di T3 terlebih dahulu",
          "Add at least one project in T3 first",
        ),
      });
      return;
    }
    const cleanTitle =
      payload.title ||
      (payload.attachments.length > 0
        ? tk(
            lang,
            `Lampiran: ${payload.attachments[0]!.name}`,
            `Attachment: ${payload.attachments[0]!.name}`,
          )
        : payload.prompt.slice(0, 48));
    const prompt =
      payload.prompt && payload.title && payload.prompt !== payload.title
        ? `${payload.title}\n\n${payload.prompt}`
        : payload.prompt ||
          payload.title ||
          tk(
            lang,
            "Silakan periksa gambar atau file terlampir.",
            "Please review the attached image or file.",
          );
    setAddingTodo(false);
    const pipeline = payload.pipeline ?? null;
    const firstStage = pipeline
      ? getFirstEnabledStage(pipeline.stages, pipelineDefaultsRef.current.columns)
      : null;
    const stageCfg = pipeline && firstStage ? pipeline.stages[firstStage] : null;
    const stageBot = stageCfg ? findThreebotBot(stageCfg.botSlug) : null;
    const firstColumnMeta = firstStage ? findColumnMeta(pipelineDefaultsRef.current, firstStage) : null;
    const finalPrompt =
      pipeline && firstStage
        ? buildStagePrompt({
            stage: firstStage,
            isInitialTurn: true,
            basePrompt: prompt,
            bot: stageBot,
            botNameFallback: stageCfg?.botName,
            columnMeta: firstColumnMeta,
            extraSkills: resolveExtraSkillsForColumn(firstStage),
            lang,
          })
        : prompt;
    const createdThreadId = await dispatchDirectKanbanThread({
      environmentId: proj.project.environmentId,
      projectId: proj.project.id,
      project: proj.project,
      projectTitle: proj.project.title,
      title: cleanTitle,
      prompt: finalPrompt,
      modelSelection: stageCfg?.modelSelection ?? payload.modelSelection,
      interactionMode: firstStage === "plan" ? "plan" : stageCfg?.interactionMode,
      attachments: payload.attachments,
      useWorktree: payload.useWorktree,
      pipeline: pipeline && firstStage ? { ...pipeline, activeStage: firstStage } : null,
    });
    if (createdThreadId) {
      if (payload.startDate || payload.dueDate) {
        handleUpdateThreadSchedule(`${proj.project.environmentId}:${createdThreadId}`, {
          startDate: payload.startDate,
          dueDate: payload.dueDate,
        });
      }
      toastManager.add({
        type: "success",
        title: tk(
          lang,
          `Dijalankan: ${cleanTitle.slice(0, 24)}`,
          `Dispatched: ${cleanTitle.slice(0, 24)}`,
        ),
        description: payload.useWorktree
          ? tk(
              lang,
              `${proj.project.title}: Menyiapkan worktree terpisah`,
              `${proj.project.title}: Preparing isolated worktree`,
            )
          : tk(
              lang,
              `${proj.project.title}: Dipindahkan ke Berjalan`,
              `${proj.project.title}: Moved to Running`,
            ),
      });
    }
  };

  const removeTodoById = (id: string) => {
    deleteQueuedTodoAttachments(id);
    const now = nowIsoString();
    const next = activeSyncAnchor
      ? todosRef.current.map((t) => (t.id === id ? { ...t, updatedAt: now, deletedAt: now } : t))
      : todosRef.current.filter((t) => t.id !== id);
    todosRef.current = next;
    setTodos(next);
    saveKanbanTodos(next);
    scheduleBacklogSync();
  };

  const handleDeleteTodo = async (id: string): Promise<boolean> => {
    const target = todosRef.current.find((t) => t.id === id);
    const title = target?.title || tk(lang, "todo ini", "this todo");
    const promptText = [
      tk(lang, `Hapus todo "${title}"?`, `Delete todo "${title}"?`),
      tk(
        lang,
        "Tugas ini akan dihapus dari daftar Todo.",
        "This task will be removed from the Todo list.",
      ),
    ].join("\n");
    const dialogResult = requestConfirmDialog(promptText, { variant: "destructive" });
    const confirmed = dialogResult
      ? await dialogResult
      : typeof window !== "undefined"
        ? window.confirm(promptText)
        : false;
    if (!confirmed) return false;
    removeTodoById(id);
    toastManager.add({
      type: "success",
      title: tk(lang, "Todo dihapus", "Todo deleted"),
    });
    return true;
  };

  const handleLaunchTodo = async (todo: KanbanTodoItem, targetStage?: PipelineStageId) => {
    const queuedAtts = takeQueuedTodoAttachments(todo.id);
    const proj = projectMap.get(`${todo.environmentId}:${todo.projectId}`) ?? null;
    const basePipeline =
      todo.pipeline ??
      (targetStage
        ? buildPipelineFromDefaults(pipelineDefaultsRef.current, todo.prompt, nowIsoString())
        : null);
    const orderedCols = getOrderedStageColumns(pipelineDefaultsRef.current);
    const activeStage =
      targetStage ?? (basePipeline ? getFirstEnabledStage(basePipeline.stages, orderedCols) : null);
    const defaultStageCfg = activeStage ? pipelineDefaultsRef.current.stages[activeStage] : undefined;
    const baseStageCfg = activeStage ? basePipeline?.stages[activeStage] : undefined;
    const stageCfg = basePipeline && activeStage
      ? {
          enabled: true,
          botSlug: baseStageCfg?.botSlug ?? defaultStageCfg?.botSlug ?? null,
          botName: baseStageCfg?.botName ?? defaultStageCfg?.botName ?? null,
          modelSelection: baseStageCfg?.modelSelection ?? defaultStageCfg?.modelSelection ?? null,
          interactionMode:
            activeStage === "plan"
              ? ("plan" as const)
              : baseStageCfg?.interactionMode ??
                defaultStageCfg?.interactionMode ??
                stageDefaultInteractionMode(activeStage),
        }
      : null;
    const stageBot = stageCfg ? findThreebotBot(stageCfg.botSlug) : null;
    const columnMeta = activeStage ? findColumnMeta(pipelineDefaultsRef.current, activeStage) : null;
    const finalPrompt =
      basePipeline && activeStage
        ? buildStagePrompt({
            stage: activeStage,
            isInitialTurn: true,
            basePrompt: todo.prompt,
            bot: stageBot,
            botNameFallback: stageCfg?.botName,
            columnMeta,
            extraSkills: resolveExtraSkillsForColumn(activeStage),
            lang,
          })
        : todo.prompt;
    const nextPipeline =
      basePipeline && activeStage && stageCfg
        ? {
            ...basePipeline,
            activeStage,
            stages: { ...basePipeline.stages, [activeStage]: stageCfg },
          }
        : null;
    const createdThreadId = await dispatchDirectKanbanThread({
      environmentId: todo.environmentId,
      projectId: todo.projectId,
      project: proj?.project ?? null,
      projectTitle: todo.projectTitle,
      title: todo.title,
      prompt: finalPrompt,
      modelSelection: stageCfg?.modelSelection ?? todo.modelSelection,
      interactionMode: stageCfg?.interactionMode,
      attachments: queuedAtts,
      useWorktree: todo.useWorktree,
      pipeline: nextPipeline,
    });
    if (createdThreadId) {
      if (todo.startDate || todo.dueDate) {
        handleUpdateThreadSchedule(`${todo.environmentId}:${createdThreadId}`, {
          startDate: todo.startDate,
          dueDate: todo.dueDate,
        });
      }
      const now = nowIsoString();
      const next = activeSyncAnchor
        ? todos.map((t) => (t.id === todo.id ? { ...t, updatedAt: now, deletedAt: now } : t))
        : todos.filter((t) => t.id !== todo.id);
      todosRef.current = next;
      setTodos(next);
      saveKanbanTodos(next);
      scheduleBacklogSync();
      toastManager.add({
        type: "success",
        title: tk(
          lang,
          `Dijalankan: ${todo.title.slice(0, 24)}`,
          `Dispatched: ${todo.title.slice(0, 24)}`,
        ),
        description: activeStage
          ? tk(
              lang,
              `${todo.projectTitle}: Tahap ${stageLabel(activeStage, lang, orderedCols)}${stageCfg?.botName ? ` (${stageCfg.botName})` : ""}`,
              `${todo.projectTitle}: Stage ${stageLabel(activeStage, lang, orderedCols)}${stageCfg?.botName ? ` (${stageCfg.botName})` : ""}`,
            )
          : todo.useWorktree
            ? tk(
                lang,
                `${todo.projectTitle}: Menyiapkan worktree terpisah`,
                `${todo.projectTitle}: Preparing isolated worktree`,
              )
            : tk(
                lang,
                `${todo.projectTitle}: Dipindahkan ke Berjalan`,
                `${todo.projectTitle}: Moved to Running`,
              ),
      });
    } else if (queuedAtts.length > 0) {
      setQueuedTodoAttachments(todo.id, queuedAtts);
    }
  };

  const handleAdvanceThreadStage = async (item: EnrichedThread, targetStage: PipelineStageId) => {
    const existingPipeline =
      threadPipelinesRef.current[item.key] ??
      buildPipelineFromDefaults(pipelineDefaultsRef.current, item.thread.title, nowIsoString());
    const colDefault = pipelineDefaultsRef.current.stages[targetStage];
    const existingStageCfg = existingPipeline.stages[targetStage];
    const stageCfg: PipelineStageConfig = {
      enabled: true,
      botSlug: existingStageCfg?.botSlug ?? colDefault?.botSlug ?? null,
      botName: existingStageCfg?.botName ?? colDefault?.botName ?? null,
      modelSelection: existingStageCfg?.modelSelection ?? colDefault?.modelSelection ?? null,
      interactionMode:
        targetStage === "plan"
          ? "plan"
          : existingStageCfg?.interactionMode ??
            colDefault?.interactionMode ??
            stageDefaultInteractionMode(targetStage),
    };
    const proj = projectMap.get(`${item.thread.environmentId}:${item.thread.projectId}`)?.project ?? null;
    const modelSelection = resolveDirectDispatchModel(
      item.thread.environmentId,
      proj,
      stageCfg.modelSelection ?? item.thread.modelSelection,
    );
    if (!modelSelection) {
      toastManager.add({
        type: "error",
        title: tk(lang, "Tidak ada model tersedia untuk tahap ini", "No model available for this stage"),
      });
      return;
    }

    const stageBot = findThreebotBot(stageCfg.botSlug);
    const columnMeta = findColumnMeta(pipelineDefaultsRef.current, targetStage);
    const promptText = buildStagePrompt({
      stage: targetStage,
      isInitialTurn: false,
      basePrompt: existingPipeline.basePrompt ?? item.thread.title,
      bot: stageBot,
      botNameFallback: stageCfg.botName,
      columnMeta,
      extraSkills: resolveExtraSkillsForColumn(targetStage),
      lang,
    });

    const completedSet = new Set<PipelineStageId>(existingPipeline.completedStages);
    if (existingPipeline.activeStage !== targetStage) {
      completedSet.add(existingPipeline.activeStage);
    }
    const nextPipeline: KanbanTaskPipeline = {
      ...existingPipeline,
      activeStage: targetStage,
      stages: {
        ...existingPipeline.stages,
        [targetStage]: { ...stageCfg, modelSelection },
      },
      completedStages: [...completedSet],
      reviewedAt: undefined,
      updatedAt: nowIsoString(),
    };
    setThreadPipelineEntry(item.key, nextPipeline);

    if (item.column === "archived") {
      handleUnsettle(item);
    }

    await setThreadModelSelection({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id, modelSelection },
    });
    await setThreadInteractionMode({
      environmentId: item.thread.environmentId,
      input: { threadId: item.thread.id, interactionMode: stageCfg.interactionMode },
    });

    const result = await startThreadTurn({
      environmentId: item.thread.environmentId,
      input: {
        threadId: item.thread.id,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: promptText,
          attachments: [],
        },
        modelSelection,
        runtimeMode: item.thread.runtimeMode ?? DEFAULT_RUNTIME_MODE,
        interactionMode: stageCfg.interactionMode,
        dispatchMode: "queue",
        createdAt: nowIsoString(),
      },
    });
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal menjalankan tahap berikutnya", "Failed to start next stage"),
      });
      return;
    }
    toastManager.add({
      type: "success",
      title: tk(
        lang,
        `Masuk ke ${stageLabel(targetStage, lang, pipelineDefaultsRef.current.columns)}`,
        `Moved to ${stageLabel(targetStage, lang, pipelineDefaultsRef.current.columns)}`,
      ),
      description: `${stageCfg.botName ? `${stageCfg.botName}: ` : ""}${modelSelection.model}`,
    });
  };

  const handleCreateCollection = () => {
    const name = colName.trim();
    if (!name) return;
    const nextCol: KanbanCollection = {
      id: createKanbanId("col"),
      name,
      color: COLLECTION_COLORS[visibleCollectionList.length % COLLECTION_COLORS.length]!,
      status: "in_progress",
      threadKeys: [],
      notes: "",
      updatedAt: nowIsoString(),
    };
    const next = [...collections, nextCol];
    collectionsRef.current = next;
    setCollections(next);
    saveKanbanCollections(next);
    scheduleBacklogSync();
    setColName("");
    setAddingCollection(false);
  };

  const handleToggleThreadInCollection = (colId: string, threadKey: string) => {
    const next = collections.map((c) => {
      if (c.id !== colId) return c;
      const has = c.threadKeys.includes(threadKey);
      return {
        ...c,
        threadKeys: has
          ? c.threadKeys.filter((k) => k !== threadKey)
          : [...c.threadKeys, threadKey],
        updatedAt: nowIsoString(),
      };
    });
    collectionsRef.current = next;
    setCollections(next);
    saveKanbanCollections(next);
    scheduleBacklogSync();
  };

  const handleCycleCollectionStatus = (colId: string) => {
    const order: readonly CollectionStatus[] = ["planned", "in_progress", "review", "done"];
    const next = collections.map((c) => {
      if (c.id !== colId) return c;
      const idx = order.indexOf(c.status);
      return {
        ...c,
        status: order[(idx + 1) % order.length]!,
        updatedAt: nowIsoString(),
      };
    });
    collectionsRef.current = next;
    setCollections(next);
    saveKanbanCollections(next);
    scheduleBacklogSync();
  };

  const handleDeleteCollection = (colId: string) => {
    const now = nowIsoString();
    const next = activeSyncAnchor
      ? collections.map((c) => (c.id === colId ? { ...c, updatedAt: now, deletedAt: now } : c))
      : collections.filter((c) => c.id !== colId);
    collectionsRef.current = next;
    setCollections(next);
    saveKanbanCollections(next);
    scheduleBacklogSync();
    if (prefs.collectionFilter === colId) {
      updatePrefs({ collectionFilter: "ALL" });
    }
  };

  const handleImportBacklog = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseBacklogFile(text);
      if (!parsed) {
        toastManager.add({
          type: "error",
          title: tk(lang, "File JSON backlog tidak valid", "Invalid backlog JSON file"),
        });
        return;
      }
      const mergedTodos = mergeSyncedRecords(todosRef.current, parsed.todos);
      const mergedCols = mergeSyncedRecords(collectionsRef.current, parsed.collections);
      todosRef.current = mergedTodos;
      collectionsRef.current = mergedCols;
      setTodos(mergedTodos);
      saveKanbanTodos(mergedTodos);
      setCollections(mergedCols);
      saveKanbanCollections(mergedCols);
      if (parsed.pipelineDefaults) {
        const mergedDefaults = mergePipelineDefaults(
          pipelineDefaultsRef.current,
          parsed.pipelineDefaults,
        );
        if (mergedDefaults) {
          pipelineDefaultsRef.current = mergedDefaults;
          setPipelineDefaults(mergedDefaults);
          savePipelineDefaults(mergedDefaults);
        }
      }
      if (parsed.threadPipelines) {
        const mergedPipelines = mergeThreadPipelines(
          threadPipelinesRef.current,
          parsed.threadPipelines,
        );
        threadPipelinesRef.current = mergedPipelines;
        setThreadPipelines(mergedPipelines);
        saveThreadPipelines(mergedPipelines);
      }
      if (parsed.threadSchedules) {
        const mergedSchedules = mergeThreadSchedules(
          threadSchedulesRef.current,
          parsed.threadSchedules,
        );
        threadSchedulesRef.current = mergedSchedules;
        setThreadSchedules(mergedSchedules);
        saveThreadSchedules(mergedSchedules);
      }
      scheduleBacklogSync();
      toastManager.add({
        type: "success",
        title: tk(
          lang,
          `Mengimpor ${filterVisibleTodos(parsed.todos).length} todo & ${filterVisibleCollections(parsed.collections).length} grup`,
          `Imported ${filterVisibleTodos(parsed.todos).length} todos & ${filterVisibleCollections(parsed.collections).length} tags`,
        ),
      });
    } catch {
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal membaca file impor", "Failed to read import file"),
      });
    }
  };

  const onDragStartThread = (e: DragEvent, item: EnrichedThread) => {
    e.dataTransfer.setData("application/x-t3k-kind", "thread");
    e.dataTransfer.setData("application/x-t3k-id", item.key);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragStartTodo = (e: DragEvent, todo: KanbanTodoItem) => {
    e.dataTransfer.setData("application/x-t3k-kind", "todo");
    e.dataTransfer.setData("application/x-t3k-id", todo.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDropColumn = (e: DragEvent, targetCol: BoardColumnId) => {
    e.preventDefault();
    setDragOverCol(null);
    const kind = e.dataTransfer.getData("application/x-t3k-kind");
    const id = e.dataTransfer.getData("application/x-t3k-id");
    if (!kind || !id) return;

    if (kind === "todo") {
      const todo = todos.find((t) => t.id === id);
      if (!todo) return;
      if (targetCol === "running") {
        void handleLaunchTodo(todo);
      } else if (targetCol === "viewed" && col4Mode === "archived") {
        removeTodoById(todo.id);
        toastManager.add({
          type: "success",
          title: tk(
            lang,
            `Selesai: ${todo.title.slice(0, 24)}`,
            `Checked off: ${todo.title.slice(0, 24)}`,
          ),
        });
      }
      return;
    }

    if (kind === "thread") {
      const item = enrichedThreads.find((t) => t.key === id);
      if (!item) return;
      if (targetCol === "viewed") {
        if (col4Mode === "archived" && item.column !== "archived") {
          handleSettle(item);
        } else if (item.column === "confirm") {
          handleMarkThreadViewed(item);
        }
      } else if (targetCol === "confirm") {
        if (item.column === "archived") {
          handleUnsettle(item);
        } else if (item.column === "viewed") {
          handleMarkThreadUnread(item);
        }
      }
    }
  };

  const envCounts = new Map<string, number>();
  for (const item of enrichedThreads) {
    if (item.column === "archived") continue;
    if (prefs.scope === "human" && item.isAuto) continue;
    if (prefs.scope === "auto" && !item.isAuto) continue;
    envCounts.set(item.thread.environmentId, (envCounts.get(item.thread.environmentId) ?? 0) + 1);
  }

  const projectSummariesMap = new Map<string, ProjectSummaryEntry>();
  for (const item of filteredThreads) {
    if (item.column === "archived") continue;
    const key = `${item.thread.environmentId}:${item.thread.projectId}`;
    let entry = projectSummariesMap.get(key);
    if (!entry) {
      entry = {
        key,
        title: item.projectTitle,
        shortHost: item.shortHost,
        color: item.projectColor,
        environmentId: item.thread.environmentId,
        projectId: item.thread.projectId,
        items: [],
      };
      projectSummariesMap.set(key, entry);
    }
    entry.items.push(item);
  }
  const projectSummaries = [...projectSummariesMap.values()].sort((a, b) => {
    const latestA = a.items.reduce((max, item) => Math.max(max, item.updatedMs), 0);
    const latestB = b.items.reduce((max, item) => Math.max(max, item.updatedMs), 0);
    return latestB - latestA;
  });

  const todoCounts = {
    all: filteredTodos.length,
    high: filteredTodos.filter((i) => i.priority === "high").length,
  };

  const visibleManualTodos = filteredTodos.filter((todo) => {
    if (prefs.todoCategory === "high") return todo.priority === "high";
    return true;
  });

  const col4Items = col4Mode === "archived" ? archivedItems : viewedItems;
  const orderedVisibleThreads = [...runningItems, ...confirmItems, ...col4Items];
  const previewItem = previewKey
    ? (enrichedThreads.find((t) => t.key === previewKey) ?? null)
    : null;
  const previewIndex = previewItem
    ? orderedVisibleThreads.findIndex((t) => t.key === previewItem.key)
    : -1;

  const stepPreview = (delta: number) => {
    if (orderedVisibleThreads.length === 0 || previewIndex < 0) return;
    const nextIdx =
      (previewIndex + delta + orderedVisibleThreads.length) % orderedVisibleThreads.length;
    const target = orderedVisibleThreads[nextIdx];
    if (target) setPreviewKey(target.key);
  };

  const selectThreadPreview = (key: string) => {
    setPreviewKey(key);
  };

  const handleSettleAndNext = (item: EnrichedThread) => {
    const remainingConfirm = confirmItems.filter((t) => t.key !== item.key);
    handleSettle(item);
    setPreviewKey(remainingConfirm[0]?.key ?? null);
  };

  const handleMarkViewedAndNext = (item: EnrichedThread) => {
    const remainingConfirm = confirmItems.filter((t) => t.key !== item.key);
    handleMarkThreadViewed(item);
    setPreviewKey(remainingConfirm[0]?.key ?? null);
  };

  const clearableConfirmItems = confirmItems.filter((t) => !t.isError && !t.needsInput);
  const handleMarkAllConfirmViewed = () => {
    if (clearableConfirmItems.length === 0) return;
    const visitedAt = nowIsoString();
    for (const item of clearableConfirmItems) {
      useUiStateStore.getState().markThreadVisited(item.key, visitedAt);
      void visitThreadCommand({
        environmentId: item.thread.environmentId,
        input: { threadId: item.thread.id, visitedAt },
      });
    }
    toastManager.add({
      type: "success",
      title: tk(
        lang,
        `Menandai ${clearableConfirmItems.length} thread selesai sebagai dibaca`,
        `Marked ${clearableConfirmItems.length} completed threads as viewed`,
      ),
    });
  };

  const handleToggleThreadPipelineDirect = (item: EnrichedThread) => {
    const existing = threadPipelinesRef.current[item.key];
    if (!existing) return;
    setThreadPipelineEntry(item.key, {
      ...existing,
      direct: !existing.direct,
    });
  };

  // Build compact fingerprint of direct-enabled thread run states for auto-advance
  const directWatcherFingerprint = enrichedThreads
    .filter((item) => threadPipelines[item.key]?.direct === true)
    .map((item) => {
      const p = threadPipelines[item.key]!;
      return `${item.key}|${p.activeStage}|${item.isWorking ? 1 : 0}|${item.isError ? 1 : 0}|${item.needsInput ? 1 : 0}|${item.thread.latestRun?.completedAt ?? ""}|${item.thread.latestRun?.status ?? ""}`;
    })
    .join(";");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- auto-advances Direct pipeline threads cleanly Execute -> Review -> Done
  useEffect(() => {
    if (!directWatcherFingerprint) return;
    for (const item of enrichedThreads) {
      const pipeline = threadPipelinesRef.current[item.key];
      if (!pipeline?.direct) continue;
      if (item.column === "archived") continue;
      const completedAt = item.thread.latestRun?.completedAt ?? null;
      const nextAction = shouldAutoAdvanceDirectStage({
        direct: pipeline.direct,
        activeStage: pipeline.activeStage,
        isWorking: item.isWorking,
        isError: item.isError,
        needsInput: item.needsInput,
        completedAt,
        runStatus: item.thread.latestRun?.status ?? null,
        columns: pipelineDefaultsRef.current.columns,
        stages: pipeline.stages,
      });
      if (!nextAction || !completedAt) continue;

      // Only trigger for runs that completed at or after this pipeline stage was set
      const completedMs = Date.parse(completedAt);
      const stageUpdatedMs = pipeline.updatedAt ? Date.parse(pipeline.updatedAt) : 0;
      if (!Number.isFinite(completedMs) || completedMs < (Number.isFinite(stageUpdatedMs) ? stageUpdatedMs : 0)) {
        continue;
      }

      const guardKey = `${pipeline.activeStage}:${completedAt}`;
      if (autoAdvancedRef.current.get(item.key) === guardKey) continue;
      autoAdvancedRef.current.set(item.key, guardKey);

      if (nextAction === "done") {
        if (pipeline.reviewedAt) {
          setThreadPipelineEntry(item.key, {
            ...pipeline,
            reviewedAt: undefined,
            updatedAt: nowIsoString(),
          });
        }
        toastManager.add({
          type: "success",
          title: tk(lang, "Direct selesai → Review", "Direct finished → Review"),
          description: item.thread.title,
        });
      } else {
        void handleAdvanceThreadStage(item, nextAction);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directWatcherFingerprint]);

  const handleMarkPipelineReviewed = (item: EnrichedThread) => {
    const now = nowIsoString();
    const existing =
      threadPipelinesRef.current[item.key] ??
      buildPipelineFromDefaults(pipelineDefaultsRef.current, item.thread.title, now);
    const orderedCols = getOrderedStageColumns(pipelineDefaultsRef.current);
    const fallbackStage =
      orderedCols.filter((c) => c.visible).at(-1)?.id ?? existing.activeStage;
    setThreadPipelineEntry(item.key, {
      ...existing,
      activeStage: threadPipelinesRef.current[item.key] ? existing.activeStage : fallbackStage,
      reviewedAt: now,
      updatedAt: now,
    });
    if (item.column === "archived") {
      handleUnsettle(item);
    }
    toastManager.add({
      type: "success",
      title: tk(lang, "Dipindahkan ke Done", "Moved to Done"),
      description: item.thread.title,
    });
  };

  const handleReopenPipelineReview = (item: EnrichedThread) => {
    const now = nowIsoString();
    const existing = threadPipelinesRef.current[item.key];
    if (existing) {
      setThreadPipelineEntry(item.key, {
        ...existing,
        reviewedAt: undefined,
        updatedAt: now,
      });
    }
    if (item.column === "archived") {
      handleUnsettle(item);
    }
  };

  const renderThreadCard = (
    item: EnrichedThread,
    pipelineStage?: PipelineStageId,
    options?: { readonly isReview?: boolean },
  ) => {
    const pipeline = threadPipelines[item.key] ?? null;
    const effectiveStage: PipelineStageId | null = pipeline?.activeStage ?? pipelineStage ?? null;
    const orderedCols = getOrderedStageColumns(pipelineDefaults);
    let stageBadge: ThreadCardStageBadge | undefined;
    if (options?.isReview) {
      const stageCfg = effectiveStage
        ? (pipeline?.stages[effectiveStage] ?? pipelineDefaults.stages[effectiveStage])
        : undefined;
      const colMeta = effectiveStage ? findColumnMeta(pipelineDefaults, effectiveStage) : undefined;
      stageBadge = {
        stage: effectiveStage ?? "code",
        label: tk(lang, "Review", "Review"),
        color: colMeta?.color,
        botName: stageCfg?.botName ?? null,
        direct: pipeline?.direct === true,
        nextLabel: tk(lang, "Selesai", "Done"),
        onAdvance: () => handleMarkPipelineReviewed(item),
      };
    } else if (effectiveStage && (pipeline || pipelineStage)) {
      const stageCfg = pipeline?.stages[effectiveStage] ?? pipelineDefaults.stages[effectiveStage];
      const colMeta = findColumnMeta(pipelineDefaults, effectiveStage);
      const nextStage: PipelineStageId | "done" | null = pipelineStage
        ? (getNextStageFromColumns(
            effectiveStage,
            orderedCols,
            pipeline?.stages ?? pipelineDefaults.stages,
          ) ?? "done")
        : null;
      stageBadge = {
        stage: effectiveStage,
        label: colMeta?.label ?? stageLabel(effectiveStage, lang, orderedCols),
        color: colMeta?.color,
        botName: stageCfg?.botName ?? null,
        direct: pipeline?.direct === true,
        ...(pipelineStage && nextStage
          ? {
              nextLabel:
                nextStage === "done"
                  ? tk(lang, "Selesai", "Done")
                  : stageLabel(nextStage, lang, orderedCols),
              onAdvance: () => {
                if (nextStage === "done") {
                  handleMarkPipelineReviewed(item);
                } else {
                  void handleAdvanceThreadStage(item, nextStage);
                }
              },
            }
          : {}),
      };
    }
    return (
      <KanbanThreadCard
        key={item.key}
        lang={lang}
        item={item}
        isSelected={previewKey === item.key}
        isEditing={editingThreadKey === item.key}
        collections={visibleCollectionList}
        tagMenuOpen={tagMenuThreadKey === item.key}
        stageBadge={stageBadge}
        schedule={threadSchedules[item.key]}
        onDragStart={onDragStartThread}
        onSelectPreview={(key) => {
          if (options?.isReview && !threadPipelinesRef.current[key]) {
            const now = nowIsoString();
            const base = buildPipelineFromDefaults(
              pipelineDefaultsRef.current,
              item.thread.title,
              now,
            );
            const lastStage =
              orderedCols.filter((c) => c.visible).at(-1)?.id ?? base.activeStage;
            setThreadPipelineEntry(key, {
              ...base,
              activeStage: lastStage,
              reviewedAt: undefined,
              updatedAt: now,
            });
          }
          selectThreadPreview(key);
        }}
        onOpenFull={(target) => {
          if (options?.isReview && !threadPipelinesRef.current[target.key]) {
            const now = nowIsoString();
            const base = buildPipelineFromDefaults(
              pipelineDefaultsRef.current,
              target.thread.title,
              now,
            );
            const lastStage =
              orderedCols.filter((c) => c.visible).at(-1)?.id ?? base.activeStage;
            setThreadPipelineEntry(target.key, {
              ...base,
              activeStage: lastStage,
              reviewedAt: undefined,
              updatedAt: now,
            });
          }
          openThread(target.thread);
        }}
        onSettle={handleSettle}
        onUnsettle={handleUnsettle}
        onDelete={(target) => void handleDeleteThread(target)}
        onStartRename={startCardRename}
        onCommitRename={commitCardRename}
        onCancelRename={cancelCardRename}
        onTogglePin={handleTogglePin}
        onToggleTagMenu={(key) => setTagMenuThreadKey((cur) => (cur === key ? null : key))}
        onCloseTagMenu={() => setTagMenuThreadKey(null)}
        onToggleCollection={handleToggleThreadInCollection}
      />
    );
  };

  const orderedPipelineColumns = getOrderedStageColumns(pipelineDefaults);
  const visiblePipelineColumns = orderedPipelineColumns.filter((c) => c.visible);
  const fallbackVisibleStageId = visiblePipelineColumns[0]?.id ?? "plan";
  const pipelineStageItems: Record<string, EnrichedThread[]> = {};
  for (const col of orderedPipelineColumns) {
    pipelineStageItems[col.id] = [];
  }
  const hiddenThreadCounts = new Map<string, number>();
  let hiddenPipelineThreadCount = 0;
  const pipelineReviewItems: EnrichedThread[] = [];
  const pipelineDoneItems: EnrichedThread[] = [];
  for (const item of [...runningItems, ...confirmItems, ...viewedItems, ...archivedItems]) {
    const pipeline = threadPipelines[item.key] ?? null;
    if (item.column === "archived" || (item.column === "viewed" && !pipeline)) {
      pipelineDoneItems.push(item);
      continue;
    }
    const rawStage: PipelineStageId =
      pipeline?.activeStage ?? (item.thread.interactionMode === "plan" ? "plan" : "code");
    const colMeta = orderedPipelineColumns.find((c) => c.id === rawStage);
    const effectiveStages = pipeline?.stages ?? pipelineDefaults.stages;
    const hasNextStage = colMeta
      ? getNextStageFromColumns(colMeta.id, orderedPipelineColumns, effectiveStages) !== null
      : false;
    const isFinished =
      !item.isWorking &&
      !item.isError &&
      !item.needsInput &&
      (item.thread.latestRun?.completedAt != null ||
        item.column === "confirm" ||
        item.column === "viewed");
    if (colMeta && !hasNextStage && isFinished) {
      const reviewedMs = pipeline?.reviewedAt ? Date.parse(pipeline.reviewedAt) : Number.NaN;
      const completedMs = item.thread.latestRun?.completedAt
        ? Date.parse(item.thread.latestRun.completedAt)
        : Number.NaN;
      const reviewedCurrentRun =
        Number.isFinite(reviewedMs) &&
        (!Number.isFinite(completedMs) || completedMs <= reviewedMs);
      if (reviewedCurrentRun) {
        pipelineDoneItems.push(item);
      } else {
        pipelineReviewItems.push(item);
      }
      continue;
    }
    if (!colMeta) {
      if (!pipelineStageItems[fallbackVisibleStageId]) {
        pipelineStageItems[fallbackVisibleStageId] = [];
      }
      pipelineStageItems[fallbackVisibleStageId]!.push(item);
      continue;
    }
    if (!colMeta.visible) {
      hiddenThreadCounts.set(colMeta.id, (hiddenThreadCounts.get(colMeta.id) ?? 0) + 1);
      hiddenPipelineThreadCount += 1;
    }
    if (!pipelineStageItems[colMeta.id]) pipelineStageItems[colMeta.id] = [];
    pipelineStageItems[colMeta.id]!.push(item);
  }

  const onDropPipelineColumn = (e: DragEvent, targetCol: PipelineColumnId) => {
    e.preventDefault();
    setPipelineDragOverCol(null);
    const kind = e.dataTransfer.getData("application/x-t3k-kind");
    const id = e.dataTransfer.getData("application/x-t3k-id");
    if (!kind || !id) return;

    const isStageCol = targetCol !== "todo" && targetCol !== "done";
    if (kind === "todo") {
      const todo = todos.find((t) => t.id === id);
      if (!todo) return;
      if (isStageCol) {
        void handleLaunchTodo(todo, targetCol);
      } else if (targetCol === "done") {
        removeTodoById(todo.id);
      }
      return;
    }

    if (kind === "thread") {
      const item = enrichedThreads.find((t) => t.key === id);
      if (!item) return;
      if (isStageCol) {
        const currentPipeline = threadPipelinesRef.current[item.key];
        if (!currentPipeline || currentPipeline.activeStage !== targetCol) {
          void handleAdvanceThreadStage(item, targetCol);
        }
      } else if (targetCol === "done") {
        if (pipelineDoneTab === "review") {
          handleReopenPipelineReview(item);
        } else if (pipelineDoneTab === "done") {
          handleMarkPipelineReviewed(item);
        } else {
          handleSettle(item);
        }
      }
    }
  };

  return (
    <SidebarInset className="flex h-dvh min-w-0 flex-col overflow-hidden">
      <KanbanHeaderBar
        lang={lang}
        prefs={prefs}
        updatePrefs={updatePrefs}
        search={search}
        setSearch={setSearch}
        searchInputRef={searchInputRef}
        environments={environments}
        envCounts={envCounts}
        activeProjects={activeProjects}
        collections={visibleCollectionList}
        addingCollection={addingCollection}
        setAddingCollection={setAddingCollection}
        colName={colName}
        setColName={setColName}
        onCreateCollection={handleCreateCollection}
        onCycleCollectionStatus={handleCycleCollectionStatus}
        onDeleteCollection={handleDeleteCollection}
        onOpenNewTask={() => setAddingTodo(true)}
        todoCollapsedCount={todoCounts.all}
        scheduledTasks={scopedScheduledTasks}
        onOpenScheduledTasks={() => handleOpenScheduledModal()}
        syncAnchors={syncAnchors}
        syncPhase={syncPhase}
        lastSyncedAt={lastSyncedAt}
        lastSyncError={lastSyncError}
        onSelectSyncAnchor={(projectKey) =>
          updatePrefs({
            backlogSyncProjectKey: projectKey,
            backlogSyncDisabled: projectKey === "",
          })
        }
        onSyncNow={() => void runBacklogSync(activeSyncAnchor, { writeIfChanged: true })}
        onExportBacklog={() =>
          downloadBacklogJson(
            todosRef.current,
            collectionsRef.current,
            pipelineDefaultsRef.current,
            threadPipelinesRef.current,
            threadSchedulesRef.current,
          )
        }
        onImportBacklog={(file) => void handleImportBacklog(file)}
        onOpenManagePipelineColumns={() => setManagingPipelineColumns(true)}
        hiddenPipelineThreadCount={hiddenPipelineThreadCount}
        terminalOpen={globalTerminalOpen}
        terminalActiveCount={globalTerminalActiveCount}
        onToggleTerminal={() => setGlobalTerminalOpen((v) => !v)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
        {prefs.view === "board" ? (
          <div
            className={cn(
              "grid min-h-0 min-w-0 flex-1 gap-4 overflow-x-auto p-4",
              prefs.focusMode
                ? "grid-cols-1 md:grid-cols-2"
                : prefs.showTodoColumn && prefs.showScheduledColumn
                  ? "grid-cols-[repeat(5,minmax(18rem,1fr))]"
                  : prefs.showTodoColumn || prefs.showScheduledColumn
                    ? "grid-cols-[repeat(4,minmax(18rem,1fr))]"
                    : "grid-cols-[repeat(3,minmax(18rem,1fr))]",
            )}
          >
            {/* Optional Scheduled column (default minimized) */}
            {!prefs.focusMode && prefs.showScheduledColumn ? (
              <KanbanScheduledColumn
                lang={lang}
                tasks={scopedScheduledTasks}
                onCollapse={() => updatePrefs({ showScheduledColumn: false })}
                onAddNew={() => handleOpenScheduledModal()}
                onEdit={(item) => handleOpenScheduledModal({ editKey: item.key })}
                onRunNow={(item) => void handleRunScheduledTaskNow(item)}
                onToggleEnabled={(item, enabled) => void handleSetScheduledTaskEnabled(item, enabled)}
              />
            ) : null}

            {/* Column 1: Todo queue */}
            {!prefs.focusMode && prefs.showTodoColumn ? (
              <KanbanTodoColumn
                lang={lang}
                dragActive={dragOverCol === "todo"}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol("todo");
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === "todo" ? null : cur))}
                onDrop={(e) => onDropColumn(e, "todo")}
                todoCategory={prefs.todoCategory}
                onChangeCategory={(category) => updatePrefs({ todoCategory: category })}
                totalTodoCount={todoCounts.all}
                highPriorityCount={todoCounts.high}
                visibleTodos={visibleManualTodos}
                pipelineColumns={pipelineDefaults.columns}
                projectOptions={todoProjectOptions}
                projectWorkspaceRoots={projectWorkspaceRoots}
                threebotSkills={allThreebotSkills}
                onOpenNewTask={() => setAddingTodo(true)}
                onCollapse={() => updatePrefs({ showTodoColumn: false })}
                onDragStartTodo={onDragStartTodo}
                onDeleteTodo={handleDeleteTodo}
                onUpdateTodo={handleUpdateTodo}
                onLaunchTodo={(todo) => void handleLaunchTodo(todo)}
              />
            ) : null}

            {/* Column 2: Running */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("running");
              }}
              onDragLeave={() => setDragOverCol((cur) => (cur === "running" ? null : cur))}
              onDrop={(e) => onDropColumn(e, "running")}
              className={cn(
                KANBAN_COLUMN_CLASS,
                "min-w-72",
                dragOverCol === "running" && "border-info ring-1 ring-info",
              )}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
                <span className="flex items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
                  <span aria-hidden="true" className="size-2 animate-status-pulse rounded-full bg-info" />
                  {tk(lang, "Berjalan", "Running")}
                  <Badge variant="info" size="sm" className="tabular-nums">
                    {runningItems.length}
                  </Badge>
                </span>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
                {runningItems.map((item) => renderThreadCard(item))}
                {runningItems.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground">
                    {tk(lang, "Tidak ada thread berjalan", "No running threads")}
                  </div>
                ) : null}
              </div>
            </section>

            {/* Column 3: Needs Review */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol("confirm");
              }}
              onDragLeave={() => setDragOverCol((cur) => (cur === "confirm" ? null : cur))}
              onDrop={(e) => onDropColumn(e, "confirm")}
              className={cn(
                KANBAN_COLUMN_CLASS,
                "min-w-72",
                dragOverCol === "confirm" && "border-success ring-1 ring-success",
              )}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
                <span className="flex items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
                  <CircleCheckIcon aria-hidden="true" className="size-3.5 text-success" />
                  {tk(lang, "Perlu Ditinjau", "Needs Review")}
                  <Badge variant="success" size="sm" className="tabular-nums">
                    {confirmItems.length}
                  </Badge>
                </span>
                {clearableConfirmItems.length > 0 ? (
                  <Button
                    size="xs"
                    variant="ghost-muted"
                    onClick={handleMarkAllConfirmViewed}
                    aria-label={tk(
                      lang,
                      "Tandai semua thread selesai (kecuali error & input) sebagai dibaca",
                      "Mark all completed threads (excluding errors & prompts) as viewed",
                    )}
                  >
                    <CheckCheckIcon aria-hidden="true" className="size-3" />
                    <span>{tk(lang, "Tandai dibaca", "Mark all read")}</span>
                  </Button>
                ) : null}
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
                {confirmItems.map((item) => renderThreadCard(item))}
                {confirmItems.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground">
                    {tk(lang, "Semua sudah ditinjau", "All caught up")}
                  </div>
                ) : null}
              </div>
            </section>

            {/* Column 4: Viewed / Archived (last 7 days) */}
            {!prefs.focusMode ? (
              <section
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol("viewed");
                }}
                onDragLeave={() => setDragOverCol((cur) => (cur === "viewed" ? null : cur))}
                onDrop={(e) => onDropColumn(e, "viewed")}
                className={cn(
                  KANBAN_COLUMN_CLASS,
                  "min-w-72",
                  dragOverCol === "viewed" && "border-ring ring-1 ring-ring",
                )}
              >
                <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
                  <ToggleGroup
                    aria-label={tk(lang, "Mode kolom akhir", "Completed column mode")}
                    variant="segmented"
                    size="segmented"
                    value={[col4Mode]}
                    onValueChange={(values) => {
                      const next = values[0];
                      if (next === "viewed" || next === "archived") setCol4Mode(next);
                    }}
                  >
                    <Toggle value="viewed" className={KANBAN_TOGGLE_SM_CLASS}>
                      <span>{tk(lang, "Dilihat", "Viewed")}</span>
                      <span className="tabular-nums opacity-70">{viewedItems.length}</span>
                    </Toggle>
                    <Toggle value="archived" className={KANBAN_TOGGLE_SM_CLASS}>
                      <span>{tk(lang, "Arsip", "Archived")}</span>
                      <span className="tabular-nums opacity-70">{archivedItems.length}</span>
                    </Toggle>
                  </ToggleGroup>
                  {col4Mode === "viewed" && stale3dCandidates.length > 0 ? (
                    <Button
                      size="xs"
                      variant="ghost-muted"
                      onClick={() => void handleBatchSettleStale()}
                    >
                      {tk(
                        lang,
                        `Arsip >3h (${stale3dCandidates.length})`,
                        `Archive >3d (${stale3dCandidates.length})`,
                      )}
                    </Button>
                  ) : null}
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
                  {col4Items.map((item) => renderThreadCard(item))}
                  {col4Items.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground">
                      <span>
                        {col4Mode === "viewed"
                          ? tk(lang, "Belum ada thread dilihat", "No viewed threads")
                          : tk(lang, "Tidak ada arsip 7 hari terakhir", "No archived threads in 7d")}
                      </span>
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}
          </div>
        ) : prefs.view === "pipeline" ? (
          <KanbanPipelineView
            lang={lang}
            defaultEnvironmentId={
              projectMap.get(defaultNewTaskProjectKey)?.project.environmentId ??
              activeProjects[0]?.project.environmentId ??
              null
            }
            bots={threebotBots}
            pipelineDefaults={pipelineDefaults}
            onUpdateStageDefault={updatePipelineStageDefault}
            onEditColumnPrompt={(stage) => setEditingPromptStageId(stage)}
            todoCategory={prefs.todoCategory}
            onChangeTodoCategory={(category) => updatePrefs({ todoCategory: category })}
            totalTodoCount={todoCounts.all}
            highPriorityCount={todoCounts.high}
            visibleTodos={visibleManualTodos}
            projectOptions={todoProjectOptions}
            projectWorkspaceRoots={projectWorkspaceRoots}
            threebotSkills={allThreebotSkills}
            showTodoColumn={prefs.showTodoColumn}
            onCollapseTodo={() => updatePrefs({ showTodoColumn: false })}
            scheduledColumn={
              prefs.showScheduledColumn ? (
                <KanbanScheduledColumn
                  lang={lang}
                  tasks={scopedScheduledTasks}
                  onCollapse={() => updatePrefs({ showScheduledColumn: false })}
                  onAddNew={() => handleOpenScheduledModal()}
                  onEdit={(item) => handleOpenScheduledModal({ editKey: item.key })}
                  onRunNow={(item) => void handleRunScheduledTaskNow(item)}
                  onToggleEnabled={(item, enabled) =>
                    void handleSetScheduledTaskEnabled(item, enabled)
                  }
                />
              ) : undefined
            }
            stageItems={pipelineStageItems}
            reviewItems={pipelineReviewItems}
            doneItems={pipelineDoneItems}
            doneTab={pipelineDoneTab}
            onChangeDoneTab={setPipelineDoneTab}
            dragOverCol={pipelineDragOverCol}
            onSetDragOverCol={setPipelineDragOverCol}
            onDropOnColumn={onDropPipelineColumn}
            onDragStartTodo={onDragStartTodo}
            onOpenNewTask={() => setAddingTodo(true)}
            onDeleteTodo={handleDeleteTodo}
            onUpdateTodo={handleUpdateTodo}
            onLaunchTodo={(todo) =>
              void handleLaunchTodo(
                todo,
                getFirstEnabledStage(pipelineDefaults.stages, pipelineDefaults.columns),
              )
            }
            renderCard={(item, stage) => renderThreadCard(item, stage)}
          />
        ) : prefs.view === "projects" ? (
          <KanbanProjectsView
            lang={lang}
            projectSummaries={projectSummaries}
            previewKey={previewKey}
            editingThreadKey={editingThreadKey}
            onNewThread={(projectRef) => void handleNewThread(projectRef)}
            onSelectPreview={selectThreadPreview}
            onOpenFull={(target) => openThread(target.thread)}
            onStartRename={startCardRename}
            onCommitRename={commitCardRename}
            onCancelRename={cancelCardRename}
          />
        ) : prefs.view === "gantt" ? (
          <KanbanGanttView
            lang={lang}
            todos={visibleManualTodos}
            threads={[...runningItems, ...confirmItems, ...viewedItems, ...archivedItems]}
            threadSchedules={threadSchedules}
            onUpdateTodoSchedule={handleUpdateTodoSchedule}
            onUpdateThreadSchedule={handleUpdateThreadSchedule}
            onSelectThread={selectThreadPreview}
            onEditTodo={(todo) => setEditingTodoId(todo.id)}
            onLaunchTodo={(todo) => void handleLaunchTodo(todo)}
            scheduledTasks={scopedScheduledTasks}
            onEditScheduledTask={(item) => handleOpenScheduledModal({ editKey: item.key })}
          />
        ) : (
          <KanbanListView
            lang={lang}
            items={[...runningItems, ...confirmItems, ...viewedItems].sort(comparePinnedThenRecent)}
            stale3dCandidates={stale3dCandidates}
            selectedKeys={selectedKeys}
            previewKey={previewKey}
            editingThreadKey={editingThreadKey}
            onSelectStale3d={() => setSelectedKeys(new Set(stale3dCandidates.map((t) => t.key)))}
            onBatchSettle={() => void handleBatchSelected()}
            onToggleSelectKey={(key) => {
              setSelectedKeys((prev) => {
                const next = new Set(prev);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next;
              });
            }}
            onSelectPreview={selectThreadPreview}
            onOpenFull={(target) => openThread(target.thread)}
            onStartRename={startCardRename}
            onCommitRename={commitCardRename}
            onCancelRename={cancelCardRename}
            onSettle={handleSettle}
          />
        )}

        {addingTodo ? (
          <KanbanNewTaskModal
            lang={lang}
            projectOptions={activeProjects.map((p) => ({
              key: p.key,
              environmentId: p.project.environmentId,
              projectId: p.project.id,
              projectTitle: p.project.title,
              workspaceRoot: p.project.workspaceRoot ?? null,
              shortHost: shortenHost(p.hostLabel),
              label: `${p.project.title} (${shortenHost(p.hostLabel)})`,
            }))}
            defaultProjectKey={defaultNewTaskProjectKey}
            threebotBots={threebotBots}
            threebotSkills={allThreebotSkills}
            pipelineDefaults={pipelineDefaults}
            onClose={() => setAddingTodo(false)}
            onQueueTask={handleQueueNewTask}
            onLaunchNow={(payload) => void handleLaunchNewTaskNow(payload)}
            onScheduleTask={(payload) => {
              setAddingTodo(false);
              handleOpenScheduledModal({
                seed: {
                  title: payload.title,
                  prompt: payload.prompt,
                  projectKey: payload.projectKey,
                  modelSelection: payload.modelSelection,
                  useWorktree: payload.useWorktree,
                },
              });
            }}
          />
        ) : previewItem ? (
          <KanbanPreviewDrawer
            key={previewItem.key}
            lang={lang}
            item={{
              key: previewItem.key,
              thread: previewItem.thread,
              projectTitle: previewItem.projectTitle,
              projectColor: previewItem.projectColor,
              workspaceRoot: previewItem.workspaceRoot,
              hostLabel: previewItem.hostLabel,
              shortHost: previewItem.shortHost,
              isWorking: previewItem.isWorking,
              isSettled: previewItem.isSettled,
              isSnoozed: previewItem.isSnoozed,
              needsInput: previewItem.needsInput,
              isError: previewItem.isError,
              openPrCount: previewItem.openPrCount,
              ageLabel: formatAge(previewItem.ageHours, lang),
              column: previewItem.column,
            }}
            remainingConfirmCount={confirmItems.length}
            pipeline={threadPipelines[previewItem.key] ?? null}
            pipelineColumns={pipelineDefaults.columns}
            threebotSkills={allThreebotSkills}
            onAdvancePipelineStage={(stage) => void handleAdvanceThreadStage(previewItem, stage)}
            onTogglePipelineDirect={() => handleToggleThreadPipelineDirect(previewItem)}
            onAttachDefaultPipeline={() =>
              setThreadPipelineEntry(
                previewItem.key,
                buildPipelineFromDefaults(
                  pipelineDefaultsRef.current,
                  previewItem.thread.title,
                  nowIsoString(),
                ),
              )
            }
            {...(previewIndex >= 0 && orderedVisibleThreads.length > 1
              ? {
                  onPrev: () => stepPreview(-1),
                  onNext: () => stepPreview(1),
                }
              : {})}
            onClose={() => setPreviewKey(null)}
            onOpenFull={() => openThread(previewItem.thread)}
            onSettle={() => handleSettle(previewItem)}
            onSettleAndNext={() => handleSettleAndNext(previewItem)}
            onMarkViewedAndNext={() => handleMarkViewedAndNext(previewItem)}
            onUnsettle={() => handleUnsettle(previewItem)}
            onDelete={() => void handleDeleteThread(previewItem)}
            onTogglePin={() => handleTogglePin(previewItem)}
            onRename={(nextTitle) => handleRenameThread(previewItem, nextTitle)}
            schedule={threadSchedules[previewItem.key]}
            onChangeSchedule={(next) => handleUpdateThreadSchedule(previewItem.key, next)}
          />
        ) : null}

        {editingTodoId ? (() => {
          const targetTodo = todos.find((t) => t.id === editingTodoId);
          if (!targetTodo) return null;
          return (
            <KanbanEditTodoModal
              lang={lang}
              todo={targetTodo}
              projectOptions={todoProjectOptions}
              projectWorkspaceRoots={projectWorkspaceRoots}
              threebotSkills={allThreebotSkills}
              onSave={handleUpdateTodo}
              onDelete={handleDeleteTodo}
              onLaunch={(todo) => void handleLaunchTodo(todo)}
              onSchedule={(todo) => {
                setEditingTodoId(null);
                handleOpenScheduledModal({
                  seed: {
                    title: todo.title,
                    prompt: todo.prompt,
                    projectKey: `${todo.environmentId}:${todo.projectId}`,
                    modelSelection: todo.modelSelection,
                    useWorktree: todo.useWorktree,
                  },
                });
              }}
              onClose={() => setEditingTodoId(null)}
            />
          );
        })() : null}

        {managingScheduledTasks ? (
          <KanbanScheduledTasksModal
            lang={lang}
            tasks={scopedScheduledTasks}
            projectOptions={activeProjects.map((p) => ({
              key: p.key,
              environmentId: p.project.environmentId,
              projectId: p.project.id,
              projectTitle: p.project.title,
              workspaceRoot: p.project.workspaceRoot ?? null,
              shortHost: shortenHost(p.hostLabel),
              label: `${p.project.title} (${shortenHost(p.hostLabel)})`,
            }))}
            defaultProjectKey={defaultNewTaskProjectKey}
            threebotSkills={allThreebotSkills}
            initialEditTaskKey={editingScheduledTaskKey}
            initialDraft={scheduledDraftSeed}
            onUpsert={handleUpsertScheduledTask}
            onSetEnabled={handleSetScheduledTaskEnabled}
            onRunNow={handleRunScheduledTaskNow}
            onDelete={handleDeleteScheduledTask}
            onOpenFullSettings={() => void navigate({ to: "/settings/scheduled-tasks" })}
            onClose={() => {
              setManagingScheduledTasks(false);
              setEditingScheduledTaskKey(null);
              setScheduledDraftSeed(null);
            }}
          />
        ) : null}

        {managingPipelineColumns ? (
          <KanbanPipelineColumnsModal
            lang={lang}
            environmentId={
              projectMap.get(defaultNewTaskProjectKey)?.project.environmentId ??
              activeProjects[0]?.project.environmentId ??
              null
            }
            cwd={
              projectMap.get(defaultNewTaskProjectKey)?.project.workspaceRoot ??
              activeProjects[0]?.project.workspaceRoot ??
              null
            }
            bots={threebotBots}
            allSkills={allThreebotSkills}
            defaults={pipelineDefaults}
            hiddenThreadCounts={hiddenThreadCounts}
            onSave={handleSavePipelineColumns}
            onClose={() => setManagingPipelineColumns(false)}
          />
        ) : null}

        {editingPromptStageId ? (() => {
          const targetCol = findColumnMeta(pipelineDefaults, editingPromptStageId);
          if (!targetCol) return null;
          const stageCfg = pipelineDefaults.stages[targetCol.id];
          const defaultProj =
            projectMap.get(defaultNewTaskProjectKey)?.project ??
            activeProjects[0]?.project ??
            null;
          return (
            <KanbanColumnPromptModal
              lang={lang}
              column={targetCol}
              interactionMode={
                stageCfg?.interactionMode ?? stageDefaultInteractionMode(targetCol.id)
              }
              environmentId={defaultProj?.environmentId ?? null}
              cwd={defaultProj?.workspaceRoot ?? null}
              modelSelection={stageCfg?.modelSelection ?? null}
              threebotSkills={allThreebotSkills}
              onSave={(patch) => {
                const nextCols = pipelineDefaultsRef.current.columns.map((c) =>
                  c.id === targetCol.id
                    ? {
                        ...c,
                        customPrompt: patch.customPrompt,
                        replaceDefaultPrompt: patch.replaceDefaultPrompt,
                      }
                    : c,
                );
                handleSavePipelineColumns({
                  ...pipelineDefaultsRef.current,
                  columns: nextCols,
                });
              }}
              onClose={() => setEditingPromptStageId(null)}
            />
          );
        })() : null}
      </div>

      <KanbanGlobalTerminalDock
        lang={lang}
        visible={globalTerminalOpen}
        onHide={() => setGlobalTerminalOpen(false)}
        environments={environments}
        activeProjects={activeProjects}
        defaultEnvironmentId={
          projectMap.get(defaultNewTaskProjectKey)?.project.environmentId ??
          (prefs.envFilter !== "ALL" ? (prefs.envFilter as EnvironmentId) : null) ??
          activeProjects[0]?.project.environmentId ??
          environments[0]?.environmentId ??
          null
        }
        defaultProjectKey={defaultNewTaskProjectKey}
        onActiveCountChange={setGlobalTerminalActiveCount}
      />
    </SidebarInset>
  );
}
