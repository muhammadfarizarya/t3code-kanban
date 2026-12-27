import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  executeAtomQuery,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { projectEnvironment } from "../../state/projects";
import {
  type KanbanCollection,
  type KanbanTaskSchedule,
  type KanbanTodoItem,
  nowIsoString,
} from "./kanbanStorage";
import {
  type KanbanTaskPipeline,
  type PipelineDefaults,
  normalizePipelineDefaults,
} from "./kanbanThreebot";

/** Local copy of v0.1.18's fileContentRevision so overlay works on both v0.1.17 and v0.1.18. */
function fileContentRevision(contents: string): string {
  return `${contents.length}:${bytesToHex(sha256(utf8ToBytes(contents)))}`;
}

export const BACKLOG_SYNC_RELATIVE_PATH = ".t3-kanban/backlog.json";
const TOMBSTONE_TTL_MS = 30 * 24 * 3_600_000;

export type BacklogSyncPhase = "off" | "idle" | "syncing" | "synced" | "error";

export interface BacklogSyncAnchor {
  readonly projectKey: string;
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly label: string;
  readonly isScratch?: boolean | undefined;
}

export interface KanbanBacklogFile {
  readonly version: 1;
  readonly updatedAt: string;
  readonly todos: readonly KanbanTodoItem[];
  readonly collections: readonly KanbanCollection[];
  readonly pipelineDefaults?: PipelineDefaults | undefined;
  readonly threadPipelines?: Readonly<Record<string, KanbanTaskPipeline>> | undefined;
  readonly threadSchedules?: Readonly<Record<string, KanbanTaskSchedule>> | undefined;
}

export interface BacklogSyncSnapshot {
  readonly todos: readonly KanbanTodoItem[];
  readonly collections: readonly KanbanCollection[];
  readonly pipelineDefaults?: PipelineDefaults | undefined;
  readonly threadPipelines: Readonly<Record<string, KanbanTaskPipeline>>;
  readonly threadSchedules: Readonly<Record<string, KanbanTaskSchedule>>;
  readonly revision: string | null;
  readonly syncedAt: string;
}

function itemTimestampMs(item: {
  readonly updatedAt?: string | undefined;
  readonly createdAt?: string | undefined;
  readonly deletedAt?: string | undefined;
}): number {
  const candidates = [item.deletedAt, item.updatedAt, item.createdAt];
  let best = 0;
  for (const value of candidates) {
    if (!value) continue;
    const ms = Date.parse(value);
    if (Number.isFinite(ms) && ms > best) best = ms;
  }
  return best;
}

export function mergeSyncedRecords<
  T extends {
    readonly id: string;
    readonly updatedAt?: string | undefined;
    readonly createdAt?: string | undefined;
    readonly deletedAt?: string | undefined;
  },
>(local: readonly T[], remote: readonly T[]): readonly T[] {
  const byId = new Map<string, T>();
  for (const item of remote) {
    if (!item || typeof item.id !== "string") continue;
    byId.set(item.id, item);
  }
  for (const item of local) {
    if (!item || typeof item.id !== "string") continue;
    const existing = byId.get(item.id);
    if (!existing || itemTimestampMs(item) >= itemTimestampMs(existing)) {
      byId.set(item.id, item);
    }
  }
  const cutoffMs = Date.now() - TOMBSTONE_TTL_MS;
  const merged = [...byId.values()].filter((item) => {
    if (!item.deletedAt) return true;
    const deletedMs = Date.parse(item.deletedAt);
    return Number.isFinite(deletedMs) && deletedMs >= cutoffMs;
  });
  merged.sort((a, b) => itemTimestampMs(b) - itemTimestampMs(a));
  return merged;
}

export function visibleTodos(items: readonly KanbanTodoItem[]): readonly KanbanTodoItem[] {
  return items.filter((item) => !item.deletedAt);
}

export function visibleCollections(
  items: readonly KanbanCollection[],
): readonly KanbanCollection[] {
  return items.filter((item) => !item.deletedAt);
}

export function mergeThreadPipelines(
  local: Readonly<Record<string, KanbanTaskPipeline>>,
  remote: Readonly<Record<string, KanbanTaskPipeline>> | undefined,
): Record<string, KanbanTaskPipeline> {
  const merged: Record<string, KanbanTaskPipeline> = {};
  if (remote) {
    for (const [key, value] of Object.entries(remote)) {
      if (value && typeof value === "object") merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(local)) {
    if (!value || typeof value !== "object") continue;
    const existing = merged[key];
    if (!existing) {
      merged[key] = value;
      continue;
    }
    const localMs = value.updatedAt ? Date.parse(value.updatedAt) : 0;
    const remoteMs = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
    if ((Number.isFinite(localMs) ? localMs : 0) >= (Number.isFinite(remoteMs) ? remoteMs : 0)) {
      merged[key] = value;
    }
  }
  return merged;
}

export function mergeThreadSchedules(
  local: Readonly<Record<string, KanbanTaskSchedule>>,
  remote: Readonly<Record<string, KanbanTaskSchedule>> | undefined,
): Record<string, KanbanTaskSchedule> {
  const merged: Record<string, KanbanTaskSchedule> = {};
  if (remote) {
    for (const [key, value] of Object.entries(remote)) {
      if (value && typeof value === "object") merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(local)) {
    if (!value || typeof value !== "object") continue;
    const existing = merged[key];
    if (!existing) {
      merged[key] = value;
      continue;
    }
    const localMs = value.updatedAt ? Date.parse(value.updatedAt) : 0;
    const remoteMs = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
    if ((Number.isFinite(localMs) ? localMs : 0) >= (Number.isFinite(remoteMs) ? remoteMs : 0)) {
      merged[key] = value;
    }
  }
  return merged;
}

export function mergePipelineDefaults(
  local: PipelineDefaults | undefined,
  remote: PipelineDefaults | undefined,
): PipelineDefaults | undefined {
  if (!local && !remote) return undefined;
  if (!local) return remote;
  if (!remote) return local;
  const localMs = local.updatedAt ? Date.parse(local.updatedAt) : 0;
  const remoteMs = remote.updatedAt ? Date.parse(remote.updatedAt) : 0;
  return (Number.isFinite(localMs) ? localMs : 0) >= (Number.isFinite(remoteMs) ? remoteMs : 0)
    ? local
    : remote;
}

export function parseBacklogFile(raw: string): KanbanBacklogFile | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<KanbanBacklogFile>;
    const todos = Array.isArray(record.todos) ? (record.todos as KanbanTodoItem[]) : [];
    const collections = Array.isArray(record.collections)
      ? (record.collections as KanbanCollection[])
      : [];
    const pipelineDefaults =
      record.pipelineDefaults &&
      typeof record.pipelineDefaults === "object" &&
      "stages" in record.pipelineDefaults
        ? normalizePipelineDefaults(record.pipelineDefaults)
        : undefined;
    const threadPipelines =
      record.threadPipelines && typeof record.threadPipelines === "object"
        ? record.threadPipelines
        : undefined;
    const threadSchedules =
      record.threadSchedules && typeof record.threadSchedules === "object"
        ? record.threadSchedules
        : undefined;
    return {
      version: 1,
      updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : nowIsoString(),
      todos,
      collections,
      ...(pipelineDefaults ? { pipelineDefaults } : {}),
      ...(threadPipelines ? { threadPipelines } : {}),
      ...(threadSchedules ? { threadSchedules } : {}),
    };
  } catch {
    return null;
  }
}

export function serializeBacklogFile(
  todos: readonly KanbanTodoItem[],
  collections: readonly KanbanCollection[],
  pipelineDefaults?: PipelineDefaults,
  threadPipelines?: Readonly<Record<string, KanbanTaskPipeline>>,
  threadSchedules?: Readonly<Record<string, KanbanTaskSchedule>>,
): string {
  const payload: KanbanBacklogFile = {
    version: 1,
    updatedAt: nowIsoString(),
    todos,
    collections,
    ...(pipelineDefaults ? { pipelineDefaults } : {}),
    ...(threadPipelines && Object.keys(threadPipelines).length > 0 ? { threadPipelines } : {}),
    ...(threadSchedules && Object.keys(threadSchedules).length > 0 ? { threadSchedules } : {}),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export async function readRemoteBacklog(anchor: BacklogSyncAnchor): Promise<{
  readonly exists: boolean;
  readonly revision: string | null;
  readonly data: KanbanBacklogFile;
}> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    projectEnvironment.readFile({
      environmentId: anchor.environmentId,
      input: {
        cwd: anchor.cwd,
        relativePath: BACKLOG_SYNC_RELATIVE_PATH,
        allowMissing: true,
      },
    }),
    { label: "Read Kanban backlog", reportFailure: false, refresh: true },
  );

  if (result._tag === "Failure") {
    const err = squashAtomCommandFailure(result);
    throw err instanceof Error ? err : new Error("Failed to read backlog file");
  }

  const value = result.value;
  if (value.exists === false || value.contents.trim().length === 0) {
    return {
      exists: false,
      revision: null,
      data: { version: 1, updatedAt: nowIsoString(), todos: [], collections: [] },
    };
  }

  const parsed = parseBacklogFile(value.contents);
  if (!parsed) {
    throw new Error("Invalid JSON in .t3-kanban/backlog.json");
  }

  return {
    exists: true,
    revision: fileContentRevision(value.contents),
    data: parsed,
  };
}

/**
 * Discovers the best sync anchor automatically across active T3 projects:
 * 1. Existing `.t3-kanban/backlog.json` with the newest `updatedAt`.
 * 2. T3 Code's managed scratch project (`isScratch`) so git repos stay clean.
 * 3. First available project anchor.
 */
export async function discoverBacklogAnchor(
  anchors: readonly BacklogSyncAnchor[],
): Promise<BacklogSyncAnchor | null> {
  if (anchors.length === 0) return null;
  const results = await Promise.allSettled(
    anchors.map(async (anchor) => ({ anchor, remote: await readRemoteBacklog(anchor) })),
  );
  let best: { readonly anchor: BacklogSyncAnchor; readonly updatedMs: number } | null = null;
  for (const res of results) {
    if (res.status !== "fulfilled" || !res.value.remote.exists) continue;
    const ms = Date.parse(res.value.remote.data.updatedAt);
    const updatedMs = Number.isFinite(ms) ? ms : 0;
    if (!best || updatedMs > best.updatedMs) {
      best = { anchor: res.value.anchor, updatedMs };
    }
  }
  if (best) return best.anchor;
  return anchors.find((a) => a.isScratch) ?? anchors[0] ?? null;
}

function isChangedOnDiskError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("failure" in error && (error as { failure?: unknown }).failure === "changed_on_disk") {
    return true;
  }
  if (error instanceof Error && error.message.includes("changed_on_disk")) return true;
  return false;
}

export async function syncKanbanBacklog(input: {
  readonly anchor: BacklogSyncAnchor;
  readonly localTodos: readonly KanbanTodoItem[];
  readonly localCollections: readonly KanbanCollection[];
  readonly localPipelineDefaults?: PipelineDefaults | undefined;
  readonly localThreadPipelines?: Readonly<Record<string, KanbanTaskPipeline>> | undefined;
  readonly localThreadSchedules?: Readonly<Record<string, KanbanTaskSchedule>> | undefined;
  readonly writeIfChanged?: boolean;
}): Promise<BacklogSyncSnapshot> {
  const {
    anchor,
    localTodos,
    localCollections,
    localPipelineDefaults,
    localThreadPipelines = {},
    localThreadSchedules = {},
    writeIfChanged = true,
  } = input;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remote = await readRemoteBacklog(anchor);
    const mergedTodos = mergeSyncedRecords(localTodos, remote.data.todos);
    const mergedCollections = mergeSyncedRecords(localCollections, remote.data.collections);
    const mergedPipelineDefaults = mergePipelineDefaults(
      localPipelineDefaults,
      remote.data.pipelineDefaults,
    );
    const mergedThreadPipelines = mergeThreadPipelines(
      localThreadPipelines,
      remote.data.threadPipelines,
    );
    const mergedThreadSchedules = mergeThreadSchedules(
      localThreadSchedules,
      remote.data.threadSchedules,
    );

    const nextContents = serializeBacklogFile(
      mergedTodos,
      mergedCollections,
      mergedPipelineDefaults,
      mergedThreadPipelines,
      mergedThreadSchedules,
    );
    const nextRevision = fileContentRevision(nextContents);

    const remoteMatchesMerged =
      remote.exists &&
      JSON.stringify(remote.data.todos) === JSON.stringify(mergedTodos) &&
      JSON.stringify(remote.data.collections) === JSON.stringify(mergedCollections) &&
      JSON.stringify(remote.data.pipelineDefaults ?? null) ===
        JSON.stringify(mergedPipelineDefaults ?? null) &&
      JSON.stringify(remote.data.threadPipelines ?? {}) === JSON.stringify(mergedThreadPipelines) &&
      JSON.stringify(remote.data.threadSchedules ?? {}) === JSON.stringify(mergedThreadSchedules);

    if (!writeIfChanged || remoteMatchesMerged) {
      return {
        todos: mergedTodos,
        collections: mergedCollections,
        ...(mergedPipelineDefaults ? { pipelineDefaults: mergedPipelineDefaults } : {}),
        threadPipelines: mergedThreadPipelines,
        threadSchedules: mergedThreadSchedules,
        revision: remote.revision,
        syncedAt: nowIsoString(),
      };
    }

    const writeResult = await runAtomCommand(
      appAtomRegistry,
      projectEnvironment.writeFile,
      {
        environmentId: anchor.environmentId,
        input: {
          cwd: anchor.cwd,
          relativePath: BACKLOG_SYNC_RELATIVE_PATH,
          contents: nextContents,
          ...(remote.revision ? { ifRevisions: [remote.revision] } : {}),
        },
      },
      { label: "Save Kanban backlog", reportFailure: false },
    );

    if (writeResult._tag === "Success") {
      return {
        todos: mergedTodos,
        collections: mergedCollections,
        ...(mergedPipelineDefaults ? { pipelineDefaults: mergedPipelineDefaults } : {}),
        threadPipelines: mergedThreadPipelines,
        threadSchedules: mergedThreadSchedules,
        revision: nextRevision,
        syncedAt: nowIsoString(),
      };
    }

    const err = squashAtomCommandFailure(writeResult);
    if (attempt === 0 && isChangedOnDiskError(err)) {
      continue;
    }
    throw err instanceof Error ? err : new Error("Failed to write backlog file");
  }

  throw new Error("Backlog sync conflict persisted after retry");
}

export function downloadBacklogJson(
  todos: readonly KanbanTodoItem[],
  collections: readonly KanbanCollection[],
  pipelineDefaults?: PipelineDefaults,
  threadPipelines?: Readonly<Record<string, KanbanTaskPipeline>>,
  threadSchedules?: Readonly<Record<string, KanbanTaskSchedule>>,
): void {
  const contents = serializeBacklogFile(
    visibleTodos(todos),
    visibleCollections(collections),
    pipelineDefaults,
    threadPipelines,
    threadSchedules,
  );
  const blob = new Blob([contents], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `t3code-kanban-backlog-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
