/* oxlint-disable shadcn/no-arbitrary-values -- compact card typography and hairline shadow */
import { type DragEvent, useState } from "react";
import {
  CheckIcon,
  GitBranchIcon,
  PanelLeftCloseIcon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Kbd } from "../ui/kbd";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { toastManager } from "../ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { getQueuedTodoAttachmentCount } from "./kanbanAttachments";
import {
  KanbanDateRangePicker,
  formatShortDateLabel,
  isOverdueDate,
} from "./KanbanDateRangePicker";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanProjectPicker, type KanbanProjectPickerOption } from "./KanbanProjectPicker";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import type { KanbanPriority, KanbanTodoItem, TodoColumnFilter } from "./kanbanStorage";
import {
  DEFAULT_PIPELINE_COLUMNS,
  type PipelineColumnMeta,
  type ThreebotBotSkill,
  stageShortCode,
} from "./kanbanThreebot";
import { formatModelTag, shortenHost } from "./kanbanTypes";
import {
  KANBAN_CARD_CLASS,
  KANBAN_COLUMN_CLASS,
  KANBAN_FOCUS_RING_CLASS,
  KANBAN_TOGGLE_SM_CLASS,
  KANBAN_TOGGLE_XS_CLASS,
} from "./kanbanUiClasses";

export interface KanbanTodoEditPatch {
  readonly title: string;
  readonly prompt: string;
  readonly priority: KanbanPriority;
  readonly useWorktree: boolean;
  readonly environmentId?: KanbanTodoItem["environmentId"] | undefined;
  readonly projectId?: KanbanTodoItem["projectId"] | undefined;
  readonly projectTitle?: string | undefined;
  readonly direct?: boolean | undefined;
  readonly startDate?: string | undefined;
  readonly dueDate?: string | undefined;
}

export interface KanbanTodoProjectOption extends KanbanProjectPickerOption {
  readonly environmentId: KanbanTodoItem["environmentId"];
  readonly projectId: KanbanTodoItem["projectId"];
}

export interface KanbanTodoColumnProps {
  readonly lang: KanbanLang;
  readonly dragActive: boolean;
  readonly onDragOver: (e: DragEvent) => void;
  readonly onDragLeave: () => void;
  readonly onDrop: (e: DragEvent) => void;
  readonly todoCategory: TodoColumnFilter;
  readonly onChangeCategory: (category: TodoColumnFilter) => void;
  readonly totalTodoCount: number;
  readonly highPriorityCount: number;
  readonly visibleTodos: readonly KanbanTodoItem[];
  readonly pipelineColumns?: readonly PipelineColumnMeta[];
  readonly projectOptions?: readonly KanbanTodoProjectOption[];
  readonly projectWorkspaceRoots?: ReadonlyMap<string, string>;
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly onOpenNewTask: () => void;
  readonly onCollapse: () => void;
  readonly onDragStartTodo: (e: DragEvent, todo: KanbanTodoItem) => void;
  readonly onDeleteTodo: (id: string) => boolean | void | Promise<boolean | void>;
  readonly onUpdateTodo: (id: string, patch: KanbanTodoEditPatch) => void;
  readonly onLaunchTodo: (todo: KanbanTodoItem) => void;
}

export function KanbanTodoColumn({
  lang,
  dragActive,
  onDragOver,
  onDragLeave,
  onDrop,
  todoCategory,
  onChangeCategory,
  totalTodoCount,
  highPriorityCount,
  visibleTodos,
  pipelineColumns,
  projectOptions = [],
  projectWorkspaceRoots,
  threebotSkills = [],
  onOpenNewTask: _onOpenNewTask,
  onCollapse,
  onDragStartTodo,
  onDeleteTodo,
  onUpdateTodo,
  onLaunchTodo,
}: KanbanTodoColumnProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");
  const [draftProjectKey, setDraftProjectKey] = useState("");
  const [draftPriority, setDraftPriority] = useState<KanbanPriority>("normal");
  const [draftWorktree, setDraftWorktree] = useState(false);
  const [draftDirect, setDraftDirect] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState<string | undefined>(undefined);
  const [draftDueDate, setDraftDueDate] = useState<string | undefined>(undefined);

  const startEdit = (todo: KanbanTodoItem) => {
    setEditingId(todo.id);
    setDraftTitle(todo.title);
    setDraftPrompt(todo.prompt === todo.title ? "" : todo.prompt);
    setDraftProjectKey(`${todo.environmentId}:${todo.projectId}`);
    setDraftPriority(todo.priority);
    setDraftWorktree(todo.useWorktree === true);
    setDraftDirect(todo.pipeline?.direct === true);
    setDraftStartDate(todo.startDate);
    setDraftDueDate(todo.dueDate);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const commitEdit = (todo: KanbanTodoItem) => {
    const cleanTitle = draftTitle.trim() || todo.title;
    const cleanPrompt = draftPrompt.trim() || cleanTitle;
    const selectedProject = projectOptions.find((opt) => opt.key === draftProjectKey) ?? null;
    onUpdateTodo(todo.id, {
      title: cleanTitle,
      prompt: cleanPrompt,
      priority: draftPriority,
      useWorktree: draftWorktree,
      environmentId: selectedProject?.environmentId ?? todo.environmentId,
      projectId: selectedProject?.projectId ?? todo.projectId,
      projectTitle: selectedProject?.projectTitle ?? todo.projectTitle,
      direct: draftDirect,
      startDate: draftStartDate,
      dueDate: draftDueDate,
    });
    setEditingId(null);
  };

  return (
    <section
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        KANBAN_COLUMN_CLASS,
        dragActive && "border-ring ring-1 ring-ring",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
        <ToggleGroup
          aria-label={tk(lang, "Filter prioritas Todo", "Filter Todo priority")}
          variant="segmented"
          size="segmented"
          value={[todoCategory]}
          onValueChange={(values) => {
            const next = values[0];
            if (next) onChangeCategory(next as TodoColumnFilter);
          }}
        >
          <Toggle value="all" className={KANBAN_TOGGLE_SM_CLASS}>
            <span>{tk(lang, "Antrean", "Todo")}</span>
            <span className="tabular-nums opacity-70">{totalTodoCount}</span>
          </Toggle>
          <Toggle value="high" className={KANBAN_TOGGLE_SM_CLASS}>
            <span>{tk(lang, "Penting", "High")}</span>
            <span className="tabular-nums opacity-70">{highPriorityCount}</span>
          </Toggle>
        </ToggleGroup>
        <Tooltip>
          <TooltipTrigger
            delay={200}
            closeDelay={80}
            render={
              <Button
                size="icon-xs"
                variant="ghost-muted"
                aria-label={tk(lang, "Sembunyikan kolom Todo", "Collapse Todo column")}
                onClick={onCollapse}
              />
            }
          >
            <PanelLeftCloseIcon aria-hidden="true" className="size-3.5" />
          </TooltipTrigger>
          <TooltipPopup side="top">
            {tk(lang, "Sembunyikan Todo", "Collapse Todo")}
          </TooltipPopup>
        </Tooltip>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
        {visibleTodos.map((todo) => {
          const attCount = getQueuedTodoAttachmentCount(todo.id);
          const modelTag = formatModelTag(todo.modelSelection?.model ?? "");
          const isEditing = editingId === todo.id;

          if (isEditing) {
            const selectedDraftProject =
              projectOptions.find((opt) => opt.key === draftProjectKey) ?? null;
            const draftEnvId = selectedDraftProject?.environmentId ?? todo.environmentId;
            const draftCwd =
              selectedDraftProject?.workspaceRoot ??
              projectWorkspaceRoots?.get(draftProjectKey) ??
              projectWorkspaceRoots?.get(`${todo.environmentId}:${todo.projectId}`) ??
              null;
            return (
              <div
                key={todo.id}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    if (
                      document.querySelector("[data-project-picker-content]") ||
                      document.querySelector("[data-date-picker-content]")
                    ) {
                      return;
                    }
                    e.stopPropagation();
                    cancelEdit();
                  }
                }}
                className="flex flex-col gap-2 rounded-lg border border-ring bg-card p-3 shadow-xs/5"
              >
                <Input
                  type="text"
                  size="compact"
                  autoFocus
                  aria-label={tk(lang, "Judul tugas", "Task title")}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitEdit(todo);
                    }
                  }}
                  placeholder={tk(lang, "Judul tugas…", "Task title…")}
                />
                {projectOptions.length > 0 ? (
                  <KanbanProjectPicker
                    lang={lang}
                    compact
                    placement="bottom"
                    ariaLabel={tk(lang, "Ubah proyek tugas", "Change task project")}
                    options={projectOptions}
                    value={draftProjectKey}
                    onChange={setDraftProjectKey}
                  />
                ) : null}
                <KanbanPromptTextarea
                  lang={lang}
                  rows={2}
                  value={draftPrompt}
                  onValueChange={setDraftPrompt}
                  environmentId={draftEnvId}
                  cwd={draftCwd}
                  modelSelection={todo.modelSelection ?? null}
                  threebotSkills={threebotSkills}
                  menuPlacement="bottom"
                  placeholder={tk(
                    lang,
                    "Detail (ketik / $ @ untuk command/skill/file)…",
                    "Details (type / $ @ for command/skill/file)…",
                  )}
                  className="w-full resize-none rounded-lg border border-input bg-background px-2.5 py-1.5 text-2xs text-foreground outline-none transition-shadow focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:bg-input/32"
                />
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <ToggleGroup
                      aria-label={tk(lang, "Prioritas tugas", "Task priority")}
                      variant="segmented"
                      size="segmented"
                      value={[draftPriority]}
                      onValueChange={(values) => {
                        const next = values[0];
                        if (next) setDraftPriority(next as KanbanPriority);
                      }}
                    >
                      {(
                        [
                          ["high", tk(lang, "Tinggi", "High")],
                          ["normal", tk(lang, "Normal", "Normal")],
                          ["low", tk(lang, "Rendah", "Low")],
                        ] as const
                      ).map(([p, label]) => (
                        <Toggle key={p} value={p} className={KANBAN_TOGGLE_XS_CLASS}>
                          {label}
                        </Toggle>
                      ))}
                    </ToggleGroup>
                    <button
                      type="button"
                      onClick={() => setDraftWorktree((v) => !v)}
                      aria-pressed={draftWorktree}
                      aria-label={tk(
                        lang,
                        "Gunakan Git Worktree terpisah",
                        "Use isolated Git worktree",
                      )}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                        KANBAN_FOCUS_RING_CLASS,
                        draftWorktree
                          ? "border-ring bg-accent text-foreground"
                          : "border-input text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <GitBranchIcon aria-hidden="true" className="size-2.5" />
                      {"WT"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftDirect((v) => !v)}
                      aria-pressed={draftDirect}
                      aria-label={tk(
                        lang,
                        "Aktifkan Direct (auto-advance Pipeline)",
                        "Toggle Direct (Pipeline auto-advance)",
                      )}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                        KANBAN_FOCUS_RING_CLASS,
                        draftDirect
                          ? "border-success/35 bg-success/8 text-success-foreground dark:bg-success/16"
                          : "border-input text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <ZapIcon aria-hidden="true" className="size-2.5" />
                      {tk(lang, "Direct", "Direct")}
                    </button>
                    <KanbanDateRangePicker
                      lang={lang}
                      compact
                      startDate={draftStartDate}
                      dueDate={draftDueDate}
                      placement="bottom"
                      onChange={(next) => {
                        setDraftStartDate(next.startDate);
                        setDraftDueDate(next.dueDate);
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="xs" variant="ghost" onClick={cancelEdit}>
                      {tk(lang, "Batal", "Cancel")}
                    </Button>
                    <Button size="xs" onClick={() => commitEdit(todo)}>
                      {tk(lang, "Simpan", "Save")}
                    </Button>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <div
              key={todo.id}
              draggable
              onDragStart={(e) => onDragStartTodo(e, todo)}
              onDoubleClick={() => startEdit(todo)}
              className={cn(
                KANBAN_CARD_CLASS,
                "flex items-start gap-2.5 px-3 py-2.5 hover:bg-accent/25",
              )}
            >
              <button
                type="button"
                aria-label={tk(lang, "Tandai selesai", "Mark done")}
                onClick={() => {
                  void Promise.resolve(onDeleteTodo(todo.id)).then((deleted) => {
                    if (deleted !== false) {
                      toastManager.add({
                        type: "success",
                        title: tk(
                          lang,
                          `Selesai: ${todo.title.slice(0, 24)}`,
                          `Checked off: ${todo.title.slice(0, 24)}`,
                        ),
                      });
                    }
                  });
                }}
                className={cn(
                  "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-input text-transparent transition-colors hover:border-success hover:bg-success/15 hover:text-success-foreground",
                  KANBAN_FOCUS_RING_CLASS,
                )}
              >
                <CheckIcon aria-hidden="true" className="size-2.5" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] leading-snug font-medium text-card-foreground">
                    {todo.title}
                  </span>
                  {todo.priority === "high" ? (
                    <Badge variant="error" size="sm" className="shrink-0">
                      {tk(lang, "Tinggi", "High")}
                    </Badge>
                  ) : null}
                </div>
                {todo.prompt !== todo.title ? (
                  <p className="mt-1 line-clamp-2 text-2xs text-muted-foreground">{todo.prompt}</p>
                ) : null}
                <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <span className="truncate">{todo.projectTitle}</span>
                    <span className="shrink-0 text-placeholder">{shortenHost(todo.hostLabel)}</span>
                    {todo.useWorktree ? (
                      <Badge variant="secondary" size="sm" className="gap-0.5 font-normal">
                        <GitBranchIcon aria-hidden="true" className="size-2.5" />
                        {"WT"}
                      </Badge>
                    ) : null}
                    {todo.pipeline ? (
                      <Badge variant="info" size="sm" className="font-mono font-normal">
                        {(pipelineColumns?.length ? pipelineColumns : DEFAULT_PIPELINE_COLUMNS)
                          .filter((c) => c.visible && todo.pipeline?.stages[c.id]?.enabled !== false)
                          .map((c) => stageShortCode(c.id, pipelineColumns))
                          .join("→")}
                      </Badge>
                    ) : null}
                    {todo.pipeline?.direct ? (
                      <Badge variant="success" size="sm">
                        {tk(lang, "Direct", "Direct")}
                      </Badge>
                    ) : null}
                    {todo.dueDate ? (
                      <Badge
                        variant={isOverdueDate(todo.dueDate, false) ? "error" : "outline"}
                        size="sm"
                        className="tabular-nums font-normal"
                      >
                        {formatShortDateLabel(todo.dueDate, lang)}
                      </Badge>
                    ) : null}
                    {modelTag ? (
                      <span className="rounded-sm bg-muted px-1 py-0.5 font-mono text-[10px]">
                        {modelTag}
                      </span>
                    ) : null}
                    {attCount > 0 ? (
                      <Badge variant="secondary" size="sm" className="tabular-nums">
                        {tk(lang, `${attCount} file`, `${attCount} files`)}
                      </Badge>
                    ) : null}
                  </span>
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <Button
                      size="icon-xs"
                      variant="ghost-muted"
                      aria-label={tk(lang, "Edit tugas", "Edit task")}
                      onClick={() => startEdit(todo)}
                    >
                      <PencilIcon aria-hidden="true" className="size-3" />
                    </Button>
                    <Button size="xs" onClick={() => onLaunchTodo(todo)}>
                      <PlayIcon aria-hidden="true" className="size-2.5" />
                      {tk(lang, "Jalankan", "Run")}
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost-destructive"
                      aria-label={tk(lang, "Hapus todo", "Delete todo")}
                      onClick={() => onDeleteTodo(todo.id)}
                    >
                      <Trash2Icon aria-hidden="true" className="size-3" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {visibleTodos.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-12 text-center text-xs text-muted-foreground">
            <span>{tk(lang, "Belum ada tugas", "No queued tasks")}</span>
            <span className="inline-flex items-center gap-1 text-2xs text-placeholder">
              {tk(lang, "Tekan", "Press")}
              <Kbd>N</Kbd>
              {tk(lang, "untuk tambah", "to add one")}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
