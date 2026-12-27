import {
  CloudAlertIcon,
  CloudCheckIcon,
  CloudOffIcon,
  DownloadIcon,
  Loader2Icon,
  RefreshCwIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import {
  BACKLOG_SYNC_RELATIVE_PATH,
  type BacklogSyncAnchor,
  type BacklogSyncPhase,
} from "./kanbanBacklogSync";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KANBAN_FOCUS_RING_CLASS, KANBAN_SELECT_CLASS } from "./kanbanUiClasses";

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

  const selectedAnchor = anchors.find((a) => a.projectKey === selectedProjectKey) ?? null;

  const formattedTime = (() => {
    if (!lastSyncedAt) return null;
    const ms = Date.parse(lastSyncedAt);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  })();

  const Icon =
    phase === "syncing"
      ? Loader2Icon
      : phase === "error"
        ? CloudAlertIcon
        : phase === "synced"
          ? CloudCheckIcon
          : CloudOffIcon;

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
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={tk(lang, "Pengaturan sinkronisasi backlog", "Backlog sync settings")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-[var(--control-radius)] border px-2 text-2xs font-medium shadow-xs/5 transition-colors",
                KANBAN_FOCUS_RING_CLASS,
                phase === "synced"
                  ? "border-success/35 bg-success/8 text-success-foreground hover:bg-success/14 dark:bg-success/16"
                  : phase === "error"
                    ? "border-warning/35 bg-warning/8 text-warning-foreground hover:bg-warning/14 dark:bg-warning/16"
                    : phase === "syncing"
                      ? "border-info/35 bg-info/8 text-info-foreground dark:bg-info/16"
                      : "border-input bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground dark:bg-input/32",
              )}
            />
          }
        >
          <Icon aria-hidden="true" className={cn("size-3.5", phase === "syncing" && "animate-spin")} />
          <span className="hidden sm:inline">
            {phase === "syncing"
              ? tk(lang, "Sync…", "Sync…")
              : phase === "synced"
                ? tk(lang, "Sinkron", "Synced")
                : phase === "error"
                  ? tk(lang, "Gagal", "Error")
                  : tk(lang, "Lokal", "Local")}
          </span>
        </PopoverTrigger>

        <PopoverPopup side="bottom" align="end" width="md" padding="compact">
          <div className="p-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                {tk(lang, "Sinkronisasi Backlog", "Backlog Sync")}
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

            <p className="mt-1.5 text-2xs leading-relaxed text-muted-foreground">
              {tk(
                lang,
                `Menyimpan Todo & Grup ke ${BACKLOG_SYNC_RELATIVE_PATH} di proyek pilihan agar sinkron di web, desktop, & remote.`,
                `Saves Todo & Tags to ${BACKLOG_SYNC_RELATIVE_PATH} inside the selected project so they stay synced across web, desktop, and remote.`,
              )}
            </p>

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
                    {anchor.label}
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
                  {lastError ? (
                    <div className="mt-0.5 truncate text-warning-foreground">{lastError}</div>
                  ) : formattedTime ? (
                    <div className="mt-0.5 text-muted-foreground">
                      {tk(
                        lang,
                        `Terakhir sinkron ${formattedTime}`,
                        `Last synced ${formattedTime}`,
                      )}
                    </div>
                  ) : null}
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={phase === "syncing"}
                  onClick={onSyncNow}
                >
                  <RefreshCwIcon
                    aria-hidden="true"
                    className={cn("size-3", phase === "syncing" && "animate-spin")}
                  />
                  {tk(lang, "Sync", "Sync")}
                </Button>
              </div>
            ) : null}

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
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
          </div>
        </PopoverPopup>
      </Popover>
    </>
  );
}
