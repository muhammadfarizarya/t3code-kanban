/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import {
  CalendarClockIcon,
  GitBranchIcon,
  ListPlusIcon,
  SendHorizontalIcon,
  WorkflowIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { Kbd } from "../ui/kbd";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { toastManager } from "../ui/toast";
import { KANBAN_FOCUS_RING_CLASS, KANBAN_TOGGLE_SM_CLASS } from "./kanbanUiClasses";
import {
  KanbanAttachButton,
  KanbanAttachmentTray,
  type KanbanStagedAttachment,
  extractClipboardFiles,
  extractDropFiles,
  revokeKanbanAttachments,
  stageKanbanFiles,
} from "./kanbanAttachments";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanDateRangePicker } from "./KanbanDateRangePicker";
import { KanbanModelPicker, loadLastKanbanModel } from "./KanbanModelPicker";
import { KanbanPipelinePicker } from "./KanbanPipelinePicker";
import { KanbanProjectPicker } from "./KanbanProjectPicker";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import type { KanbanPriority } from "./kanbanStorage";
import {
  type KanbanTaskPipeline,
  type PipelineDefaults,
  type PipelineStageConfig,
  type PipelineStageId,
  type ThreebotBotProfile,
  type ThreebotBotSkill,
  buildPipelineFromDefaults,
  createDefaultPipelineDefaults,
} from "./kanbanThreebot";
import { KanbanVoiceButton } from "./KanbanVoiceButton";

export interface NewTaskProjectOption {
  readonly key: string;
  readonly environmentId: EnvironmentId;
  readonly projectId?: ProjectId | undefined;
  readonly projectTitle: string;
  readonly workspaceRoot?: string | null | undefined;
  readonly shortHost: string;
  readonly label: string;
}

export interface NewTaskDraftPayload {
  readonly title: string;
  readonly prompt: string;
  readonly projectKey: string;
  readonly priority: KanbanPriority;
  readonly modelSelection: ModelSelection | null;
  readonly attachments: readonly KanbanStagedAttachment[];
  readonly useWorktree?: boolean | undefined;
  readonly pipeline?: KanbanTaskPipeline | null | undefined;
  readonly startDate?: string | undefined;
  readonly dueDate?: string | undefined;
}

interface KanbanNewTaskModalProps {
  readonly lang: KanbanLang;
  readonly projectOptions: readonly NewTaskProjectOption[];
  readonly defaultProjectKey: string;
  readonly threebotBots?: readonly ThreebotBotProfile[];
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly pipelineDefaults?: PipelineDefaults;
  readonly onClose: () => void;
  readonly onQueueTask: (payload: NewTaskDraftPayload) => void;
  readonly onLaunchNow: (payload: NewTaskDraftPayload) => void;
  readonly onScheduleTask?: (payload: NewTaskDraftPayload) => void;
}

export function KanbanNewTaskModal({
  lang,
  projectOptions,
  defaultProjectKey,
  threebotBots = [],
  threebotSkills = [],
  pipelineDefaults,
  onClose,
  onQueueTask,
  onLaunchNow,
  onScheduleTask,
}: KanbanNewTaskModalProps) {
  const initialProjectKey = defaultProjectKey || projectOptions[0]?.key || "";
  const initialEnvId =
    projectOptions.find((p) => p.key === initialProjectKey)?.environmentId ?? null;

  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [projectKey, setProjectKey] = useState(initialProjectKey);
  const [priority, setPriority] = useState<KanbanPriority>("normal");
  const [useWorktree, setUseWorktree] = useState(false);
  const [usePipeline, setUsePipeline] = useState(false);
  const [pipelineDirect, setPipelineDirect] = useState(false);
  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [dueDate, setDueDate] = useState<string | undefined>(undefined);
  const [pipelineStages, setPipelineStages] = useState<Record<PipelineStageId, PipelineStageConfig>>(
    () => {
      const base = pipelineDefaults ?? createDefaultPipelineDefaults();
      const copy: Record<string, PipelineStageConfig> = {};
      for (const [k, v] of Object.entries(base.stages)) {
        copy[k] = { ...v };
      }
      return copy;
    },
  );
  const activeColumns = (pipelineDefaults ?? createDefaultPipelineDefaults()).columns;
  const [modelSelection, setModelSelection] = useState<ModelSelection | null>(() =>
    loadLastKanbanModel(initialEnvId),
  );
  const [attachments, setAttachments] = useState<readonly KanbanStagedAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const attachmentsRef = useRef<readonly KanbanStagedAttachment[]>([]);
  const handedOffRef = useRef(false);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedProject =
    projectOptions.find((p) => p.key === projectKey) ?? projectOptions[0] ?? null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- revokes staged blob previews if modal closes without handing off
  useEffect(() => {
    return () => {
      if (!handedOffRef.current) {
        revokeKanbanAttachments(attachmentsRef.current);
      }
    };
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for Escape shortcut on window while modal is mounted
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (
        document.querySelector(
          "[data-model-picker-content], [data-model-picker-option-menu], [data-bot-picker-content], [data-project-picker-content], [data-date-picker-content]",
        )
      ) {
        return;
      }
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleProjectChange = (nextKey: string) => {
    setProjectKey(nextKey);
    const nextEnv = projectOptions.find((p) => p.key === nextKey)?.environmentId ?? null;
    if (nextEnv !== selectedProject?.environmentId) {
      setModelSelection(loadLastKanbanModel(nextEnv));
    }
  };

  const addFiles = async (rawFiles: readonly File[]) => {
    if (rawFiles.length === 0) return;
    const { added, warnings } = await stageKanbanFiles(
      rawFiles,
      attachmentsRef.current.length,
      lang,
    );
    for (const warning of warnings) {
      toastManager.add({ type: "error", title: warning });
    }
    if (added.length > 0) {
      setAttachments((prev) => {
        const next = [...prev, ...added];
        attachmentsRef.current = next;
        return next;
      });
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target) revokeKanbanAttachments([target]);
      const next = prev.filter((a) => a.id !== id);
      attachmentsRef.current = next;
      return next;
    });
  };

  const canSubmit =
    Boolean(selectedProject) &&
    (title.trim().length > 0 || prompt.trim().length > 0 || attachments.length > 0);

  const buildPayload = (): NewTaskDraftPayload => ({
    title: title.trim(),
    prompt: prompt.trim(),
    projectKey: selectedProject?.key ?? "",
    priority,
    modelSelection: usePipeline ? pipelineStages.plan.modelSelection ?? modelSelection : modelSelection,
    attachments,
    useWorktree,
    ...(startDate ? { startDate } : {}),
    ...(dueDate ? { dueDate } : {}),
    pipeline: usePipeline
      ? buildPipelineFromDefaults(
          { columns: activeColumns, stages: pipelineStages },
          prompt.trim() || title.trim(),
          new Date().toISOString(),
          pipelineDirect,
        )
      : null,
  });

  const handleQueue = () => {
    if (!canSubmit) return;
    handedOffRef.current = true;
    onQueueTask(buildPayload());
  };

  const handleLaunch = () => {
    if (!canSubmit) return;
    handedOffRef.current = true;
    onLaunchNow(buildPayload());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tk(lang, "Tugas baru", "New task")}
      onClick={onClose}
      className={cn(DIALOG_BACKDROP_CLASS, "flex items-center justify-center p-4")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) return;
          setDragOver(false);
        }}
        onDrop={(e) => {
          const files = extractDropFiles(e.dataTransfer);
          if (files.length === 0) return;
          e.preventDefault();
          e.stopPropagation();
          setDragOver(false);
          void addFiles(files);
        }}
        className={cn(
          DIALOG_SURFACE_CLASS,
          "flex w-full max-w-xl flex-col overflow-visible transition-[border-color,box-shadow]",
          dragOver && "border-ring ring-2 ring-ring/30",
        )}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-border px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>{tk(lang, "Tugas baru", "New task")}</span>
            {dragOver ? (
              <span className="rounded-sm bg-accent px-2 py-0.5 text-2xs font-medium text-foreground">
                {tk(lang, "Lepas untuk melampirkan file", "Drop to attach files")}
              </span>
            ) : null}
          </div>
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={tk(lang, "Tutup modal tugas baru", "Close new task modal")}
            onClick={onClose}
          >
            <XIcon aria-hidden="true" className="size-4" />
          </Button>
        </div>

        {/* Main editor surface */}
        <div className="flex flex-col gap-3.5 px-6 py-5">
          <input
            type="text"
            autoFocus
            aria-label={tk(lang, "Judul tugas", "Task title")}
            value={title}
            onChange={(e) => setTitle(e.currentTarget.value)}
            onPaste={(e) => {
              const files = extractClipboardFiles(e.clipboardData);
              if (files.length > 0) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (e.metaKey || e.ctrlKey) {
                  handleLaunch();
                } else {
                  handleQueue();
                }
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
            environmentId={selectedProject?.environmentId ?? null}
            cwd={selectedProject?.workspaceRoot ?? null}
            modelSelection={modelSelection}
            threebotSkills={threebotSkills}
            menuPlacement="bottom"
            onPaste={(e) => {
              const files = extractClipboardFiles(e.clipboardData);
              if (files.length > 0) {
                e.preventDefault();
                void addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (e.metaKey || e.ctrlKey) {
                  handleLaunch();
                } else {
                  handleQueue();
                }
              }
            }}
            placeholder={tk(
              lang,
              "Detail (ketik / $ @ untuk command, skill, atau file)…",
              "Details (type / $ @ for commands, skills, or files)…",
            )}
            className="min-h-24 w-full resize-none rounded-lg border border-input bg-background px-3.5 py-2.5 text-xs leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-placeholder focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:bg-input/32"
          />

          {attachments.length > 0 ? (
            <KanbanAttachmentTray lang={lang} attachments={attachments} onRemove={removeAttachment} />
          ) : null}

          {/* Project, Model, Priority, Worktree controls */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <KanbanProjectPicker
              lang={lang}
              options={projectOptions}
              value={selectedProject?.key ?? ""}
              onChange={handleProjectChange}
              placement="top"
              className="max-w-56"
            />

            {!usePipeline ? (
              <KanbanModelPicker
                lang={lang}
                environmentId={selectedProject?.environmentId ?? null}
                value={modelSelection}
                onChange={setModelSelection}
                placement="top"
              />
            ) : null}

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
                <Toggle key={p} value={p} className={cn(KANBAN_TOGGLE_SM_CLASS, "h-6.5")}>
                  {label}
                </Toggle>
              ))}
            </ToggleGroup>

            <button
              type="button"
              aria-pressed={useWorktree}
              onClick={() => setUseWorktree((v) => !v)}
              aria-label={tk(
                lang,
                "Buat branch Git worktree terpisah untuk tugas ini",
                "Create isolated Git worktree branch for this task",
              )}
              className={cn(
                "inline-flex h-7.5 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                useWorktree
                  ? "border-ring bg-accent text-foreground"
                  : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              )}
            >
              <GitBranchIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "Worktree baru", "Worktree")}</span>
            </button>

            <button
              type="button"
              aria-pressed={usePipeline}
              onClick={() => setUsePipeline((v) => !v)}
              aria-label={tk(
                lang,
                "Aktifkan pipeline Plan ke Execute dengan Bot/Model per tahap",
                "Enable Plan to Execute pipeline with Bot/Model per stage",
              )}
              className={cn(
                "inline-flex h-7.5 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                usePipeline
                  ? "border-info/35 bg-info/8 text-info-foreground dark:bg-info/16"
                  : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              )}
            >
              <WorkflowIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "Pipeline", "Pipeline")}</span>
            </button>

            <button
              type="button"
              aria-pressed={pipelineDirect && usePipeline}
              onClick={() => {
                const next = !pipelineDirect;
                setPipelineDirect(next);
                if (next && !usePipeline) {
                  setUsePipeline(true);
                }
              }}
              aria-label={tk(
                lang,
                "Direct: otomatis lanjut antar tahap setelah selesai (mengaktifkan Pipeline)",
                "Direct: auto-advance across stages on completion (enables Pipeline)",
              )}
              className={cn(
                "inline-flex h-7.5 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                pipelineDirect && usePipeline
                  ? "border-success/35 bg-success/8 text-success-foreground dark:bg-success/16"
                  : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              )}
            >
              <ZapIcon aria-hidden="true" className="size-3" />
              <span>{tk(lang, "Direct", "Direct")}</span>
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

          {usePipeline ? (
            <KanbanPipelinePicker
              lang={lang}
              compact
              environmentId={selectedProject?.environmentId ?? null}
              bots={threebotBots}
              columns={activeColumns}
              stages={pipelineStages}
              onChangeStage={(stage, patch) => {
                setPipelineStages((prev) => ({
                  ...prev,
                  [stage]: { ...prev[stage]!, ...patch },
                }));
              }}
            />
          ) : null}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 rounded-b-2xl border-t border-border bg-muted/25 px-6 py-3">
          <div className="flex items-center gap-1.5">
            <KanbanAttachButton
              lang={lang}
              label={tk(lang, "Lampirkan", "Attach")}
              onFilesSelected={(files) => void addFiles(files)}
            />
            {selectedProject ? (
              <KanbanVoiceButton
                environmentId={selectedProject.environmentId}
                projectId={selectedProject.projectId}
                projectName={selectedProject.projectTitle}
                ownerKey={`kanban-new-task:${selectedProject.key}`}
                value={prompt}
                textareaRef={promptRef}
                onChange={setPrompt}
                label={tk(lang, "Tugas baru", "New task")}
              />
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {onScheduleTask ? (
              <Button
                size="xs"
                variant="outline"
                disabled={!canSubmit}
                onClick={() => {
                  if (!canSubmit) return;
                  handedOffRef.current = true;
                  onScheduleTask(buildPayload());
                }}
              >
                <CalendarClockIcon aria-hidden="true" className="size-3.5" />
                <span>{tk(lang, "Jadwalkan", "Schedule")}</span>
              </Button>
            ) : null}
            <Button size="xs" variant="outline" disabled={!canSubmit} onClick={handleLaunch}>
              <SendHorizontalIcon aria-hidden="true" className="size-3.5" />
              <span>{tk(lang, "Jalankan", "Launch now")}</span>
              <Kbd className="ml-0.5 h-4 min-w-4 text-[10px]">⌘↵</Kbd>
            </Button>
            <Button size="xs" disabled={!canSubmit} onClick={handleQueue}>
              <ListPlusIcon aria-hidden="true" className="size-3.5" />
              <span>{tk(lang, "Simpan ke Todo", "Save to Todo")}</span>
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
