import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  BotIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  FileTextIcon,
  SlidersHorizontalIcon,
  ZapIcon,
} from "lucide-react";
import { type DragEvent, type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { KanbanBotPicker } from "./KanbanBotPicker";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanModelPicker } from "./KanbanModelPicker";
import { PipelineStageIcon } from "./KanbanPipelinePicker";
import type { KanbanTodoItem, TodoColumnFilter } from "./kanbanStorage";
import {
  type PipelineColumnMeta,
  type PipelineDefaults,
  type PipelineStageConfig,
  type PipelineStageId,
  type ThreebotBotProfile,
  type ThreebotBotSkill,
  columnColorClasses,
  getOrderedStageColumns,
  stageDefaultInteractionMode,
} from "./kanbanThreebot";
import { KanbanTodoColumn, type KanbanTodoEditPatch } from "./KanbanTodoColumn";
import { type EnrichedThread, formatModelTag } from "./kanbanTypes";

export type PipelineColumnId = string;

export interface KanbanPipelineViewProps {
  readonly lang: KanbanLang;
  readonly defaultEnvironmentId: EnvironmentId | null;
  readonly bots: readonly ThreebotBotProfile[];
  readonly pipelineDefaults: PipelineDefaults;
  readonly onUpdateStageDefault: (
    stage: PipelineStageId,
    patch: Partial<PipelineStageConfig>,
  ) => void;
  readonly onEditColumnPrompt?: (stage: PipelineStageId) => void;
  readonly todoCategory: TodoColumnFilter;
  readonly onChangeTodoCategory: (cat: TodoColumnFilter) => void;
  readonly totalTodoCount: number;
  readonly highPriorityCount: number;
  readonly visibleTodos: readonly KanbanTodoItem[];
  readonly projectWorkspaceRoots?: ReadonlyMap<string, string>;
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly showTodoColumn: boolean;
  readonly onCollapseTodo: () => void;
  readonly stageItems: Readonly<Record<PipelineStageId, readonly EnrichedThread[]>>;
  readonly doneItems: readonly EnrichedThread[];
  readonly dragOverCol: PipelineColumnId | null;
  readonly onSetDragOverCol: (col: PipelineColumnId | null) => void;
  readonly onDropOnColumn: (e: DragEvent, col: PipelineColumnId) => void;
  readonly onDragStartTodo: (e: DragEvent, todo: KanbanTodoItem) => void;
  readonly onOpenNewTask: () => void;
  readonly onDeleteTodo: (id: string) => void;
  readonly onUpdateTodo: (id: string, patch: KanbanTodoEditPatch) => void;
  readonly onLaunchTodo: (todo: KanbanTodoItem) => void;
  readonly renderCard: (item: EnrichedThread, pipelineStage?: PipelineStageId) => ReactNode;
}

function StageColumnHeader({
  lang,
  column,
  count,
  config,
  environmentId,
  bots,
  onUpdate,
  onEditPrompt,
}: {
  readonly lang: KanbanLang;
  readonly column: PipelineColumnMeta;
  readonly count: number;
  readonly config: PipelineStageConfig;
  readonly environmentId: EnvironmentId | null;
  readonly bots: readonly ThreebotBotProfile[];
  readonly onUpdate: (patch: Partial<PipelineStageConfig>) => void;
  readonly onEditPrompt?: (() => void) | undefined;
}) {
  const [configOpen, setConfigOpen] = useState(false);
  const stage = column.id;
  const selectedBot = config.botSlug ? bots.find((b) => b.slug === config.botSlug) ?? null : null;
  const botLabel = selectedBot?.name ?? config.botName ?? null;
  const modelTag = formatModelTag(config.modelSelection?.model ?? "");
  const hasCustomPrompt = Boolean(column.customPrompt?.trim());
  const isPromptOverride = hasCustomPrompt && column.replaceDefaultPrompt === true;
  const hasSkills =
    Boolean(column.customSkillText?.trim()) || (column.customSkillSlugs?.length ?? 0) > 0;
  const promptTooltip = isPromptOverride
    ? tk(lang, "Ubah prompt (mengganti bawaan)", "Edit prompt (replaces default)")
    : hasCustomPrompt
      ? tk(lang, "Ubah prompt (tambahan kustom aktif)", "Edit prompt (custom instructions active)")
      : hasSkills
        ? tk(lang, "Ubah prompt (skill khusus aktif)", "Edit prompt (custom skill active)")
        : tk(lang, "Ubah prompt kolom", "Edit column prompt");
  const configTooltip = tk(
    lang,
    `Atur Bot & Model untuk kolom ${column.label}`,
    `Configure Bot & Model for ${column.label} column`,
  );
  const palette = columnColorClasses(column.color);

  const handleBotChange = (slug: string) => {
    if (!slug) {
      onUpdate({ botSlug: null, botName: null });
      return;
    }
    const bot = bots.find((b) => b.slug === slug) ?? null;
    if (!bot) return;
    onUpdate({
      botSlug: bot.slug,
      botName: bot.name,
      ...(bot.defaultModelSelection ? { modelSelection: bot.defaultModelSelection } : {}),
    });
  };

  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border/50 px-3 pt-3 pb-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold tracking-tight text-foreground">
          <span
            className={cn(
              "inline-flex size-5 shrink-0 items-center justify-center rounded-md",
              palette.badge,
            )}
          >
            <PipelineStageIcon stage={stage} className="size-3" />
          </span>
          <span className="truncate">{column.label}</span>
          <span className="rounded-md bg-background/80 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
            {count}
          </span>
          {column.autoAdvance ? (
            <Tooltip>
              <TooltipTrigger
                delay={250}
                closeDelay={80}
                render={
                  <span
                    className="inline-flex shrink-0 items-center text-success"
                    aria-label={tk(
                      lang,
                      "Auto-advance saat Direct aktif",
                      "Auto-advances when Direct is on",
                    )}
                  />
                }
              >
                <ZapIcon aria-hidden="true" className="size-3" />
              </TooltipTrigger>
              <TooltipPopup side="top">
                {tk(lang, "Auto-advance saat Direct aktif", "Auto-advances when Direct is on")}
              </TooltipPopup>
            </Tooltip>
          ) : null}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {onEditPrompt ? (
            <Tooltip>
              <TooltipTrigger
                delay={200}
                closeDelay={80}
                render={
                  <button
                    type="button"
                    onClick={onEditPrompt}
                    aria-label={promptTooltip}
                    className={cn(
                      "relative inline-flex size-6 items-center justify-center rounded-md border outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring",
                      isPromptOverride
                        ? "border-warning/40 bg-warning/10 text-warning hover:bg-warning/15"
                        : hasCustomPrompt || hasSkills
                          ? "border-primary/35 bg-primary/10 text-primary hover:bg-primary/15"
                          : "border-transparent text-muted-foreground hover:border-border/60 hover:bg-background/70 hover:text-foreground",
                    )}
                  />
                }
              >
                <FileTextIcon aria-hidden="true" className="size-3" />
                {hasCustomPrompt || hasSkills ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-1 right-1 size-1 rounded-full",
                      isPromptOverride ? "bg-warning" : "bg-primary",
                    )}
                  />
                ) : null}
              </TooltipTrigger>
              <TooltipPopup side="top">{promptTooltip}</TooltipPopup>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger
              delay={200}
              closeDelay={80}
              render={
                <button
                  type="button"
                  onClick={() => setConfigOpen((v) => !v)}
                  aria-expanded={configOpen}
                  aria-label={configTooltip}
                  className={cn(
                    "inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 outline-none transition-colors focus-visible:ring-1 focus-visible:ring-ring",
                    configOpen
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/60 bg-background/70 text-muted-foreground hover:text-foreground",
                  )}
                />
              }
            >
              <SlidersHorizontalIcon aria-hidden="true" className="size-2.5" />
              {configOpen ? (
                <ChevronUpIcon aria-hidden="true" className="size-2.5" />
              ) : (
                <ChevronDownIcon aria-hidden="true" className="size-2.5" />
              )}
            </TooltipTrigger>
            <TooltipPopup side="top">{configTooltip}</TooltipPopup>
          </Tooltip>
        </div>
      </div>

      {/* Compact summary chips when config drawer is closed */}
      {!configOpen ? (
        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          className="flex min-w-0 flex-wrap items-center gap-1 text-left text-[10px] text-muted-foreground transition-colors hover:text-foreground"
        >
          <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-background/75 px-1.5 py-0.5">
            <BotIcon className="size-2.5 shrink-0 opacity-75" />
            <span className="truncate">{botLabel || tk(lang, "Tanpa Bot", "No Bot")}</span>
          </span>
          <span className="truncate rounded bg-muted/70 px-1.5 py-0.5 font-mono">
            {modelTag || tk(lang, "Default model", "Default model")}
          </span>
          <span className="rounded bg-muted/50 px-1 py-0.5 font-mono opacity-75">
            {config.interactionMode}
          </span>
        </button>
      ) : (
        <div className="flex flex-col gap-1.5 rounded-lg border border-border/70 bg-card/90 p-2">
          <div className="flex items-center gap-1.5">
            <KanbanBotPicker
              lang={lang}
              bots={bots}
              value={config.botSlug}
              onChange={(bot) => handleBotChange(bot?.slug ?? "")}
              compact
              placement="bottom"
              className="min-w-0 flex-1"
            />
            <div className="min-w-0 shrink-0">
              <KanbanModelPicker
                lang={lang}
                compact
                environmentId={environmentId}
                value={config.modelSelection}
                onChange={(next) => onUpdate({ modelSelection: next })}
                placement="bottom"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
            <span>{tk(lang, "Mode tahap:", "Stage mode:")}</span>
            <div className="inline-flex rounded bg-muted/60 p-0.5">
              {(["plan", "default"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdate({ interactionMode: m })}
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono transition-colors",
                    config.interactionMode === m
                      ? "bg-card font-semibold text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function KanbanPipelineView({
  lang,
  defaultEnvironmentId,
  bots,
  pipelineDefaults,
  onUpdateStageDefault,
  onEditColumnPrompt,
  todoCategory,
  onChangeTodoCategory,
  totalTodoCount,
  highPriorityCount,
  visibleTodos,
  projectWorkspaceRoots,
  threebotSkills = [],
  showTodoColumn,
  onCollapseTodo,
  stageItems,
  doneItems,
  dragOverCol,
  onSetDragOverCol,
  onDropOnColumn,
  onDragStartTodo,
  onOpenNewTask,
  onDeleteTodo,
  onUpdateTodo,
  onLaunchTodo,
  renderCard,
}: KanbanPipelineViewProps) {
  const visibleStageColumns = getOrderedStageColumns(pipelineDefaults, { visibleOnly: true });
  const totalTrackCount = visibleStageColumns.length + (showTodoColumn ? 1 : 0) + 1;

  return (
    <div
      className="grid min-h-0 flex-1 gap-4 overflow-x-auto overflow-y-hidden p-4"
      style={{ gridTemplateColumns: `repeat(${totalTrackCount}, minmax(18.5rem, 1fr))` }}
    >
      {/* Column 1: Todo */}
      {showTodoColumn ? (
        <KanbanTodoColumn
          lang={lang}
          dragActive={dragOverCol === "todo"}
          onDragOver={(e) => {
            e.preventDefault();
            onSetDragOverCol("todo");
          }}
          onDragLeave={() => onSetDragOverCol(null)}
          onDrop={(e) => onDropOnColumn(e, "todo")}
          todoCategory={todoCategory}
          onChangeCategory={onChangeTodoCategory}
          totalTodoCount={totalTodoCount}
          highPriorityCount={highPriorityCount}
          visibleTodos={visibleTodos}
          pipelineColumns={pipelineDefaults.columns}
          projectWorkspaceRoots={projectWorkspaceRoots}
          threebotSkills={threebotSkills}
          onOpenNewTask={onOpenNewTask}
          onCollapse={onCollapseTodo}
          onDragStartTodo={onDragStartTodo}
          onDeleteTodo={onDeleteTodo}
          onUpdateTodo={onUpdateTodo}
          onLaunchTodo={onLaunchTodo}
        />
      ) : null}

      {/* Dynamic Stage Columns */}
      {visibleStageColumns.map((col) => {
        const items = stageItems[col.id] ?? [];
        const cfg: PipelineStageConfig = pipelineDefaults.stages[col.id] ?? {
          enabled: true,
          botSlug: null,
          botName: null,
          modelSelection: null,
          interactionMode: stageDefaultInteractionMode(col.id),
        };
        const palette = columnColorClasses(col.color);

        return (
          <section
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              onSetDragOverCol(col.id);
            }}
            onDragLeave={() => onSetDragOverCol(null)}
            onDrop={(e) => onDropOnColumn(e, col.id)}
            className={cn(
              "flex min-h-0 min-w-0 w-full flex-col rounded-2xl border bg-muted/25 transition-colors",
              dragOverCol === col.id ? palette.activeBorder : "border-border/55",
            )}
          >
            <StageColumnHeader
              lang={lang}
              column={col}
              count={items.length}
              config={cfg}
              environmentId={defaultEnvironmentId}
              bots={bots}
              onUpdate={(patch) => onUpdateStageDefault(col.id, patch)}
              onEditPrompt={onEditColumnPrompt ? () => onEditColumnPrompt(col.id) : undefined}
            />
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
              {items.map((item) => renderCard(item, col.id))}
              {items.length === 0 ? (
                <div className="flex flex-1 items-center justify-center px-3 py-12 text-center text-xs text-muted-foreground/70">
                  {tk(
                    lang,
                    `Seret kartu ke sini untuk menjalankan tahap ${col.label}`,
                    `Drop a card here to run ${col.label} stage`,
                  )}
                </div>
              ) : null}
            </div>
          </section>
        );
      })}

      {/* Final Column: Done */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          onSetDragOverCol("done");
        }}
        onDragLeave={() => onSetDragOverCol(null)}
        onDrop={(e) => onDropOnColumn(e, "done")}
        className={cn(
          "flex min-h-0 min-w-0 w-full flex-col rounded-2xl border bg-muted/25 transition-colors",
          dragOverCol === "done" ? "border-success ring-1 ring-success" : "border-border/55",
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-3.5 pt-3 pb-2.5">
          <span className="flex items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
            <CheckCircle2Icon className="size-3.5 text-success" />
            {tk(lang, "Selesai", "Done")}
            <span className="rounded-md bg-success/12 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-success">
              {doneItems.length}
            </span>
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
          {doneItems.map((item) => renderCard(item))}
          {doneItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground/70">
              {tk(lang, "Belum ada tugas selesai", "No finished tasks yet")}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
