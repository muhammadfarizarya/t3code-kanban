import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { FileTextIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_TOGGLE_SM_CLASS } from "./kanbanUiClasses";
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
      className={cn(DIALOG_BACKDROP_CLASS, "flex items-center justify-center p-4")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(DIALOG_SURFACE_CLASS, "flex w-full max-w-2xl flex-col overflow-hidden")}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex size-6 items-center justify-center rounded-md border",
                palette.badge,
              )}
            >
              <FileTextIcon className="size-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-foreground">
                {tk(lang, `Ubah Prompt: ${column.label}`, `Edit Prompt: ${column.label}`)}
              </h2>
              <p className="text-2xs text-muted-foreground">
                {tk(
                  lang,
                  `Mode tahap ${interactionMode}. Mendukung / command, $ skill, dan @ file/folder.`,
                  `Stage mode ${interactionMode}. Supports / commands, $ skills, and @ files/folders.`,
                )}
              </p>
            </div>
          </div>
          <Button
            size="icon-xs"
            variant="ghost-muted"
            onClick={onClose}
            aria-label={tk(lang, "Tutup", "Close")}
          >
            <XIcon aria-hidden="true" className="size-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex flex-col gap-3 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ToggleGroup
              aria-label={tk(lang, "Mode penggabungan prompt", "Prompt application mode")}
              variant="segmented"
              size="segmented"
              value={[replaceDefault ? "replace" : "append"]}
              onValueChange={(values) => {
                const next = values[0];
                if (next === "replace" || next === "append") {
                  setReplaceDefault(next === "replace");
                }
              }}
            >
              <Toggle value="append" className={cn(KANBAN_TOGGLE_SM_CLASS, "h-6 px-2.5")}>
                {tk(lang, "Tambahkan ke bawaan", "Append to default")}
              </Toggle>
              <Toggle value="replace" className={cn(KANBAN_TOGGLE_SM_CLASS, "h-6 px-2.5")}>
                {tk(lang, "Ganti prompt bawaan", "Replace default prompt")}
              </Toggle>
            </ToggleGroup>

            <Button size="xs" variant="outline" onClick={handleLoadDefaultTemplate}>
              {tk(lang, "Muat template bawaan", "Load default template")}
            </Button>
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
            className="min-h-48 w-full resize-y rounded-lg border border-input bg-background px-3.5 py-2.5 font-mono text-xs leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] placeholder:font-sans placeholder:text-placeholder focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:bg-input/32"
          />

          {column.id === "plan" && replaceDefault ? (
            <p className="text-2xs text-warning-foreground">
              {tk(
                lang,
                "Catatan: interactionMode \"plan\" tetap aktif di level T3 Code, sedangkan teks template /plan diganti dengan prompt Anda di atas.",
                "Note: T3 Code's \"plan\" interactionMode stays active, while the default /plan directive text is replaced by your prompt above.",
              )}
            </p>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/25 px-5 py-3">
          <Button size="xs" variant="ghost-muted" onClick={handleReset}>
            <RotateCcwIcon aria-hidden="true" className="size-3.5" />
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
