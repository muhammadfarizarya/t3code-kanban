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
import {
  BACKLOG_SYNC_RELATIVE_PATH,
  type BacklogSyncAnchor,
  type BacklogSyncPhase,
} from "./kanbanBacklogSync";
import { type KanbanLang, tk } from "./kanbanI18n";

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
    <div className="relative">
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

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={tk(lang, "Pengaturan sinkronisasi backlog", "Backlog sync settings")}
        className={cn(
          "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-2xs font-medium transition-colors",
          phase === "synced"
            ? "border-success/35 bg-success/10 text-success hover:bg-success/15"
            : phase === "error"
              ? "border-warning/40 bg-warning/10 text-warning hover:bg-warning/15"
              : phase === "syncing"
                ? "border-info/35 bg-info/10 text-info"
                : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className={cn("size-3.5", phase === "syncing" && "animate-spin")} />
        <span className="hidden sm:inline">
          {phase === "syncing"
            ? tk(lang, "Sync…", "Sync…")
            : phase === "synced"
              ? tk(lang, "Sinkron", "Synced")
              : phase === "error"
                ? tk(lang, "Gagal", "Error")
                : tk(lang, "Lokal", "Local")}
        </span>
      </button>

      {open ? (
        <div className="absolute top-9 right-0 z-50 w-80 rounded-xl border border-border/80 bg-popover p-3.5 shadow-xl ring-1 ring-border/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {tk(lang, "Sinkronisasi Backlog", "Backlog Sync")}
            </span>
            <button
              type="button"
              aria-label={tk(lang, "Tutup", "Close")}
              onClick={() => setOpen(false)}
              className="rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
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
              className="h-7.5 w-full rounded-md border border-border/70 bg-background px-2 text-2xs text-foreground outline-none focus:border-primary"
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
                  <div className="mt-0.5 truncate text-warning">{lastError}</div>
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
                <RefreshCwIcon className={cn("size-3", phase === "syncing" && "animate-spin")} />
                {tk(lang, "Sync", "Sync")}
              </Button>
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <Button size="xs" variant="ghost" onClick={onExportJson}>
              <DownloadIcon className="size-3" />
              {tk(lang, "Ekspor JSON", "Export")}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon className="size-3" />
              {tk(lang, "Impor JSON", "Import")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
