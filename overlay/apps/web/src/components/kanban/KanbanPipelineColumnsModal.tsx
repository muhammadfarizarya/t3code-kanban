import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BotIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { KanbanBotPicker } from "./KanbanBotPicker";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanModelPicker } from "./KanbanModelPicker";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import {
  KANBAN_FOCUS_RING_CLASS,
  KANBAN_SELECT_CLASS,
  KANBAN_TOGGLE_XS_CLASS,
} from "./kanbanUiClasses";
import {
  PIPELINE_COLUMN_COLORS,
  PIPELINE_COLUMN_PRESETS,
  type PipelineColumnColor,
  type PipelineColumnMeta,
  type PipelineDefaults,
  type PipelineStageConfig,
  type ThreebotBotProfile,
  type ThreebotBotSkill,
  columnColorClasses,
  createCustomPipelineColumn,
  createDefaultPipelineDefaults,
  getDefaultStageDirectiveTemplate,
  stageDefaultInteractionMode,
} from "./kanbanThreebot";

export interface KanbanPipelineColumnsModalProps {
  readonly lang: KanbanLang;
  readonly environmentId: EnvironmentId | null;
  readonly cwd?: string | null;
  readonly bots: readonly ThreebotBotProfile[];
  readonly allSkills: readonly ThreebotBotSkill[];
  readonly defaults: PipelineDefaults;
  readonly hiddenThreadCounts: ReadonlyMap<string, number>;
  readonly onSave: (next: PipelineDefaults) => void;
  readonly onClose: () => void;
}

export function KanbanPipelineColumnsModal({
  lang,
  environmentId,
  cwd = null,
  bots,
  allSkills,
  defaults,
  hiddenThreadCounts,
  onSave,
  onClose,
}: KanbanPipelineColumnsModalProps) {
  const [draftColumns, setDraftColumns] = useState<readonly PipelineColumnMeta[]>(() =>
    defaults.columns.map((c) => ({
      ...c,
      ...(c.customSkillSlugs ? { customSkillSlugs: [...c.customSkillSlugs] } : {}),
    })),
  );
  const [draftStages, setDraftStages] = useState<Record<string, PipelineStageConfig>>(() => {
    const copy: Record<string, PipelineStageConfig> = {};
    for (const [k, v] of Object.entries(defaults.stages)) {
      copy[k] = { ...v };
    }
    return copy;
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [customName, setCustomName] = useState("");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Escape closes modal while open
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

  const visibleCount = draftColumns.filter((c) => c.visible).length;

  const updateColumn = (id: string, patch: Partial<PipelineColumnMeta>) => {
    setDraftColumns((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const updateStage = (id: string, patch: Partial<PipelineStageConfig>) => {
    setDraftStages((prev) => ({
      ...prev,
      [id]: {
        enabled: true,
        botSlug: null,
        botName: null,
        modelSelection: null,
        interactionMode: stageDefaultInteractionMode(id),
        ...(prev[id] ?? {}),
        ...patch,
      },
    }));
  };

  const moveColumn = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draftColumns.length) return;
    setDraftColumns((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      if (!moved) return prev;
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const toggleVisible = (col: PipelineColumnMeta) => {
    if (col.visible && visibleCount <= 1) return;
    const nextVisible = !col.visible;
    updateColumn(col.id, { visible: nextVisible });
    updateStage(col.id, { enabled: nextVisible });
  };

  const addPreset = (preset: (typeof PIPELINE_COLUMN_PRESETS)[number]) => {
    const canReuseId = preset.id === "review" && !draftColumns.some((c) => c.id === "review");
    const newCol: PipelineColumnMeta = canReuseId
      ? {
          id: "review",
          label: preset.label,
          shortCode: preset.shortCode,
          color: preset.color,
          visible: true,
          isBuiltIn: false,
          autoAdvance: preset.autoAdvance,
          customPrompt: preset.customPrompt,
          customSkillSlugs: [],
          customSkillText: "",
        }
      : createCustomPipelineColumn({
          label: preset.label,
          shortCode: preset.shortCode,
          color: preset.color,
          autoAdvance: preset.autoAdvance,
          customPrompt: preset.customPrompt,
        });
    setDraftColumns((prev) => [...prev, newCol]);
    setDraftStages((prev) => ({
      ...prev,
      [newCol.id]: {
        enabled: true,
        botSlug: null,
        botName: null,
        modelSelection: null,
        interactionMode: preset.interactionMode,
      },
    }));
    setExpandedId(newCol.id);
  };

  const addBlankCustom = () => {
    const label = customName.trim();
    if (!label) return;
    const newCol = createCustomPipelineColumn({
      label,
      color: "purple",
      autoAdvance: true,
    });
    setDraftColumns((prev) => [...prev, newCol]);
    setDraftStages((prev) => ({
      ...prev,
      [newCol.id]: {
        enabled: true,
        botSlug: null,
        botName: null,
        modelSelection: null,
        interactionMode: "default",
      },
    }));
    setCustomName("");
    setExpandedId(newCol.id);
  };

  const deleteColumn = (col: PipelineColumnMeta) => {
    if (col.isBuiltIn) return;
    if (col.visible && visibleCount <= 1) return;
    setDraftColumns((prev) => prev.filter((c) => c.id !== col.id));
    setDraftStages((prev) => {
      const copy = { ...prev };
      delete copy[col.id];
      return copy;
    });
    if (expandedId === col.id) setExpandedId(null);
  };

  const resetDefaults = () => {
    const fresh = createDefaultPipelineDefaults();
    setDraftColumns(fresh.columns.map((c) => ({ ...c })));
    setDraftStages({ ...fresh.stages });
    setExpandedId(null);
  };

  const handleSave = () => {
    onSave({
      columns: draftColumns,
      stages: draftStages,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };

  const toggleSkillSlug = (col: PipelineColumnMeta, slug: string) => {
    const cur = new Set(col.customSkillSlugs ?? []);
    if (cur.has(slug)) cur.delete(slug);
    else cur.add(slug);
    updateColumn(col.id, { customSkillSlugs: [...cur] });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tk(lang, "Kelola kolom Pipeline", "Manage Pipeline columns")}
      onClick={onClose}
      className={cn(DIALOG_BACKDROP_CLASS, "flex items-center justify-center p-4")}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          DIALOG_SURFACE_CLASS,
          "flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden",
        )}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontalIcon aria-hidden="true" className="size-4 text-foreground" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {tk(lang, "Kelola Kolom Pipeline", "Manage Pipeline Columns")}
              </h2>
              <p className="text-2xs text-muted-foreground">
                {tk(
                  lang,
                  "Sembunyikan kolom yang tidak perlu, ubah urutan, atau tambah kolom custom (mis. UI Test).",
                  "Hide unused columns, reorder stages, or add custom columns (e.g. UI Test).",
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
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-4">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-muted/35 p-2.5">
            <span className="mr-1 text-2xs font-medium text-muted-foreground">
              {tk(lang, "Tambah preset:", "Add preset:")}
            </span>
            {PIPELINE_COLUMN_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => addPreset(preset)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-2xs font-medium transition-opacity hover:opacity-90",
                  KANBAN_FOCUS_RING_CLASS,
                  columnColorClasses(preset.color).badge,
                )}
              >
                <PlusIcon aria-hidden="true" className="size-2.5" />
                {preset.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1">
              <input
                type="text"
                aria-label={tk(lang, "Nama kolom custom", "Custom column name")}
                value={customName}
                onChange={(e) => setCustomName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addBlankCustom();
                  }
                }}
                placeholder={tk(lang, "Nama custom…", "Custom name…")}
                className={cn("h-6.5 w-28 px-2 text-2xs", KANBAN_SELECT_CLASS)}
              />
              <Button size="xs" variant="outline" disabled={!customName.trim()} onClick={addBlankCustom}>
                <PlusIcon aria-hidden="true" className="size-3" />
                {tk(lang, "Tambah", "Add")}
              </Button>
            </div>
          </div>

          {/* Columns List */}
          <div className="flex flex-col gap-2">
            {draftColumns.map((col, idx) => {
              const stageCfg = draftStages[col.id] ?? {
                enabled: col.visible,
                botSlug: null,
                botName: null,
                modelSelection: null,
                interactionMode: stageDefaultInteractionMode(col.id),
              };
              const isExpanded = expandedId === col.id;
              const palette = columnColorClasses(col.color);
              const hiddenCount = !col.visible ? (hiddenThreadCounts.get(col.id) ?? 0) : 0;

              return (
                <div
                  key={col.id}
                  className={cn(
                    "overflow-hidden rounded-lg border transition-colors",
                    col.visible
                      ? "border-border bg-card shadow-xs/5"
                      : "border-border/60 bg-muted/25 opacity-75",
                  )}
                >
                  <div className="flex items-center gap-2 px-3 py-2">
                    <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", palette.dot)} />
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                      {col.label}
                      <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                        {col.isBuiltIn ? tk(lang, "bawaan", "built-in") : tk(lang, "custom", "custom")}
                      </span>
                      {hiddenCount > 0 ? (
                        <Badge variant="warning" size="sm" className="ml-1.5 tabular-nums">
                          {tk(lang, `${hiddenCount} task`, `${hiddenCount} tasks`)}
                        </Badge>
                      ) : null}
                    </span>

                    <span className="hidden items-center gap-1 text-[10px] text-muted-foreground sm:inline-flex">
                      {col.autoAdvance ? (
                        <Badge variant="success" size="sm" className="gap-0.5">
                          <ZapIcon aria-hidden="true" className="size-2.5" />
                          {tk(lang, "Direct", "Direct")}
                        </Badge>
                      ) : null}
                      {stageCfg.botName ? (
                        <Badge variant="secondary" size="sm" className="font-normal">
                          {stageCfg.botName}
                        </Badge>
                      ) : null}
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 font-mono">
                        {stageCfg.interactionMode}
                      </span>
                    </span>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        size="icon-xs"
                        variant="ghost-muted"
                        disabled={idx === 0}
                        onClick={() => moveColumn(idx, -1)}
                        aria-label={tk(lang, "Geser ke atas", "Move up")}
                      >
                        <ArrowUpIcon aria-hidden="true" className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost-muted"
                        disabled={idx === draftColumns.length - 1}
                        onClick={() => moveColumn(idx, 1)}
                        aria-label={tk(lang, "Geser ke bawah", "Move down")}
                      >
                        <ArrowDownIcon aria-hidden="true" className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost-muted"
                        disabled={col.visible && visibleCount <= 1}
                        onClick={() => toggleVisible(col)}
                        aria-label={
                          col.visible
                            ? tk(lang, "Sembunyikan kolom", "Hide column")
                            : tk(lang, "Tampilkan kolom", "Show column")
                        }
                      >
                        {col.visible ? (
                          <EyeIcon aria-hidden="true" className="size-3.5 text-foreground" />
                        ) : (
                          <EyeOffIcon aria-hidden="true" className="size-3.5" />
                        )}
                      </Button>
                      <Button
                        size="xs"
                        variant={isExpanded ? "secondary" : "outline"}
                        onClick={() => setExpandedId((cur) => (cur === col.id ? null : col.id))}
                      >
                        {tk(lang, "Atur", "Edit")}
                      </Button>
                      {!col.isBuiltIn ? (
                        <Button
                          size="icon-xs"
                          variant="ghost-destructive"
                          disabled={col.visible && visibleCount <= 1}
                          onClick={() => deleteColumn(col)}
                          aria-label={tk(lang, "Hapus kolom custom", "Delete custom column")}
                        >
                          <Trash2Icon aria-hidden="true" className="size-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="flex flex-col gap-2.5 border-t border-border bg-muted/25 px-3 py-3 text-2xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex min-w-36 flex-1 flex-col gap-1">
                          <span className="text-[10px] font-medium text-muted-foreground">
                            {tk(lang, "Nama kolom", "Column name")}
                          </span>
                          <input
                            type="text"
                            value={col.label}
                            onChange={(e) => updateColumn(col.id, { label: e.currentTarget.value })}
                            className={cn("h-7 px-2 text-xs", KANBAN_SELECT_CLASS)}
                          />
                        </label>
                        <label className="flex w-16 flex-col gap-1">
                          <span className="text-[10px] font-medium text-muted-foreground">
                            {tk(lang, "Kode", "Code")}
                          </span>
                          <input
                            type="text"
                            maxLength={2}
                            value={col.shortCode ?? ""}
                            onChange={(e) =>
                              updateColumn(col.id, { shortCode: e.currentTarget.value.toUpperCase() })
                            }
                            className={cn("h-7 px-2 text-center font-mono text-xs", KANBAN_SELECT_CLASS)}
                          />
                        </label>
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-medium text-muted-foreground">
                            {tk(lang, "Warna", "Color")}
                          </span>
                          <div className="flex h-7 items-center gap-1 rounded-[var(--control-radius)] border border-input bg-background px-1.5 dark:bg-input/32">
                            {PIPELINE_COLUMN_COLORS.map((colorName: PipelineColumnColor) => (
                              <button
                                key={colorName}
                                type="button"
                                aria-label={colorName}
                                onClick={() => updateColumn(col.id, { color: colorName })}
                                className={cn(
                                  "size-3.5 rounded-full transition-transform",
                                  KANBAN_FOCUS_RING_CLASS,
                                  columnColorClasses(colorName).dot,
                                  col.color === colorName
                                    ? "scale-110 ring-2 ring-foreground/60 ring-offset-1 ring-offset-background"
                                    : "opacity-65 hover:opacity-100",
                                )}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <KanbanBotPicker
                          lang={lang}
                          bots={bots}
                          value={stageCfg.botSlug}
                          onChange={(bot) => {
                            if (!bot) {
                              updateStage(col.id, { botSlug: null, botName: null });
                              return;
                            }
                            updateStage(col.id, {
                              botSlug: bot.slug,
                              botName: bot.name,
                              ...(bot.defaultModelSelection
                                ? { modelSelection: bot.defaultModelSelection }
                                : {}),
                            });
                          }}
                          compact
                          placement="bottom"
                          className="w-40 shrink-0"
                        />

                        <div className="min-w-44 flex-1">
                          <KanbanModelPicker
                            lang={lang}
                            compact
                            environmentId={environmentId}
                            value={stageCfg.modelSelection}
                            onChange={(next) => updateStage(col.id, { modelSelection: next })}
                            placement="bottom"
                          />
                        </div>

                        <ToggleGroup
                          aria-label={tk(lang, "Mode tahap", "Stage mode")}
                          variant="segmented"
                          size="segmented"
                          value={[stageCfg.interactionMode]}
                          onValueChange={(values) => {
                            const next = values[0];
                            if (next === "plan" || next === "default") {
                              updateStage(col.id, { interactionMode: next });
                            }
                          }}
                        >
                          {(["plan", "default"] as const).map((m) => (
                            <Toggle key={m} value={m} className={cn(KANBAN_TOGGLE_XS_CLASS, "h-6 px-2 font-mono")}>
                              {m}
                            </Toggle>
                          ))}
                        </ToggleGroup>

                        <button
                          type="button"
                          aria-pressed={col.autoAdvance === true}
                          onClick={() =>
                            updateColumn(col.id, { autoAdvance: !(col.autoAdvance ?? false) })
                          }
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium transition-colors",
                            KANBAN_FOCUS_RING_CLASS,
                            col.autoAdvance
                              ? "border-success/35 bg-success/8 text-success-foreground dark:bg-success/16"
                              : "border-input bg-background text-muted-foreground hover:text-foreground dark:bg-input/32",
                          )}
                        >
                          <ZapIcon aria-hidden="true" className="size-3" />
                          {tk(lang, "Auto-advance (Direct)", "Auto-advance (Direct)")}
                        </button>
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[10px] font-medium text-muted-foreground">
                            {tk(
                              lang,
                              "Instruksi / Prompt khusus kolom (opsional)",
                              "Column-specific prompt / instructions (optional)",
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-pressed={col.replaceDefaultPrompt === true}
                              onClick={() =>
                                updateColumn(col.id, {
                                  replaceDefaultPrompt: !(col.replaceDefaultPrompt === true),
                                })
                              }
                              className={cn(
                                "rounded-sm border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                                KANBAN_FOCUS_RING_CLASS,
                                col.replaceDefaultPrompt
                                  ? "border-warning/35 bg-warning/8 text-warning-foreground dark:bg-warning/16"
                                  : "border-input bg-background text-muted-foreground hover:text-foreground dark:bg-input/32",
                              )}
                            >
                              {col.replaceDefaultPrompt
                                ? tk(lang, "Ganti bawaan", "Replace default")
                                : tk(lang, "Tambahkan", "Append")}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateColumn(col.id, {
                                  customPrompt: getDefaultStageDirectiveTemplate(
                                    col.id,
                                    lang,
                                    col.label,
                                  ),
                                  replaceDefaultPrompt: true,
                                })
                              }
                              className={cn(
                                "rounded-sm border border-input bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:text-foreground dark:bg-input/32",
                                KANBAN_FOCUS_RING_CLASS,
                              )}
                            >
                              {tk(lang, "Muat bawaan", "Load default")}
                            </button>
                          </div>
                        </div>
                        <KanbanPromptTextarea
                          lang={lang}
                          rows={2}
                          value={col.customPrompt ?? ""}
                          onValueChange={(next) => updateColumn(col.id, { customPrompt: next })}
                          environmentId={environmentId}
                          cwd={cwd}
                          modelSelection={stageCfg.modelSelection}
                          threebotSkills={allSkills}
                          menuPlacement="top"
                          placeholder={tk(
                            lang,
                            "Contoh: Uji tampilan desktop & mobile… (ketik /, $, atau @)",
                            "Example: Test desktop & mobile UI… (type /, $, or @)",
                          )}
                          className={cn("w-full resize-none px-2.5 py-1.5 text-2xs", KANBAN_SELECT_CLASS)}
                        />
                      </div>

                      {allSkills.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-medium text-muted-foreground">
                            {tk(
                              lang,
                              "Pilih skill Threebot tambahan untuk kolom ini:",
                              "Attach extra Threebot skills for this column:",
                            )}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {allSkills.map((skill) => {
                              const checked = (col.customSkillSlugs ?? []).includes(skill.slug);
                              return (
                                <button
                                  key={skill.slug}
                                  type="button"
                                  aria-pressed={checked}
                                  onClick={() => toggleSkillSlug(col, skill.slug)}
                                  className={cn(
                                    "rounded-sm border px-2 py-0.5 font-mono text-[10px] transition-colors",
                                    KANBAN_FOCUS_RING_CLASS,
                                    checked
                                      ? "border-success/35 bg-success/8 font-semibold text-success-foreground dark:bg-success/16"
                                      : "border-input bg-background text-muted-foreground hover:text-foreground dark:bg-input/32",
                                  )}
                                >
                                  {skill.slug}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}

                      <label className="flex flex-col gap-1">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {tk(
                            lang,
                            "Skill / Checklist / Path SKILL.md tambahan (opsional)",
                            "Extra skill / checklist / SKILL.md path (optional)",
                          )}
                        </span>
                        <textarea
                          rows={2}
                          value={col.customSkillText ?? ""}
                          onChange={(e) =>
                            updateColumn(col.id, { customSkillText: e.currentTarget.value })
                          }
                          placeholder={tk(
                            lang,
                            "Contoh: Baca ~/.agents/skills/ui-test/SKILL.md atau tulis checklist testing di sini…",
                            "Example: Read ~/.agents/skills/ui-test/SKILL.md or paste your testing checklist here…",
                          )}
                          className={cn("w-full resize-none px-2.5 py-1.5 text-2xs", KANBAN_SELECT_CLASS)}
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-muted/25 px-5 py-3">
          <Button size="xs" variant="ghost-muted" onClick={resetDefaults}>
            <RotateCcwIcon aria-hidden="true" className="size-3.5" />
            {tk(lang, "Reset default", "Reset defaults")}
          </Button>
          <div className="flex items-center gap-2">
            <Button size="xs" variant="outline" onClick={onClose}>
              {tk(lang, "Batal", "Cancel")}
            </Button>
            <Button size="xs" onClick={handleSave}>
              {tk(lang, "Simpan kolom", "Save columns")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
