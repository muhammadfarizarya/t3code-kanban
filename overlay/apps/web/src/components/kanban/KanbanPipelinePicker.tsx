import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import {
  BotIcon,
  CheckCircle2Icon,
  Code2Icon,
  EyeIcon,
  FileTextIcon,
  LayersIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanModelPicker } from "./KanbanModelPicker";
import {
  DEFAULT_PIPELINE_COLUMNS,
  type PipelineColumnMeta,
  type PipelineStageConfig,
  type PipelineStageId,
  type ThreebotBotProfile,
  columnColorClasses,
  stageDefaultInteractionMode,
} from "./kanbanThreebot";

export interface KanbanPipelinePickerProps {
  readonly lang: KanbanLang;
  readonly environmentId: EnvironmentId | null;
  readonly bots: readonly ThreebotBotProfile[];
  readonly columns?: readonly PipelineColumnMeta[];
  readonly stages: Readonly<Record<PipelineStageId, PipelineStageConfig>>;
  readonly onChangeStage: (stage: PipelineStageId, patch: Partial<PipelineStageConfig>) => void;
  readonly compact?: boolean;
}

export function PipelineStageIcon({
  stage,
  className = "size-3",
}: {
  readonly stage: PipelineStageId;
  readonly className?: string;
}) {
  if (stage === "plan") return <FileTextIcon className={className} />;
  if (stage === "code") return <Code2Icon className={className} />;
  if (stage === "review") return <EyeIcon className={className} />;
  return <LayersIcon className={className} />;
}

export function KanbanPipelinePicker({
  lang,
  environmentId,
  bots,
  columns,
  stages,
  onChangeStage,
  compact = false,
}: KanbanPipelinePickerProps) {
  const activeColumns = (columns?.length ? columns : DEFAULT_PIPELINE_COLUMNS).filter(
    (c) => c.visible,
  );

  const handleSelectBot = (stage: PipelineStageId, botSlug: string) => {
    if (!botSlug) {
      onChangeStage(stage, { botSlug: null, botName: null });
      return;
    }
    const bot = bots.find((b) => b.slug === botSlug) ?? null;
    if (!bot) {
      onChangeStage(stage, { botSlug: null, botName: null });
      return;
    }
    onChangeStage(stage, {
      botSlug: bot.slug,
      botName: bot.name,
      ...(bot.defaultModelSelection ? { modelSelection: bot.defaultModelSelection } : {}),
    });
  };

  const handleModelChange = (stage: PipelineStageId, next: ModelSelection) => {
    onChangeStage(stage, { modelSelection: next });
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border border-border/65 bg-muted/25",
        compact ? "p-2.5" : "p-3",
      )}
    >
      <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {tk(lang, "Alur Pipeline (Bot + Model per tahap)", "Pipeline flow (Bot + Model per stage)")}
        </span>
        {bots.length === 0 ? (
          <span className="opacity-75">
            {tk(lang, "Bot Threebot tidak terdeteksi — pilih model manual", "No Threebot bots found — pick models manually")}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 opacity-85">
            <BotIcon className="size-3" />
            {tk(lang, `${bots.length} Bot ditemukan`, `${bots.length} Bots found`)}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        {activeColumns.map((col) => {
          const stage = col.id;
          const cfg: PipelineStageConfig = stages[stage] ?? {
            enabled: true,
            botSlug: null,
            botName: null,
            modelSelection: null,
            interactionMode: stageDefaultInteractionMode(stage),
          };
          const enabledCount = activeColumns.filter((c) => stages[c.id]?.enabled !== false).length;
          const canDisable = !cfg.enabled || enabledCount > 1;
          const palette = columnColorClasses(col.color);
          return (
            <div
              key={stage}
              className={cn(
                "flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors",
                cfg.enabled
                  ? "border-border/70 bg-card/85"
                  : "border-border/40 bg-muted/20 opacity-60",
              )}
            >
              <button
                type="button"
                disabled={!canDisable}
                onClick={() => onChangeStage(stage, { enabled: !cfg.enabled })}
                aria-label={tk(
                  lang,
                  `Aktifkan atau matikan tahap ${col.label}`,
                  `Toggle ${col.label} stage`,
                )}
                className={cn(
                  "inline-flex min-w-22 shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-2xs font-semibold transition-colors",
                  cfg.enabled ? palette.badge : "bg-muted text-muted-foreground",
                )}
              >
                {cfg.enabled ? (
                  <CheckCircle2Icon className="size-3 shrink-0" />
                ) : (
                  <PipelineStageIcon stage={stage} className="size-3 shrink-0" />
                )}
                <span className="truncate">{col.label}</span>
              </button>

              <label className="inline-flex h-7 items-center gap-1 rounded-lg border border-border/70 bg-muted/35 px-2 text-2xs text-foreground">
                <BotIcon className="size-3 shrink-0 text-muted-foreground" />
                <select
                  disabled={!cfg.enabled}
                  value={cfg.botSlug ?? ""}
                  onChange={(e) => handleSelectBot(stage, e.currentTarget.value)}
                  className="max-w-32 bg-transparent text-2xs font-medium text-foreground outline-none disabled:cursor-not-allowed"
                >
                  <option value="">{tk(lang, "Tanpa Bot", "No Bot")}</option>
                  {bots.map((bot) => (
                    <option key={bot.slug} value={bot.slug}>
                      {bot.name}
                    </option>
                  ))}
                </select>
              </label>
              {(() => {
                const activeBot = cfg.botSlug ? bots.find((b) => b.slug === cfg.botSlug) ?? null : null;
                if (!activeBot || (activeBot.skills.length === 0 && !activeBot.memory)) return null;
                const badges: string[] = [];
                if (activeBot.skills.length > 0) {
                  badges.push(
                    tk(
                      lang,
                      `${activeBot.skills.length} skill`,
                      `${activeBot.skills.length} skill${activeBot.skills.length > 1 ? "s" : ""}`,
                    ),
                  );
                }
                if (activeBot.memory) badges.push("mem");
                return (
                  <span className="shrink-0 rounded bg-success/12 px-1.5 py-0.5 text-[10px] font-medium text-success">
                    {badges.join(" · ")}
                  </span>
                );
              })()}

              <div className="min-w-0 flex-1">
                <KanbanModelPicker
                  lang={lang}
                  compact
                  disabled={!cfg.enabled}
                  environmentId={environmentId}
                  value={cfg.modelSelection}
                  onChange={(next) => handleModelChange(stage, next)}
                  placement="top"
                />
              </div>

              <span className="shrink-0 rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {cfg.interactionMode === "plan" ? "plan" : "default"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
