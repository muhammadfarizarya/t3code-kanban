import {
  CloudAlertIcon,
  DownloadIcon,
  RefreshCwIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  BACKLOG_SYNC_RELATIVE_PATH,
  type BacklogSyncAnchor,
  type BacklogSyncPhase,
} from "./kanbanBacklogSync";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_SELECT_CLASS } from "./kanbanUiClasses";

export interface KanbanSyncButtonProps {
  readonly lang: KanbanLang;
  readonly anchors: readonly BacklogSyncAnchor[];
  readonly selectedProjectKey: string;
  readonly phase: BacklogSyncPhase;
  readonly lastSyncedAt: string | null;
  readonly lastError: string | null;
  readonly onSelectAnchor: (projectKey: string) => void;
  readonly onSyncNow: () => void;
  readonly onExportJson: () => void;
  readonly onImportJson: (file: File) => void;
}

/**
 * Auto-sync runs silently in the background; this header indicator renders only
 * when sync encounters an error so the header stays quiet during normal use.
 */
export function KanbanSyncButton({
  lang,
  anchors,
  selectedProjectKey,
  phase,
  lastSyncedAt,
  lastError,
  onSelectAnchor,
  onSyncNow,
  onExportJson,
  onImportJson,
}: KanbanSyncButtonProps) {
  const [open, setOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (phase !== "error") {
    return null;
  }

  const selectedAnchor = anchors.find((a) => a.projectKey === selectedProjectKey) ?? null;

  const formattedTime = (() => {
    if (!lastSyncedAt) return null;
    const ms = Date.parse(lastSyncedAt);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  })();

  const tooltipLabel = lastError
    ? tk(lang, `Sinkronisasi gagal: ${lastError}`, `Sync failed: ${lastError}`)
    : tk(lang, "Sinkronisasi backlog gagal", "Backlog sync failed");

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) onImportJson(file);
        }}
      />

      <Popover open={open} onOpenChange={setOpen}>
        <Tooltip>
          <TooltipTrigger
            delay={200}
            closeDelay={80}
            render={
              <PopoverTrigger
                render={
                  <Button
                    size="icon-xs"
                    variant="outline"
                    aria-label={tooltipLabel}
                    className="border-warning/40 text-warning-foreground"
                  />
                }
              />
            }
          >
            <CloudAlertIcon aria-hidden="true" className="size-3.5 text-warning" />
          </TooltipTrigger>
          <TooltipPopup side="bottom">{tooltipLabel}</TooltipPopup>
        </Tooltip>

        <PopoverPopup side="bottom" align="end" width="md" padding="compact">
          <div className="p-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {tk(lang, "Sinkronisasi gagal", "Sync error")}
              </span>
              <Button
                size="icon-xs"
                variant="ghost-muted"
                aria-label={tk(lang, "Tutup", "Close")}
                onClick={() => setOpen(false)}
              >
                <XIcon aria-hidden="true" className="size-3.5" />
              </Button>
            </div>

            {lastError ? (
              <p className="mt-1.5 rounded-md bg-warning/8 px-2.5 py-1.5 text-2xs text-warning-foreground dark:bg-warning/16">
                {lastError}
              </p>
            ) : null}

            <label className="mt-3 flex flex-col gap-1">
              <span className="text-2xs font-medium text-foreground">
                {tk(lang, "Proyek penyimpanan", "Sync anchor project")}
              </span>
              <select
                value={selectedProjectKey}
                onChange={(e) => onSelectAnchor(e.currentTarget.value)}
                className={cn("h-7.5 w-full px-2 text-2xs", KANBAN_SELECT_CLASS)}
              >
                <option value="">
                  {tk(lang, "Hanya lokal (nonaktif)", "Local only (off)")}
                </option>
                {anchors.map((anchor) => (
                  <option key={anchor.projectKey} value={anchor.projectKey}>
                    {anchor.isScratch
                      ? `${anchor.label} (${tk(lang, "bersih dari Git", "Git-free")})`
                      : anchor.label}
                  </option>
                ))}
              </select>
            </label>

            {selectedAnchor ? (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-2xs">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[10px] text-muted-foreground">
                    {BACKLOG_SYNC_RELATIVE_PATH}
                  </div>
                  {formattedTime ? (
                    <div className="mt-0.5 text-muted-foreground">
                      {tk(
                        lang,
                        `Terakhir sinkron ${formattedTime}`,
                        `Last synced ${formattedTime}`,
                      )}
                    </div>
                  ) : null}
                </div>
                <Button size="xs" variant="outline" onClick={onSyncNow}>
                  <RefreshCwIcon aria-hidden="true" className="size-3" />
                  {tk(lang, "Coba lagi", "Retry")}
                </Button>
              </div>
            ) : null}

            <details className="mt-3 border-t border-border pt-2 text-2xs text-muted-foreground">
              <summary className="cursor-pointer select-none font-medium hover:text-foreground">
                {tk(lang, "Backup manual (JSON)", "Manual backup (JSON)")}
              </summary>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Button size="xs" variant="ghost" onClick={onExportJson}>
                  <DownloadIcon aria-hidden="true" className="size-3" />
                  {tk(lang, "Ekspor JSON", "Export")}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon aria-hidden="true" className="size-3" />
                  {tk(lang, "Impor JSON", "Import")}
                </Button>
              </div>
            </details>
          </div>
        </PopoverPopup>
      </Popover>
    </>
  );
}
