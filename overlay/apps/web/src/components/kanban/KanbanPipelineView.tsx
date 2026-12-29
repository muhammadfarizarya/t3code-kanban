import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  BotIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  FileTextIcon,
  SlidersHorizontalIcon,
  ZapIcon,
} from "lucide-react";
import { type DragEvent, type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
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
import {
  KanbanTodoColumn,
  type KanbanTodoEditPatch,
  type KanbanTodoProjectOption,
} from "./KanbanTodoColumn";
import { type EnrichedThread, formatModelTag } from "./kanbanTypes";
import {
  KANBAN_COLUMN_CLASS,
  KANBAN_FOCUS_RING_CLASS,
  KANBAN_TOGGLE_SM_CLASS,
  KANBAN_TOGGLE_XS_CLASS,
} from "./kanbanUiClasses";

export type PipelineColumnId = string;
export type PipelineDoneTab = "review" | "done" | "archived";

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
  readonly projectOptions?: readonly KanbanTodoProjectOption[];
  readonly projectWorkspaceRoots?: ReadonlyMap<string, string>;
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly showTodoColumn: boolean;
  readonly onCollapseTodo: () => void;
  readonly scheduledColumn?: ReactNode;
  readonly stageItems: Readonly<Record<PipelineStageId, readonly EnrichedThread[]>>;
  readonly reviewItems: readonly EnrichedThread[];
  readonly doneItems: readonly EnrichedThread[];
  readonly doneTab?: PipelineDoneTab;
  readonly onChangeDoneTab?: (tab: PipelineDoneTab) => void;
  readonly dragOverCol: PipelineColumnId | null;
  readonly onSetDragOverCol: (col: PipelineColumnId | null) => void;
  readonly onDropOnColumn: (e: DragEvent, col: PipelineColumnId) => void;
  readonly onDragStartTodo: (e: DragEvent, todo: KanbanTodoItem) => void;
  readonly onOpenNewTask: () => void;
  readonly onDeleteTodo: (id: string) => boolean | void | Promise<boolean | void>;
  readonly onUpdateTodo: (id: string, patch: KanbanTodoEditPatch) => void;
  readonly onLaunchTodo: (todo: KanbanTodoItem) => void;
  readonly renderCard: (
    item: EnrichedThread,
    pipelineStage?: PipelineStageId,
    options?: { readonly isReview?: boolean },
  ) => ReactNode;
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
    <div className="flex shrink-0 flex-col gap-1.5 px-3.5 pt-3 pb-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold tracking-tight text-foreground">
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex size-5 shrink-0 items-center justify-center rounded-md border",
              palette.badge,
            )}
          >
            <PipelineStageIcon stage={stage} className="size-3" />
          </span>
          <span className="truncate">{column.label}</span>
          <Badge variant="outline" size="sm" className="tabular-nums">
            {count}
          </Badge>
          {botLabel || modelTag ? (
            <Tooltip>
              <TooltipTrigger
                delay={250}
                closeDelay={80}
                render={
                  <button
                    type="button"
                    onClick={() => setConfigOpen((v) => !v)}
                    className={cn(
                      "inline-flex max-w-28 min-w-0 shrink items-center gap-1 truncate rounded-sm border border-border/70 bg-background/80 px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground transition-colors hover:text-foreground",
                      KANBAN_FOCUS_RING_CLASS,
                      !botLabel && "font-mono",
                    )}
                  />
                }
              >
                {botLabel ? (
                  <BotIcon aria-hidden="true" className="size-2.5 shrink-0 opacity-75" />
                ) : null}
                <span className="truncate">{botLabel || modelTag}</span>
              </TooltipTrigger>
              <TooltipPopup side="top">
                {botLabel && modelTag ? `${botLabel} (${modelTag})` : botLabel || modelTag}
              </TooltipPopup>
            </Tooltip>
          ) : null}
          {column.autoAdvance ? (
            <Tooltip>
              <TooltipTrigger
                delay={250}
                closeDelay={80}
                render={
                  <span
                    className="inline-flex shrink-0 items-center text-success-foreground"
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
                      "inline-flex size-6 items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-background hover:text-foreground",
                      KANBAN_FOCUS_RING_CLASS,
                    )}
                  />
                }
              >
                <FileTextIcon aria-hidden="true" className="size-3" />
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
                    "inline-flex h-6 items-center gap-0.5 rounded-md border px-1.5 transition-colors",
                    KANBAN_FOCUS_RING_CLASS,
                    configOpen
                      ? "border-ring bg-accent text-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-accent/60 hover:text-foreground",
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

      {/* Config drawer shown only when toggled open */}
      {configOpen ? (
        <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-2 shadow-xs/5">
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
            <ToggleGroup
              aria-label={tk(lang, "Mode tahap", "Stage mode")}
              variant="segmented"
              size="segmented"
              value={[config.interactionMode]}
              onValueChange={(values) => {
                const next = values[0];
                if (next === "plan" || next === "default") onUpdate({ interactionMode: next });
              }}
            >
              {(["plan", "default"] as const).map((m) => (
                <Toggle key={m} value={m} className={cn(KANBAN_TOGGLE_XS_CLASS, "font-mono")}>
                  {m}
                </Toggle>
              ))}
            </ToggleGroup>
          </div>
        </div>
      ) : null}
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
  projectOptions = [],
  projectWorkspaceRoots,
  threebotSkills = [],
  showTodoColumn,
  onCollapseTodo,
  scheduledColumn,
  stageItems,
  reviewItems,
  doneItems,
  doneTab,
  onChangeDoneTab,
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
  const [internalDoneMode, setInternalDoneMode] = useState<PipelineDoneTab>("review");
  const doneMode = doneTab ?? internalDoneMode;
  const setDoneMode = (next: PipelineDoneTab) => {
    setInternalDoneMode(next);
    onChangeDoneTab?.(next);
  };
  const visibleStageColumns = getOrderedStageColumns(pipelineDefaults, { visibleOnly: true });
  const totalTrackCount =
    visibleStageColumns.length + (showTodoColumn ? 1 : 0) + (scheduledColumn ? 1 : 0) + 1;
  const doneOnlyItems = doneItems.filter((item) => item.column !== "archived");
  const archivedOnlyItems = doneItems.filter((item) => item.column === "archived");
  const displayedDoneItems =
    doneMode === "review"
      ? reviewItems
      : doneMode === "done"
        ? doneOnlyItems
        : archivedOnlyItems;

  return (
    <div
      className="grid min-h-0 flex-1 gap-4 overflow-x-auto overflow-y-hidden p-4"
      style={{ gridTemplateColumns: `repeat(${totalTrackCount}, minmax(18.5rem, 1fr))` }}
    >
      {/* Optional Scheduled Column (default minimized) */}
      {scheduledColumn ?? null}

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
          projectOptions={projectOptions}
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
              KANBAN_COLUMN_CLASS,
              dragOverCol === col.id && palette.activeBorder,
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
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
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

      {/* Final Column: Review / Done / Archived */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          onSetDragOverCol("done");
        }}
        onDragLeave={() => onSetDragOverCol(null)}
        onDrop={(e) => onDropOnColumn(e, "done")}
        className={cn(
          KANBAN_COLUMN_CLASS,
          dragOverCol === "done" && "border-success ring-1 ring-success",
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
          <ToggleGroup
            aria-label={tk(lang, "Mode kolom akhir pipeline", "Pipeline final column mode")}
            variant="segmented"
            size="segmented"
            value={[doneMode]}
            onValueChange={(values) => {
              const next = values[0];
              if (next === "review" || next === "done" || next === "archived") {
                setDoneMode(next);
              }
            }}
          >
            <Toggle value="review" className={KANBAN_TOGGLE_SM_CLASS}>
              <span>{tk(lang, "Review", "Review")}</span>
              <span className="tabular-nums opacity-70">{reviewItems.length}</span>
            </Toggle>
            <Toggle value="done" className={KANBAN_TOGGLE_SM_CLASS}>
              <span>{tk(lang, "Selesai", "Done")}</span>
              <span className="tabular-nums opacity-70">{doneOnlyItems.length}</span>
            </Toggle>
            <Toggle value="archived" className={KANBAN_TOGGLE_SM_CLASS}>
              <span>{tk(lang, "Arsip", "Archived")}</span>
              <span className="tabular-nums opacity-70">{archivedOnlyItems.length}</span>
            </Toggle>
          </ToggleGroup>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
          {displayedDoneItems.map((item) =>
            renderCard(item, undefined, doneMode === "review" ? { isReview: true } : undefined),
          )}
          {displayedDoneItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground">
              {doneMode === "review"
                ? tk(lang, "Belum ada tugas perlu direview", "No tasks to review")
                : doneMode === "done"
                  ? tk(lang, "Belum ada tugas selesai", "No finished tasks yet")
                  : tk(lang, "Tidak ada arsip 7 hari terakhir", "No archived threads in 7d")}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
