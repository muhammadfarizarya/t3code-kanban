import { ArrowUpCircleIcon, CheckIcon, CopyIcon, ExternalLinkIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { toastManager } from "../ui/toast";
import { type KanbanLang, tk, useKanbanLang } from "./kanbanI18n";

export const KANBAN_CURRENT_RELEASE = "v0.1.18-kanban.3";
const REPO = "muhammadfarizarya/t3code-kanban";
const STORAGE_KEY = "t3.kanban.update-check.v1";
const CHECK_INTERVAL_MS = 24 * 3_600_000;

interface CachedUpdateCheck {
  readonly checkedAt: number;
  readonly latestTag: string;
  readonly htmlUrl: string;
  readonly body: string;
  readonly dismissedTag?: string;
}

function parseReleaseTuple(tag: string): [number, number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-kanban\.(\d+))?/i.exec(tag.trim());
  if (!match) return null;
  return [
    Number(match[1] ?? 0),
    Number(match[2] ?? 0),
    Number(match[3] ?? 0),
    Number(match[4] ?? 0),
  ];
}

function isNewerTag(candidate: string, current: string): boolean {
  const a = parseReleaseTuple(candidate);
  const b = parseReleaseTuple(current);
  if (!a || !b) return false;
  for (let i = 0; i < 4; i += 1) {
    if (a[i]! !== b[i]!) return a[i]! > b[i]!;
  }
  return false;
}

function loadCachedCheck(): CachedUpdateCheck | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedUpdateCheck;
  } catch {
    return null;
  }
}

function saveCachedCheck(value: CachedUpdateCheck): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function detectIsWindows(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaData = (navigator as Navigator & { readonly userAgentData?: { readonly platform?: string } })
    .userAgentData;
  const platform = uaData?.platform ?? navigator.platform ?? "";
  if (/win/i.test(platform)) return true;
  return /windows/i.test(navigator.userAgent ?? "");
}

export function extractT3BaseVersion(tag: string): string | null {
  const match = /^(v?\d+\.\d+\.\d+)/i.exec(tag.trim());
  return match ? match[1]!.toLowerCase().replace(/^([^v])/, "v$1") : null;
}

export function buildUpdateCommand(tag: string, isWindows: boolean): string {
  const cleanTag = tag.trim();
  const safeTag = /^v?\d+\.\d+\.\d+(?:-kanban\.\d+)?$/i.test(cleanTag) ? cleanTag : "";
  if (isWindows) {
    const psUrl = `https://raw.githubusercontent.com/${REPO}/main/scripts/install-release.ps1`;
    return safeTag
      ? `& ([scriptblock]::Create((irm ${psUrl}))) -Tag ${safeTag}`
      : `irm ${psUrl} | iex`;
  }
  const shUrl = `https://raw.githubusercontent.com/${REPO}/main/scripts/install-release.sh`;
  return safeTag
    ? `curl -fsSL ${shUrl} | bash -s -- ${safeTag}`
    : `curl -fsSL ${shUrl} | bash`;
}

export function KanbanUpdateBadge({ langOverride }: { readonly langOverride?: KanbanLang }) {
  const detectedLang = useKanbanLang();
  const lang = langOverride ?? detectedLang;
  const [info, setInfo] = useState<CachedUpdateCheck | null>(() => loadCachedCheck());
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- silently checks GitHub releases/latest at most once every 24h
  useEffect(() => {
    const cached = loadCachedCheck();
    if (cached && Date.now() - cached.checkedAt < CHECK_INTERVAL_MS) {
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    void fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      signal: controller.signal,
      headers: { Accept: "application/vnd.github+json" },
    })
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as {
          readonly tag_name?: string;
          readonly html_url?: string;
          readonly body?: string;
        };
        if (cancelled || !json.tag_name) return;
        const next: CachedUpdateCheck = {
          checkedAt: Date.now(),
          latestTag: json.tag_name,
          htmlUrl: json.html_url || `https://github.com/${REPO}/releases/latest`,
          body: (json.body ?? "").slice(0, 600),
          ...(cached?.dismissedTag ? { dismissedTag: cached.dismissedTag } : {}),
        };
        saveCachedCheck(next);
        setInfo(next);
      })
      .catch(() => {
        // silent offline failure
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  if (
    !info ||
    !isNewerTag(info.latestTag, KANBAN_CURRENT_RELEASE) ||
    info.dismissedTag === info.latestTag
  ) {
    return null;
  }

  const isWindows = detectIsWindows();
  const updateCmd = buildUpdateCommand(info.latestTag, isWindows);
  const currentBase = extractT3BaseVersion(KANBAN_CURRENT_RELEASE);
  const latestBase = extractT3BaseVersion(info.latestTag);
  const baseVersionChanged = Boolean(currentBase && latestBase && currentBase !== latestBase);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(updateCmd).then(() => {
      setCopied(true);
      toastManager.add({
        type: "success",
        title: tk(
          lang,
          isWindows
            ? "Perintah PowerShell disalin. Tekan Ctrl+R setelah selesai."
            : "Perintah update disalin. Tekan Cmd/Ctrl+R setelah selesai.",
          isWindows
            ? "PowerShell command copied. Press Ctrl+R after running."
            : "Update command copied. Press Cmd/Ctrl+R after running.",
        ),
      });
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDismiss = () => {
    const next: CachedUpdateCheck = { ...info, dismissedTag: info.latestTag };
    saveCachedCheck(next);
    setInfo(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button size="xs" variant="outline" />}
      >
        <ArrowUpCircleIcon aria-hidden="true" className="size-3.5 text-info" />
        <span>
          {tk(lang, `Pembaruan ${info.latestTag}`, `Update ${info.latestTag}`)}
        </span>
      </PopoverTrigger>

      <PopoverPopup side="bottom" align="end" width="md" padding="compact">
        <div className="p-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {tk(lang, `Rilis baru ${info.latestTag}`, `New release ${info.latestTag}`)}
            </span>
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={tk(lang, "Abaikan pengingat versi ini", "Dismiss update notice")}
              onClick={handleDismiss}
            >
              <XIcon aria-hidden="true" className="size-3.5" />
            </Button>
          </div>
          {info.body ? (
            <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-2xs leading-relaxed text-muted-foreground">
              {info.body}
            </p>
          ) : null}
          {baseVersionChanged ? (
            <p className="mt-2 rounded-md border border-warning/35 bg-warning/8 px-2 py-1 text-2xs text-warning-foreground dark:bg-warning/16">
              {tk(
                lang,
                `Rilis ini untuk T3 Code ${latestBase} (saat ini ${currentBase}). Update aplikasi T3 Code terlebih dahulu.`,
                `This release targets T3 Code ${latestBase} (current: ${currentBase}). Update T3 Code first.`,
              )}
            </p>
          ) : null}
          <div className="mt-2.5 flex flex-col gap-1">
            <span className="text-[10px] font-medium text-muted-foreground">
              {isWindows ? "Windows (PowerShell)" : "macOS / Linux (Bash)"}
            </span>
            <code className="block max-h-16 overflow-auto rounded-md border border-border bg-muted/50 px-2 py-1.5 font-mono text-[10px] leading-relaxed break-all text-foreground select-all">
              {updateCmd}
            </code>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <Button size="xs" onClick={handleCopy}>
              {copied ? (
                <CheckIcon aria-hidden="true" className="size-3" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3" />
              )}
              {copied
                ? tk(lang, "Disalin", "Copied")
                : tk(lang, "Salin perintah update", "Copy update cmd")}
            </Button>
            <a
              href={info.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-2xs font-medium text-muted-foreground hover:text-foreground"
            >
              <span>{tk(lang, "Lihat rilis", "View release")}</span>
              <ExternalLinkIcon aria-hidden="true" className="size-3" />
            </a>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
