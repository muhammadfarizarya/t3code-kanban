/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import {
  FolderIcon,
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
import { toastManager } from "../ui/toast";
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
import { KanbanModelPicker, loadLastKanbanModel } from "./KanbanModelPicker";
import { KanbanPipelinePicker } from "./KanbanPipelinePicker";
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
          "[data-model-picker-content], [data-model-picker-option-menu], [data-bot-picker-content]",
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-md"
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
          "flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl ring-1 ring-border/25 transition-all",
          dragOver ? "border-primary ring-2 ring-primary/30" : "border-border/65",
        )}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border/55 px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>{tk(lang, "Tugas baru", "New task")}</span>
            {dragOver ? (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-2xs font-medium text-primary">
                {tk(lang, "Lepas untuk melampirkan file", "Drop to attach files")}
              </span>
            ) : null}
          </div>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={tk(lang, "Tutup modal tugas baru", "Close new task modal")}
            onClick={onClose}
          >
            <XIcon className="size-4" />
          </Button>
        </div>

        {/* Main editor surface */}
        <div className="flex flex-col gap-3.5 px-6 py-5">
          <input
            type="text"
            autoFocus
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
            className="w-full bg-transparent text-base font-semibold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/55"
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
              "Detail (ketik / $ @ untuk command/skill/file · Enter = Todo, Cmd/Ctrl+Enter = jalankan AI)…",
              "Details (type / $ @ for command/skill/file · Enter = Todo, Cmd/Ctrl+Enter = run AI)…",
            )}
            className="min-h-24 w-full resize-none rounded-xl border border-border/65 bg-muted/20 px-3.5 py-2.5 text-xs leading-relaxed text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 focus:border-ring focus:bg-background"
          />

          {attachments.length > 0 ? (
            <KanbanAttachmentTray lang={lang} attachments={attachments} onRemove={removeAttachment} />
          ) : null}

          {/* Project, Model, Priority, Worktree controls */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <label className="inline-flex h-7.5 items-center gap-1.5 rounded-lg border border-border/80 bg-muted/40 px-2.5 text-xs text-foreground transition-colors hover:border-border hover:bg-muted/80">
              <FolderIcon className="size-3 shrink-0 text-muted-foreground" />
              <select
                value={selectedProject?.key ?? ""}
                onChange={(e) => handleProjectChange(e.currentTarget.value)}
                className="max-w-44 bg-transparent text-xs font-medium text-foreground outline-none"
              >
                {projectOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {!usePipeline ? (
              <KanbanModelPicker
                lang={lang}
                environmentId={selectedProject?.environmentId ?? null}
                value={modelSelection}
                onChange={setModelSelection}
                placement="top"
              />
            ) : null}

            <div className="inline-flex h-7.5 items-center rounded-lg border border-border/70 bg-muted/35 p-0.5 text-2xs">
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
                  onClick={() => setPriority(p)}
                  className={cn(
                    "rounded-md px-2 py-0.5 font-medium transition-colors",
                    priority === p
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
              onClick={() => setUseWorktree((v) => !v)}
              aria-label={tk(
                lang,
                "Buat branch Git worktree terpisah untuk tugas ini",
                "Create isolated Git worktree branch for this task",
              )}
              className={cn(
                "inline-flex h-7.5 items-center gap-1 rounded-lg border px-2 text-2xs font-medium transition-colors",
                useWorktree
                  ? "border-primary/40 bg-primary/12 text-primary"
                  : "border-border/70 bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <GitBranchIcon className="size-3" />
              <span>{tk(lang, "Worktree baru", "Worktree")}</span>
            </button>

            <button
              type="button"
              onClick={() => setUsePipeline((v) => !v)}
              aria-label={tk(
                lang,
                "Aktifkan pipeline Plan → Execute dengan Bot/Model per tahap",
                "Enable Plan → Execute pipeline with Bot/Model per stage",
              )}
              className={cn(
                "inline-flex h-7.5 items-center gap-1 rounded-lg border px-2 text-2xs font-medium transition-colors",
                usePipeline
                  ? "border-info/45 bg-info/12 text-info"
                  : "border-border/70 bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <WorkflowIcon className="size-3" />
              <span>{tk(lang, "Pipeline", "Pipeline")}</span>
            </button>

            <button
              type="button"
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
                "inline-flex h-7.5 items-center gap-1 rounded-lg border px-2 text-2xs font-medium transition-colors",
                pipelineDirect && usePipeline
                  ? "border-success/45 bg-success/12 text-success"
                  : "border-border/70 bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <ZapIcon className="size-3" />
              <span>{tk(lang, "Direct", "Direct")}</span>
            </button>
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
        <div className="flex items-center justify-between gap-2 border-t border-border/55 bg-muted/15 px-6 py-3.5">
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
            <Button size="xs" variant="outline" disabled={!canSubmit} onClick={handleLaunch}>
              <SendHorizontalIcon className="size-3.5" />
              {tk(lang, "Jalankan (⌘↵)", "Launch now (⌘↵)")}
            </Button>
            <Button size="xs" disabled={!canSubmit} onClick={handleQueue}>
              <ListPlusIcon className="size-3.5" />
              {tk(lang, "Simpan ke Todo (↵)", "Save to Todo (↵)")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
