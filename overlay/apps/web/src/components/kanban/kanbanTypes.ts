import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { hasUnseenCompletion } from "@t3tools/client-runtime/state/thread-status";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";

import { type KanbanLang, tk } from "./kanbanI18n";
import type { CollectionStatus } from "./kanbanStorage";

export const SEVEN_DAYS_MS = 7 * 24 * 3_600_000;

export const PROJECT_DOT_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#84cc16",
  "#f97316",
] as const;

export type BoardColumnId = "todo" | "running" | "confirm" | "viewed";

export interface EnrichedThread {
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly projectTitle: string;
  readonly projectColor: string;
  readonly workspaceRoot: string | null;
  readonly hostLabel: string;
  readonly shortHost: string;
  readonly isWorking: boolean;
  readonly isSettled: boolean;
  readonly isSnoozed: boolean;
  readonly isAuto: boolean;
  readonly isUnseenDone: boolean;
  readonly isNeverVisitedDone: boolean;
  readonly needsInput: boolean;
  readonly isError: boolean;
  readonly openPrCount: number;
  readonly updatedMs: number;
  readonly ageHours: number;
  readonly column: "running" | "confirm" | "viewed" | "archived";
}

export interface ProjectSummaryEntry {
  readonly key: string;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly title: string;
  readonly color: string;
  readonly shortHost: string;
  readonly items: EnrichedThread[];
}

export interface CardSnippet {
  readonly text: string;
  readonly tone: "error" | "warning" | "primary" | "muted";
}

export function hashColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PROJECT_DOT_COLORS[hash % PROJECT_DOT_COLORS.length]!;
}

export function shortenHost(label: string): string {
  if (/primary|this machine|local/i.test(label)) return "Local";
  const cleaned = label.trim();
  return cleaned.length > 10 ? `${cleaned.slice(0, 10)}…` : cleaned;
}

export function formatModelTag(model: string): string {
  if (!model) return "";
  const compact = model.replace(/^claude-/, "").replace(/^openai\//, "");
  return compact.length > 18 ? `${compact.slice(0, 17)}…` : compact;
}

export function formatAge(hours: number, lang: KanbanLang = "en"): string {
  if (!Number.isFinite(hours) || hours < 0.15) return tk(lang, "baru saja", "just now");
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return tk(lang, `${mins}m lalu`, `${mins}m ago`);
  }
  if (hours < 24) {
    const hrs = Math.round(hours);
    return tk(lang, `${hrs}j lalu`, `${hrs}h ago`);
  }
  const days = Math.round(hours / 24);
  return tk(lang, `${days}h lalu`, `${days}d ago`);
}

export function isAutomatedThread(thread: EnvironmentThreadShell): boolean {
  const id = String(thread.id);
  if (id.startsWith("thread:project:") || id.startsWith("thread:subagent:")) return true;
  if (thread.workflowRun !== null) return true;
  if (thread.source?.createdBy === "agent") return true;
  return false;
}

export function isCompletedRunStatus(thread: EnvironmentThreadShell): boolean {
  const completedAt = thread.latestRun?.completedAt;
  if (!completedAt) return false;
  const runStatus = thread.latestRun?.status;
  return runStatus !== "interrupted" && runStatus !== "cancelled" && runStatus !== "failed";
}

export interface ThreadAttentionFlags {
  readonly isError: boolean;
  readonly needsInput: boolean;
  readonly isUnseenDone: boolean;
  readonly isNeverVisitedDone: boolean;
  readonly needsAttention: boolean;
}

/**
 * Single source of truth used by both SidebarKanbanEntry and KanbanPage
 * so the sidebar badge always matches the Needs Review column count.
 */
export function classifyThreadAttention(
  thread: EnvironmentThreadShell,
  lastVisitedAt: string | null | undefined,
): ThreadAttentionFlags {
  const status = thread.runtime?.status ?? thread.latestRun?.status ?? "";
  const isError =
    status === "interrupted" || status === "failed" || Boolean(thread.runtime?.lastError);
  const needsInput =
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest != null ||
    thread.hasActionableProposedPlan;
  const isUnseenDone = hasUnseenCompletion({ latestRun: thread.latestRun, lastVisitedAt });
  const isNeverVisitedDone = !lastVisitedAt && isCompletedRunStatus(thread);
  return {
    isError,
    needsInput,
    isUnseenDone,
    isNeverVisitedDone,
    needsAttention: needsInput || isError || isUnseenDone || isNeverVisitedDone,
  };
}

export function collectionStatusLabel(status: CollectionStatus, lang: KanbanLang = "en"): string {
  switch (status) {
    case "planned":
      return tk(lang, "Terencana", "Planned");
    case "in_progress":
      return tk(lang, "Berjalan", "Active");
    case "review":
      return tk(lang, "Ditinjau", "Review");
    case "done":
      return tk(lang, "Selesai", "Done");
  }
}

function cleanSnippetLine(raw: string): string {
  const firstMeaningful =
    raw
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^[\s>#*-]+/, "")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .replace(/[`*_~]+/g, "")
          .trim(),
      )
      .find((line) => line.length > 0) ?? "";
  const compact = firstMeaningful.replace(/\s+/g, " ");
  return compact.length > 72 ? `${compact.slice(0, 72)}…` : compact;
}

export function extractCardSnippet(
  item: EnrichedThread,
  lang: KanbanLang = "en",
): CardSnippet | null {
  if (item.isError) {
    const err = item.thread.runtime?.lastError?.trim();
    return {
      text: err ? cleanSnippetLine(err) : tk(lang, "Berhenti karena error", "Stopped with error"),
      tone: "error",
    };
  }
  if (item.thread.hasPendingApprovals) {
    return {
      text: tk(lang, "Menunggu persetujuan perintah", "Waiting for command approval"),
      tone: "warning",
    };
  }
  if (item.thread.hasPendingUserInput) {
    return {
      text: tk(lang, "AI menunggu jawaban atau pilihan", "Waiting for your answer or choice"),
      tone: "warning",
    };
  }
  if (item.thread.hasActionableProposedPlan) {
    return {
      text: tk(lang, "Rencana siap, klik untuk setujui", "Plan ready, click to approve"),
      tone: "primary",
    };
  }
  if (item.column === "confirm") {
    const latest = item.thread.source?.latestVisibleMessage;
    if (latest?.text) {
      const cleaned = cleanSnippetLine(latest.text);
      if (cleaned) return { text: cleaned, tone: "muted" };
    }
  }
  if (item.thread.goal?.objective) {
    return { text: cleanSnippetLine(item.thread.goal.objective), tone: "muted" };
  }
  return null;
}
