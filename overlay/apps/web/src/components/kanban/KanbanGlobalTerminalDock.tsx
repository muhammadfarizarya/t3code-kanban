import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { isAtomCommandInterrupted } from "@t3tools/client-runtime/state/runtime";
import { AuthTerminalOperateScope } from "@t3tools/contracts/auth";
import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { nextTerminalId } from "@t3tools/shared/terminalLabels";
import { resolveTerminalSessionLabel } from "@t3tools/shared/terminalLabelsCopy";
import { useMessages } from "gt-react";
import { ChevronDownIcon, PlusIcon, TerminalSquareIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { useStableCallback } from "../../hooks/useStableCallback";
import { lazyPanel } from "../../lib/lazyPanel";
import type { TerminalContextSelection } from "../../lib/terminalContext";
import { focusTerminal } from "../../lib/terminalFocus";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope, useEnvironmentScope } from "../../state/session";
import { terminalEnvironment } from "../../state/terminal";
import { useTerminalDrawerSessions } from "../../state/terminalSessions";
import { useAtomCommand } from "../../state/use-atom-command";
import { selectThreadTerminalUiState, useTerminalUiStateStore } from "../../terminalUiStateStore";
import { holdTerminalIdWhileClosing } from "../terminal/closingTerminals";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { toastManager } from "../ui/toast";
import type { KanbanHeaderEnvironment, KanbanHeaderProjectOption } from "./KanbanHeaderBar";
import { type KanbanLang, tk } from "./kanbanI18n";
import { KanbanProjectPicker, type KanbanProjectPickerOption } from "./KanbanProjectPicker";
import { shortenHost } from "./kanbanTypes";
import { KANBAN_SELECT_CLASS } from "./kanbanUiClasses";

const ThreadTerminalDrawer = lazyPanel(() => import("../ThreadTerminalDrawer"));

export function detectIsMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaData = (
    navigator as Navigator & { readonly userAgentData?: { readonly platform?: string } }
  ).userAgentData;
  const platform = uaData?.platform ?? navigator.platform ?? "";
  if (/mac/i.test(platform)) return true;
  return /macintosh|mac os x/i.test(navigator.userAgent ?? "");
}

export const GLOBAL_TERMINAL_THREAD_ID = ThreadId.make("kanban-global-terminal");
const DEFAULT_GLOBAL_TERMINAL_HEIGHT = 260;

export interface KanbanGlobalTerminalDockProps {
  readonly lang: KanbanLang;
  readonly visible: boolean;
  readonly onHide: () => void;
  readonly environments: readonly KanbanHeaderEnvironment[];
  readonly activeProjects: readonly KanbanHeaderProjectOption[];
  readonly defaultEnvironmentId: EnvironmentId | null;
  readonly defaultProjectKey: string;
  readonly onActiveCountChange?: (count: number) => void;
}

export function KanbanGlobalTerminalDock(props: KanbanGlobalTerminalDockProps) {
  const [selectedEnvId, setSelectedEnvId] = useState<EnvironmentId | null>(
    props.defaultEnvironmentId ?? props.environments[0]?.environmentId ?? null,
  );
  const effectiveEnvId =
    (selectedEnvId && props.environments.some((e) => e.environmentId === selectedEnvId)
      ? selectedEnvId
      : null) ??
    props.defaultEnvironmentId ??
    props.environments[0]?.environmentId ??
    null;

  if (!effectiveEnvId) return null;

  return (
    <KanbanGlobalTerminalDockInner
      {...props}
      environmentId={effectiveEnvId}
      onSelectEnvironmentId={setSelectedEnvId}
    />
  );
}

interface CwdOption extends KanbanProjectPickerOption {
  readonly cwd: string;
}

function KanbanGlobalTerminalDockInner({
  lang,
  visible,
  onHide,
  environments,
  activeProjects,
  defaultProjectKey: _defaultProjectKey,
  environmentId,
  onSelectEnvironmentId,
  onActiveCountChange,
}: KanbanGlobalTerminalDockProps & {
  readonly environmentId: EnvironmentId;
  readonly onSelectEnvironmentId: (envId: EnvironmentId) => void;
}) {
  const messages = useMessages();
  const threadRef = useMemo(
    () => scopeThreadRef(environmentId, GLOBAL_TERMINAL_THREAD_ID),
    [environmentId],
  );
  const serverConfigs = useAtomValue(environmentServerConfigsAtom);
  const serverConfig = serverConfigs.get(environmentId);
  const canOperateTerminal = useEnvironmentScope(environmentId, AuthTerminalOperateScope);
  const openTerminalCommand = useAtomCommand(terminalEnvironment.open, "kanban global terminal open");
  const closeTerminalCommand = useAtomCommand(
    terminalEnvironment.close,
    "kanban global terminal close",
  );

  const metadata = useTerminalDrawerSessions(environmentId, GLOBAL_TERMINAL_THREAD_ID);
  const serverSessions = metadata?.sessions ?? [];
  const snapshotId = metadata?.snapshotId;

  const terminalUiState = useTerminalUiStateStore((state) =>
    selectThreadTerminalUiState(state.terminalUiStateByThreadKey, threadRef),
  );
  const storeSetTerminalHeight = useTerminalUiStateStore((state) => state.setTerminalHeight);
  const storeSplitTerminal = useTerminalUiStateStore((state) => state.splitTerminal);
  const storeSplitTerminalVertical = useTerminalUiStateStore(
    (state) => state.splitTerminalVertical,
  );
  const storeNewTerminal = useTerminalUiStateStore((state) => state.newTerminal);
  const storeSetActiveTerminal = useTerminalUiStateStore((state) => state.setActiveTerminal);
  const storeCloseTerminal = useTerminalUiStateStore((state) => state.closeTerminal);
  const reconcileTerminalIds = useTerminalUiStateStore((state) => state.reconcileTerminalIds);

  const serverOrderedTerminalIds = useMemo(
    () => serverSessions.map((session) => session.target.terminalId),
    [serverSessions],
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps global terminal UI store aligned with live server PTY sessions
  useEffect(() => {
    if (snapshotId === undefined) return;
    reconcileTerminalIds(threadRef, serverOrderedTerminalIds, snapshotId);
  }, [reconcileTerminalIds, serverOrderedTerminalIds, snapshotId, threadRef]);

  const activeCount = Math.max(serverSessions.length, terminalUiState.terminalIds.length);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reports live global terminal session count to header dot indicator
  useEffect(() => {
    onActiveCountChange?.(activeCount);
  }, [activeCount, onActiveCountChange]);

  const cwdOptions = useMemo<readonly CwdOption[]>(() => {
    const options: CwdOption[] = [];
    const homeDir = serverConfig?.homeDirectory ?? serverConfig?.cwd ?? null;
    if (homeDir) {
      options.push({
        key: "__home__",
        projectTitle: tk(lang, "Home (~/)", "Home (~/)"),
        shortHost: "",
        workspaceRoot: homeDir,
        label: tk(lang, "Home (~/)", "Home (~/)"),
        cwd: homeDir,
      });
    }
    const envProjects = activeProjects.filter((p) => p.project.environmentId === environmentId);
    for (const p of envProjects) {
      if (!p.project.workspaceRoot) continue;
      const shortHost = shortenHost(p.hostLabel);
      options.push({
        key: p.key,
        projectTitle: p.project.title,
        shortHost,
        workspaceRoot: p.project.workspaceRoot,
        label: `${p.project.title} (${shortHost})`,
        cwd: p.project.workspaceRoot,
      });
    }
    return options;
  }, [activeProjects, environmentId, lang, serverConfig?.cwd, serverConfig?.homeDirectory]);

  const [selectedCwdKey, setSelectedCwdKey] = useState<string>("__home__");
  const resolvedCwdOption =
    cwdOptions.find((o) => o.key === selectedCwdKey) ??
    cwdOptions.find((o) => o.key === "__home__") ??
    cwdOptions[0] ??
    null;
  const effectiveCwd =
    resolvedCwdOption?.cwd ?? serverConfig?.homeDirectory ?? serverConfig?.cwd ?? "";

  const effectiveTerminalIds = canOperateTerminal
    ? terminalUiState.terminalIds
    : serverOrderedTerminalIds;

  const terminalLabelsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const session of serverSessions) {
      map.set(
        session.target.terminalId,
        resolveTerminalSessionLabel(session.target.terminalId, session.state.summary, messages),
      );
    }
    return map;
  }, [messages, serverSessions]);

  const terminalLaunchLocationsById = useMemo(() => {
    const map = new Map<
      string,
      { readonly cwd: string; readonly worktreePath: string | null; readonly runtimeEnv: Record<string, string> }
    >();
    for (const session of serverSessions) {
      const summary = session.state.summary;
      if (!summary?.cwd) continue;
      map.set(session.target.terminalId, {
        cwd: summary.cwd,
        worktreePath: summary.worktreePath ?? null,
        runtimeEnv: {},
      });
    }
    return map;
  }, [serverSessions]);

  const launchInCwd = useStableCallback(
    (place: (terminalId: string) => void, targetCwd?: string) => {
      const cwd = targetCwd || effectiveCwd;
      if (!cwd) {
        toastManager.add({
          type: "error",
          title: tk(
            lang,
            "Tidak ada folder kerja tersedia untuk terminal",
            "No working directory available for terminal",
          ),
        });
        return;
      }
      if (!readEnvironmentScope(environmentId, AuthTerminalOperateScope)) {
        toastManager.add({
          type: "error",
          title: tk(
            lang,
            "Tidak memiliki izin membuka terminal di host ini",
            "Missing permission to open a terminal on this host",
          ),
        });
        return;
      }
      const currentIds = selectThreadTerminalUiState(
        useTerminalUiStateStore.getState().terminalUiStateByThreadKey,
        threadRef,
      ).terminalIds;
      const terminalId = nextTerminalId([...currentIds, ...serverOrderedTerminalIds]);
      place(terminalId);
      const result = openTerminalCommand({
        environmentId,
        input: {
          threadId: GLOBAL_TERMINAL_THREAD_ID,
          terminalId,
          cwd,
          env: {},
        },
      });
      if (visible) focusTerminal(threadRef, terminalId);
      void result;
    },
  );

  // Auto-open one shell the first time the user opens the dock and no server session exists yet
  const autoLaunchAttemptedRef = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- spawns the initial global shell once on first open
  useEffect(() => {
    if (!visible) {
      autoLaunchAttemptedRef.current = false;
      return;
    }
    if (autoLaunchAttemptedRef.current) return;
    if (snapshotId === undefined) return;
    if (effectiveTerminalIds.length > 0 || serverSessions.length > 0) return;
    if (!effectiveCwd || !canOperateTerminal) return;
    autoLaunchAttemptedRef.current = true;
    launchInCwd((terminalId) => storeNewTerminal(threadRef, terminalId), effectiveCwd);
  }, [
    canOperateTerminal,
    effectiveCwd,
    effectiveTerminalIds.length,
    launchInCwd,
    serverSessions.length,
    snapshotId,
    storeNewTerminal,
    threadRef,
    visible,
  ]);

  const handleCloseTerminal = useStableCallback((terminalId: string) => {
    if (!readEnvironmentScope(environmentId, AuthTerminalOperateScope)) return;
    void holdTerminalIdWhileClosing(threadRef, terminalId, async () => {
      const closeResult = await closeTerminalCommand({
        environmentId,
        input: {
          threadId: GLOBAL_TERMINAL_THREAD_ID,
          terminalId,
          deleteHistory: true,
        },
      });
      if (closeResult._tag === "Failure" && !isAtomCommandInterrupted(closeResult)) {
        toastManager.add({
          type: "error",
          title: tk(lang, "Gagal menutup sesi terminal", "Could not close terminal session"),
        });
      }
    });
    storeCloseTerminal(threadRef, terminalId);
  });

  const handleAddTerminalContext = useStableCallback((selection: TerminalContextSelection) => {
    const snippet = [
      `# ${selection.terminalLabel} (${selection.lineStart}-${selection.lineEnd})`,
      selection.text,
    ].join("\n");
    void navigator.clipboard?.writeText(snippet).then(
      () => {
        toastManager.add({
          type: "success",
          title: tk(lang, "Output disalin ke clipboard", "Output copied to clipboard"),
        });
      },
      () => undefined,
    );
  });

  const dockHeight =
    terminalUiState.terminalHeight > 0
      ? terminalUiState.terminalHeight
      : DEFAULT_GLOBAL_TERMINAL_HEIGHT;

  // Keep mounted once any session exists so hiding never kills Ghostty or server PTY
  const keepMounted = visible || effectiveTerminalIds.length > 0 || serverSessions.length > 0;
  if (!keepMounted) return null;

  return (
    <div
      inert={!visible}
      aria-hidden={!visible || undefined}
      className={cn(
        "grid shrink-0 overflow-clip border-border bg-card",
        visible ? "grid-rows-[1fr] border-t" : "grid-rows-[0fr]",
        "[[data-panel-animations=true]_&]:transition-[grid-template-rows] [[data-panel-animations=true]_&]:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:ease-out",
      )}
    >
      <div className="flex min-h-0 flex-col overflow-clip">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/30 px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            <TerminalSquareIcon
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <span className="truncate text-xs font-medium text-foreground">
              {tk(lang, "Global Terminal", "Global Terminal")}
            </span>
            {activeCount > 0 ? (
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                {activeCount}
              </span>
            ) : null}
            <span className="hidden text-2xs text-placeholder sm:inline">
              {detectIsMac()
                ? tk(lang, "Cmd+` untuk sembunyikan", "Cmd+` to hide")
                : tk(lang, "Ctrl+` untuk sembunyikan", "Ctrl+` to hide")}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {environments.length > 1 ? (
              <select
                aria-label={tk(lang, "Host terminal global", "Global terminal host")}
                value={environmentId}
                onChange={(e) => onSelectEnvironmentId(e.currentTarget.value as EnvironmentId)}
                className={cn(KANBAN_SELECT_CLASS, "h-6 max-w-36 px-2 text-2xs")}
              >
                {environments.map((env) => (
                  <option key={env.environmentId} value={env.environmentId}>
                    {shortenHost(env.label)}
                  </option>
                ))}
              </select>
            ) : null}

            {cwdOptions.length > 0 ? (
              <KanbanProjectPicker
                lang={lang}
                compact
                placement="top"
                ariaLabel={tk(
                  lang,
                  "Folder kerja terminal baru",
                  "Working directory for new terminal",
                )}
                className="h-6 w-auto max-w-56"
                options={cwdOptions}
                value={resolvedCwdOption?.key ?? ""}
                onChange={setSelectedCwdKey}
              />
            ) : null}

            <Tooltip>
              <TooltipTrigger
                delay={200}
                closeDelay={80}
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={tk(
                      lang,
                      "Buka tab terminal baru di folder terpilih",
                      "Open new terminal tab in selected folder",
                    )}
                    disabled={!canOperateTerminal || !effectiveCwd}
                    onClick={() =>
                      launchInCwd((terminalId) => storeNewTerminal(threadRef, terminalId))
                    }
                  />
                }
              >
                <PlusIcon aria-hidden="true" className="size-3.5" />
              </TooltipTrigger>
              <TooltipPopup side="top">
                {tk(lang, "Tab terminal baru", "New terminal tab")}
              </TooltipPopup>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger
                delay={200}
                closeDelay={80}
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={tk(
                      lang,
                      "Sembunyikan terminal (proses tetap berjalan)",
                      "Hide terminal (keeps processes running)",
                    )}
                    onClick={onHide}
                  />
                }
              >
                <ChevronDownIcon aria-hidden="true" className="size-3.5" />
              </TooltipTrigger>
              <TooltipPopup side="top">
                {tk(
                  lang,
                  "Sembunyikan (tetap berjalan)",
                  "Hide (stays alive)",
                )}
              </TooltipPopup>
            </Tooltip>
          </div>
        </div>

        <div className="min-h-0 overflow-clip">
          {effectiveTerminalIds.length > 0 && effectiveCwd ? (
            <ThreadTerminalDrawer.Ready>
              <ThreadTerminalDrawer
                threadRef={threadRef}
                threadId={GLOBAL_TERMINAL_THREAD_ID}
                cwd={effectiveCwd}
                worktreePath={null}
                runtimeEnv={{}}
                visible={visible}
                height={dockHeight}
                terminalIds={effectiveTerminalIds}
                activeTerminalId={terminalUiState.activeTerminalId}
                terminalGroups={terminalUiState.terminalGroups}
                activeTerminalGroupId={terminalUiState.activeTerminalGroupId}
                onSplitTerminal={() =>
                  launchInCwd((terminalId) => storeSplitTerminal(threadRef, terminalId))
                }
                onSplitTerminalVertical={() =>
                  launchInCwd((terminalId) => storeSplitTerminalVertical(threadRef, terminalId))
                }
                onNewTerminal={() =>
                  launchInCwd((terminalId) => storeNewTerminal(threadRef, terminalId))
                }
                onHideTerminal={onHide}
                keybindings={serverConfig?.keybindings ?? []}
                onActiveTerminalChange={(terminalId) => {
                  storeSetActiveTerminal(threadRef, terminalId);
                  if (visible) focusTerminal(threadRef, terminalId);
                }}
                onCloseTerminal={handleCloseTerminal}
                onHeightChange={(height) => storeSetTerminalHeight(threadRef, height)}
                onAddTerminalContext={handleAddTerminalContext}
                terminalLabelsById={terminalLabelsById}
                terminalLaunchLocationsById={terminalLaunchLocationsById}
              />
            </ThreadTerminalDrawer.Ready>
          ) : (
            <div className="flex h-36 flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
              <span>
                {!canOperateTerminal
                  ? tk(
                      lang,
                      "Tidak memiliki izin membuka terminal di host ini.",
                      "Missing permission to open a terminal on this host.",
                    )
                  : tk(
                      lang,
                      "Menyiapkan sesi global terminal…",
                      "Starting global terminal session…",
                    )}
              </span>
              {canOperateTerminal && effectiveCwd ? (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    launchInCwd((terminalId) => storeNewTerminal(threadRef, terminalId))
                  }
                >
                  <TerminalSquareIcon aria-hidden="true" className="size-3.5" />
                  {tk(lang, "Buka Terminal", "Open Terminal")}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
