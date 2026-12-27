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
  XIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { type KanbanLang, tk } from "./kanbanI18n";
import type { KanbanCollection } from "./kanbanStorage";
import {
  type PipelineColumnColor,
  type PipelineStageId,
  columnColorClasses,
  stageLabel,
} from "./kanbanThreebot";
import { type EnrichedThread, extractCardSnippet, formatAge, formatModelTag } from "./kanbanTypes";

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
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums",
        isLong ? "bg-warning/15 text-warning" : "bg-info/12 text-info",
      )}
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
    </span>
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
              "inline-flex items-center justify-center rounded-md p-1 transition-colors hover:bg-muted",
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
  readonly onDragStart: (e: DragEvent, item: EnrichedThread) => void;
  readonly onSelectPreview: (key: string) => void;
  readonly onOpenFull: (item: EnrichedThread) => void;
  readonly onSettle: (item: EnrichedThread) => void;
  readonly onUnsettle: (item: EnrichedThread) => void;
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
  onDragStart,
  onSelectPreview,
  onOpenFull,
  onSettle,
  onUnsettle,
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
        "group relative cursor-pointer rounded-xl border bg-card px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-150 hover:border-border/90 hover:shadow-sm",
        isSelected
          ? "border-primary bg-primary/5 ring-1 ring-primary"
          : item.isError
            ? "border-border/55 border-l-2 border-l-destructive"
            : item.needsInput
              ? "border-border/55 border-l-2 border-l-warning"
              : item.isWorking
                ? "border-border/55 border-l-2 border-l-info"
                : hasGreenDoneCheck
                  ? "border-border/55 border-l-2 border-l-success"
                  : "border-border/55",
      )}
    >
      <div
        className="absolute top-2 right-2 z-10 hidden items-center gap-0.5 rounded-lg border border-border/70 bg-popover/95 p-0.5 shadow-md ring-1 ring-border/30 backdrop-blur-xs group-hover:flex"
        onClick={(e) => e.stopPropagation()}
      >
        <CardIconAction
          label={tk(lang, "Buka tampilan penuh", "Open full thread")}
          onClick={() => onOpenFull(item)}
          className="text-primary"
        >
          <ArrowUpRightIcon className="size-3.5" />
        </CardIconAction>
        {item.column !== "archived" ? (
          <CardIconAction
            label={tk(lang, "Arsipkan", "Archive")}
            onClick={() => onSettle(item)}
            className="text-success"
          >
            <CheckIcon className="size-3.5" />
          </CardIconAction>
        ) : (
          <CardIconAction
            label={tk(lang, "Pulihkan ke Perlu Ditinjau", "Restore to Needs Review")}
            onClick={() => onUnsettle(item)}
            className="text-foreground"
          >
            <RotateCcwIcon className="size-3.5" />
          </CardIconAction>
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
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs transition-colors",
                  linked
                    ? "bg-primary/15 font-medium text-foreground"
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
            className="ml-auto text-2xs text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3" />
          </button>
        </div>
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
          className="w-full rounded-md border border-primary/60 bg-background px-2 py-1 text-[13px] leading-snug font-medium text-foreground outline-none ring-1 ring-inset ring-primary/30"
        />
      ) : (
        <div className="line-clamp-2 text-[13px] leading-snug font-medium text-card-foreground">
          {item.isWorking ? (
            <span className="mr-1.5 inline-block size-1.5 animate-pulse rounded-full bg-info align-middle" />
          ) : hasGreenDoneCheck ? (
            <CircleCheckIcon className="mr-1.5 inline-block size-3.5 align-[-2px] text-success" />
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
                  ? "text-destructive/90"
                  : snippet.tone === "warning"
                    ? "text-warning"
                    : snippet.tone === "primary"
                      ? "text-primary/90"
                      : "text-muted-foreground/80",
              )}
            >
              {snippet.text}
            </span>
          ) : null}
          {nonDefaultBranch ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-2xs text-muted-foreground/75">
              <GitBranchIcon className="size-2.5" />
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
                  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase",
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
                <span className="inline-flex items-center rounded-md bg-success/12 px-1.5 py-0.5 text-[10px] font-semibold text-success">
                  {"DIRECT"}
                </span>
              ) : null}
              {stageBadge.botName ? (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-muted/70 px-1.5 py-0.5 text-[10px] text-foreground/85">
                  <BotIcon className="size-2.5 opacity-75" />
                  {stageBadge.botName}
                </span>
              ) : null}
              {stageBadge.onAdvance && stageBadge.nextLabel ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    stageBadge.onAdvance?.();
                  }}
                  className="ml-auto inline-flex items-center gap-0.5 rounded-md border border-border/70 bg-background/85 px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
                >
                  <span>{stageBadge.nextLabel}</span>
                  <ArrowRightIcon className="size-2.5" />
                </button>
              ) : null}
            </>
          ) : null}
          {linkedCols.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-md bg-muted/70 px-1.5 py-0.5 text-2xs text-muted-foreground"
            >
              <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} />
              {c.name}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: item.projectColor }}
          />
          <span className="truncate">{item.projectTitle}</span>
          <span className="shrink-0 opacity-60">· {item.shortHost}</span>
          <span className="shrink-0 opacity-60">· {formatAge(item.ageHours, lang)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {item.isWorking && runStartedAt ? (
            <LiveElapsedBadge startedAtIso={runStartedAt} lang={lang} />
          ) : item.isError ? (
            <span className="rounded-md bg-destructive/12 px-1.5 py-0.5 font-medium text-destructive">
              {tk(lang, "Gagal", "Failed")}
            </span>
          ) : item.needsInput ? (
            <span className="rounded-md bg-warning/12 px-1.5 py-0.5 font-medium text-warning">
              {tk(lang, "Input", "Input")}
            </span>
          ) : hasGreenDoneCheck ? (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-success/12 px-1.5 py-0.5 font-medium text-success">
              <CircleCheckIcon className="size-2.5" />
              {item.isUnseenDone
                ? tk(lang, "Selesai", "Done")
                : tk(lang, "Belum dibaca", "Unread")}
            </span>
          ) : null}
          {item.openPrCount > 0 ? (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-warning/12 px-1.5 py-0.5 font-medium text-warning">
              <PullRequestGlyph.pullRequest className="size-2.5" />
              {item.openPrCount}
            </span>
          ) : null}
          {item.thread.pinnedAt !== null ? (
            <PinIcon className="size-2.5 text-muted-foreground/80" />
          ) : null}
          {modelTag ? (
            <span className="hidden rounded bg-muted/60 px-1 py-0.5 font-mono text-[10px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 xl:inline">
              {modelTag}
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
}
