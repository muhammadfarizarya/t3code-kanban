import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";

import {
  type KanbanTaskPipeline,
  type PipelineDefaults,
  createDefaultPipelineDefaults,
  normalizePipelineDefaults,
} from "./kanbanThreebot";

export type KanbanViewMode = "board" | "pipeline" | "projects" | "list" | "gantt";
export type KanbanScopeFilter = "all" | "human" | "auto";
export type KanbanPriority = "high" | "normal" | "low";
export type CollectionStatus = "planned" | "in_progress" | "review" | "done";
export type TodoColumnFilter = "all" | "high";
export type KanbanLangPref = "auto" | "en" | "id";

export interface KanbanTodoItem {
  readonly id: string;
  readonly title: string;
  readonly prompt: string;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly projectTitle: string;
  readonly hostLabel: string;
  readonly priority: KanbanPriority;
  readonly modelSelection?: ModelSelection | null;
  readonly useWorktree?: boolean | undefined;
  readonly pipeline?: KanbanTaskPipeline | null | undefined;
  readonly startDate?: string | undefined;
  readonly dueDate?: string | undefined;
  readonly createdAt: string;
  readonly updatedAt?: string | undefined;
  readonly deletedAt?: string | undefined;
}

export interface KanbanCollection {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly status: CollectionStatus;
  readonly threadKeys: readonly string[];
  readonly notes: string;
  readonly updatedAt: string;
  readonly deletedAt?: string | undefined;
}

export interface KanbanPrefs {
  readonly view: KanbanViewMode;
  readonly scope: KanbanScopeFilter;
  readonly envFilter: string;
  readonly projectFilter: string;
  readonly projectFilters?: readonly string[];
  readonly collectionFilter: string;
  readonly hideStale48h: boolean;
  readonly notifyOnReview: boolean;
  readonly showTodoColumn: boolean;
  readonly showScheduledColumn?: boolean;
  readonly todoCategory: TodoColumnFilter;
  readonly focusMode?: boolean;
  readonly lang?: KanbanLangPref;
  readonly backlogSyncProjectKey?: string;
  readonly backlogSyncDisabled?: boolean;
}

export interface KanbanTaskSchedule {
  readonly startDate?: string | undefined;
  readonly dueDate?: string | undefined;
  readonly updatedAt: string;
}

const TODOS_KEY = "t3code:kanban:todos:v1";
const COLLECTIONS_KEY = "t3code:kanban:collections:v1";
const PREFS_KEY = "t3code:kanban:prefs:v2";
const PIPELINE_DEFAULTS_KEY = "t3code:kanban:pipeline-defaults:v1";
const THREAD_SCHEDULES_KEY = "t3code:kanban:thread-schedules:v1";
const THREAD_PIPELINES_KEY = "t3code:kanban:thread-pipelines:v1";

export const DEFAULT_PREFS: KanbanPrefs = {
  view: "board",
  scope: "human",
  envFilter: "ALL",
  projectFilter: "ALL",
  projectFilters: [],
  collectionFilter: "ALL",
  hideStale48h: false,
  notifyOnReview: true,
  showTodoColumn: true,
  showScheduledColumn: false,
  todoCategory: "all",
  focusMode: false,
  lang: "auto",
  backlogSyncProjectKey: "",
  backlogSyncDisabled: false,
};

export const COLLECTION_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
] as const;

export function loadKanbanTodos(): readonly KanbanTodoItem[] {
  try {
    const raw = localStorage.getItem(TODOS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as KanbanTodoItem[]).map((item) => {
      const startDate = healIsoDateString(item.startDate);
      const dueDate = healIsoDateString(item.dueDate);
      if (startDate === item.startDate && dueDate === item.dueDate) return item;
      return {
        ...item,
        ...(startDate ? { startDate } : { startDate: undefined }),
        ...(dueDate ? { dueDate } : { dueDate: undefined }),
      };
    });
  } catch {
    return [];
  }
}

export function saveKanbanTodos(items: readonly KanbanTodoItem[]): void {
  try {
    localStorage.setItem(TODOS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function loadKanbanCollections(): readonly KanbanCollection[] {
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as KanbanCollection[]) : [];
  } catch {
    return [];
  }
}

export function saveKanbanCollections(items: readonly KanbanCollection[]): void {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function getActiveProjectFilters(
  prefs: Pick<KanbanPrefs, "projectFilter" | "projectFilters">,
): readonly string[] {
  if (Array.isArray(prefs.projectFilters)) {
    return prefs.projectFilters.filter((k) => typeof k === "string" && k.length > 0 && k !== "ALL");
  }
  if (prefs.projectFilter && prefs.projectFilter !== "ALL") {
    return [prefs.projectFilter];
  }
  return [];
}

export function loadKanbanPrefs(): KanbanPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<KanbanPrefs>;
    const todoCategory: TodoColumnFilter = parsed.todoCategory === "high" ? "high" : "all";
    const lang: KanbanLangPref =
      parsed.lang === "id" || parsed.lang === "en" ? parsed.lang : "auto";
    const projectFilters = Array.isArray(parsed.projectFilters)
      ? parsed.projectFilters.filter((k): k is string => typeof k === "string" && k.length > 0 && k !== "ALL")
      : parsed.projectFilter && parsed.projectFilter !== "ALL"
        ? [parsed.projectFilter]
        : [];
    return { ...DEFAULT_PREFS, ...parsed, todoCategory, lang, projectFilters };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveKanbanPrefs(prefs: KanbanPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadPipelineDefaults(): PipelineDefaults {
  try {
    const raw = localStorage.getItem(PIPELINE_DEFAULTS_KEY);
    if (!raw) return createDefaultPipelineDefaults();
    const parsed = JSON.parse(raw) as Partial<PipelineDefaults>;
    return normalizePipelineDefaults(parsed);
  } catch {
    return createDefaultPipelineDefaults();
  }
}

export function savePipelineDefaults(defaults: PipelineDefaults): void {
  try {
    localStorage.setItem(PIPELINE_DEFAULTS_KEY, JSON.stringify(defaults));
  } catch {
    // ignore
  }
}

export function loadThreadPipelines(): Record<string, KanbanTaskPipeline> {
  try {
    const raw = localStorage.getItem(THREAD_PIPELINES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, KanbanTaskPipeline>)
      : {};
  } catch {
    return {};
  }
}

export function saveThreadPipelines(map: Readonly<Record<string, KanbanTaskPipeline>>): void {
  try {
    localStorage.setItem(THREAD_PIPELINES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function createKanbanId(prefix: string): string {
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
}

export function isoHoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

export function nowIsoString(): string {
  return new Date().toISOString();
}

export function playSoftNotificationTone(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // ignore audio block
  }
}

const KANBAN_OPEN_PREVIEW_EVENT = "t3:kanban-open-preview";
let pendingKanbanPreviewKey: string | null = null;

export function requestKanbanPreview(threadKey: string): void {
  pendingKanbanPreviewKey = threadKey;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<{ threadKey: string }>(KANBAN_OPEN_PREVIEW_EVENT, {
        detail: { threadKey },
      }),
    );
  }
}

export function consumePendingKanbanPreview(): string | null {
  const next = pendingKanbanPreviewKey;
  pendingKanbanPreviewKey = null;
  return next;
}

export function subscribeKanbanPreviewRequest(
  listener: (threadKey: string) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (event: Event) => {
    const threadKey = (event as CustomEvent<{ threadKey?: string }>).detail?.threadKey;
    if (typeof threadKey === "string" && threadKey.length > 0) {
      pendingKanbanPreviewKey = null;
      listener(threadKey);
    }
  };
  window.addEventListener(KANBAN_OPEN_PREVIEW_EVENT, onEvent);
  return () => window.removeEventListener(KANBAN_OPEN_PREVIEW_EVENT, onEvent);
}

function healIsoDateString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const fixedYear = year >= 0 && year < 100 ? year + 2000 : year;
  return `${String(fixedYear).padStart(4, "0")}-${match[2]}-${match[3]}`;
}

export function loadThreadSchedules(): Record<string, KanbanTaskSchedule> {
  try {
    const raw = localStorage.getItem(THREAD_SCHEDULES_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, KanbanTaskSchedule> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== "object") continue;
      const rec = v as Partial<KanbanTaskSchedule>;
      const startDate = healIsoDateString(rec.startDate);
      const dueDate = healIsoDateString(rec.dueDate);
      out[k] = {
        ...(startDate ? { startDate } : {}),
        ...(dueDate ? { dueDate } : {}),
        updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : nowIsoString(),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveThreadSchedules(map: Readonly<Record<string, KanbanTaskSchedule>>): void {
  try {
    localStorage.setItem(THREAD_SCHEDULES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const KANBAN_LANG_EVENT = "t3:kanban-lang-change";

export function notifyKanbanPrefsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(KANBAN_LANG_EVENT));
  }
}

export function subscribeKanbanPrefsChanged(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(KANBAN_LANG_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(KANBAN_LANG_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
