import { useAtomValue } from "@effect/atom-react";
import { collectLimitAccounts, collectLimitPools } from "@t3tools/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import { GaugeIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { type KanbanLang, tk } from "./kanbanI18n";

type LimitSeverity = "ok" | "warning" | "critical";

function resolveLimitSeverity(
  presentations: Parameters<typeof collectLimitAccounts>[0],
  now: number,
): LimitSeverity {
  try {
    const pools = collectLimitPools(collectLimitAccounts(presentations), now);
    let minRemaining = Number.POSITIVE_INFINITY;
    for (const pool of pools) {
      if (typeof pool.remainingPercent === "number" && Number.isFinite(pool.remainingPercent)) {
        minRemaining = Math.min(minRemaining, pool.remainingPercent);
      }
    }
    if (minRemaining <= 5) return "critical";
    if (minRemaining <= 20) return "warning";
    return "ok";
  } catch {
    return "ok";
  }
}

export interface KanbanUsageButtonProps {
  readonly lang: KanbanLang;
}

export function KanbanUsageButton({ lang }: KanbanUsageButtonProps) {
  const navigate = useNavigate();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const severity = resolveLimitSeverity(presentations, Date.now());

  const label =
    severity === "critical"
      ? tk(lang, "Usage & limits (kuota hampir habis)", "Usage & limits (quota nearly exhausted)")
      : severity === "warning"
        ? tk(lang, "Usage & limits (kuota menipis)", "Usage & limits (quota running low)")
        : tk(lang, "Usage & limits", "Usage & limits");

  return (
    <Tooltip>
      <TooltipTrigger
        delay={200}
        closeDelay={80}
        render={
          <Button
            size="icon-xs"
            variant="outline"
            aria-label={label}
            onClick={() => void navigate({ to: "/usage" })}
            className="relative"
          />
        }
      >
        <GaugeIcon
          aria-hidden="true"
          className={cn(
            "size-3.5",
            severity === "critical"
              ? "text-destructive"
              : severity === "warning"
                ? "text-warning"
                : undefined,
          )}
        />
        {severity !== "ok" ? (
          <span
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-0.5 right-0.5 size-1.5 rounded-full",
              severity === "critical" ? "bg-destructive" : "bg-warning",
            )}
          />
        ) : null}
      </TooltipTrigger>
      <TooltipPopup side="bottom">{label}</TooltipPopup>
    </Tooltip>
  );
}
