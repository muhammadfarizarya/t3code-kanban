import {
  CalendarClockIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlayIcon,
} from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  KanbanDateRangePicker,
  addDaysIso,
  diffDaysIso,
  formatIsoDateLocal,
  formatShortDateLabel,
  isOverdueDate,
  normalizeIsoDate,
  parseIsoDateLocal,
  todayIsoDate,
} from "./KanbanDateRangePicker";
import {
  type ScopedScheduledTask,
  formatScheduledDateTime,
  formatScheduledTaskSummary,
  projectScheduledOccurrences,
} from "./kanbanCron";
import { type KanbanLang, tk } from "./kanbanI18n";
import type { KanbanTaskSchedule, KanbanTodoItem } from "./kanbanStorage";
import type { EnrichedThread } from "./kanbanTypes";
import { KANBAN_FOCUS_RING_CLASS, KANBAN_TOGGLE_SM_CLASS } from "./kanbanUiClasses";

type GanttZoom = "day" | "week" | "month";
type GanttGroupBy = "project" | "status" | "flat";

type GanttStatusKind = "todo" | "running" | "confirm" | "done";

export interface GanttEntry {
  readonly id: string;
  readonly kind: "todo" | "thread";
  readonly title: string;
  readonly projectTitle: string;
  readonly projectColor: string;
  readonly status: GanttStatusKind;
  readonly startDate?: string | undefined;
  readonly dueDate?: string | undefined;
  readonly todo?: KanbanTodoItem | undefined;
  readonly thread?: EnrichedThread | undefined;
}

interface DragState {
  readonly entryId: string;
  readonly mode: "move" | "resize-start" | "resize-end";
  readonly startClientX: number;
  readonly origStart: string;
  readonly origEnd: string;
  readonly deltaDays: number;
}

const DAY_WIDTH_PX: Record<GanttZoom, number> = {
  day: 44,
  week: 26,
  month: 12,
};

const LABEL_COL_WIDTH_CLASS = "w-72 sm:w-80";

function statusLabel(status: GanttStatusKind, lang: KanbanLang): string {
  switch (status) {
    case "todo":
      return tk(lang, "Antrean", "Todo");
    case "running":
      return tk(lang, "Berjalan", "Running");
    case "confirm":
      return tk(lang, "Perlu Ditinjau", "Needs Review");
    case "done":
      return tk(lang, "Selesai", "Done");
  }
}

function statusOrder(status: GanttStatusKind): number {
  switch (status) {
    case "running":
      return 0;
    case "confirm":
      return 1;
    case "todo":
      return 2;
    case "done":
      return 3;
  }
}

function barClasses(status: GanttStatusKind, overdue: boolean): string {
  if (overdue) {
    return "border-destructive/45 bg-destructive/15 text-destructive-foreground dark:bg-destructive/24";
  }
  switch (status) {
    case "todo":
      return "border-dashed border-input bg-muted/80 text-foreground";
    case "running":
      return "border-info/45 bg-info/18 text-info-foreground dark:bg-info/24";
    case "confirm":
      return "border-warning/45 bg-warning/18 text-warning-foreground dark:bg-warning/24";
    case "done":
      return "border-success/35 bg-success/12 text-success-foreground opacity-75 dark:bg-success/18";
  }
}

function previewRange(drag: DragState): { readonly start: string; readonly end: string } {
  if (drag.mode === "move") {
    return {
      start: addDaysIso(drag.origStart, drag.deltaDays),
      end: addDaysIso(drag.origEnd, drag.deltaDays),
    };
  }
  if (drag.mode === "resize-start") {
    const nextStart = addDaysIso(drag.origStart, drag.deltaDays);
    return {
      start: nextStart > drag.origEnd ? drag.origEnd : nextStart,
      end: drag.origEnd,
    };
  }
  const nextEnd = addDaysIso(drag.origEnd, drag.deltaDays);
  return {
    start: drag.origStart,
    end: nextEnd < drag.origStart ? drag.origStart : nextEnd,
  };
}

export interface KanbanGanttViewProps {
  readonly lang: KanbanLang;
  readonly todos: readonly KanbanTodoItem[];
  readonly threads: readonly EnrichedThread[];
  readonly threadSchedules: Readonly<Record<string, KanbanTaskSchedule>>;
  readonly onUpdateTodoSchedule: (
    todoId: string,
    next: { readonly startDate?: string | undefined; readonly dueDate?: string | undefined },
  ) => void;
  readonly onUpdateThreadSchedule: (
    threadKey: string,
    next: { readonly startDate?: string | undefined; readonly dueDate?: string | undefined },
  ) => void;
  readonly onSelectThread: (threadKey: string) => void;
  readonly onEditTodo: (todo: KanbanTodoItem) => void;
  readonly onLaunchTodo: (todo: KanbanTodoItem) => void;
  readonly scheduledTasks?: readonly ScopedScheduledTask[];
  readonly onEditScheduledTask?: (item: ScopedScheduledTask) => void;
}

export function KanbanGanttView({
  lang,
  todos,
  threads,
  threadSchedules,
  onUpdateTodoSchedule,
  onUpdateThreadSchedule,
  onSelectThread,
  onEditTodo,
  onLaunchTodo,
  scheduledTasks = [],
  onEditScheduledTask,
}: KanbanGanttViewProps) {
  const [zoom, setZoom] = useState<GanttZoom>("week");
  const [groupBy, setGroupBy] = useState<GanttGroupBy>("project");
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(() => new Set());
  const [scheduledGroupExpanded, setScheduledGroupExpanded] = useState(false);
  const [unscheduledOpen, setUnscheduledOpen] = useState(true);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const movedRef = useRef(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const didInitialScrollRef = useRef(false);

  const today = todayIsoDate();
  const dayWidth = DAY_WIDTH_PX[zoom];

  const entries: readonly GanttEntry[] = useMemo(() => {
    const out: GanttEntry[] = [];
    for (const todo of todos) {
      out.push({
        id: `todo:${todo.id}`,
        kind: "todo",
        title: todo.title,
        projectTitle: todo.projectTitle,
        projectColor: "#64748b",
        status: "todo",
        startDate: normalizeIsoDate(todo.startDate),
        dueDate: normalizeIsoDate(todo.dueDate),
        todo,
      });
    }
    for (const item of threads) {
      const sched = threadSchedules[item.key];
      const status: GanttStatusKind = item.isWorking
        ? "running"
        : item.column === "confirm"
          ? "confirm"
          : item.column === "archived" || item.column === "viewed"
            ? "done"
            : "running";
      out.push({
        id: `thread:${item.key}`,
        kind: "thread",
        title: item.thread.title || tk(lang, "(Tanpa judul)", "(Untitled)"),
        projectTitle: item.projectTitle,
        projectColor: item.projectColor,
        status,
        startDate: normalizeIsoDate(sched?.startDate),
        dueDate: normalizeIsoDate(sched?.dueDate),
        thread: item,
      });
    }
    return out;
  }, [todos, threads, threadSchedules, lang]);

  const scheduledEntries = useMemo(
    () => entries.filter((e) => Boolean(e.startDate || e.dueDate)),
    [entries],
  );
  const unscheduledEntries = useMemo(
    () => entries.filter((e) => !e.startDate && !e.dueDate),
    [entries],
  );
  const overdueCount = useMemo(
    () =>
      scheduledEntries.filter((e) => isOverdueDate(e.dueDate, e.status === "done")).length,
    [scheduledEntries],
  );

  // Timeline window covers today with comfortable padding and all scheduled bars
  const { windowStart, totalDays } = useMemo(() => {
    let minIso = addDaysIso(today, -14);
    let maxIso = addDaysIso(today, 45);
    for (const e of scheduledEntries) {
      if (e.startDate && parseIsoDateLocal(e.startDate)) {
        if (e.startDate < minIso) minIso = addDaysIso(e.startDate, -7);
        if (e.startDate > maxIso) maxIso = addDaysIso(e.startDate, 14);
      }
      if (e.dueDate && parseIsoDateLocal(e.dueDate)) {
        if (e.dueDate < minIso) minIso = addDaysIso(e.dueDate, -7);
        if (e.dueDate > maxIso) maxIso = addDaysIso(e.dueDate, 14);
      }
    }
    const span = Math.max(45, Math.min(366, diffDaysIso(minIso, maxIso) + 1));
    return { windowStart: minIso, totalDays: span };
  }, [scheduledEntries, today]);

  const todayOffsetDays = diffDaysIso(windowStart, today);
  const timelineWidthPx = totalDays * dayWidth;

  const days = useMemo(() => {
    const list: {
      readonly iso: string;
      readonly date: Date;
      readonly dayNum: number;
      readonly weekday: string;
      readonly isWeekend: boolean;
      readonly isToday: boolean;
      readonly monthKey: string;
      readonly monthLabel: string;
    }[] = [];
    const locale = lang === "id" ? "id-ID" : "en-US";
    const monthFmt = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" });
    const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    const base = parseIsoDateLocal(windowStart) ?? new Date();
    for (let i = 0; i < totalDays; i += 1) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      const iso = formatIsoDateLocal(d);
      const dow = d.getDay();
      list.push({
        iso,
        date: d,
        dayNum: d.getDate(),
        weekday: weekdayFmt.format(d),
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === today,
        monthKey: `${d.getFullYear()}-${d.getMonth()}`,
        monthLabel: monthFmt.format(d),
      });
    }
    return list;
  }, [windowStart, totalDays, today, lang]);

  const monthSpans = useMemo(() => {
    const spans: { readonly key: string; readonly label: string; readonly count: number }[] = [];
    for (const day of days) {
      const last = spans[spans.length - 1];
      if (last && last.key === day.monthKey) {
        spans[spans.length - 1] = { ...last, count: last.count + 1 };
      } else {
        spans.push({ key: day.monthKey, label: day.monthLabel, count: 1 });
      }
    }
    return spans;
  }, [days]);

  const groups = useMemo(() => {
    const sorted = [...scheduledEntries].sort((a, b) => {
      const aDate = a.startDate ?? a.dueDate ?? "9999-12-31";
      const bDate = b.startDate ?? b.dueDate ?? "9999-12-31";
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      return a.title.localeCompare(b.title);
    });
    if (groupBy === "flat") {
      return [{ key: "__all__", label: tk(lang, "Semua tugas", "All tasks"), color: null, items: sorted }];
    }
    const map = new Map<string, { key: string; label: string; color: string | null; items: GanttEntry[] }>();
    for (const entry of sorted) {
      const key = groupBy === "project" ? entry.projectTitle : entry.status;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          label: groupBy === "project" ? entry.projectTitle : statusLabel(entry.status, lang),
          color: groupBy === "project" ? entry.projectColor : null,
          items: [],
        };
        map.set(key, group);
      }
      group.items.push(entry);
    }
    const list = [...map.values()];
    if (groupBy === "status") {
      list.sort(
        (a, b) =>
          statusOrder(a.key as GanttStatusKind) - statusOrder(b.key as GanttStatusKind),
      );
    } else {
      list.sort((a, b) => a.label.localeCompare(b.label));
    }
    return list;
  }, [scheduledEntries, groupBy, lang]);

  const scrollToToday = (behavior: ScrollBehavior = "smooth") => {
    const el = scrollerRef.current;
    if (!el) return;
    const targetLeft = Math.max(0, todayOffsetDays * dayWidth - el.clientWidth * 0.25);
    el.scrollTo({ left: targetLeft, behavior });
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- centers timeline near today on first render or zoom change
  useEffect(() => {
    if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
      scrollToToday("auto");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  const commitSchedule = (
    entry: GanttEntry,
    next: { readonly startDate?: string | undefined; readonly dueDate?: string | undefined },
  ) => {
    if (entry.kind === "todo" && entry.todo) {
      onUpdateTodoSchedule(entry.todo.id, next);
    } else if (entry.kind === "thread" && entry.thread) {
      onUpdateThreadSchedule(entry.thread.key, next);
    }
  };

  const latestEntriesRef = useRef<readonly GanttEntry[]>(scheduledEntries);
  latestEntriesRef.current = scheduledEntries;
  const dayWidthRef = useRef(dayWidth);
  dayWidthRef.current = dayWidth;
  const commitScheduleRef = useRef(commitSchedule);
  commitScheduleRef.current = commitSchedule;
  const dragCleanupRef = useRef<(() => void) | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cleans up window pointer listeners on unmount
  useEffect(() => () => dragCleanupRef.current?.(), []);

  const startBarDrag = (
    e: ReactPointerEvent,
    entry: GanttEntry,
    mode: DragState["mode"],
    origStart: string,
    origEnd: string,
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragCleanupRef.current?.();
    movedRef.current = false;

    const initial: DragState = {
      entryId: entry.id,
      mode,
      startClientX: e.clientX,
      origStart,
      origEnd,
      deltaDays: 0,
    };
    dragRef.current = initial;
    setDrag(initial);

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = "none";
    document.body.style.cursor = mode === "move" ? "grabbing" : "ew-resize";

    const finish = (commit: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      dragCleanupRef.current = null;
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;

      const cur = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!commit || !cur || cur.deltaDays === 0) return;

      const target = latestEntriesRef.current.find((x) => x.id === cur.entryId);
      if (!target) return;
      const range = previewRange(cur);
      if (!target.startDate && target.dueDate && cur.mode === "move") {
        commitScheduleRef.current(target, { startDate: undefined, dueDate: range.end });
      } else {
        commitScheduleRef.current(target, { startDate: range.start, dueDate: range.end });
      }
    };

    const onMove = (ev: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dx = ev.clientX - cur.startClientX;
      if (Math.abs(dx) > 3) movedRef.current = true;
      const stepPx = Math.max(1, dayWidthRef.current);
      const nextDelta = Math.round(dx / stepPx);
      if (nextDelta !== cur.deltaDays) {
        const updated: DragState = { ...cur, deltaDays: nextDelta };
        dragRef.current = updated;
        setDrag(updated);
      }
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    dragCleanupRef.current = () => finish(false);
  };

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Compact Gantt toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/25 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            aria-label={tk(lang, "Skala waktu Gantt", "Gantt zoom level")}
            variant="segmented"
            size="segmented"
            value={[zoom]}
            onValueChange={(values) => {
              const next = values[0];
              if (next === "day" || next === "week" || next === "month") setZoom(next);
            }}
          >
            <Toggle value="day" className={KANBAN_TOGGLE_SM_CLASS}>
              {tk(lang, "Hari", "Day")}
            </Toggle>
            <Toggle value="week" className={KANBAN_TOGGLE_SM_CLASS}>
              {tk(lang, "Minggu", "Week")}
            </Toggle>
            <Toggle value="month" className={KANBAN_TOGGLE_SM_CLASS}>
              {tk(lang, "Bulan", "Month")}
            </Toggle>
          </ToggleGroup>

          <ToggleGroup
            aria-label={tk(lang, "Kelompokkan Gantt", "Group Gantt rows")}
            variant="segmented"
            size="segmented"
            value={[groupBy]}
            onValueChange={(values) => {
              const next = values[0];
              if (next === "project" || next === "status" || next === "flat") setGroupBy(next);
            }}
          >
            <Toggle value="project" className={KANBAN_TOGGLE_SM_CLASS}>
              {tk(lang, "Proyek", "Project")}
            </Toggle>
            <Toggle value="status" className={KANBAN_TOGGLE_SM_CLASS}>
              {tk(lang, "Status", "Status")}
            </Toggle>
            <Toggle value="flat" className={KANBAN_TOGGLE_SM_CLASS}>
              {tk(lang, "Datar", "Flat")}
            </Toggle>
          </ToggleGroup>

          <Button size="xs" variant="outline" onClick={() => scrollToToday("smooth")}>
            <CalendarIcon aria-hidden="true" className="size-3" />
            {tk(lang, "Hari ini", "Today")}
          </Button>
        </div>

        <div className="flex items-center gap-1.5 text-2xs text-muted-foreground tabular-nums">
          <Badge variant="outline" size="sm" className="tabular-nums">
            {tk(lang, `${scheduledEntries.length} terjadwal`, `${scheduledEntries.length} scheduled`)}
          </Badge>
          {overdueCount > 0 ? (
            <Badge variant="error" size="sm" className="tabular-nums">
              {tk(lang, `${overdueCount} terlambat`, `${overdueCount} overdue`)}
            </Badge>
          ) : null}
          <Badge variant="secondary" size="sm" className="tabular-nums">
            {tk(
              lang,
              `${unscheduledEntries.length} belum terjadwal`,
              `${unscheduledEntries.length} unscheduled`,
            )}
          </Badge>
        </div>
      </div>

      {/* Main Gantt split timeline */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          ref={scrollerRef}
          className="min-h-0 flex-1 overflow-auto overscroll-contain"
        >
          <div className="min-w-fit">
            {/* Sticky timeline header */}
            <div className="sticky top-0 z-20 flex border-b border-border bg-card">
              <div
                className={cn(
                  LABEL_COL_WIDTH_CLASS,
                  "sticky left-0 z-30 flex shrink-0 items-end border-r border-border bg-card px-3 py-2 text-2xs font-semibold text-muted-foreground",
                )}
              >
                {tk(lang, "Tugas", "Task")}
              </div>
              <div style={{ width: timelineWidthPx }} className="shrink-0">
                {/* Month row */}
                <div className="flex h-6 border-b border-border/60 text-[10px] font-medium text-muted-foreground">
                  {monthSpans.map((m) => (
                    <div
                      key={m.key}
                      style={{ width: m.count * dayWidth }}
                      className="flex shrink-0 items-center truncate border-r border-border/50 px-2"
                    >
                      {m.label}
                    </div>
                  ))}
                </div>
                {/* Day row */}
                <div className="flex h-6 text-[10px] tabular-nums text-muted-foreground">
                  {days.map((d) => {
                    const showNum =
                      zoom === "day" ||
                      (zoom === "week" && (d.dayNum % 2 === 1 || d.isToday)) ||
                      (zoom === "month" && (d.dayNum === 1 || d.dayNum === 15 || d.isToday));
                    return (
                      <div
                        key={d.iso}
                        style={{ width: dayWidth }}
                        className={cn(
                          "flex shrink-0 flex-col items-center justify-center border-r border-border/30",
                          d.isWeekend && "bg-muted/35",
                          d.isToday && "bg-accent font-semibold text-foreground",
                        )}
                      >
                        {showNum ? (
                          <span>{zoom === "day" ? `${d.weekday}${d.dayNum}` : d.dayNum}</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Body rows */}
            {scheduledEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                <CalendarIcon aria-hidden="true" className="size-6 text-muted-foreground" />
                <p className="text-xs font-medium text-foreground">
                  {tk(lang, "Belum ada tugas terjadwal", "No scheduled tasks yet")}
                </p>
                <p className="max-w-sm text-2xs text-muted-foreground">
                  {tk(
                    lang,
                    "Tambahkan tanggal mulai atau tenggat pada tugas di bawah (atau saat membuat tugas baru) untuk melihatnya di timeline Gantt.",
                    "Set a start or due date on any task below (or in New task) to display it on the Gantt timeline.",
                  )}
                </p>
              </div>
            ) : (
              groups.map((group) => {
                const isCollapsed = collapsedGroups.has(group.key);
                let summaryMinStart: string | undefined;
                let summaryMaxEnd: string | undefined;
                let summaryDoneCount = 0;
                let summaryHasOverdue = false;
                for (const item of group.items) {
                  const s = item.startDate ?? item.dueDate;
                  const e = item.dueDate ?? item.startDate;
                  if (s && (!summaryMinStart || s < summaryMinStart)) summaryMinStart = s;
                  if (e && (!summaryMaxEnd || e > summaryMaxEnd)) summaryMaxEnd = e;
                  if (item.status === "done") summaryDoneCount += 1;
                  if (isOverdueDate(item.dueDate, item.status === "done")) summaryHasOverdue = true;
                }
                const summaryTotal = group.items.length;
                const summaryRemaining = summaryTotal - summaryDoneCount;
                const summaryRemainingPct =
                  summaryTotal > 0 ? Math.round((summaryRemaining / summaryTotal) * 100) : 0;
                const summaryDonePct = 100 - summaryRemainingPct;
                const summaryLeftPx = summaryMinStart
                  ? diffDaysIso(windowStart, summaryMinStart) * dayWidth
                  : 0;
                const summaryDurationDays =
                  summaryMinStart && summaryMaxEnd
                    ? Math.max(1, diffDaysIso(summaryMinStart, summaryMaxEnd) + 1)
                    : 1;
                const summaryWidthPx = Math.max(20, summaryDurationDays * dayWidth);
                const summaryRangeText =
                  summaryMinStart && summaryMaxEnd
                    ? summaryMinStart === summaryMaxEnd
                      ? formatShortDateLabel(summaryMinStart, lang)
                      : `${formatShortDateLabel(summaryMinStart, lang)} - ${formatShortDateLabel(summaryMaxEnd, lang)}`
                    : "";

                return (
                  <div key={group.key}>
                    {groupBy !== "flat" ? (
                      <div className="flex border-b border-border/60 bg-muted/30">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.key)}
                          className={cn(
                            LABEL_COL_WIDTH_CLASS,
                            "sticky left-0 z-10 flex h-8 shrink-0 items-center gap-1.5 border-r border-border bg-muted/40 px-3 text-left text-2xs font-semibold text-foreground transition-colors hover:bg-muted/70",
                            KANBAN_FOCUS_RING_CLASS,
                          )}
                        >
                          {isCollapsed ? (
                            <ChevronRightIcon aria-hidden="true" className="size-3 shrink-0" />
                          ) : (
                            <ChevronDownIcon aria-hidden="true" className="size-3 shrink-0" />
                          )}
                          {group.color ? (
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: group.color }}
                            />
                          ) : null}
                          <span className="truncate">{group.label}</span>
                          <span className="ml-auto flex shrink-0 items-center gap-1">
                            {isCollapsed && summaryTotal > 0 ? (
                              <Badge
                                variant={
                                  summaryHasOverdue
                                    ? "error"
                                    : summaryRemaining === 0
                                      ? "success"
                                      : "secondary"
                                }
                                size="sm"
                                className="tabular-nums"
                              >
                                {tk(
                                  lang,
                                  `${summaryRemainingPct}% tersisa`,
                                  `${summaryRemainingPct}% left`,
                                )}
                              </Badge>
                            ) : null}
                            <Badge variant="outline" size="sm" className="tabular-nums">
                              {summaryTotal}
                            </Badge>
                          </span>
                        </button>
                        <div style={{ width: timelineWidthPx }} className="relative h-8 shrink-0">
                          {todayOffsetDays >= 0 && todayOffsetDays < totalDays ? (
                            <div
                              aria-hidden="true"
                              style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                              className="pointer-events-none absolute inset-y-0 z-[1] w-px bg-ring/55"
                            />
                          ) : null}
                          {isCollapsed && summaryMinStart && summaryMaxEnd ? (
                            <Tooltip>
                              <TooltipTrigger
                                delay={200}
                                closeDelay={80}
                                render={
                                  <button
                                    type="button"
                                    onClick={() => toggleGroup(group.key)}
                                    style={{
                                      left: summaryLeftPx + 1,
                                      width: Math.max(20, summaryWidthPx - 2),
                                      top: 6,
                                    }}
                                    aria-label={tk(
                                      lang,
                                      `${group.label}: ${summaryRangeText}, ${summaryRemainingPct}% belum dikerjakan`,
                                      `${group.label}: ${summaryRangeText}, ${summaryRemainingPct}% remaining`,
                                    )}
                                    className={cn(
                                      "absolute z-[2] flex h-5 items-center overflow-hidden rounded-md border text-[10px] font-medium tabular-nums transition-colors",
                                      KANBAN_FOCUS_RING_CLASS,
                                      summaryHasOverdue
                                        ? "border-destructive/45 bg-card text-destructive-foreground"
                                        : "border-input bg-card text-foreground",
                                    )}
                                  />
                                }
                              >
                                <span
                                  aria-hidden="true"
                                  style={{ width: `${summaryRemainingPct}%` }}
                                  className={cn(
                                    "pointer-events-none absolute inset-y-0 left-0",
                                    summaryHasOverdue
                                      ? "bg-destructive/20 dark:bg-destructive/28"
                                      : "bg-info/20 dark:bg-info/28",
                                  )}
                                />
                                <span className="pointer-events-none relative z-[1] flex w-full items-center justify-between gap-1.5 px-1.5">
                                  <span className="truncate">{summaryRangeText}</span>
                                  {summaryWidthPx >= 90 ? (
                                    <span className="shrink-0 opacity-80">
                                      {`${summaryRemainingPct}%`}
                                    </span>
                                  ) : null}
                                </span>
                              </TooltipTrigger>
                              <TooltipPopup side="top">
                                <div className="flex flex-col gap-0.5 text-2xs">
                                  <span className="font-semibold">{group.label}</span>
                                  <span className="tabular-nums text-muted-foreground">
                                    {`${summaryRangeText} (${summaryDurationDays}d)`}
                                  </span>
                                  <span className="tabular-nums text-muted-foreground">
                                    {tk(
                                      lang,
                                      `${summaryRemaining}/${summaryTotal} belum dikerjakan (${summaryRemainingPct}%)`,
                                      `${summaryRemaining}/${summaryTotal} remaining (${summaryRemainingPct}%)`,
                                    )}
                                  </span>
                                  <span className="tabular-nums text-muted-foreground">
                                    {tk(
                                      lang,
                                      `${summaryDoneCount}/${summaryTotal} selesai (${summaryDonePct}%)`,
                                      `${summaryDoneCount}/${summaryTotal} done (${summaryDonePct}%)`,
                                    )}
                                  </span>
                                </div>
                              </TooltipPopup>
                            </Tooltip>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {!isCollapsed
                      ? group.items.map((entry) => {
                          const isMilestone = !entry.startDate && Boolean(entry.dueDate);
                          const origStart = entry.startDate ?? entry.dueDate!;
                          const origEnd = entry.dueDate ?? entry.startDate!;
                          const activeDrag = drag?.entryId === entry.id ? drag : null;
                          const range = activeDrag
                            ? previewRange(activeDrag)
                            : { start: origStart, end: origEnd };
                          const leftIdx = diffDaysIso(windowStart, range.start);
                          const durationDays = Math.max(1, diffDaysIso(range.start, range.end) + 1);
                          const barLeft = leftIdx * dayWidth;
                          const barWidth = isMilestone
                            ? dayWidth
                            : Math.max(dayWidth, durationDays * dayWidth);
                          const overdue = isOverdueDate(
                            entry.dueDate ?? (isMilestone ? range.end : undefined),
                            entry.status === "done",
                          );

                          return (
                            <div
                              key={entry.id}
                              className="group/row flex border-b border-border/45 hover:bg-accent/20"
                            >
                              {/* Sticky task label cell */}
                              <div
                                className={cn(
                                  LABEL_COL_WIDTH_CLASS,
                                  "sticky left-0 z-10 flex h-10 shrink-0 items-center justify-between gap-2 border-r border-border bg-card px-3",
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (entry.kind === "thread" && entry.thread) {
                                      onSelectThread(entry.thread.key);
                                    } else if (entry.todo) {
                                      onEditTodo(entry.todo);
                                    }
                                  }}
                                  className={cn(
                                    "flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left text-xs text-foreground transition-colors hover:text-foreground/80",
                                    KANBAN_FOCUS_RING_CLASS,
                                  )}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="size-1.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: entry.projectColor }}
                                  />
                                  <span className="truncate font-medium">{entry.title}</span>
                                </button>
                                <KanbanDateRangePicker
                                  lang={lang}
                                  compact
                                  placement="bottom"
                                  startDate={entry.startDate}
                                  dueDate={entry.dueDate}
                                  overdue={overdue}
                                  onChange={(next) => commitSchedule(entry, next)}
                                  className="h-5.5 px-1.5 text-[10px]"
                                />
                              </div>

                              {/* Timeline track */}
                              <div
                                style={{ width: timelineWidthPx }}
                                className="relative h-10 shrink-0"
                              >
                                {/* Weekend columns */}
                                {days.map((d, idx) =>
                                  d.isWeekend ? (
                                    <div
                                      key={d.iso}
                                      aria-hidden="true"
                                      style={{ left: idx * dayWidth, width: dayWidth }}
                                      className="pointer-events-none absolute inset-y-0 bg-muted/25"
                                    />
                                  ) : null,
                                )}

                                {/* Today vertical marker */}
                                {todayOffsetDays >= 0 && todayOffsetDays < totalDays ? (
                                  <div
                                    aria-hidden="true"
                                    style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                                    className="pointer-events-none absolute inset-y-0 z-[1] w-px bg-ring/55"
                                  />
                                ) : null}

                                {/* Bar or Milestone */}
                                {activeDrag ? (
                                  <div
                                    aria-hidden="true"
                                    style={{
                                      left: isMilestone
                                        ? barLeft + dayWidth / 2 + 18
                                        : barLeft + barWidth + 8,
                                      top: 10,
                                    }}
                                    className="pointer-events-none absolute z-[15] rounded-sm border border-border bg-popover px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-popover-foreground shadow-xs tabular-nums"
                                  >
                                    {range.start === range.end
                                      ? formatShortDateLabel(range.start, lang)
                                      : `${formatShortDateLabel(range.start, lang)} - ${formatShortDateLabel(range.end, lang)}`}
                                  </div>
                                ) : null}
                                <Tooltip open={drag ? false : undefined}>
                                  <TooltipTrigger
                                    delay={250}
                                    closeDelay={80}
                                    render={
                                      isMilestone ? (
                                        <button
                                          type="button"
                                          onPointerDown={(e) =>
                                            startBarDrag(e, entry, "move", origStart, origEnd)
                                          }
                                          onClick={() => {
                                            if (movedRef.current) return;
                                            if (entry.kind === "thread" && entry.thread) {
                                              onSelectThread(entry.thread.key);
                                            } else if (entry.todo) {
                                              onEditTodo(entry.todo);
                                            }
                                          }}
                                          style={{
                                            left: barLeft + dayWidth / 2 - 14,
                                            top: 6,
                                          }}
                                          aria-label={entry.title}
                                          className={cn(
                                            "absolute z-[2] flex size-7 cursor-grab touch-none items-center justify-center rounded-sm select-none active:cursor-grabbing",
                                            KANBAN_FOCUS_RING_CLASS,
                                          )}
                                        />
                                      ) : (
                                        <div
                                          role="button"
                                          tabIndex={0}
                                          onPointerDown={(e) =>
                                            startBarDrag(e, entry, "move", origStart, origEnd)
                                          }
                                          onClick={() => {
                                            if (movedRef.current) return;
                                            if (entry.kind === "thread" && entry.thread) {
                                              onSelectThread(entry.thread.key);
                                            } else if (entry.todo) {
                                              onEditTodo(entry.todo);
                                            }
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                              e.preventDefault();
                                              if (entry.kind === "thread" && entry.thread) {
                                                onSelectThread(entry.thread.key);
                                              } else if (entry.todo) {
                                                onEditTodo(entry.todo);
                                              }
                                            }
                                          }}
                                          style={{ left: barLeft + 1, width: Math.max(20, barWidth - 2), top: 8 }}
                                          className={cn(
                                            "group/bar absolute z-[2] flex h-6 cursor-grab touch-none items-center rounded-md border px-2 text-2xs font-medium select-none transition-colors active:cursor-grabbing",
                                            KANBAN_FOCUS_RING_CLASS,
                                            barClasses(entry.status, overdue),
                                            activeDrag && "ring-2 ring-ring",
                                          )}
                                        />
                                      )
                                    }
                                  >
                                    {isMilestone ? (
                                      <span
                                        aria-hidden="true"
                                        className={cn(
                                          "pointer-events-none block size-3.5 rotate-45 rounded-[2px] border transition-colors",
                                          barClasses(entry.status, overdue),
                                          activeDrag && "ring-2 ring-ring",
                                        )}
                                      />
                                    ) : (
                                      <>
                                        <span
                                          onPointerDown={(e) =>
                                            startBarDrag(
                                              e,
                                              entry,
                                              "resize-start",
                                              origStart,
                                              origEnd,
                                            )
                                          }
                                          aria-hidden="true"
                                          className="absolute inset-y-0 left-0 z-[3] w-2 cursor-ew-resize touch-none rounded-l-md hover:bg-foreground/20"
                                        />
                                        <span className="pointer-events-none truncate">{entry.title}</span>
                                        <span
                                          onPointerDown={(e) =>
                                            startBarDrag(
                                              e,
                                              entry,
                                              "resize-end",
                                              origStart,
                                              origEnd,
                                            )
                                          }
                                          aria-hidden="true"
                                          className="absolute inset-y-0 right-0 z-[3] w-2 cursor-ew-resize touch-none rounded-r-md hover:bg-foreground/20"
                                        />
                                      </>
                                    )}
                                  </TooltipTrigger>
                                  <TooltipPopup side="top">
                                    <div className="flex flex-col gap-0.5 text-2xs">
                                      <span className="font-semibold">{entry.title}</span>
                                      <span className="text-muted-foreground">
                                        {`${entry.projectTitle} (${statusLabel(entry.status, lang)})`}
                                      </span>
                                      <span className="tabular-nums text-muted-foreground">
                                        {range.start === range.end
                                          ? formatShortDateLabel(range.start, lang)
                                          : `${formatShortDateLabel(range.start, lang)} - ${formatShortDateLabel(range.end, lang)} (${durationDays}d)`}
                                      </span>
                                    </div>
                                  </TooltipPopup>
                                </Tooltip>
                              </div>
                            </div>
                          );
                        })
                      : null}
                  </div>
                );
              })
            )}

            {/* Collapsible Scheduled Tasks group (default collapsed, read-only markers) */}
            {(() => {
              const timedScheduled = scheduledTasks.filter(
                (item) => item.task.schedule.type !== "webhook",
              );
              if (timedScheduled.length === 0) return null;
              const projected = timedScheduled.map((item) => ({
                item,
                dates: projectScheduledOccurrences(item.task, windowStart, totalDays, today),
              }));
              let minOcc: string | undefined;
              let maxOcc: string | undefined;
              for (const row of projected) {
                for (const d of row.dates) {
                  if (!minOcc || d < minOcc) minOcc = d;
                  if (!maxOcc || d > maxOcc) maxOcc = d;
                }
              }
              const enabledCount = timedScheduled.filter((x) => x.task.enabled).length;
              const occLeftPx = minOcc ? diffDaysIso(windowStart, minOcc) * dayWidth : 0;
              const occSpanDays =
                minOcc && maxOcc ? Math.max(1, diffDaysIso(minOcc, maxOcc) + 1) : 1;
              const occWidthPx = Math.max(20, occSpanDays * dayWidth);
              const occRangeText =
                minOcc && maxOcc
                  ? minOcc === maxOcc
                    ? formatShortDateLabel(minOcc, lang)
                    : `${formatShortDateLabel(minOcc, lang)} - ${formatShortDateLabel(maxOcc, lang)}`
                  : "";

              return (
                <div className="border-t border-border/70">
                  <div className="flex border-b border-border/60 bg-muted/30">
                    <button
                      type="button"
                      onClick={() => setScheduledGroupExpanded((v) => !v)}
                      className={cn(
                        LABEL_COL_WIDTH_CLASS,
                        "sticky left-0 z-10 flex h-8 shrink-0 items-center gap-1.5 border-r border-border bg-muted/40 px-3 text-left text-2xs font-semibold text-foreground transition-colors hover:bg-muted/70",
                        KANBAN_FOCUS_RING_CLASS,
                      )}
                    >
                      {scheduledGroupExpanded ? (
                        <ChevronDownIcon aria-hidden="true" className="size-3 shrink-0" />
                      ) : (
                        <ChevronRightIcon aria-hidden="true" className="size-3 shrink-0" />
                      )}
                      <CalendarClockIcon
                        aria-hidden="true"
                        className="size-3 shrink-0 text-muted-foreground"
                      />
                      <span className="truncate">{tk(lang, "Terjadwal", "Scheduled")}</span>
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        <Badge variant="secondary" size="sm" className="tabular-nums">
                          {tk(lang, `${enabledCount} aktif`, `${enabledCount} active`)}
                        </Badge>
                        <Badge variant="outline" size="sm" className="tabular-nums">
                          {timedScheduled.length}
                        </Badge>
                      </span>
                    </button>
                    <div style={{ width: timelineWidthPx }} className="relative h-8 shrink-0">
                      {todayOffsetDays >= 0 && todayOffsetDays < totalDays ? (
                        <div
                          aria-hidden="true"
                          style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                          className="pointer-events-none absolute inset-y-0 z-[1] w-px bg-ring/55"
                        />
                      ) : null}
                      {!scheduledGroupExpanded && minOcc && maxOcc ? (
                        <Tooltip>
                          <TooltipTrigger
                            delay={200}
                            closeDelay={80}
                            render={
                              <button
                                type="button"
                                onClick={() => setScheduledGroupExpanded(true)}
                                style={{
                                  left: occLeftPx + 1,
                                  width: Math.max(20, occWidthPx - 2),
                                  top: 6,
                                }}
                                aria-label={tk(
                                  lang,
                                  `Terjadwal: ${occRangeText}`,
                                  `Scheduled: ${occRangeText}`,
                                )}
                                className={cn(
                                  "absolute z-[2] flex h-5 items-center overflow-hidden rounded-md border border-dashed border-info/45 bg-info/10 px-1.5 text-[10px] font-medium text-info-foreground tabular-nums transition-colors hover:bg-info/18 dark:bg-info/16",
                                  KANBAN_FOCUS_RING_CLASS,
                                )}
                              />
                            }
                          >
                            <span className="pointer-events-none truncate">{occRangeText}</span>
                          </TooltipTrigger>
                          <TooltipPopup side="top">
                            <div className="flex flex-col gap-0.5 text-2xs">
                              <span className="font-semibold">
                                {tk(lang, "Tugas terjadwal", "Scheduled tasks")}
                              </span>
                              <span className="tabular-nums text-muted-foreground">
                                {occRangeText}
                              </span>
                              <span className="text-muted-foreground">
                                {tk(
                                  lang,
                                  `${enabledCount}/${timedScheduled.length} aktif (klik untuk melihat)`,
                                  `${enabledCount}/${timedScheduled.length} active (click to expand)`,
                                )}
                              </span>
                            </div>
                          </TooltipPopup>
                        </Tooltip>
                      ) : null}
                    </div>
                  </div>

                  {scheduledGroupExpanded
                    ? projected.map(({ item, dates }) => {
                        const t = item.task;
                        const isOnce = t.schedule.type === "once";
                        const summary = formatScheduledTaskSummary(t.schedule, lang);
                        return (
                          <div
                            key={item.key}
                            className="flex border-b border-border/45 hover:bg-accent/20"
                          >
                            <div
                              className={cn(
                                LABEL_COL_WIDTH_CLASS,
                                "sticky left-0 z-10 flex h-9 shrink-0 items-center justify-between gap-2 border-r border-border bg-card px-3",
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => onEditScheduledTask?.(item)}
                                className={cn(
                                  "flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left text-xs text-foreground transition-colors hover:text-foreground/80",
                                  KANBAN_FOCUS_RING_CLASS,
                                )}
                              >
                                <span
                                  aria-hidden="true"
                                  className="size-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: item.projectColor }}
                                />
                                <span className="truncate font-medium">{t.title}</span>
                              </button>
                              <Badge
                                variant={t.enabled ? "secondary" : "outline"}
                                size="sm"
                                className="shrink-0 tabular-nums"
                              >
                                {summary}
                              </Badge>
                            </div>
                            <div style={{ width: timelineWidthPx }} className="relative h-9 shrink-0">
                              {todayOffsetDays >= 0 && todayOffsetDays < totalDays ? (
                                <div
                                  aria-hidden="true"
                                  style={{ left: todayOffsetDays * dayWidth + dayWidth / 2 }}
                                  className="pointer-events-none absolute inset-y-0 z-[1] w-px bg-ring/55"
                                />
                              ) : null}
                              {dates.map((iso) => {
                                const leftIdx = diffDaysIso(windowStart, iso);
                                if (leftIdx < 0 || leftIdx >= totalDays) return null;
                                const centerPx = leftIdx * dayWidth + dayWidth / 2;
                                return (
                                  <Tooltip key={iso}>
                                    <TooltipTrigger
                                      delay={180}
                                      closeDelay={80}
                                      render={
                                        <button
                                          type="button"
                                          onClick={() => onEditScheduledTask?.(item)}
                                          aria-label={`${t.title} (${formatShortDateLabel(iso, lang)})`}
                                          style={{
                                            left: centerPx - 6,
                                            top: 12,
                                          }}
                                          className={cn(
                                            "absolute z-[2] size-3 border transition-colors",
                                            KANBAN_FOCUS_RING_CLASS,
                                            isOnce ? "rotate-45 rounded-[2px]" : "rounded-full",
                                            t.enabled
                                              ? "border-info/60 bg-info/30 hover:bg-info/50"
                                              : "border-input bg-muted opacity-65",
                                          )}
                                        />
                                      }
                                    />
                                    <TooltipPopup side="top">
                                      <div className="flex flex-col gap-0.5 text-2xs">
                                        <span className="font-semibold">{t.title}</span>
                                        <span className="text-muted-foreground">{summary}</span>
                                        <span className="tabular-nums text-muted-foreground">
                                          {t.nextRunAt && iso === formatIsoDateLocal(new Date(t.nextRunAt))
                                            ? tk(
                                                lang,
                                                `Berikutnya: ${formatScheduledDateTime(t.nextRunAt)}`,
                                                `Next: ${formatScheduledDateTime(t.nextRunAt)}`,
                                              )
                                            : formatShortDateLabel(iso, lang)}
                                        </span>
                                      </div>
                                    </TooltipPopup>
                                  </Tooltip>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    : null}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Collapsible Unscheduled Tray */}
        {unscheduledEntries.length > 0 ? (
          <div className="flex shrink-0 flex-col border-t border-border bg-muted/20">
            <button
              type="button"
              onClick={() => setUnscheduledOpen((v) => !v)}
              className={cn(
                "flex h-9 items-center justify-between gap-2 px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted/40",
                KANBAN_FOCUS_RING_CLASS,
              )}
            >
              <span className="flex items-center gap-1.5">
                {unscheduledOpen ? (
                  <ChevronDownIcon aria-hidden="true" className="size-3.5" />
                ) : (
                  <ChevronRightIcon aria-hidden="true" className="size-3.5" />
                )}
                <span>{tk(lang, "Belum terjadwal", "Unscheduled")}</span>
                <Badge variant="outline" size="sm" className="tabular-nums">
                  {unscheduledEntries.length}
                </Badge>
              </span>
              <span className="text-2xs font-normal text-muted-foreground">
                {tk(lang, "Atur tanggal agar masuk timeline", "Set dates to place on timeline")}
              </span>
            </button>
            {unscheduledOpen ? (
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto overscroll-contain border-t border-border/60 px-4 py-2 sm:grid-cols-2 lg:grid-cols-3">
                {unscheduledEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-2xs transition-colors hover:bg-accent/35"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (entry.kind === "thread" && entry.thread) {
                          onSelectThread(entry.thread.key);
                        } else if (entry.kind === "todo" && entry.todo) {
                          onEditTodo(entry.todo);
                        }
                      }}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-1.5 rounded-sm text-left",
                        KANBAN_FOCUS_RING_CLASS,
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: entry.projectColor }}
                      />
                      <span className="truncate font-medium text-foreground">{entry.title}</span>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      {entry.kind === "todo" && entry.todo ? (
                        <Button
                          size="icon-tiny"
                          variant="ghost-muted"
                          aria-label={tk(lang, "Jalankan todo", "Run todo")}
                          onClick={() => onLaunchTodo(entry.todo!)}
                        >
                          <PlayIcon aria-hidden="true" className="size-2.5" />
                        </Button>
                      ) : null}
                      <KanbanDateRangePicker
                        lang={lang}
                        compact
                        placement="top"
                        placeholder={tk(lang, "+ Tanggal", "+ Date")}
                        onChange={(next) => commitSchedule(entry, next)}
                        className="h-5.5 px-1.5 text-[10px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
