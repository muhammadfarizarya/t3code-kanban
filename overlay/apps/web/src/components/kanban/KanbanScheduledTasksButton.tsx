import { CalendarClockIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import type { ScopedScheduledTask } from "./kanbanCron";
import { type KanbanLang, tk } from "./kanbanI18n";

export interface KanbanScheduledTasksButtonProps {
  readonly lang: KanbanLang;
  readonly tasks: readonly ScopedScheduledTask[];
  readonly onClick: () => void;
}

export function KanbanScheduledTasksButton({
  lang,
  tasks,
  onClick,
}: KanbanScheduledTasksButtonProps) {
  const enabledCount = tasks.filter((item) => item.task.enabled).length;
  const hasFailed = tasks.some(
    (item) => item.task.enabled && item.task.lastRunStatus === "failed",
  );

  const label = hasFailed
    ? tk(
        lang,
        `Tugas terjadwal (${enabledCount} aktif, ada yang gagal)`,
        `Scheduled tasks (${enabledCount} active, failure reported)`,
      )
    : enabledCount > 0
      ? tk(
          lang,
          `Tugas terjadwal (${enabledCount} aktif)`,
          `Scheduled tasks (${enabledCount} active)`,
        )
      : tk(lang, "Tugas terjadwal", "Scheduled tasks");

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
            onClick={onClick}
            className="relative"
          />
        }
      >
        <CalendarClockIcon
          aria-hidden="true"
          className={cn(
            "size-3.5",
            hasFailed
              ? "text-destructive"
              : enabledCount > 0
                ? "text-foreground"
                : "text-muted-foreground",
          )}
        />
        {hasFailed ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 right-0.5 size-1.5 rounded-full bg-destructive"
          />
        ) : enabledCount > 0 ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 right-0.5 size-1.5 rounded-full bg-info"
          />
        ) : null}
      </TooltipTrigger>
      <TooltipPopup side="bottom">{label}</TooltipPopup>
    </Tooltip>
  );
}
