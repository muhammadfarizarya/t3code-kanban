import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { FileTextIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import {
  type PipelineColumnMeta,
  type ThreebotBotSkill,
  columnColorClasses,
  getDefaultStageDirectiveTemplate,
} from "./kanbanThreebot";

export interface KanbanColumnPromptModalProps {
  readonly lang: KanbanLang;
  readonly column: PipelineColumnMeta;
  readonly interactionMode: "plan" | "default";
  readonly environmentId: EnvironmentId | null;
  readonly cwd: string | null;
  readonly modelSelection: ModelSelection | null;
  readonly threebotSkills: readonly ThreebotBotSkill[];
  readonly onSave: (patch: {
    readonly customPrompt: string;
    readonly replaceDefaultPrompt: boolean;
  }) => void;
  readonly onClose: () => void;
}

export function KanbanColumnPromptModal({
  lang,
  column,
  interactionMode,
  environmentId,
  cwd,
  modelSelection,
  threebotSkills,
  onSave,
  onClose,
}: KanbanColumnPromptModalProps) {
  const [prompt, setPrompt] = useState(column.customPrompt ?? "");
  const [replaceDefault, setReplaceDefault] = useState(column.replaceDefaultPrompt === true);
  const palette = columnColorClasses(column.color);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Escape closes modal unless an autocomplete menu stopped propagation
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleLoadDefaultTemplate = () => {
    setPrompt(getDefaultStageDirectiveTemplate(column.id, lang, column.label));
    setReplaceDefault(true);
  };

  const handleReset = () => {
    setPrompt("");
    setReplaceDefault(false);
  };

  const handleSave = () => {
    onSave({
      customPrompt: prompt,
      replaceDefaultPrompt: replaceDefault,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tk(lang, `Ubah prompt kolom ${column.label}`, `Edit ${column.label} column prompt`)}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-2xl ring-1 ring-border/25"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn("inline-flex size-6 items-center justify-center rounded-md", palette.badge)}>
              <FileTextIcon className="size-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-foreground">
                {tk(lang, `Ubah Prompt · ${column.label}`, `Edit Prompt · ${column.label}`)}
              </h2>
              <p className="text-2xs text-muted-foreground">
                {tk(
                  lang,
                  `Mode tahap: ${interactionMode} · Mendukung / command, $ skill, dan @ file/folder.`,
                  `Stage mode: ${interactionMode} · Supports / commands, $ skills, and @ files/folders.`,
                )}
              </p>
            </div>
          </div>
          <Button size="icon-xs" variant="ghost" onClick={onClose} aria-label={tk(lang, "Tutup", "Close")}>
            <XIcon className="size-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-3 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border/70 bg-muted/40 p-0.5 text-2xs">
              <button
                type="button"
                onClick={() => setReplaceDefault(false)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium transition-colors",
                  !replaceDefault
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tk(lang, "Tambahkan ke bawaan", "Append to default")}
              </button>
              <button
                type="button"
                onClick={() => setReplaceDefault(true)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium transition-colors",
                  replaceDefault
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tk(lang, "Ganti prompt bawaan", "Replace default prompt")}
              </button>
            </div>

            <button
              type="button"
              onClick={handleLoadDefaultTemplate}
              className="rounded-md border border-border/70 bg-muted/35 px-2.5 py-1 text-2xs font-medium text-foreground transition-colors hover:border-primary/45 hover:bg-primary/10 hover:text-primary"
            >
              {tk(lang, "Muat template bawaan", "Load default template")}
            </button>
          </div>

          <KanbanPromptTextarea
            lang={lang}
            autoFocus
            rows={10}
            value={prompt}
            onValueChange={setPrompt}
            environmentId={environmentId}
            cwd={cwd}
            modelSelection={modelSelection}
            threebotSkills={threebotSkills}
            menuPlacement="bottom"
            placeholder={tk(
              lang,
              "Tulis system / instruksi khusus untuk kolom ini… (ketik /, $, atau @ untuk autocomplete)",
              "Write system / column instructions for this stage… (type /, $, or @ for autocomplete)",
            )}
            className="min-h-48 w-full resize-y rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-foreground outline-none transition-colors placeholder:font-sans placeholder:text-muted-foreground/65 focus:border-primary focus:bg-background"
          />

          {column.id === "plan" && replaceDefault ? (
            <p className="text-2xs text-warning">
              {tk(
                lang,
                "Catatan: interactionMode \"plan\" tetap aktif di level T3 Code, sedangkan teks template /plan diganti dengan prompt Anda di atas.",
                "Note: T3 Code's \"plan\" interactionMode stays active, while the default /plan directive text is replaced by your prompt above.",
              )}
            </p>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-muted/15 px-5 py-3">
          <Button size="xs" variant="ghost" onClick={handleReset}>
            <RotateCcwIcon className="size-3.5" />
            {tk(lang, "Reset bawaan", "Reset to default")}
          </Button>
          <div className="flex items-center gap-2">
            <Button size="xs" variant="outline" onClick={onClose}>
              {tk(lang, "Batal", "Cancel")}
            </Button>
            <Button size="xs" onClick={handleSave}>
              {tk(lang, "Simpan prompt", "Save prompt")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
