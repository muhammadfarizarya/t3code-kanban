import {
  CalendarClockIcon,
  PanelLeftCloseIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
} from "lucide-react";

import { cn } from "~/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  type ScopedScheduledTask,
  formatScheduledDateTime,
  formatScheduledTaskSummary,
} from "./kanbanCron";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_CARD_CLASS, KANBAN_COLUMN_CLASS, KANBAN_FOCUS_RING_CLASS } from "./kanbanUiClasses";

export interface KanbanScheduledColumnProps {
  readonly lang: KanbanLang;
  readonly tasks: readonly ScopedScheduledTask[];
  readonly onCollapse: () => void;
  readonly onAddNew: () => void;
  readonly onEdit: (item: ScopedScheduledTask) => void;
  readonly onRunNow: (item: ScopedScheduledTask) => void;
  readonly onToggleEnabled: (item: ScopedScheduledTask, enabled: boolean) => void;
}

export function KanbanScheduledColumn({
  lang,
  tasks,
  onCollapse,
  onAddNew,
  onEdit,
  onRunNow,
  onToggleEnabled,
}: KanbanScheduledColumnProps) {
  const activeCount = tasks.filter((item) => item.task.enabled).length;

  return (
    <section className={KANBAN_COLUMN_CLASS}>
      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <CalendarClockIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-xs font-semibold text-foreground">
            {tk(lang, "Terjadwal", "Scheduled")}
          </span>
          <Badge variant="outline" size="sm" className="tabular-nums">
            {activeCount}
          </Badge>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger
              delay={200}
              closeDelay={80}
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={tk(lang, "Tambah jadwal baru", "Add new schedule")}
                  onClick={onAddNew}
                />
              }
            >
              <PlusIcon aria-hidden="true" className="size-3.5" />
            </TooltipTrigger>
            <TooltipPopup side="top">
              {tk(lang, "Jadwal baru", "New schedule")}
            </TooltipPopup>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              delay={200}
              closeDelay={80}
              render={
                <Button
                  size="icon-xs"
                  variant="ghost-muted"
                  aria-label={tk(lang, "Sembunyikan kolom Terjadwal", "Collapse Scheduled column")}
                  onClick={onCollapse}
                />
              }
            >
              <PanelLeftCloseIcon aria-hidden="true" className="size-3.5" />
            </TooltipTrigger>
            <TooltipPopup side="top">
              {tk(lang, "Sembunyikan Terjadwal", "Collapse Scheduled")}
            </TooltipPopup>
          </Tooltip>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 pb-2.5">
        {tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-8 text-center">
            <CalendarClockIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            <p className="text-2xs text-muted-foreground">
              {tk(lang, "Belum ada jadwal", "No schedules yet")}
            </p>
          </div>
        ) : (
          tasks.map((item) => {
            const t = item.task;
            const failed = t.lastRunStatus === "failed";
            return (
              <div
                key={item.key}
                className={cn(
                  KANBAN_CARD_CLASS,
                  "flex flex-col gap-1.5 p-2.5",
                  !t.enabled && "opacity-65",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    className={cn(
                      "min-w-0 flex-1 rounded-sm text-left text-xs font-medium text-foreground transition-colors hover:text-foreground/80",
                      KANBAN_FOCUS_RING_CLASS,
                    )}
                  >
                    <span className="line-clamp-2">{t.title}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      size="icon-tiny"
                      variant="ghost-muted"
                      aria-label={tk(lang, "Jalankan sekarang", "Run now")}
                      onClick={() => onRunNow(item)}
                    >
                      <PlayIcon aria-hidden="true" className="size-2.5" />
                    </Button>
                    <Button
                      size="icon-tiny"
                      variant="ghost-muted"
                      aria-label={
                        t.enabled
                          ? tk(lang, "Jeda jadwal", "Pause schedule")
                          : tk(lang, "Aktifkan jadwal", "Enable schedule")
                      }
                      onClick={() => onToggleEnabled(item, !t.enabled)}
                    >
                      <PauseIcon
                        aria-hidden="true"
                        className={cn(
                          "size-2.5",
                          !t.enabled && "text-warning-foreground",
                        )}
                      />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.projectColor }}
                  />
                  <span className="truncate text-muted-foreground">{item.projectTitle}</span>
                  <Badge variant="secondary" size="sm" className="tabular-nums">
                    {formatScheduledTaskSummary(t.schedule, lang)}
                  </Badge>
                  {failed ? (
                    <Badge variant="error" size="sm">
                      {tk(lang, "Gagal", "Failed")}
                    </Badge>
                  ) : null}
                </div>

                {t.nextRunAt ? (
                  <div className="text-[10px] tabular-nums text-muted-foreground">
                    {tk(
                      lang,
                      `Berikutnya ${formatScheduledDateTime(t.nextRunAt)}`,
                      `Next ${formatScheduledDateTime(t.nextRunAt)}`,
                    )}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
