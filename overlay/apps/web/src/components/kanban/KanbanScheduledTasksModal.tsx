import type { ProjectId, ScheduledTaskId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type {
  ScheduledTaskThreadMode,
  ScheduledTaskUpsertInput,
  ScheduledTaskUpsertSchedule,
} from "@t3tools/contracts/scheduledTask";
import {
  AlertCircleIcon,
  CalendarClockIcon,
  ExternalLinkIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "../../types";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { Input } from "../ui/input";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  formatIsoDateLocal,
  formatShortDateLabel,
  parseDisplayDate,
  todayIsoDate,
} from "./KanbanDateRangePicker";
import {
  type ScopedScheduledTask,
  formatScheduledDateTime,
  formatScheduledTaskSummary,
  parseSimpleCronToSchedule,
} from "./kanbanCron";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanModelPicker, loadLastKanbanModel } from "./KanbanModelPicker";
import type { NewTaskProjectOption } from "./KanbanNewTaskModal";
import { KanbanProjectPicker } from "./KanbanProjectPicker";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import type { ThreebotBotSkill } from "./kanbanThreebot";
import {
  KANBAN_FOCUS_RING_CLASS,
  KANBAN_SELECT_CLASS,
  KANBAN_TOGGLE_SM_CLASS,
  KANBAN_TOGGLE_XS_CLASS,
} from "./kanbanUiClasses";

export interface ScheduledTaskDraftSeed {
  readonly title: string;
  readonly prompt: string;
  readonly projectKey: string;
  readonly modelSelection?: ModelSelection | null | undefined;
  readonly useWorktree?: boolean | undefined;
}

type ScheduleEditorMode = "fixed_time" | "interval" | "once" | "cron";

const WEEKDAYS_ID = [
  [1, "Sen"],
  [2, "Sel"],
  [3, "Rab"],
  [4, "Kam"],
  [5, "Jum"],
  [6, "Sab"],
  [0, "Min"],
] as const;

const WEEKDAYS_EN = [
  [1, "Mon"],
  [2, "Tue"],
  [3, "Wed"],
  [4, "Thu"],
  [5, "Fri"],
  [6, "Sat"],
  [0, "Sun"],
] as const;

const CRON_PRESETS = [
  ["*/30 * * * *", "Every 30m"],
  ["0 */2 * * *", "Every 2h"],
  ["0 9 * * 1-5", "Weekdays 09:00"],
  ["0 8 * * *", "Daily 08:00"],
] as const;

function toIsoWithLocalOffset(dateIso: string, timeHm: string): string | null {
  const parsedDate = parseDisplayDate(dateIso);
  if (!parsedDate) return null;
  const tm = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(timeHm.trim());
  if (!tm) return null;
  const [y, m, d] = parsedDate.split("-").map(Number);
  const dt = new Date(0);
  dt.setFullYear(y!, m! - 1, d!);
  dt.setHours(Number(tm[1]), Number(tm[2]), 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  const offsetMin = -dt.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const oh = String(Math.floor(abs / 60)).padStart(2, "0");
  const om = String(abs % 60).padStart(2, "0");
  return `${parsedDate}T${String(Number(tm[1])).padStart(2, "0")}:${String(Number(tm[2])).padStart(2, "0")}:00${sign}${oh}:${om}`;
}

function isoToLocalParts(iso: string | null | undefined): { dateDmy: string; timeHm: string } {
  if (!iso) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return {
      dateDmy: formatShortDateLabel(formatIsoDateLocal(tomorrow)),
      timeHm: "09:00",
    };
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return { dateDmy: formatShortDateLabel(todayIsoDate()), timeHm: "09:00" };
  }
  return {
    dateDmy: formatShortDateLabel(formatIsoDateLocal(dt)),
    timeHm: `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`,
  };
}

export interface KanbanScheduledTasksModalProps {
  readonly lang: KanbanLang;
  readonly tasks: readonly ScopedScheduledTask[];
  readonly projectOptions: readonly NewTaskProjectOption[];
  readonly defaultProjectKey: string;
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly initialEditTaskKey?: string | null | undefined;
  readonly initialDraft?: ScheduledTaskDraftSeed | null | undefined;
  readonly onUpsert: (
    environmentId: NewTaskProjectOption["environmentId"],
    input: ScheduledTaskUpsertInput,
  ) => Promise<boolean>;
  readonly onSetEnabled: (item: ScopedScheduledTask, enabled: boolean) => Promise<void>;
  readonly onRunNow: (item: ScopedScheduledTask) => Promise<void>;
  readonly onDelete: (item: ScopedScheduledTask) => Promise<void>;
  readonly onOpenFullSettings: () => void;
  readonly onClose: () => void;
}

export function KanbanScheduledTasksModal({
  lang,
  tasks,
  projectOptions,
  defaultProjectKey,
  threebotSkills = [],
  initialEditTaskKey = null,
  initialDraft = null,
  onUpsert,
  onSetEnabled,
  onRunNow,
  onDelete,
  onOpenFullSettings,
  onClose,
}: KanbanScheduledTasksModalProps) {
  const initialEditing = initialEditTaskKey
    ? (tasks.find((t) => t.key === initialEditTaskKey) ?? null)
    : null;

  const [view, setView] = useState<"list" | "form">(() =>
    initialEditing || initialDraft ? "form" : "list",
  );
  const [editingItem, setEditingItem] = useState<ScopedScheduledTask | null>(initialEditing);
  const [submitting, setSubmitting] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [projectKey, setProjectKey] = useState(defaultProjectKey || projectOptions[0]?.key || "");
  const [modelSelection, setModelSelection] = useState<ModelSelection | null>(() =>
    loadLastKanbanModel(
      projectOptions.find((p) => p.key === (defaultProjectKey || projectOptions[0]?.key))
        ?.environmentId ?? null,
    ),
  );
  const [useWorktree, setUseWorktree] = useState(false);
  const [threadMode, setThreadMode] = useState<ScheduledTaskThreadMode>("new_thread");
  const [enabled, setEnabled] = useState(true);
  const [scheduleMode, setScheduleMode] = useState<ScheduleEditorMode>("fixed_time");
  const [timeOfDay, setTimeOfDay] = useState("09:00");
  const [weekdays, setWeekdays] = useState<ReadonlySet<number>>(() => new Set([1, 2, 3, 4, 5]));
  const [intervalMinutes, setIntervalMinutes] = useState("30");
  const [onceDateDmy, setOnceDateDmy] = useState(() => isoToLocalParts(null).dateDmy);
  const [onceTimeHm, setOnceTimeHm] = useState("09:00");
  const [cronExpr, setCronExpr] = useState("0 9 * * 1-5");

  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const initializedRef = useRef(false);

  const applyEditSeed = (item: ScopedScheduledTask) => {
    const t = item.task;
    setEditingItem(item);
    setTitle(t.title);
    setPrompt(t.prompt);
    const matchingProj = projectOptions.find(
      (p) => p.environmentId === item.environmentId && p.projectId === t.projectId,
    );
    setProjectKey(matchingProj?.key ?? defaultProjectKey ?? projectOptions[0]?.key ?? "");
    setModelSelection(t.modelSelection);
    setUseWorktree(t.workspaceStrategy.type === "worktree");
    setThreadMode(t.threadMode ?? (t.threadId === null ? "new_thread" : "continue"));
    setEnabled(t.enabled);
    setFormError(null);

    if (t.schedule.type === "fixed_time") {
      setScheduleMode("fixed_time");
      setTimeOfDay(t.schedule.timeOfDay);
      setWeekdays(new Set(t.schedule.weekdays ?? []));
    } else if (t.schedule.type === "interval") {
      setScheduleMode("interval");
      setIntervalMinutes(String(Math.max(1, Math.round(t.schedule.everyMs / 60_000))));
    } else if (t.schedule.type === "once") {
      setScheduleMode("once");
      const parts = isoToLocalParts(t.schedule.runAt);
      setOnceDateDmy(parts.dateDmy);
      setOnceTimeHm(parts.timeHm);
    } else {
      setScheduleMode("fixed_time");
    }
    setView("form");
  };

  const applyNewDraft = (seed?: ScheduledTaskDraftSeed | null) => {
    setEditingItem(null);
    setTitle(seed?.title ?? "");
    setPrompt(seed?.prompt ?? "");
    const nextProjKey = seed?.projectKey || defaultProjectKey || projectOptions[0]?.key || "";
    setProjectKey(nextProjKey);
    const projEnv = projectOptions.find((p) => p.key === nextProjKey)?.environmentId ?? null;
    setModelSelection(seed?.modelSelection ?? loadLastKanbanModel(projEnv));
    setUseWorktree(seed?.useWorktree === true);
    setThreadMode("new_thread");
    setEnabled(true);
    setScheduleMode("fixed_time");
    setTimeOfDay("09:00");
    setWeekdays(new Set([1, 2, 3, 4, 5]));
    setIntervalMinutes("30");
    const parts = isoToLocalParts(null);
    setOnceDateDmy(parts.dateDmy);
    setOnceTimeHm(parts.timeHm);
    setCronExpr("0 9 * * 1-5");
    setFormError(null);
    setView("form");
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hydrates initial edit/draft state once on open
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    if (initialEditing) {
      applyEditSeed(initialEditing);
    } else if (initialDraft) {
      applyNewDraft(initialDraft);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- closes modal on Escape when no child popup consumed it
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "Escape") return;
      if (document.querySelector("[data-date-picker-content]")) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const selectedProject =
    projectOptions.find((p) => p.key === projectKey) ?? projectOptions[0] ?? null;

  const cronPreview = useMemo(() => parseSimpleCronToSchedule(cronExpr), [cronExpr]);

  const isEditingWebhook = editingItem?.task.schedule.type === "webhook";

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  };

  const handleSave = async () => {
    setFormError(null);
    if (!selectedProject || !selectedProject.projectId) {
      setFormError(tk(lang, "Pilih proyek terlebih dahulu.", "Select a project first."));
      return;
    }
    const cleanTitle = title.trim();
    const cleanPrompt = prompt.trim() || cleanTitle;
    if (!cleanTitle) {
      setFormError(tk(lang, "Judul wajib diisi.", "Title is required."));
      return;
    }
    const activeModel = modelSelection ?? loadLastKanbanModel(selectedProject.environmentId);
    if (!activeModel) {
      setFormError(tk(lang, "Pilih model terlebih dahulu.", "Select a model first."));
      return;
    }

    let schedule: ScheduledTaskUpsertSchedule;
    if (isEditingWebhook) {
      schedule = { type: "webhook" };
    } else if (scheduleMode === "fixed_time") {
      if (!/^([01]?\d|2[0-3]):([0-5]\d)$/.test(timeOfDay.trim())) {
        setFormError(tk(lang, "Format jam harus HH:MM (mis. 09:00).", "Time must be HH:MM (e.g. 09:00)."));
        return;
      }
      const list = [...weekdays].sort((a, b) => a - b);
      schedule =
        list.length === 0 || list.length === 7
          ? { type: "fixed_time", timeOfDay: timeOfDay.trim() }
          : { type: "fixed_time", timeOfDay: timeOfDay.trim(), weekdays: list };
    } else if (scheduleMode === "interval") {
      const mins = Number(intervalMinutes);
      if (!Number.isFinite(mins) || mins < 1 || !Number.isInteger(mins)) {
        setFormError(tk(lang, "Interval minimal 1 menit (bilangan bulat).", "Interval must be at least 1 minute."));
        return;
      }
      schedule = { type: "interval", everyMs: mins * 60_000 };
    } else if (scheduleMode === "once") {
      const iso = toIsoWithLocalOffset(onceDateDmy, onceTimeHm);
      if (!iso) {
        setFormError(
          tk(
            lang,
            "Gunakan tanggal dd-mm-yyyy dan jam HH:MM yang valid.",
            "Enter a valid dd-mm-yyyy date and HH:MM time.",
          ),
        );
        return;
      }
      schedule = { type: "once", runAt: iso };
    } else {
      if (!cronPreview.ok) {
        setFormError(tk(lang, cronPreview.errorId, cronPreview.errorEn));
        return;
      }
      schedule = cronPreview.schedule;
    }

    const input: ScheduledTaskUpsertInput = {
      ...(editingItem
        ? { id: editingItem.task.id as ScheduledTaskId, requireExisting: true }
        : {}),
      title: cleanTitle,
      prompt: cleanPrompt,
      enabled,
      schedule,
      projectId: selectedProject.projectId as ProjectId,
      threadMode,
      workspaceStrategy: useWorktree
        ? {
            type: "worktree",
            baseRef:
              editingItem?.task.workspaceStrategy.type === "worktree"
                ? editingItem.task.workspaceStrategy.baseRef
                : "HEAD",
            startFromOrigin:
              editingItem?.task.workspaceStrategy.type === "worktree"
                ? (editingItem.task.workspaceStrategy.startFromOrigin ?? false)
                : false,
          }
        : editingItem?.task.workspaceStrategy.type === "existing_worktree"
          ? editingItem.task.workspaceStrategy
          : { type: "root" },
      modelSelection: activeModel,
      runtimeMode: editingItem?.task.runtimeMode ?? DEFAULT_RUNTIME_MODE,
      interactionMode: editingItem?.task.interactionMode ?? DEFAULT_INTERACTION_MODE,
    };

    setSubmitting(true);
    try {
      const ok = await onUpsert(selectedProject.environmentId, input);
      if (ok) {
        setView("list");
        setEditingItem(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const weekdayOptions = lang === "id" ? WEEKDAYS_ID : WEEKDAYS_EN;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tk(lang, "Tugas terjadwal", "Scheduled tasks")}
      onClick={onClose}
      className={cn(DIALOG_BACKDROP_CLASS, "flex items-center justify-center p-4")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(DIALOG_SURFACE_CLASS, "flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden")}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2">
            <CalendarClockIcon aria-hidden="true" className="size-4 text-foreground" />
            <span className="text-sm font-semibold text-foreground">
              {tk(lang, "Tugas terjadwal", "Scheduled tasks")}
            </span>
            <Badge variant="outline" size="sm" className="tabular-nums">
              {tasks.length}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="xs"
              variant="ghost-muted"
              onClick={() => {
                onClose();
                onOpenFullSettings();
              }}
            >
              <ExternalLinkIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "Editor penuh", "Full settings")}</span>
            </Button>
            {view === "list" ? (
              <Button size="xs" onClick={() => applyNewDraft(null)}>
                <PlusIcon aria-hidden="true" className="size-3.5" />
                <span>{tk(lang, "Jadwal baru", "New schedule")}</span>
              </Button>
            ) : (
              <Button size="xs" variant="outline" onClick={() => setView("list")}>
                {tk(lang, "Daftar", "Back to list")}
              </Button>
            )}
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={tk(lang, "Tutup dialog", "Close dialog")}
              onClick={onClose}
            >
              <XIcon aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </div>

        {/* Body */}
        {view === "list" ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            {tasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <CalendarClockIcon aria-hidden="true" className="size-6 text-muted-foreground" />
                <p className="text-xs font-medium text-foreground">
                  {tk(lang, "Belum ada tugas terjadwal", "No scheduled tasks yet")}
                </p>
                <p className="max-w-sm text-2xs text-muted-foreground">
                  {tk(
                    lang,
                    "Jadwal tersimpan di server T3 Code dan otomatis tersinkronisasi dengan Threebot Routines.",
                    "Schedules run on the T3 Code server and stay synced with Threebot Routines.",
                  )}
                </p>
                <Button size="xs" className="mt-1" onClick={() => applyNewDraft(null)}>
                  <PlusIcon aria-hidden="true" className="size-3.5" />
                  <span>{tk(lang, "Buat jadwal pertama", "Create first schedule")}</span>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {tasks.map((item) => {
                  const t = item.task;
                  const isBusy = busyKey === item.key;
                  const isFailed = t.lastRunStatus === "failed";
                  const summary = formatScheduledTaskSummary(t.schedule, lang);
                  return (
                    <div
                      key={item.key}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5",
                        !t.enabled && "opacity-70",
                      )}
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.projectColor }}
                          />
                          <span className="truncate text-xs font-semibold text-foreground">
                            {t.title}
                          </span>
                          <Badge variant="outline" size="sm" className="shrink-0">
                            {item.projectTitle}
                          </Badge>
                          <Badge
                            variant={t.enabled ? "secondary" : "outline"}
                            size="sm"
                            className="shrink-0 tabular-nums"
                          >
                            {summary}
                          </Badge>
                          {t.lastRunStatus !== "never" ? (
                            <Badge
                              variant={
                                isFailed
                                  ? "error"
                                  : t.lastRunStatus === "succeeded"
                                    ? "success"
                                    : "info"
                              }
                              size="sm"
                              className="shrink-0"
                            >
                              {t.lastRunStatus}
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-2xs text-muted-foreground tabular-nums">
                          <span>{item.shortHost}</span>
                          {t.nextRunAt ? (
                            <span>
                              {tk(
                                lang,
                                `Berikutnya: ${formatScheduledDateTime(t.nextRunAt)}`,
                                `Next: ${formatScheduledDateTime(t.nextRunAt)}`,
                              )}
                            </span>
                          ) : null}
                          {t.lastRunError ? (
                            <span className="truncate text-destructive-foreground">
                              {t.lastRunError}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Tooltip>
                          <TooltipTrigger
                            delay={200}
                            closeDelay={80}
                            render={
                              <Button
                                size="icon-xs"
                                variant="ghost-muted"
                                disabled={isBusy}
                                aria-label={tk(lang, "Jalankan sekarang", "Run now")}
                                onClick={() => {
                                  setBusyKey(item.key);
                                  void onRunNow(item).finally(() => setBusyKey(null));
                                }}
                              />
                            }
                          >
                            <PlayIcon aria-hidden="true" className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipPopup side="top">
                            {tk(lang, "Jalankan sekarang", "Run now")}
                          </TooltipPopup>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger
                            delay={200}
                            closeDelay={80}
                            render={
                              <Button
                                size="icon-xs"
                                variant="ghost-muted"
                                disabled={isBusy}
                                aria-label={
                                  t.enabled
                                    ? tk(lang, "Jeda jadwal", "Pause schedule")
                                    : tk(lang, "Aktifkan jadwal", "Enable schedule")
                                }
                                onClick={() => {
                                  setBusyKey(item.key);
                                  void onSetEnabled(item, !t.enabled).finally(() =>
                                    setBusyKey(null),
                                  );
                                }}
                              />
                            }
                          >
                            <PauseIcon
                              aria-hidden="true"
                              className={cn(
                                "size-3.5",
                                !t.enabled && "text-warning-foreground",
                              )}
                            />
                          </TooltipTrigger>
                          <TooltipPopup side="top">
                            {t.enabled
                              ? tk(lang, "Jeda", "Pause")
                              : tk(lang, "Aktifkan", "Enable")}
                          </TooltipPopup>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger
                            delay={200}
                            closeDelay={80}
                            render={
                              <Button
                                size="icon-xs"
                                variant="ghost-muted"
                                aria-label={tk(lang, "Edit jadwal", "Edit schedule")}
                                onClick={() => applyEditSeed(item)}
                              />
                            }
                          >
                            <PencilIcon aria-hidden="true" className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipPopup side="top">
                            {tk(lang, "Edit", "Edit")}
                          </TooltipPopup>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger
                            delay={200}
                            closeDelay={80}
                            render={
                              <Button
                                size="icon-xs"
                                variant="ghost-muted"
                                disabled={isBusy}
                                aria-label={tk(lang, "Hapus jadwal", "Delete schedule")}
                                onClick={() => {
                                  setBusyKey(item.key);
                                  void onDelete(item).finally(() => setBusyKey(null));
                                }}
                              />
                            }
                          >
                            <Trash2Icon aria-hidden="true" className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipPopup side="top">
                            {tk(lang, "Hapus", "Delete")}
                          </TooltipPopup>
                        </Tooltip>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <KanbanProjectPicker
                lang={lang}
                options={projectOptions}
                value={projectKey}
                onChange={(nextKey) => {
                  setProjectKey(nextKey);
                  const env =
                    projectOptions.find((p) => p.key === nextKey)?.environmentId ?? null;
                  if (!modelSelection) setModelSelection(loadLastKanbanModel(env));
                }}
              />
              {selectedProject ? (
                <KanbanModelPicker
                  lang={lang}
                  environmentId={selectedProject.environmentId}
                  value={modelSelection}
                  onChange={setModelSelection}
                />
              ) : null}
              <button
                type="button"
                aria-pressed={enabled}
                onClick={() => setEnabled((v) => !v)}
                className={cn(
                  "ml-auto inline-flex h-7 items-center gap-1.5 rounded-[var(--control-radius)] border px-2.5 text-2xs font-medium transition-colors",
                  KANBAN_FOCUS_RING_CLASS,
                  enabled
                    ? "border-success/35 bg-success/8 text-success-foreground dark:bg-success/16"
                    : "border-input bg-background text-muted-foreground",
                )}
              >
                {enabled
                  ? tk(lang, "Aktif", "Enabled")
                  : tk(lang, "Dijeda", "Paused")}
              </button>
            </div>

            <Input
              type="text"
              size="compact"
              autoFocus
              aria-label={tk(lang, "Judul jadwal", "Schedule title")}
              value={title}
              onChange={(e) => setTitle(e.currentTarget.value)}
              placeholder={tk(lang, "Judul tugas terjadwal…", "Scheduled task title…")}
            />

            <KanbanPromptTextarea
              lang={lang}
              textareaRef={promptRef}
              rows={3}
              value={prompt}
              onValueChange={setPrompt}
              environmentId={selectedProject?.environmentId ?? null}
              cwd={selectedProject?.workspaceRoot ?? null}
              modelSelection={modelSelection}
              threebotSkills={threebotSkills}
              menuPlacement="bottom"
              placeholder={tk(
                lang,
                "Instruksi prompt (ketik / $ @ untuk command/skill/file)…",
                "Prompt instructions (type / $ @ for command/skill/file)…",
              )}
              className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground outline-none transition-shadow focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:bg-input/32"
            />

            {/* Schedule editor */}
            {isEditingWebhook ? (
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-2xs text-muted-foreground">
                {tk(
                  lang,
                  "Jadwal bertipe Webhook. Gunakan tombol Editor penuh untuk mengatur secret, filter, atau signature.",
                  "This task uses a Webhook trigger. Use Full settings to manage secrets, filters, or signatures.",
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-3">
                <ToggleGroup
                  aria-label={tk(lang, "Mode jadwal", "Schedule mode")}
                  variant="segmented"
                  size="segmented"
                  value={[scheduleMode]}
                  onValueChange={(values) => {
                    const next = values[0];
                    if (
                      next === "fixed_time" ||
                      next === "interval" ||
                      next === "once" ||
                      next === "cron"
                    ) {
                      setScheduleMode(next);
                      setFormError(null);
                    }
                  }}
                >
                  <Toggle value="fixed_time" className={KANBAN_TOGGLE_SM_CLASS}>
                    {tk(lang, "Harian", "Daily/Weekly")}
                  </Toggle>
                  <Toggle value="interval" className={KANBAN_TOGGLE_SM_CLASS}>
                    {tk(lang, "Interval", "Interval")}
                  </Toggle>
                  <Toggle value="once" className={KANBAN_TOGGLE_SM_CLASS}>
                    {tk(lang, "Sekali", "Once")}
                  </Toggle>
                  <Toggle value="cron" className={KANBAN_TOGGLE_SM_CLASS}>
                    {"Cron"}
                  </Toggle>
                </ToggleGroup>

                {scheduleMode === "fixed_time" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      aria-label={tk(lang, "Jam eksekusi", "Run time")}
                      value={timeOfDay}
                      onChange={(e) => setTimeOfDay(e.currentTarget.value)}
                      className={cn("h-7 px-2 text-2xs tabular-nums", KANBAN_SELECT_CLASS)}
                    />
                    <div className="flex flex-wrap items-center gap-1">
                      {weekdayOptions.map(([day, short]) => {
                        const active = weekdays.has(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleWeekday(day)}
                            className={cn(
                              "h-6.5 rounded-sm border px-2 text-[10px] font-medium transition-colors",
                              KANBAN_FOCUS_RING_CLASS,
                              active
                                ? "border-ring bg-accent text-foreground"
                                : "border-input bg-background text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : scheduleMode === "interval" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      aria-label={tk(lang, "Interval dalam menit", "Interval in minutes")}
                      value={intervalMinutes}
                      onChange={(e) => setIntervalMinutes(e.currentTarget.value)}
                      className={cn("h-7 w-24 px-2 text-2xs tabular-nums", KANBAN_SELECT_CLASS)}
                    />
                    <span className="text-2xs text-muted-foreground">
                      {tk(lang, "menit", "minutes")}
                    </span>
                    {([5, 15, 30, 60, 360, 1440] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setIntervalMinutes(String(m))}
                        className={cn(
                          "rounded-sm border border-input bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                          KANBAN_FOCUS_RING_CLASS,
                        )}
                      >
                        {m >= 60 ? `${m / 60}h` : `${m}m`}
                      </button>
                    ))}
                  </div>
                ) : scheduleMode === "once" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="dd-mm-yyyy"
                      aria-label={tk(lang, "Tanggal eksekusi (dd-mm-yyyy)", "Run date (dd-mm-yyyy)")}
                      value={onceDateDmy}
                      onChange={(e) => setOnceDateDmy(e.currentTarget.value)}
                      className={cn("h-7 w-32 px-2 text-2xs tabular-nums", KANBAN_SELECT_CLASS)}
                    />
                    <input
                      type="time"
                      aria-label={tk(lang, "Jam eksekusi", "Run time")}
                      value={onceTimeHm}
                      onChange={(e) => setOnceTimeHm(e.currentTarget.value)}
                      className={cn("h-7 px-2 text-2xs tabular-nums", KANBAN_SELECT_CLASS)}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        aria-label={tk(lang, "Ekspresi cron 5-field", "5-field cron expression")}
                        value={cronExpr}
                        onChange={(e) => setCronExpr(e.currentTarget.value)}
                        placeholder="0 9 * * 1-5"
                        className={cn(
                          "h-7 w-44 px-2 font-mono text-2xs",
                          KANBAN_SELECT_CLASS,
                        )}
                      />
                      {cronPreview.ok ? (
                        <Badge variant="success" size="sm">
                          {formatScheduledTaskSummary(cronPreview.schedule, lang)}
                        </Badge>
                      ) : (
                        <span className="text-[10px] text-destructive-foreground">
                          {tk(lang, cronPreview.errorId, cronPreview.errorEn)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {CRON_PRESETS.map(([expr, label]) => (
                        <button
                          key={expr}
                          type="button"
                          onClick={() => setCronExpr(expr)}
                          className={cn(
                            "rounded-sm border border-input bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                            KANBAN_FOCUS_RING_CLASS,
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Execution options */}
            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup
                aria-label={tk(lang, "Mode thread", "Thread mode")}
                variant="segmented"
                size="segmented"
                value={[threadMode]}
                onValueChange={(values) => {
                  const next = values[0];
                  if (
                    next === "new_thread" ||
                    next === "continue" ||
                    next === "fresh_session"
                  ) {
                    setThreadMode(next);
                  }
                }}
              >
                <Toggle value="new_thread" className={KANBAN_TOGGLE_XS_CLASS}>
                  {tk(lang, "Thread baru", "New thread")}
                </Toggle>
                <Toggle value="fresh_session" className={KANBAN_TOGGLE_XS_CLASS}>
                  {tk(lang, "Sesi baru", "Fresh session")}
                </Toggle>
                <Toggle value="continue" className={KANBAN_TOGGLE_XS_CLASS}>
                  {tk(lang, "Lanjutkan", "Continue")}
                </Toggle>
              </ToggleGroup>

              <button
                type="button"
                aria-pressed={useWorktree}
                onClick={() => setUseWorktree((v) => !v)}
                className={cn(
                  "inline-flex h-6.5 items-center rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                  KANBAN_FOCUS_RING_CLASS,
                  useWorktree
                    ? "border-ring bg-accent text-foreground"
                    : "border-input bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {tk(lang, "Worktree terpisah", "Isolated worktree")}
              </button>
            </div>

            {formError ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-destructive/35 bg-destructive/8 px-3 py-1.5 text-2xs text-destructive-foreground">
                <AlertCircleIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{formError}</span>
              </div>
            ) : null}
          </div>
        )}

        {/* Footer for form view */}
        {view === "form" ? (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-muted/25 px-5 py-3">
            <span className="text-2xs text-muted-foreground">
              {tk(
                lang,
                "Tersimpan di server T3 Code & terlihat di Threebot.",
                "Stored on T3 Code server and visible in Threebot.",
              )}
            </span>
            <div className="flex items-center gap-2">
              <Button size="xs" variant="ghost" onClick={() => setView("list")}>
                {tk(lang, "Batal", "Cancel")}
              </Button>
              <Button size="xs" disabled={submitting} onClick={() => void handleSave()}>
                {editingItem
                  ? tk(lang, "Simpan perubahan", "Save changes")
                  : tk(lang, "Simpan jadwal", "Save schedule")}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
