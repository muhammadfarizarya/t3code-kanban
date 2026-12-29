import { executeAtomQuery } from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { projectEnvironment } from "../../state/projects";
import { type KanbanLang, tk } from "./kanbanI18n";

export type BuiltInPipelineStageId = "plan" | "code";
export type PipelineStageId = string;
export type PipelineColumnColor = "info" | "primary" | "warning" | "success" | "purple" | "pink";

export const BUILT_IN_STAGE_IDS: readonly BuiltInPipelineStageId[] = ["plan", "code"];
export const PIPELINE_STAGE_ORDER: readonly BuiltInPipelineStageId[] = BUILT_IN_STAGE_IDS;

export interface PipelineColumnMeta {
  readonly id: PipelineStageId;
  readonly label: string;
  readonly shortCode?: string | undefined;
  readonly color: PipelineColumnColor;
  readonly visible: boolean;
  readonly isBuiltIn?: boolean | undefined;
  readonly autoAdvance?: boolean | undefined;
  readonly customPrompt?: string | undefined;
  readonly replaceDefaultPrompt?: boolean | undefined;
  readonly customSkillSlugs?: readonly string[] | undefined;
  readonly customSkillText?: string | undefined;
}

export interface PipelineColumnPreset {
  readonly id: string;
  readonly label: string;
  readonly shortCode: string;
  readonly color: PipelineColumnColor;
  readonly interactionMode: "plan" | "default";
  readonly autoAdvance: boolean;
  readonly customPrompt: string;
}

export const PIPELINE_COLUMN_COLORS: readonly PipelineColumnColor[] = [
  "info",
  "primary",
  "warning",
  "success",
  "purple",
  "pink",
];

export const PIPELINE_COLUMN_PRESETS: readonly PipelineColumnPreset[] = [
  {
    id: "review",
    label: "Review",
    shortCode: "R",
    color: "warning",
    interactionMode: "plan",
    autoAdvance: true,
    customPrompt:
      "Perform a thorough read-only code review (do not modify files) of all changes from previous stages. Report concrete findings, potential bugs/edge cases, security risks, and concise improvement suggestions.",
  },
  {
    id: "ui-test",
    label: "UI Test",
    shortCode: "U",
    color: "purple",
    interactionMode: "default",
    autoAdvance: true,
    customPrompt:
      "Run UI verification for the changes: inspect desktop & mobile layouts, verify interactive controls/forms/navigation, check console/network errors, and report concrete visual or functional issues.",
  },
  {
    id: "qa",
    label: "QA",
    shortCode: "Q",
    color: "success",
    interactionMode: "default",
    autoAdvance: true,
    customPrompt:
      "Execute QA checks: run relevant tests and build commands, check edge cases and regressions, and summarize pass/fail verification clearly.",
  },
  {
    id: "security",
    label: "Security",
    shortCode: "S",
    color: "pink",
    interactionMode: "plan",
    autoAdvance: true,
    customPrompt:
      "Perform a read-only security review: check auth/authorization, input validation, injection/XSS risks, secret handling, and insecure defaults. Report concrete findings and fixes.",
  },
  {
    id: "docs",
    label: "Docs",
    shortCode: "D",
    color: "info",
    interactionMode: "default",
    autoAdvance: true,
    customPrompt:
      "Update relevant documentation, README sections, comments, or usage guides to match the implemented changes concisely.",
  },
];

export const DEFAULT_PIPELINE_COLUMNS: readonly PipelineColumnMeta[] = [
  {
    id: "plan",
    label: "Plan",
    shortCode: "P",
    color: "info",
    visible: true,
    isBuiltIn: true,
    autoAdvance: false,
  },
  {
    id: "code",
    label: "Execute",
    shortCode: "E",
    color: "primary",
    visible: true,
    isBuiltIn: true,
    autoAdvance: true,
  },
];

export interface ThreebotBotSkill {
  readonly slug: string;
  readonly relativePath: string;
  readonly absolutePath: string;
  readonly summary: string;
}

export interface ThreebotBotProfile {
  readonly slug: string;
  readonly name: string;
  readonly label: string;
  readonly color: string;
  readonly adopted: boolean;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly workspaceRoot: string;
  readonly mainThreadId: string | null;
  readonly defaultModelSelection: ModelSelection | null;
  readonly standingInstructions: string;
  readonly memory: string;
  readonly skills: readonly ThreebotBotSkill[];
}

export interface PipelineStageConfig {
  readonly enabled: boolean;
  readonly botSlug?: string | null | undefined;
  readonly botName?: string | null | undefined;
  readonly modelSelection: ModelSelection | null;
  readonly interactionMode: "plan" | "default";
}

export interface KanbanTaskPipeline {
  readonly activeStage: PipelineStageId;
  readonly stages: Readonly<Record<PipelineStageId, PipelineStageConfig>>;
  readonly completedStages: readonly PipelineStageId[];
  readonly direct?: boolean | undefined;
  readonly basePrompt?: string | undefined;
  readonly reviewedAt?: string | undefined;
  readonly updatedAt?: string | undefined;
}

export interface PipelineDefaults {
  readonly columns: readonly PipelineColumnMeta[];
  readonly stages: Readonly<Record<PipelineStageId, PipelineStageConfig>>;
  readonly updatedAt?: string | undefined;
}

const BOT_MANAGED_START = "<!-- bot:managed:start -->";
const MAX_BOT_INSTRUCTIONS_CHARS = 2800;
const MAX_BOT_MEMORY_CHARS = 2500;
const MAX_SKILL_SUMMARY_CHARS = 1200;
const MAX_TOTAL_SKILLS_CHARS = 4000;
const SKILL_FOLDERS = [".bot/skills", ".agents/skills", ".claude/skills"] as const;

export function isBuiltInStage(stage: string): stage is BuiltInPipelineStageId {
  return stage === "plan" || stage === "code";
}

export function createDefaultPipelineDefaults(): PipelineDefaults {
  return {
    columns: DEFAULT_PIPELINE_COLUMNS.map((c) => ({ ...c })),
    stages: {
      plan: {
        enabled: true,
        botSlug: null,
        botName: null,
        modelSelection: null,
        interactionMode: "plan",
      },
      code: {
        enabled: true,
        botSlug: null,
        botName: null,
        modelSelection: null,
        interactionMode: "default",
      },
    },
  };
}

export function normalizePipelineDefaults(
  raw: Partial<PipelineDefaults> | null | undefined,
): PipelineDefaults {
  const fallback = createDefaultPipelineDefaults();
  if (!raw || typeof raw !== "object") return fallback;

  const rawStages = raw.stages && typeof raw.stages === "object" ? raw.stages : {};
  const rawColumns = Array.isArray(raw.columns) ? raw.columns : null;

  const seen = new Set<string>();
  const columns: PipelineColumnMeta[] = [];

  if (rawColumns && rawColumns.length > 0) {
    for (const col of rawColumns) {
      if (!col || typeof col !== "object" || typeof col.id !== "string" || !col.id.trim()) continue;
      if (seen.has(col.id)) continue;
      seen.add(col.id);
      const builtInDefault = DEFAULT_PIPELINE_COLUMNS.find((d) => d.id === col.id);
      const safeColor = PIPELINE_COLUMN_COLORS.includes(col.color)
        ? col.color
        : (builtInDefault?.color ?? "purple");
      columns.push({
        id: col.id,
        label:
          typeof col.label === "string" && col.label.trim().length > 0
            ? col.label.trim()
            : (builtInDefault?.label ?? col.id),
        shortCode:
          typeof col.shortCode === "string" && col.shortCode.trim().length > 0
            ? col.shortCode.trim().slice(0, 2).toUpperCase()
            : (builtInDefault?.shortCode ?? col.id.slice(0, 1).toUpperCase()),
        color: safeColor,
        visible: typeof col.visible === "boolean" ? col.visible : true,
        isBuiltIn: col.isBuiltIn === true || isBuiltInStage(col.id),
        autoAdvance:
          typeof col.autoAdvance === "boolean"
            ? col.autoAdvance
            : (builtInDefault?.autoAdvance ?? true),
        ...(typeof col.customPrompt === "string" ? { customPrompt: col.customPrompt } : {}),
        ...(typeof col.replaceDefaultPrompt === "boolean"
          ? { replaceDefaultPrompt: col.replaceDefaultPrompt }
          : {}),
        ...(Array.isArray(col.customSkillSlugs)
          ? { customSkillSlugs: col.customSkillSlugs.filter((s) => typeof s === "string") }
          : {}),
        ...(typeof col.customSkillText === "string" ? { customSkillText: col.customSkillText } : {}),
      });
    }
  } else {
    for (const def of DEFAULT_PIPELINE_COLUMNS) {
      seen.add(def.id);
      columns.push({ ...def });
    }
  }

  // Ensure built-in columns always exist in the list (even if hidden)
  for (const def of DEFAULT_PIPELINE_COLUMNS) {
    if (!seen.has(def.id)) {
      seen.add(def.id);
      columns.push({ ...def, visible: false });
    }
  }

  // Ensure at least one column remains visible
  if (!columns.some((c) => c.visible) && columns[0]) {
    columns[0] = { ...columns[0], visible: true };
  }

  const stages: Record<string, PipelineStageConfig> = {};
  for (const col of columns) {
    const existing = rawStages[col.id];
    const defaultMode = stageDefaultInteractionMode(col.id);
    stages[col.id] = {
      enabled: typeof existing?.enabled === "boolean" ? existing.enabled : col.visible,
      botSlug: existing?.botSlug ?? null,
      botName: existing?.botName ?? null,
      modelSelection: existing?.modelSelection ?? null,
      interactionMode:
        existing?.interactionMode === "plan" || existing?.interactionMode === "default"
          ? existing.interactionMode
          : defaultMode,
    };
  }

  return {
    columns,
    stages,
    ...(typeof raw.updatedAt === "string" ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function getOrderedStageColumns(
  defaults: PipelineDefaults,
  options?: { readonly visibleOnly?: boolean },
): readonly PipelineColumnMeta[] {
  const cols = defaults.columns?.length ? defaults.columns : DEFAULT_PIPELINE_COLUMNS;
  return options?.visibleOnly ? cols.filter((c) => c.visible) : cols;
}

export function findColumnMeta(
  defaults: PipelineDefaults | null | undefined,
  stageId: string,
): PipelineColumnMeta | null {
  const cols = defaults?.columns?.length ? defaults.columns : DEFAULT_PIPELINE_COLUMNS;
  return cols.find((c) => c.id === stageId) ?? null;
}

export function createCustomPipelineColumn(input: {
  readonly label: string;
  readonly shortCode?: string | undefined;
  readonly color?: PipelineColumnColor | undefined;
  readonly autoAdvance?: boolean | undefined;
  readonly customPrompt?: string | undefined;
}): PipelineColumnMeta {
  const cleanLabel = input.label.trim() || "Custom";
  const slug = cleanLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20) || "stage";
  const suffix = Math.random().toString(36).slice(2, 6);
  const shortCode =
    input.shortCode?.trim().slice(0, 2).toUpperCase() ||
    cleanLabel.slice(0, 1).toUpperCase() ||
    "C";
  return {
    id: `custom:${slug}-${suffix}`,
    label: cleanLabel,
    shortCode,
    color: input.color ?? "purple",
    visible: true,
    isBuiltIn: false,
    autoAdvance: input.autoAdvance ?? true,
    ...(input.customPrompt ? { customPrompt: input.customPrompt } : {}),
    customSkillSlugs: [],
    customSkillText: "",
  };
}

export function columnColorClasses(color: PipelineColumnColor): {
  readonly badge: string;
  readonly activeBorder: string;
  readonly dot: string;
} {
  switch (color) {
    case "info":
      return {
        badge: "bg-info/8 text-info-foreground border-info/30 dark:bg-info/16",
        activeBorder: "border-info ring-1 ring-info",
        dot: "bg-info",
      };
    case "primary":
      return {
        badge: "bg-primary/10 text-foreground border-primary/35 dark:bg-primary/16",
        activeBorder: "border-ring ring-1 ring-ring",
        dot: "bg-primary",
      };
    case "warning":
      return {
        badge: "bg-warning/8 text-warning-foreground border-warning/30 dark:bg-warning/16",
        activeBorder: "border-warning ring-1 ring-warning",
        dot: "bg-warning",
      };
    case "success":
      return {
        badge: "bg-success/8 text-success-foreground border-success/30 dark:bg-success/16",
        activeBorder: "border-success ring-1 ring-success",
        dot: "bg-success",
      };
    case "purple":
      return {
        badge:
          "bg-violet-500/10 text-violet-700 border-violet-500/30 dark:bg-violet-500/16 dark:text-violet-300",
        activeBorder: "border-violet-500 ring-1 ring-violet-500",
        dot: "bg-violet-500",
      };
    case "pink":
      return {
        badge:
          "bg-pink-500/10 text-pink-700 border-pink-500/30 dark:bg-pink-500/16 dark:text-pink-300",
        activeBorder: "border-pink-500 ring-1 ring-pink-500",
        dot: "bg-pink-500",
      };
  }
}

export function stageLabel(
  stage: PipelineStageId,
  lang: KanbanLang = "en",
  columns?: readonly PipelineColumnMeta[],
): string {
  const custom = columns?.find((c) => c.id === stage);
  if (custom?.label) return custom.label;
  switch (stage) {
    case "plan":
      return tk(lang, "Plan", "Plan");
    case "code":
      return tk(lang, "Execute", "Execute");
    case "review":
      return tk(lang, "Review", "Review");
    default:
      return stage.replace(/^custom:/, "");
  }
}

export function stageShortCode(
  stage: PipelineStageId,
  columns?: readonly PipelineColumnMeta[],
): string {
  const custom = columns?.find((c) => c.id === stage);
  if (custom?.shortCode) return custom.shortCode;
  switch (stage) {
    case "plan":
      return "P";
    case "code":
      return "E";
    case "review":
      return "R";
    default:
      return (custom?.label ?? stage).slice(0, 1).toUpperCase();
  }
}

export function stageDefaultInteractionMode(stage: PipelineStageId): "plan" | "default" {
  if (stage === "plan" || stage === "review") return "plan";
  return "default";
}

export function getFirstEnabledStage(
  stages: Readonly<Record<PipelineStageId, PipelineStageConfig>>,
  columns?: readonly PipelineColumnMeta[],
): PipelineStageId {
  const ordered = columns?.length ? columns : DEFAULT_PIPELINE_COLUMNS;
  for (const col of ordered) {
    if (col.visible && stages[col.id]?.enabled !== false) return col.id;
  }
  for (const col of ordered) {
    if (col.visible) return col.id;
  }
  return ordered[0]?.id ?? "plan";
}

export function getNextStageFromColumns(
  activeStageId: PipelineStageId,
  orderedColumns: readonly PipelineColumnMeta[],
  stages: Readonly<Record<PipelineStageId, PipelineStageConfig>>,
): PipelineStageId | null {
  const idx = orderedColumns.findIndex((c) => c.id === activeStageId);
  if (idx < 0) return null;
  for (let i = idx + 1; i < orderedColumns.length; i += 1) {
    const candidate = orderedColumns[i]!;
    if (!candidate.visible) continue;
    if (stages[candidate.id]?.enabled !== false) return candidate.id;
  }
  return null;
}

export function getNextPipelineStage(
  pipeline: KanbanTaskPipeline,
  columns?: readonly PipelineColumnMeta[],
): PipelineStageId | null {
  const ordered = columns?.length ? columns : DEFAULT_PIPELINE_COLUMNS;
  return getNextStageFromColumns(pipeline.activeStage, ordered, pipeline.stages);
}

export function buildPipelineFromDefaults(
  defaults: PipelineDefaults,
  basePrompt?: string,
  nowIso?: string,
  direct?: boolean,
): KanbanTaskPipeline {
  const ordered = getOrderedStageColumns(defaults);
  const stages: Record<string, PipelineStageConfig> = {};
  for (const col of ordered) {
    const cfg = defaults.stages[col.id];
    stages[col.id] = {
      enabled: cfg ? cfg.enabled && col.visible : col.visible,
      botSlug: cfg?.botSlug ?? null,
      botName: cfg?.botName ?? null,
      modelSelection: cfg?.modelSelection ?? null,
      interactionMode: cfg?.interactionMode ?? stageDefaultInteractionMode(col.id),
    };
  }
  const firstStage = getFirstEnabledStage(stages, ordered);
  return {
    activeStage: firstStage,
    stages,
    completedStages: [],
    ...(direct !== undefined ? { direct } : {}),
    ...(basePrompt ? { basePrompt } : {}),
    ...(nowIso ? { updatedAt: nowIso } : {}),
  };
}

function truncateText(raw: string, maxChars: number): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars).trimEnd()}\n…`;
}

/**
 * Extracts only the owner-authored standing instructions from a Threebot AGENTS.md file.
 * Strips the managed Threebot safety/runtime block to keep injected prompts compact and focused.
 */
export function extractBotInstructions(rawAgentsMd: string): string {
  if (!rawAgentsMd || rawAgentsMd.trim().length === 0) return "";
  const markerIdx = rawAgentsMd.indexOf(BOT_MANAGED_START);
  const ownerSection = (markerIdx >= 0 ? rawAgentsMd.slice(0, markerIdx) : rawAgentsMd).trim();
  return truncateText(ownerSection, MAX_BOT_INSTRUCTIONS_CHARS);
}

export function extractBotMemory(rawMemoryMd: string): string {
  return truncateText(rawMemoryMd, MAX_BOT_MEMORY_CHARS);
}

export function summarizeSkillMarkdown(rawSkillMd: string): string {
  return truncateText(rawSkillMd, MAX_SKILL_SUMMARY_CHARS);
}

function joinFsPath(root: string, relativePath: string): string {
  const cleanRoot = root.replace(/\\/g, "/").replace(/\/+$/, "");
  const cleanRel = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `${cleanRoot}/${cleanRel}`;
}

/**
 * Determines whether a completed pipeline run should auto-advance when `direct` is enabled.
 * Plan always stays human-gated; Execute ("code") -> Review -> Done auto-advances only on clean runs.
 */
export function shouldAutoAdvanceDirectStage(input: {
  readonly direct: boolean | undefined;
  readonly activeStage: PipelineStageId;
  readonly isWorking: boolean;
  readonly isError: boolean;
  readonly needsInput: boolean;
  readonly completedAt: string | null | undefined;
  readonly runStatus: string | null | undefined;
  readonly columns?: readonly PipelineColumnMeta[] | undefined;
  readonly stages?: Readonly<Record<PipelineStageId, PipelineStageConfig>> | undefined;
}): PipelineStageId | "done" | null {
  if (!input.direct) return null;
  if (input.isWorking || input.isError || input.needsInput) return null;
  if (!input.completedAt) return null;
  if (
    input.runStatus === "failed" ||
    input.runStatus === "interrupted" ||
    input.runStatus === "cancelled"
  ) {
    return null;
  }
  const ordered = input.columns?.length ? input.columns : DEFAULT_PIPELINE_COLUMNS;
  const activeCol = ordered.find((c) => c.id === input.activeStage);
  const canAutoAdvance =
    activeCol?.autoAdvance !== undefined
      ? activeCol.autoAdvance
      : input.activeStage !== "plan";
  if (!canAutoAdvance) return null;

  const nextStage = getNextStageFromColumns(
    input.activeStage,
    ordered,
    input.stages ?? {},
  );
  return nextStage ?? "done";
}

function buildPlanModeTemplate(lang: KanbanLang): string {
  return tk(
    lang,
    [
      "MODE PERENCANAAN WAJIB (seperti /plan):",
      "- Lakukan investigasi **read-only** saja. JANGAN mengedit file, menulis patch, atau menjalankan perintah yang memodifikasi repo.",
      "- Susun rencana implementasi terstruktur dengan bagian berikut:",
      "  1. **Tujuan & Ruang Lingkup**",
      "  2. **Perubahan yang Diusulkan** (daftar file yang akan dibuat/diubah/dihapus beserta ringkasan teknis)",
      "  3. **Risiko, Edge Case & Pertanyaan Terbuka** (jika ada)",
      "  4. **Rencana Verifikasi** (tes/build/cek manual yang akan dijalankan)",
      "- Setelah rencana selesai, **berhenti dan tunggu persetujuan eksplisit** sebelum lanjut ke tahap Execute.",
    ].join("\n"),
    [
      "REQUIRED PLANNING MODE (like /plan):",
      "- Perform **read-only** investigation only. Do NOT edit files, write patches, or run commands that modify the repository.",
      "- Produce a structured implementation plan with these sections:",
      "  1. **Goal & Scope**",
      "  2. **Proposed Changes** (files to create/modify/delete with concise technical details)",
      "  3. **Risks, Edge Cases & Open Questions** (if any)",
      "  4. **Verification Plan** (tests/builds/manual checks to run)",
      "- Once the plan is complete, **stop and wait for explicit approval** before moving to Execute.",
    ].join("\n"),
  );
}

export function getDefaultStageDirectiveTemplate(
  stage: PipelineStageId,
  lang: KanbanLang = "en",
  label?: string,
): string {
  if (stage === "plan") return buildPlanModeTemplate(lang);
  if (stage === "code") {
    return tk(
      lang,
      "Sekarang lanjutkan ke tahap **Execute** berdasarkan rencana yang sudah dibahas. Terapkan perubahan langsung di repo ini dan verifikasi hasilnya.",
      "Now proceed to **Execute** based on the agreed plan. Apply the changes directly in this repository and verify them.",
    );
  }
  if (stage === "review") {
    return tk(
      lang,
      "Sekarang lakukan code review mendalam (read-only, jangan ubah file) terhadap seluruh perubahan dari tahap sebelumnya. Laporkan temuan konkret, potensi bug/edge-case, keamanan, dan saran perbaikan singkat.",
      "Now perform a thorough read-only code review (do not modify files) of all changes from previous stages. Report concrete findings, potential bugs/edge cases, security risks, and concise improvement suggestions.",
    );
  }
  const displayLabel = label ?? stage.replace(/^custom:/, "");
  return tk(
    lang,
    `Sekarang lanjutkan ke tahap **${displayLabel}** berdasarkan hasil perubahan sebelumnya. Laporkan temuan atau hasil verifikasi secara ringkas dan jelas.`,
    `Now proceed to the **${displayLabel}** stage based on the previous changes. Report findings or verification results concisely and clearly.`,
  );
}

function buildStageTaskDirective(
  stage: PipelineStageId,
  isInitialTurn: boolean,
  basePrompt: string,
  lang: KanbanLang,
  columnMeta?: PipelineColumnMeta | null,
): string {
  const customPrompt = columnMeta?.customPrompt?.trim() ?? "";
  if (columnMeta?.replaceDefaultPrompt && customPrompt) {
    return isInitialTurn ? [customPrompt, basePrompt].filter(Boolean).join("\n\n") : customPrompt;
  }
  if (stage === "plan") {
    const template = buildPlanModeTemplate(lang);
    return isInitialTurn
      ? [template, customPrompt, basePrompt].filter(Boolean).join("\n\n")
      : [
          template,
          customPrompt,
          tk(
            lang,
            "Tinjau ulang pendekatan saat ini dan susun ulang rencana langkah demi langkah berdasarkan konteks di thread ini.",
            "Re-evaluate the current approach and produce a clear step-by-step plan based on this thread's context.",
          ),
        ]
          .filter(Boolean)
          .join("\n\n");
  }
  if (stage === "code") {
    return isInitialTurn
      ? [customPrompt, basePrompt].filter(Boolean).join("\n\n")
      : [
          customPrompt,
          tk(
            lang,
            "Sekarang lanjutkan ke tahap **Execute** berdasarkan rencana yang sudah dibahas. Terapkan perubahan langsung di repo ini dan verifikasi hasilnya.",
            "Now proceed to **Execute** based on the agreed plan. Apply the changes directly in this repository and verify them.",
          ),
        ]
          .filter(Boolean)
          .join("\n\n");
  }
  if (stage === "review") {
    return isInitialTurn
      ? [
          customPrompt ||
            tk(
              lang,
              "Lakukan code review mendalam (read-only) untuk tugas berikut, fokus pada bug, regresi, keamanan, dan kualitas kode.",
              "Perform a thorough read-only code review for the following task, focusing on bugs, regressions, security, and code quality.",
            ),
          basePrompt,
        ]
          .filter(Boolean)
          .join("\n\n")
      : [
          customPrompt,
          tk(
            lang,
            "Sekarang lakukan code review mendalam (read-only, jangan ubah file) terhadap seluruh perubahan dari tahap sebelumnya. Laporkan temuan konkret, potensi bug/edge-case, keamanan, dan saran perbaikan singkat.",
            "Now perform a thorough read-only code review (do not modify files) of all changes from previous stages. Report concrete findings, potential bugs/edge cases, security risks, and concise improvement suggestions.",
          ),
        ]
          .filter(Boolean)
          .join("\n\n");
  }
  const label = columnMeta?.label ?? stage.replace(/^custom:/, "");
  return isInitialTurn
    ? [customPrompt, basePrompt].filter(Boolean).join("\n\n")
    : [
        customPrompt ||
          tk(
            lang,
            `Sekarang lanjutkan ke tahap **${label}** berdasarkan hasil perubahan sebelumnya. Laporkan temuan atau hasil verifikasi secara ringkas dan jelas.`,
            `Now proceed to the **${label}** stage based on the previous changes. Report findings or verification results concisely and clearly.`,
          ),
      ].join("\n\n");
}

export function buildStagePrompt(input: {
  readonly stage: PipelineStageId;
  readonly isInitialTurn: boolean;
  readonly basePrompt: string;
  readonly bot: ThreebotBotProfile | null;
  readonly botNameFallback?: string | null | undefined;
  readonly columnMeta?: PipelineColumnMeta | null | undefined;
  readonly extraSkills?: readonly ThreebotBotSkill[] | undefined;
  readonly lang: KanbanLang;
}): string {
  const { stage, isInitialTurn, basePrompt, bot, botNameFallback, columnMeta, extraSkills, lang } =
    input;
  const label = columnMeta?.label ?? stageLabel(stage, lang);
  const headerLines: string[] = [`[Pipeline: ${label}]`];
  const displayName = bot?.name ?? botNameFallback ?? null;
  if (displayName) {
    headerLines.push(
      bot?.label
        ? tk(lang, `Persona Bot: ${displayName} (${bot.label})`, `Bot Persona: ${displayName} (${bot.label})`)
        : tk(lang, `Persona Bot: ${displayName}`, `Bot Persona: ${displayName}`),
    );
  }
  const sections: string[] = [headerLines.join("\n")];

  const instructions = bot?.standingInstructions?.trim() ?? "";
  if (instructions) {
    sections.push(
      `${tk(lang, "Instruksi Bot (Threebot):", "Bot Instructions (Threebot):")}\n${instructions}`,
    );
  }

  const memory = bot?.memory?.trim() ?? "";
  if (memory) {
    sections.push(
      `${tk(lang, "Memori Bot (Threebot MEMORY.md):", "Bot Memory (Threebot MEMORY.md):")}\n${memory}`,
    );
  }

  const mergedSkillsMap = new Map<string, ThreebotBotSkill>();
  for (const s of bot?.skills ?? []) mergedSkillsMap.set(s.slug, s);
  for (const s of extraSkills ?? []) {
    if (!mergedSkillsMap.has(s.slug)) mergedSkillsMap.set(s.slug, s);
  }
  const skills = [...mergedSkillsMap.values()];
  if (skills.length > 0) {
    const skillBlocks: string[] = [];
    let usedChars = 0;
    for (const skill of skills) {
      const header = `- **${skill.slug}** (${skill.absolutePath})`;
      const remaining = MAX_TOTAL_SKILLS_CHARS - usedChars;
      if (remaining <= 0) {
        skillBlocks.push(header);
        continue;
      }
      const excerpt = skill.summary
        ? truncateText(skill.summary, Math.min(remaining, MAX_SKILL_SUMMARY_CHARS))
        : "";
      const block = excerpt ? `${header}\n${excerpt}` : header;
      skillBlocks.push(block);
      usedChars += excerpt.length;
    }
    sections.push(
      [
        tk(
          lang,
          "Skill Bot (Threebot: gunakan secara default bila relevan; baca file SKILL.md lengkap jika butuh detail/referensi):",
          "Bot Skills (Threebot: apply by default when relevant; read the full SKILL.md file if you need full details/references):",
        ),
        skillBlocks.join("\n\n"),
      ].join("\n"),
    );
  }

  const customSkillText = columnMeta?.customSkillText?.trim() ?? "";
  if (customSkillText) {
    sections.push(
      `${tk(lang, `Skill / Checklist Khusus Kolom (${label}):`, `Custom Column Skill / Checklist (${label}):`)}\n${truncateText(customSkillText, MAX_BOT_INSTRUCTIONS_CHARS)}`,
    );
  }

  sections.push(buildStageTaskDirective(stage, isInitialTurn, basePrompt.trim(), lang, columnMeta));
  return sections.join("\n\n");
}

function parseBotSlugFromPath(workspaceRoot: string, projectId: string): string {
  const normalized = workspaceRoot.replace(/\\/g, "/").replace(/\/+$/, "");
  const parts = normalized.split("/");
  const last = parts[parts.length - 1]?.trim();
  if (last && /^[a-zA-Z0-9._-]+$/.test(last)) return last;
  return projectId;
}

interface RawBotJson {
  readonly name?: unknown;
  readonly label?: unknown;
  readonly color?: unknown;
  readonly adopted?: unknown;
  readonly mainThreadId?: unknown;
}

function normalizeModelLike(value: unknown): ModelSelection | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  if (typeof rec.instanceId === "string" && typeof rec.model === "string" && rec.model.length > 0) {
    return rec as unknown as ModelSelection;
  }
  return null;
}

/**
 * Discovers Threebot Bots natively through T3 Code's project file RPC.
 * Requires zero Threebot password/HTTP access because every Threebot Bot is a T3 project
 * containing `.bot/bot.json` and optional `AGENTS.md`.
 */
export async function discoverThreebotBots(
  projects: readonly EnvironmentProject[],
  threads: readonly EnvironmentThreadShell[],
): Promise<readonly ThreebotBotProfile[]> {
  const candidates = projects.filter((p) => p.archivedAt == null && Boolean(p.workspaceRoot));
  if (candidates.length === 0) return [];

  const threadModelById = new Map<string, ModelSelection>();
  for (const t of threads) {
    if (t.modelSelection) {
      threadModelById.set(`${t.environmentId}:${t.id}`, t.modelSelection);
    }
  }

  const results = await Promise.allSettled(
    candidates.map(async (project): Promise<ThreebotBotProfile | null> => {
      const cwd = project.workspaceRoot!;
      const botFile = await executeAtomQuery(
        appAtomRegistry,
        projectEnvironment.readFile({
          environmentId: project.environmentId,
          input: {
            cwd,
            relativePath: ".bot/bot.json",
            allowMissing: true,
          },
        }),
        { label: "Probe Threebot bot", reportFailure: false, refresh: false },
      );

      if (botFile._tag === "Failure" || botFile.value.exists === false) return null;
      const rawJson = botFile.value.contents.trim();
      if (!rawJson) return null;

      let parsed: RawBotJson;
      try {
        parsed = JSON.parse(rawJson) as RawBotJson;
      } catch {
        return null;
      }
      if (!parsed || typeof parsed !== "object") return null;

      const name =
        typeof parsed.name === "string" && parsed.name.trim().length > 0
          ? parsed.name.trim()
          : project.title;
      const label = typeof parsed.label === "string" ? parsed.label.trim() : "";
      const color =
        typeof parsed.color === "string" && parsed.color.trim().length > 0
          ? parsed.color.trim()
          : "#3b82f6";
      const mainThreadId =
        typeof parsed.mainThreadId === "string" && parsed.mainThreadId.trim().length > 0
          ? parsed.mainThreadId.trim()
          : null;
      const adopted =
        typeof parsed.adopted === "boolean"
          ? parsed.adopted
          : !cwd.replace(/\\/g, "/").includes("/.threebot/bots/");

      let standingInstructions = "";
      try {
        const agentsFile = await executeAtomQuery(
          appAtomRegistry,
          projectEnvironment.readFile({
            environmentId: project.environmentId,
            input: {
              cwd,
              relativePath: "AGENTS.md",
              allowMissing: true,
            },
          }),
          { label: "Read Threebot AGENTS.md", reportFailure: false, refresh: false },
        );
        if (agentsFile._tag === "Success" && agentsFile.value.exists !== false) {
          standingInstructions = extractBotInstructions(agentsFile.value.contents);
        }
      } catch {
        // optional file
      }

      let memory = "";
      try {
        const memoryPath = adopted ? ".bot/memory/MEMORY.md" : "memory/MEMORY.md";
        const memFile = await executeAtomQuery(
          appAtomRegistry,
          projectEnvironment.readFile({
            environmentId: project.environmentId,
            input: {
              cwd,
              relativePath: memoryPath,
              allowMissing: true,
            },
          }),
          { label: "Read Threebot MEMORY.md", reportFailure: false, refresh: false },
        );
        if (memFile._tag === "Success" && memFile.value.exists !== false) {
          memory = extractBotMemory(memFile.value.contents);
        }
      } catch {
        // optional file
      }

      const skills: ThreebotBotSkill[] = [];
      try {
        const discoveredSlugs = new Map<string, string>();
        for (const baseDir of SKILL_FOLDERS) {
          const listing = await executeAtomQuery(
            appAtomRegistry,
            projectEnvironment.listEntries({
              environmentId: project.environmentId,
              input: {
                cwd,
                directoryPath: baseDir,
              },
            }),
            { label: "List Threebot bot skills", reportFailure: false, refresh: false },
          );
          if (listing._tag !== "Success") continue;
          const entries = listing.value.entries ?? [];
          for (const entry of entries) {
            if (entry.kind !== "directory") continue;
            const entryPath = entry.path.replace(/\\/g, "/").replace(/\/+$/, "");
            const name = entryPath.split("/").pop()?.trim() ?? "";
            if (!name || name.startsWith(".") || discoveredSlugs.has(name)) continue;
            discoveredSlugs.set(name, `${entryPath}/SKILL.md`);
          }
          if (discoveredSlugs.size > 0) break;
        }

        const skillEntries = [...discoveredSlugs.entries()].slice(0, 12);
        const loadedSkills = await Promise.allSettled(
          skillEntries.map(async ([slug, relativePath]): Promise<ThreebotBotSkill | null> => {
            const skillFile = await executeAtomQuery(
              appAtomRegistry,
              projectEnvironment.readFile({
                environmentId: project.environmentId,
                input: {
                  cwd,
                  relativePath,
                  allowMissing: true,
                },
              }),
              { label: "Read Threebot SKILL.md", reportFailure: false, refresh: false },
            );
            if (skillFile._tag === "Failure" || skillFile.value.exists === false) return null;
            const summary = summarizeSkillMarkdown(skillFile.value.contents);
            if (!summary) return null;
            return {
              slug,
              relativePath,
              absolutePath: joinFsPath(cwd, relativePath),
              summary,
            };
          }),
        );
        for (const res of loadedSkills) {
          if (res.status === "fulfilled" && res.value) {
            skills.push(res.value);
          }
        }
      } catch {
        // optional skills folder
      }

      const defaultModelSelection =
        (mainThreadId ? threadModelById.get(`${project.environmentId}:${mainThreadId}`) : null) ??
        normalizeModelLike((parsed as Record<string, unknown>).model) ??
        null;

      return {
        slug: parseBotSlugFromPath(cwd, project.id),
        name,
        label,
        color,
        adopted,
        environmentId: project.environmentId,
        projectId: project.id,
        workspaceRoot: cwd,
        mainThreadId,
        defaultModelSelection,
        standingInstructions,
        memory,
        skills,
      };
    }),
  );

  const bots: ThreebotBotProfile[] = [];
  for (const res of results) {
    if (res.status === "fulfilled" && res.value) {
      bots.push(res.value);
    }
  }
  bots.sort((a, b) => a.name.localeCompare(b.name));
  return bots;
}
