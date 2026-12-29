import { CalendarClockIcon, CalendarIcon, Trash2Icon, GitBranchIcon, XIcon, ZapIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { Kbd } from "../ui/kbd";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { KanbanDateRangePicker } from "./KanbanDateRangePicker";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanProjectPicker, type KanbanProjectPickerOption } from "./KanbanProjectPicker";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import type { KanbanPriority, KanbanTodoItem } from "./kanbanStorage";
import type { ThreebotBotSkill } from "./kanbanThreebot";
import type { KanbanTodoEditPatch } from "./KanbanTodoColumn";
import { KANBAN_FOCUS_RING_CLASS, KANBAN_TOGGLE_SM_CLASS } from "./kanbanUiClasses";

export interface KanbanEditTodoProjectOption extends KanbanProjectPickerOption {
  readonly environmentId: KanbanTodoItem["environmentId"];
  readonly projectId: KanbanTodoItem["projectId"];
}

export interface KanbanEditTodoModalProps {
  readonly lang: KanbanLang;
  readonly todo: KanbanTodoItem;
  readonly projectOptions?: readonly KanbanEditTodoProjectOption[];
  readonly projectWorkspaceRoots?: ReadonlyMap<string, string>;
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly onSave: (id: string, patch: KanbanTodoEditPatch) => void;
  readonly onDelete?: (id: string) => boolean | void | Promise<boolean | void>;
  readonly onLaunch?: (todo: KanbanTodoItem) => void;
  readonly onSchedule?: (todo: KanbanTodoItem) => void;
  readonly onClose: () => void;
}

export function KanbanEditTodoModal({
  lang,
  todo,
  projectOptions = [],
  projectWorkspaceRoots,
  threebotSkills = [],
  onSave,
  onDelete,
  onLaunch,
  onSchedule,
  onClose,
}: KanbanEditTodoModalProps) {
  const [title, setTitle] = useState(todo.title);
  const [prompt, setPrompt] = useState(todo.prompt === todo.title ? "" : todo.prompt);
  const [projectKey, setProjectKey] = useState(`${todo.environmentId}:${todo.projectId}`);
  const [priority, setPriority] = useState<KanbanPriority>(todo.priority);
  const [useWorktree, setUseWorktree] = useState(todo.useWorktree === true);
  const [direct, setDirect] = useState(todo.pipeline?.direct === true);
  const [startDate, setStartDate] = useState<string | undefined>(todo.startDate);
  const [dueDate, setDueDate] = useState<string | undefined>(todo.dueDate);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const canSave = title.trim().length > 0;
  const selectedProject = projectOptions.find((opt) => opt.key === projectKey) ?? null;
  const effectiveEnvId = selectedProject?.environmentId ?? todo.environmentId;
  const effectiveProjectId = selectedProject?.projectId ?? todo.projectId;
  const effectiveProjectTitle = selectedProject?.projectTitle ?? todo.projectTitle;
  const cwd =
    selectedProject?.workspaceRoot ??
    projectWorkspaceRoots?.get(`${effectiveEnvId}:${effectiveProjectId}`) ??
    null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "Escape") return;
      if (
        document.querySelector("[data-date-picker-content]") ||
        document.querySelector("[data-project-picker-content]")
      ) {
        return;
      }
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const commitSave = () => {
    if (!canSave) return;
    const cleanTitle = title.trim();
    const cleanPrompt = prompt.trim() || cleanTitle;
    onSave(todo.id, {
      title: cleanTitle,
      prompt: cleanPrompt,
      priority,
      useWorktree,
      environmentId: effectiveEnvId,
      projectId: effectiveProjectId,
      projectTitle: effectiveProjectTitle,
      direct,
      startDate,
      dueDate,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tk(lang, "Edit tugas", "Edit task")}
      onClick={onClose}
      className={cn(DIALOG_BACKDROP_CLASS, "flex items-center justify-center p-4")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(DIALOG_SURFACE_CLASS, "flex w-full max-w-lg flex-col overflow-visible")}
      >
        <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-border px-5 py-3">
          <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground">
            <CalendarIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="shrink-0">{tk(lang, "Edit tugas", "Edit task")}</span>
            {projectOptions.length > 0 ? (
              <KanbanProjectPicker
                lang={lang}
                compact
                placement="bottom"
                ariaLabel={tk(lang, "Ubah proyek tugas", "Change task project")}
                className="w-auto max-w-60"
                options={projectOptions}
                value={projectKey}
                onChange={setProjectKey}
              />
            ) : (
              <span className="truncate text-2xs opacity-80">{effectiveProjectTitle}</span>
            )}
          </div>
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={tk(lang, "Tutup editor tugas", "Close task editor")}
            onClick={onClose}
          >
            <XIcon aria-hidden="true" className="size-4" />
          </Button>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4">
          <input
            type="text"
            autoFocus
            aria-label={tk(lang, "Judul tugas", "Task title")}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                commitSave();
              }
            }}
            placeholder={tk(lang, "Judul tugas…", "Task title…")}
            className="w-full rounded-md bg-transparent text-base font-semibold tracking-tight text-foreground outline-none placeholder:text-placeholder focus-visible:ring-2 focus-visible:ring-ring"
          />

          <KanbanPromptTextarea
            lang={lang}
            textareaRef={promptRef}
            rows={4}
            value={prompt}
            onValueChange={setPrompt}
            environmentId={effectiveEnvId}
            cwd={cwd}
            modelSelection={todo.modelSelection ?? null}
            threebotSkills={threebotSkills}
            menuPlacement="bottom"
            placeholder={tk(
              lang,
              "Detail (ketik / $ @ untuk command/skill/file)…",
              "Details (type / $ @ for command/skill/file)…",
            )}
            className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground outline-none transition-shadow focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:bg-input/32"
          />

          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              aria-label={tk(lang, "Prioritas tugas", "Task priority")}
              variant="segmented"
              size="segmented"
              value={[priority]}
              onValueChange={(values) => {
                const next = values[0];
                if (next) setPriority(next as KanbanPriority);
              }}
            >
              {(
                [
                  ["high", tk(lang, "Tinggi", "High")],
                  ["normal", tk(lang, "Normal", "Normal")],
                  ["low", tk(lang, "Rendah", "Low")],
                ] as const
              ).map(([p, label]) => (
                <Toggle key={p} value={p} className={KANBAN_TOGGLE_SM_CLASS}>
                  {label}
                </Toggle>
              ))}
            </ToggleGroup>

            <button
              type="button"
              onClick={() => setUseWorktree((v) => !v)}
              aria-pressed={useWorktree}
              aria-label={tk(lang, "Gunakan Git Worktree terpisah", "Use isolated Git worktree")}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                useWorktree
                  ? "border-ring bg-accent text-foreground"
                  : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              )}
            >
              <GitBranchIcon aria-hidden="true" className="size-3" />
              <span>{"WT"}</span>
            </button>

            <button
              type="button"
              onClick={() => setDirect((v) => !v)}
              aria-pressed={direct}
              aria-label={tk(
                lang,
                "Aktifkan Direct (auto-advance Pipeline)",
                "Toggle Direct (Pipeline auto-advance)",
              )}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                direct
                  ? "border-success/35 bg-success/8 text-success-foreground dark:bg-success/16"
                  : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              )}
            >
              <ZapIcon aria-hidden="true" className="size-3" />
              <span>{"Direct"}</span>
            </button>

            <KanbanDateRangePicker
              lang={lang}
              startDate={startDate}
              dueDate={dueDate}
              placement="top"
              onChange={(next) => {
                setStartDate(next.startDate);
                setDueDate(next.dueDate);
              }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-b-2xl border-t border-border bg-muted/25 px-5 py-3">
          <div className="flex items-center gap-1.5">
            {onDelete ? (
              <Button
                size="xs"
                variant="ghost-muted"
                onClick={() => {
                  void Promise.resolve(onDelete(todo.id)).then((deleted) => {
                    if (deleted !== false) onClose();
                  });
                }}
              >
                <Trash2Icon aria-hidden="true" className="size-3.5" />
                <span>{tk(lang, "Hapus", "Delete")}</span>
              </Button>
            ) : null}
            {onSchedule ? (
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  onSchedule({
                    ...todo,
                    title: title.trim() || todo.title,
                    prompt: prompt.trim() || title.trim() || todo.prompt,
                    environmentId: effectiveEnvId,
                    projectId: effectiveProjectId,
                    projectTitle: effectiveProjectTitle,
                    useWorktree,
                  });
                  onClose();
                }}
              >
                <CalendarClockIcon aria-hidden="true" className="size-3.5" />
                <span>{tk(lang, "Jadwalkan", "Schedule")}</span>
              </Button>
            ) : null}
            {onLaunch ? (
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  onLaunch({
                    ...todo,
                    title: title.trim() || todo.title,
                    prompt: prompt.trim() || title.trim() || todo.prompt,
                    environmentId: effectiveEnvId,
                    projectId: effectiveProjectId,
                    projectTitle: effectiveProjectTitle,
                    priority,
                    useWorktree,
                    startDate,
                    dueDate,
                  });
                  onClose();
                }}
              >
                <span>{tk(lang, "Jalankan", "Launch")}</span>
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button size="xs" variant="ghost" onClick={onClose}>
              {tk(lang, "Batal", "Cancel")}
            </Button>
            <Button size="xs" disabled={!canSave} onClick={commitSave}>
              <span>{tk(lang, "Simpan", "Save")}</span>
              <Kbd className="ml-0.5 h-4 min-w-4 bg-primary-foreground/20 text-[10px] text-primary-foreground">
                ↵
              </Kbd>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
