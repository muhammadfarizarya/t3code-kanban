/* oxlint-disable shadcn/no-arbitrary-values -- compact card typography and hairline shadow */
import { type DragEvent, type ReactNode, useEffect, useState } from "react";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BotIcon,
  CheckIcon,
  CircleCheckIcon,
  GitBranchIcon,
  PencilIcon,
  PinIcon,
  RotateCcwIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Badge } from "../ui/badge";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { formatShortDateLabel, isOverdueDate } from "./KanbanDateRangePicker";
import { type KanbanLang, tk } from "./kanbanI18n";
import type { KanbanCollection, KanbanTaskSchedule } from "./kanbanStorage";
import {
  type PipelineColumnColor,
  type PipelineStageId,
  columnColorClasses,
  stageLabel,
} from "./kanbanThreebot";
import { type EnrichedThread, extractCardSnippet, formatAge, formatModelTag } from "./kanbanTypes";
import {
  KANBAN_CARD_CLASS,
  KANBAN_FLOATING_SURFACE_CLASS,
  KANBAN_FOCUS_RING_CLASS,
} from "./kanbanUiClasses";

function formatElapsedCompact(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h${String(mins).padStart(2, "0")}m`;
  if (mins > 0) return `${mins}m${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

function LiveElapsedBadge({
  startedAtIso,
  lang,
}: {
  readonly startedAtIso: string;
  readonly lang: KanbanLang;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- ticks live elapsed run duration once per second while card is actively running
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const startMs = Date.parse(startedAtIso);
  if (!Number.isFinite(startMs)) return null;
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const isLong = elapsedSec >= 600;

  return (
    <Badge
      variant={isLong ? "warning" : "info"}
      size="sm"
      className="font-mono tabular-nums"
      aria-label={
        isLong
          ? tk(
              lang,
              "Berjalan >10m, periksa apakah tersendat",
              "Running >10m, check if stalled",
            )
          : undefined
      }
    >
      {isLong
        ? tk(
            lang,
            `Lambat ${formatElapsedCompact(elapsedSec)}`,
            `Slow ${formatElapsedCompact(elapsedSec)}`,
          )
        : formatElapsedCompact(elapsedSec)}
    </Badge>
  );
}

function CardIconAction({
  label,
  className,
  onClick,
  children,
}: {
  readonly label: string;
  readonly className?: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={200}
        closeDelay={80}
        render={
          <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className={cn(
              "inline-flex items-center justify-center rounded-md p-1 transition-colors hover:bg-accent",
              KANBAN_FOCUS_RING_CLASS,
              className,
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup side="top">{label}</TooltipPopup>
    </Tooltip>
  );
}

export interface ThreadCardStageBadge {
  readonly stage: PipelineStageId;
  readonly label?: string | undefined;
  readonly color?: PipelineColumnColor | undefined;
  readonly botName?: string | null | undefined;
  readonly direct?: boolean | undefined;
  readonly nextLabel?: string | undefined;
  readonly onAdvance?: (() => void) | undefined;
}

export interface KanbanThreadCardProps {
  readonly lang: KanbanLang;
  readonly item: EnrichedThread;
  readonly isSelected: boolean;
  readonly isEditing: boolean;
  readonly collections: readonly KanbanCollection[];
  readonly tagMenuOpen: boolean;
  readonly stageBadge?: ThreadCardStageBadge | undefined;
  readonly schedule?: KanbanTaskSchedule | undefined;
  readonly onDragStart: (e: DragEvent, item: EnrichedThread) => void;
  readonly onSelectPreview: (key: string) => void;
  readonly onOpenFull: (item: EnrichedThread) => void;
  readonly onSettle: (item: EnrichedThread) => void;
  readonly onUnsettle: (item: EnrichedThread) => void;
  readonly onDelete?: ((item: EnrichedThread) => void) | undefined;
  readonly onStartRename: (key: string) => void;
  readonly onCommitRename: (item: EnrichedThread, title: string) => void;
  readonly onCancelRename: () => void;
  readonly onTogglePin: (item: EnrichedThread) => void;
  readonly onToggleTagMenu: (key: string) => void;
  readonly onCloseTagMenu: () => void;
  readonly onToggleCollection: (colId: string, threadKey: string) => void;
}

export function KanbanThreadCard({
  lang,
  item,
  isSelected,
  isEditing,
  collections,
  tagMenuOpen,
  stageBadge,
  schedule,
  onDragStart,
  onSelectPreview,
  onOpenFull,
  onSettle,
  onUnsettle,
  onDelete,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onTogglePin,
  onToggleTagMenu,
  onCloseTagMenu,
  onToggleCollection,
}: KanbanThreadCardProps) {
  const linkedCols = collections.filter((c) => c.threadKeys.includes(item.key));
  const modelName = item.thread.modelSelection?.model ?? "";
  const modelTag = formatModelTag(modelName);
  const runStartedAt =
    item.thread.runtime?.activityStartedAt ??
    item.thread.latestRun?.startedAt ??
    item.thread.updatedAt;
  const hasGreenDoneCheck =
    item.column === "confirm" &&
    !item.isWorking &&
    !item.isError &&
    !item.needsInput &&
    (item.isUnseenDone || item.isNeverVisitedDone);
  const snippet = extractCardSnippet(item, lang);
  const nonDefaultBranch =
    item.thread.branch && item.thread.branch !== "main" && item.thread.branch !== "master"
      ? item.thread.branch
      : null;

  return (
    <div
      draggable={!isEditing}
      onDragStart={(e) => {
        if (isEditing) {
          e.preventDefault();
          return;
        }
        onDragStart(e, item);
      }}
      onClick={() => {
        if (!isEditing) onSelectPreview(item.key);
      }}
      onDoubleClick={() => {
        if (!isEditing) onOpenFull(item);
      }}
      className={cn(
        KANBAN_CARD_CLASS,
        "cursor-pointer px-3 py-2.5",
        isSelected
          ? "border-ring bg-accent/45"
          : "hover:border-border hover:bg-accent/25",
      )}
    >
      <div
        className={cn(
          KANBAN_FLOATING_SURFACE_CLASS,
          "absolute top-2 right-2 z-10 hidden items-center gap-0.5 p-0.5 group-hover:flex group-focus-within:flex",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <CardIconAction
          label={tk(lang, "Buka tampilan penuh", "Open full thread")}
          onClick={() => onOpenFull(item)}
          className="text-foreground"
        >
          <ArrowUpRightIcon className="size-3.5" />
        </CardIconAction>
        {item.column !== "archived" ? (
          <CardIconAction
            label={tk(lang, "Arsipkan", "Archive")}
            onClick={() => onSettle(item)}
            className="text-success-foreground"
          >
            <CheckIcon className="size-3.5" />
          </CardIconAction>
        ) : (
          <>
            <CardIconAction
              label={tk(lang, "Pulihkan ke Perlu Ditinjau", "Restore to Needs Review")}
              onClick={() => onUnsettle(item)}
              className="text-foreground"
            >
              <RotateCcwIcon className="size-3.5" />
            </CardIconAction>
            {onDelete ? (
              <CardIconAction
                label={tk(lang, "Hapus permanen", "Delete permanently")}
                onClick={() => onDelete(item)}
                className="text-destructive hover:bg-destructive/12 hover:text-destructive"
              >
                <Trash2Icon className="size-3.5" />
              </CardIconAction>
            ) : null}
          </>
        )}
        <CardIconAction
          label={tk(lang, "Ubah nama thread", "Rename thread")}
          onClick={() => onStartRename(item.key)}
          className="text-muted-foreground hover:text-foreground"
        >
          <PencilIcon className="size-3" />
        </CardIconAction>
        <CardIconAction
          label={
            item.thread.pinnedAt
              ? tk(lang, "Lepas sematan", "Unpin")
              : tk(lang, "Sematkan", "Pin")
          }
          onClick={() => onTogglePin(item)}
          className={
            item.thread.pinnedAt ? "text-primary" : "text-muted-foreground hover:text-foreground"
          }
        >
          <PinIcon className="size-3" />
        </CardIconAction>
        {collections.length > 0 ? (
          <CardIconAction
            label={tk(lang, "Tambahkan ke grup", "Add to tag group")}
            onClick={() => onToggleTagMenu(item.key)}
            className="text-muted-foreground hover:text-foreground"
          >
            <TagIcon className="size-3" />
          </CardIconAction>
        ) : null}
      </div>

      {tagMenuOpen ? (
        <div
          className="mb-2 flex flex-wrap gap-1 rounded-lg border border-border/70 bg-muted/50 p-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {collections.map((c) => {
            const linked = c.threadKeys.includes(item.key);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onToggleCollection(c.id, item.key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-2xs transition-colors",
                  KANBAN_FOCUS_RING_CLASS,
                  linked
                    ? "bg-accent font-medium text-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.name}
              </button>
            );
          })}
          <button
            type="button"
            aria-label={tk(lang, "Tutup menu grup", "Close tag menu")}
            onClick={onCloseTagMenu}
            className={cn(
              "ml-auto rounded-sm p-0.5 text-2xs text-muted-foreground hover:text-foreground",
              KANBAN_FOCUS_RING_CLASS,
            )}
          >
            <XIcon className="size-3" />
          </button>
        </div>
      ) : null}

      {item.thread.pinnedAt !== null && !isEditing ? (
        <span
          title={tk(lang, "Disematkan", "Pinned")}
          aria-label={tk(lang, "Disematkan", "Pinned")}
          className="pointer-events-none absolute top-2.5 right-2.5 z-[1] inline-flex items-center text-muted-foreground transition-opacity group-hover:opacity-0 group-focus-within:opacity-0"
        >
          <PinIcon aria-hidden="true" className="size-3" />
        </span>
      ) : null}

      {isEditing ? (
        <input
          autoFocus
          dir="auto"
          aria-label={tk(lang, "Edit judul thread", "Edit thread title")}
          defaultValue={item.thread.title}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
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
          className="w-full rounded-md border border-ring bg-background px-2 py-1 text-[13px] leading-snug font-medium text-foreground outline-none ring-2 ring-inset ring-ring/24"
        />
      ) : (
        <div
          className={cn(
            "line-clamp-2 text-[13px] leading-snug font-medium text-card-foreground",
            item.thread.pinnedAt !== null && "pr-5",
          )}
        >
          {item.isWorking ? (
            <span
              aria-hidden="true"
              className="mr-1.5 inline-block size-1.5 animate-status-pulse rounded-full bg-info align-middle"
            />
          ) : item.isError ? (
            <span
              aria-hidden="true"
              className="mr-1.5 inline-block size-1.5 rounded-full bg-destructive align-middle"
            />
          ) : item.needsInput ? (
            <span
              aria-hidden="true"
              className="mr-1.5 inline-block size-1.5 rounded-full bg-warning align-middle"
            />
          ) : hasGreenDoneCheck ? (
            <CircleCheckIcon
              aria-hidden="true"
              className="mr-1.5 inline-block size-3.5 align-[-2px] text-success"
            />
          ) : null}
          {item.thread.title || tk(lang, "(Tanpa judul)", "(Untitled)")}
        </div>
      )}

      {snippet || nonDefaultBranch ? (
        <div className="mt-1 flex items-center gap-2 truncate text-2xs">
          {snippet ? (
            <span
              className={cn(
                "truncate",
                snippet.tone === "error"
                  ? "text-destructive-foreground"
                  : snippet.tone === "warning"
                    ? "text-warning-foreground"
                    : snippet.tone === "primary"
                      ? "text-foreground/85"
                      : "text-muted-foreground",
              )}
            >
              {snippet.text}
            </span>
          ) : null}
          {nonDefaultBranch ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-2xs text-muted-foreground">
              <GitBranchIcon aria-hidden="true" className="size-2.5" />
              {nonDefaultBranch}
            </span>
          ) : null}
        </div>
      ) : null}

      {linkedCols.length > 0 || stageBadge ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {stageBadge ? (
            <>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium",
                  columnColorClasses(
                    stageBadge.color ??
                      (stageBadge.stage === "plan"
                        ? "info"
                        : stageBadge.stage === "code"
                          ? "primary"
                          : stageBadge.stage === "review"
                            ? "warning"
                            : "purple"),
                  ).badge,
                )}
              >
                {stageBadge.label ?? stageLabel(stageBadge.stage, lang)}
              </span>
              {stageBadge.direct ? (
                <Badge variant="success" size="sm">
                  {tk(lang, "Direct", "Direct")}
                </Badge>
              ) : null}
              {stageBadge.botName ? (
                <Badge variant="secondary" size="sm" className="gap-1 font-normal">
                  <BotIcon aria-hidden="true" className="size-2.5" />
                  {stageBadge.botName}
                </Badge>
              ) : null}
              {stageBadge.onAdvance && stageBadge.nextLabel ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    stageBadge.onAdvance?.();
                  }}
                  className={cn(
                    "ml-auto inline-flex items-center gap-0.5 rounded-sm border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors hover:bg-accent",
                    KANBAN_FOCUS_RING_CLASS,
                  )}
                >
                  <span>{stageBadge.nextLabel}</span>
                  <ArrowRightIcon aria-hidden="true" className="size-2.5" />
                </button>
              ) : null}
            </>
          ) : null}
          {linkedCols.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground"
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full"
                style={{ backgroundColor: c.color }}
              />
              {c.name}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: item.projectColor }}
          />
          <span className="truncate">{item.projectTitle}</span>
          <span className="shrink-0 text-placeholder">{item.shortHost}</span>
          <span className="shrink-0 tabular-nums text-placeholder">
            {formatAge(item.ageHours, lang)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {modelTag ? (
            <span className="hidden rounded-sm bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 xl:inline">
              {modelTag}
            </span>
          ) : null}
          {item.openPrCount > 0 ? (
            <Badge variant="warning" size="sm" className="gap-0.5 tabular-nums">
              <PullRequestGlyph.pullRequest aria-hidden="true" className="size-2.5" />
              {item.openPrCount}
            </Badge>
          ) : null}
          {schedule?.dueDate ? (
            <Badge
              variant={
                isOverdueDate(
                  schedule.dueDate,
                  item.column === "archived" || item.column === "viewed",
                )
                  ? "error"
                  : "outline"
              }
              size="sm"
              className="tabular-nums font-normal"
            >
              {formatShortDateLabel(schedule.dueDate, lang)}
            </Badge>
          ) : null}
          {item.isWorking && runStartedAt ? (
            <LiveElapsedBadge startedAtIso={runStartedAt} lang={lang} />
          ) : item.isError ? (
            <Badge variant="error" size="sm">
              {tk(lang, "Gagal", "Failed")}
            </Badge>
          ) : item.needsInput ? (
            <Badge variant="warning" size="sm">
              {tk(lang, "Input", "Input")}
            </Badge>
          ) : hasGreenDoneCheck ? (
            <Badge variant="success" size="sm" className="gap-0.5">
              <CircleCheckIcon aria-hidden="true" className="size-2.5" />
              {item.isUnseenDone
                ? tk(lang, "Selesai", "Done")
                : tk(lang, "Belum dibaca", "Unread")}
            </Badge>
          ) : null}
        </span>
      </div>
    </div>
  );
}
