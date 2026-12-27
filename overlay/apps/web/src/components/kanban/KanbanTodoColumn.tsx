/* oxlint-disable shadcn/no-arbitrary-values -- compact card typography and hairline shadow */
import { type DragEvent, useState } from "react";
import {
  CheckIcon,
  GitBranchIcon,
  PanelLeftCloseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";
import { getQueuedTodoAttachmentCount } from "./kanbanAttachments";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import type { KanbanPriority, KanbanTodoItem, TodoColumnFilter } from "./kanbanStorage";
import {
  DEFAULT_PIPELINE_COLUMNS,
  type PipelineColumnMeta,
  type ThreebotBotSkill,
  stageShortCode,
} from "./kanbanThreebot";
import { formatModelTag, shortenHost } from "./kanbanTypes";

export interface KanbanTodoEditPatch {
  readonly title: string;
  readonly prompt: string;
  readonly priority: KanbanPriority;
  readonly useWorktree: boolean;
  readonly direct?: boolean | undefined;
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
  readonly projectWorkspaceRoots?: ReadonlyMap<string, string>;
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly onOpenNewTask: () => void;
  readonly onCollapse: () => void;
  readonly onDragStartTodo: (e: DragEvent, todo: KanbanTodoItem) => void;
  readonly onDeleteTodo: (id: string) => void;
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
  projectWorkspaceRoots,
  threebotSkills = [],
  onOpenNewTask,
  onCollapse,
  onDragStartTodo,
  onDeleteTodo,
  onUpdateTodo,
  onLaunchTodo,
}: KanbanTodoColumnProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");
  const [draftPriority, setDraftPriority] = useState<KanbanPriority>("normal");
  const [draftWorktree, setDraftWorktree] = useState(false);
  const [draftDirect, setDraftDirect] = useState(false);

  const startEdit = (todo: KanbanTodoItem) => {
    setEditingId(todo.id);
    setDraftTitle(todo.title);
    setDraftPrompt(todo.prompt === todo.title ? "" : todo.prompt);
    setDraftPriority(todo.priority);
    setDraftWorktree(todo.useWorktree === true);
    setDraftDirect(todo.pipeline?.direct === true);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const commitEdit = (todo: KanbanTodoItem) => {
    const cleanTitle = draftTitle.trim() || todo.title;
    const cleanPrompt = draftPrompt.trim() || cleanTitle;
    onUpdateTodo(todo.id, {
      title: cleanTitle,
      prompt: cleanPrompt,
      priority: draftPriority,
      useWorktree: draftWorktree,
      direct: draftDirect,
    });
    setEditingId(null);
  };

  return (
    <section
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "flex min-h-0 min-w-0 w-full flex-col rounded-2xl border bg-muted/25 transition-colors",
        dragActive ? "border-primary ring-1 ring-primary" : "border-border/55",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <span className="flex min-w-0 items-center gap-2 text-xs font-semibold tracking-tight text-foreground">
          <span className="size-2 shrink-0 rounded-full bg-muted-foreground/70" />
          <span className="truncate">{tk(lang, "Antrean", "Todo")}</span>
          <span className="rounded-md bg-background/80 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
            {visibleTodos.length}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            aria-label={tk(lang, "Tugas baru", "New task")}
            onClick={onOpenNewTask}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
          >
            <PlusIcon className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={tk(lang, "Sembunyikan kolom Todo", "Collapse Todo column")}
            onClick={onCollapse}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
          >
            <PanelLeftCloseIcon className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-b border-border/50 px-3 pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(
          [
            ["all", tk(lang, "Semua", "All"), totalTodoCount],
            ["high", tk(lang, "Penting", "High"), highPriorityCount],
          ] as const
        ).map(([cat, label, cnt]) => (
          <button
            key={cat}
            type="button"
            onClick={() => onChangeCategory(cat)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-2xs transition-colors",
              todoCategory === cat
                ? "bg-card font-medium text-foreground shadow-2xs"
                : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
            )}
          >
            <span>{label}</span>
            <span className="tabular-nums opacity-65">{cnt}</span>
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
        {visibleTodos.map((todo) => {
          const attCount = getQueuedTodoAttachmentCount(todo.id);
          const modelTag = formatModelTag(todo.modelSelection?.model ?? "");
          const isEditing = editingId === todo.id;

          if (isEditing) {
            return (
              <div
                key={todo.id}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    cancelEdit();
                  }
                }}
                className="flex flex-col gap-2 rounded-xl border border-primary/55 bg-card p-3 shadow-sm ring-1 ring-primary/20"
              >
                <input
                  type="text"
                  autoFocus
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitEdit(todo);
                    }
                  }}
                  placeholder={tk(lang, "Judul tugas…", "Task title…")}
                  className="w-full rounded-md border border-border/70 bg-background px-2 py-1 text-xs font-medium text-foreground outline-none focus:border-primary"
                />
                <KanbanPromptTextarea
                  lang={lang}
                  rows={2}
                  value={draftPrompt}
                  onValueChange={setDraftPrompt}
                  environmentId={todo.environmentId}
                  cwd={projectWorkspaceRoots?.get(`${todo.environmentId}:${todo.projectId}`) ?? null}
                  modelSelection={todo.modelSelection ?? null}
                  threebotSkills={threebotSkills}
                  menuPlacement="bottom"
                  placeholder={tk(
                    lang,
                    "Detail (ketik / $ @ untuk command/skill/file)…",
                    "Details (type / $ @ for command/skill/file)…",
                  )}
                  className="w-full resize-none rounded-md border border-border/70 bg-background px-2 py-1 text-2xs text-foreground outline-none focus:border-primary"
                />
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <div className="inline-flex rounded-md border border-border/70 bg-muted/40 p-0.5 text-[10px]">
                      {(
                        [
                          ["high", tk(lang, "Tinggi", "High")],
                          ["normal", tk(lang, "Normal", "Normal")],
                          ["low", tk(lang, "Rendah", "Low")],
                        ] as const
                      ).map(([p, label]) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setDraftPriority(p)}
                          className={cn(
                            "rounded px-1.5 py-0.5 font-medium transition-colors",
                            draftPriority === p
                              ? p === "high"
                                ? "bg-destructive/15 text-destructive"
                                : "bg-card text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftWorktree((v) => !v)}
                      aria-label={tk(
                        lang,
                        "Gunakan Git Worktree terpisah",
                        "Use isolated Git worktree",
                      )}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                        draftWorktree
                          ? "border-primary/40 bg-primary/12 text-primary"
                          : "border-border/70 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <GitBranchIcon className="size-2.5" />
                      {"WT"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftDirect((v) => !v)}
                      aria-label={tk(
                        lang,
                        "Aktifkan Direct (auto-advance Pipeline)",
                        "Toggle Direct (Pipeline auto-advance)",
                      )}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                        draftDirect
                          ? "border-success/45 bg-success/12 text-success"
                          : "border-border/70 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <ZapIcon className="size-2.5" />
                      {"DIRECT"}
                    </button>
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
                "group relative flex items-start gap-2.5 rounded-xl border border-border/65 bg-card px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all hover:border-border hover:shadow-xs",
                todo.priority === "high" && "border-l-2 border-l-destructive",
              )}
            >
              <button
                type="button"
                aria-label={tk(lang, "Tandai selesai", "Mark done")}
                onClick={() => {
                  onDeleteTodo(todo.id);
                  toastManager.add({
                    type: "success",
                    title: tk(
                      lang,
                      `Selesai: ${todo.title.slice(0, 24)}`,
                      `Checked off: ${todo.title.slice(0, 24)}`,
                    ),
                  });
                }}
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground/40 text-transparent transition-colors hover:border-success hover:bg-success/15 hover:text-success"
              >
                <CheckIcon className="size-2.5" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] leading-snug font-medium text-card-foreground">
                    {todo.title}
                  </span>
                  {todo.priority === "high" ? (
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-destructive" />
                  ) : null}
                </div>
                {todo.prompt !== todo.title ? (
                  <p className="mt-1 line-clamp-2 text-2xs text-muted-foreground">{todo.prompt}</p>
                ) : null}
                <div className="mt-2 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <span className="truncate">{`${todo.projectTitle} · ${shortenHost(todo.hostLabel)}`}</span>
                    {todo.useWorktree ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary">
                        <GitBranchIcon className="size-2.5" />
                        {"WT"}
                      </span>
                    ) : null}
                    {todo.pipeline ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-info/12 px-1 py-0.5 text-[10px] font-medium text-info">
                        {(pipelineColumns?.length ? pipelineColumns : DEFAULT_PIPELINE_COLUMNS)
                          .filter((c) => c.visible && todo.pipeline?.stages[c.id]?.enabled !== false)
                          .map((c) => stageShortCode(c.id, pipelineColumns))
                          .join("→")}
                      </span>
                    ) : null}
                    {todo.pipeline?.direct ? (
                      <span className="inline-flex shrink-0 items-center rounded bg-success/12 px-1 py-0.5 text-[10px] font-semibold text-success">
                        {"DIRECT"}
                      </span>
                    ) : null}
                    {modelTag ? (
                      <span className="rounded bg-muted/70 px-1 py-0.5 font-mono text-[10px]">
                        {modelTag}
                      </span>
                    ) : null}
                    {attCount > 0 ? (
                      <span className="rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary">
                        {tk(lang, `${attCount} file`, `${attCount} files`)}
                      </span>
                    ) : null}
                  </span>
                  <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      aria-label={tk(lang, "Edit tugas", "Edit task")}
                      onClick={() => startEdit(todo)}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <PencilIcon className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onLaunchTodo(todo)}
                      className="inline-flex items-center gap-0.5 rounded-md bg-primary px-2 py-0.5 text-2xs font-medium text-primary-foreground hover:opacity-90"
                    >
                      <PlayIcon className="size-2.5" />
                      {tk(lang, "Jalankan", "Run")}
                    </button>
                    <button
                      type="button"
                      aria-label={tk(lang, "Hapus todo", "Delete todo")}
                      onClick={() => onDeleteTodo(todo.id)}
                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2Icon className="size-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {visibleTodos.length === 0 ? (
          <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted-foreground/70">
            <span>
              {tk(lang, "Belum ada tugas, tekan N untuk tambah", "No queued tasks, press N to add")}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
