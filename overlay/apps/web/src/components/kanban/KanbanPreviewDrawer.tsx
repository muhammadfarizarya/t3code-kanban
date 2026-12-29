/* oxlint-disable t3code/no-untranslated-copy -- personal Chinese kanban fork */
import { useAtomValue } from "@effect/atom-react";
import type { LegendListRef } from "@legendapp/list/react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  buildPendingUserInputAnswers,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  deriveRunlessWorkStartedAt,
  deriveThreadActivityRun,
  deriveThreadStructureRuntime,
} from "@t3tools/client-runtime/state/thread-execution";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import {
  createQuestionHistoryProjector,
  derivePendingThreadRequests,
} from "@t3tools/client-runtime/state/thread-requests";
import { shouldShowLoadEarlierControl } from "@t3tools/client-runtime/state/threads";
import { deriveThreadQueueWorkflowState } from "@t3tools/client-runtime/state/thread-workflows";
import type { AssetResource } from "@t3tools/contracts/assets";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, RunId, RuntimeRequestId } from "@t3tools/contracts/baseSchemas";
import type { ThreadContextRecord } from "@t3tools/contracts/composerContext";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts/orchestrationV2";
import type {
  ProviderApprovalDecision,
  ProviderInteractionMode,
  RuntimeMode,
} from "@t3tools/contracts/providerPolicy";
import {
  serializeAssistantCitation,
  withAssistantCitationComment,
} from "@t3tools/shared/assistantCitations";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { parseSideChatCommand } from "@t3tools/shared/composerTrigger";
import * as Option from "effect/Option";
import { useMessages } from "gt-react";
import {
  AlertTriangleIcon,
  ArchiveIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  BotIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  FileDiffIcon,
  FolderTreeIcon,
  GitBranchIcon,
  ListChecksIcon,
  Loader2Icon,
  MessageSquareIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  QuoteIcon,
  TerminalSquareIcon,
  Trash2Icon,
  WorkflowIcon,
  ZapIcon,
  PinIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SendHorizontalIcon,
  ShieldCheckIcon,
  ShieldIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { useAssetUrls } from "~/assets/assetUrls";
import { useIncrementalTimelineEntries } from "~/hooks/useIncrementalTimelineEntries";
import { useStableCallback } from "~/hooks/useStableCallback";
import { useTheme } from "~/hooks/useTheme";
import { cn, newMessageId } from "~/lib/utils";
import {
  selectActiveRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
} from "~/rightPanelStore";
import {
  deriveActiveWorkStartedAt,
  derivePendingApprovals,
  derivePendingUserInputs,
  derivePhase,
} from "~/session-logic";
import { useClosedViewStore } from "../../closedViewStore";
import { useComposerDraftStore } from "../../composerDraftStore";
import { formatAssistantCitationForComposer } from "../../composer-logic";
import { requestConfirmDialog } from "../../confirmDialog";
import { useClientSettings } from "../../hooks/useSettings";
import { releaseComposerDraftUploads } from "../../lib/composerDraftUploads";
import { derivePendingUserInputProgress } from "../../pendingUserInput";
import { PLAN_IMPLEMENTATION_PROMPT_PREFIX } from "../../proposedPlan";
import {
  useQuietThreadShell,
  useQuietThreadShells,
  useThreadHistory,
  useThreadWorkspace,
} from "../../state/entities";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useEnvironmentQuery } from "../../state/query";
import { environmentServerConfigsAtom } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment, useEnvironmentThread } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import {
  type ChatFileAttachment,
  type ChatMessage,
  DEFAULT_INTERACTION_MODE,
  DEFAULT_RUNTIME_MODE,
} from "../../types";
import { ComposerPendingUserInputPanel } from "../chat/ComposerPendingUserInputPanel";
import { referencedThreadContexts } from "../chat/composerSend.logic";
import { ExpandedImageDialogHost, openExpandedImagePreview } from "../chat/ExpandedImageDialog";
import { MessagesTimeline, type MessagesTimelineHistoryControls } from "../chat/MessagesTimeline";
import { ThreadVisitWatermark } from "../chat/ThreadVisitWatermark";
import { ScrollToEndButton } from "../chat/TimelineOverlays";
import type { TurnItemSource } from "../chat/timelineRowContext";
import { useSideChat } from "../chat/useSideChat";
import { useTimelineFollow } from "../chat/useTimelineFollow";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import GitActionsControl from "../GitActionsControl";
import {
  PersistentThreadTerminalPanel,
  RightPanelTerminalReconciler,
} from "../PersistentThreadTerminals";
import { useThreadTerminalActions } from "../terminal/useThreadTerminalActions";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { DIALOG_BACKDROP_CLASS, DIALOG_SURFACE_CLASS } from "../ui/dialog-styles";
import { toastManager } from "../ui/toast";
import {
  KanbanAttachButton,
  KanbanAttachmentTray,
  type KanbanStagedAttachment,
  clearModalAttachmentDraft,
  extractClipboardFiles,
  extractDropFiles,
  getModalAttachmentDraft,
  revokeKanbanAttachments,
  setModalAttachmentDraft,
  stageKanbanFiles,
  uploadKanbanAttachmentsForTurn,
} from "./kanbanAttachments";
import { KanbanDateRangePicker, isOverdueDate } from "./KanbanDateRangePicker";
import { type KanbanLang, tk } from "./kanbanI18n";
import type { KanbanTaskSchedule } from "./kanbanStorage";
import { KanbanModelPicker } from "./KanbanModelPicker";
import {
  KanbanProjectSearchOverlay,
  type ProjectSearchMode,
} from "./KanbanProjectSearchOverlay";
import { KanbanPromptTextarea } from "./KanbanPromptTextarea";
import {
  DEFAULT_PIPELINE_COLUMNS,
  type KanbanTaskPipeline,
  type PipelineColumnMeta,
  type PipelineStageId,
  type ThreebotBotSkill,
  columnColorClasses,
  getNextPipelineStage,
  stageLabel,
} from "./kanbanThreebot";
import { formatAge, formatModelTag } from "./kanbanTypes";
import { KanbanVoiceButton } from "./KanbanVoiceButton";

const FilePreviewPanel = lazy(() => import("../files/FilePreviewPanel"));
const FileBrowserPanel = lazy(() => import("../files/FileBrowserPanel"));
const DiffPanel = lazy(() => import("../DiffPanel"));
const SPLIT_WIDTH_STORAGE_KEY = "t3.kanban.split-width.v1";

function loadSplitWidthPct(): number {
  try {
    const raw = Number(localStorage.getItem(SPLIT_WIDTH_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 35 && raw <= 68) return raw;
  } catch {
    // ignore
  }
  return 48;
}

export interface PreviewThreadItem {
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly projectTitle: string;
  readonly projectColor: string;
  readonly workspaceRoot: string | null;
  readonly hostLabel: string;
  readonly shortHost: string;
  readonly isWorking: boolean;
  readonly isSettled: boolean;
  readonly isSnoozed: boolean;
  readonly needsInput: boolean;
  readonly isError: boolean;
  readonly openPrCount: number;
  readonly ageLabel: string;
  readonly column: "running" | "confirm" | "viewed" | "archived";
}

interface KanbanPreviewDrawerProps {
  readonly lang: KanbanLang;
  readonly item: PreviewThreadItem;
  readonly remainingConfirmCount?: number;
  readonly pipeline?: KanbanTaskPipeline | null;
  readonly pipelineColumns?: readonly PipelineColumnMeta[];
  readonly threebotSkills?: readonly ThreebotBotSkill[];
  readonly onAdvancePipelineStage?: (stage: PipelineStageId) => void;
  readonly onTogglePipelineDirect?: () => void;
  readonly onAttachDefaultPipeline?: () => void;
  readonly onPrev?: () => void;
  readonly onNext?: () => void;
  readonly onClose: () => void;
  readonly onOpenFull: () => void;
  readonly onSettle: () => void;
  readonly onSettleAndNext?: () => void;
  readonly onMarkViewedAndNext?: () => void;
  readonly onUnsettle: () => void;
  readonly onDelete?: (() => void) | undefined;
  readonly onTogglePin: () => void;
  readonly onRename: (nextTitle: string) => Promise<boolean>;
  readonly schedule?: KanbanTaskSchedule | undefined;
  readonly onChangeSchedule?: (next: {
    readonly startDate?: string | undefined;
    readonly dueDate?: string | undefined;
  }) => void;
}

const NO_TURN_DIFFS: ReadonlyArray<never> = [];
const NO_PENDING_APPROVALS: ReturnType<typeof derivePendingApprovals> = [];
const ignore = () => {};

interface PendingCitation {
  readonly id: string;
  readonly citation: AssistantCitation;
  readonly comment: string;
}

const modalCitationDrafts = new Map<string, readonly PendingCitation[]>();

function citationIdentityKey(citation: AssistantCitation): string {
  return `${citation.messageId}:${citation.start}:${citation.end}:${citation.text}`;
}

function KanbanNativeTimeline({
  itemKey,
  environmentId,
  workspaceRoot,
  projection,
  turnItemSource,
  optimisticMessages,
  scrollTrigger,
  historyControls,
  respondingRequestIds,
  onRespondToApproval,
  onFileOpen,
  onCiteAssistantText,
  onAskAssistantTextInSideChat,
}: {
  readonly itemKey: string;
  readonly environmentId: EnvironmentId;
  readonly workspaceRoot: string | null;
  readonly projection: OrchestrationV2ThreadProjection;
  readonly turnItemSource: TurnItemSource;
  readonly optimisticMessages: readonly ChatMessage[];
  readonly scrollTrigger: number;
  readonly historyControls: MessagesTimelineHistoryControls | undefined;
  readonly respondingRequestIds: readonly RuntimeRequestId[];
  readonly onRespondToApproval: (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
    feedback?: string,
  ) => Promise<unknown>;
  readonly onFileOpen: (file: ChatFileAttachment) => void;
  readonly onCiteAssistantText?: (citation: AssistantCitation) => boolean;
  readonly onAskAssistantTextInSideChat?: (citation: AssistantCitation) => boolean;
}) {
  const listRef = useRef<LegendListRef | null>(null);
  const { resolvedTheme } = useTheme();
  const [projectQuestionHistory] = useState(() => createQuestionHistoryProjector());
  const items = projectQuestionHistory(projection);

  const acknowledgedUserMessageIds = new Set<string>();
  for (const row of items) {
    if (row.item.type === "user_message" && row.item.messageId) {
      acknowledgedUserMessageIds.add(row.item.messageId);
    }
  }
  for (const message of projection.messages) {
    if (message.role === "user") acknowledgedUserMessageIds.add(message.id);
  }
  const visibleOptimisticMessages = optimisticMessages.filter(
    (msg) => !acknowledgedUserMessageIds.has(msg.id),
  );

  const pendingRequests = derivePendingThreadRequests(projection);
  const pendingApprovals =
    pendingRequests.approvals.length === 0
      ? NO_PENDING_APPROVALS
      : derivePendingApprovals(pendingRequests.approvals);

  const imageResources: Array<Extract<AssetResource, { _tag: "attachment" }>> = [];
  for (const row of items) {
    if (row.item.type !== "user_message") continue;
    for (const att of row.item.attachments) {
      if (att.type !== "image") continue;
      imageResources.push({
        _tag: "attachment",
        attachmentId: att.id,
        fileName: att.name,
        mimeType: att.mimeType,
        disposition: "inline",
      });
    }
  }
  const resolvedImageUrls = useAssetUrls(environmentId, imageResources);
  const attachmentUrlById = new Map<string, string>();
  for (let i = 0; i < imageResources.length; i += 1) {
    const url = resolvedImageUrls[i];
    const resource = imageResources[i];
    if (url && resource) {
      attachmentUrlById.set(resource.attachmentId, url);
    }
  }

  const entries = useIncrementalTimelineEntries(itemKey, {
    visibleTurnItems: items,
    optimisticMessages: visibleOptimisticMessages,
    attachmentUrlById,
    attempts: projection.attempts,
    nodes: projection.nodes,
    plans: projection.plans,
  });

  const activityRun = deriveThreadActivityRun(projection);
  const runtime = deriveThreadStructureRuntime(projection);
  const runlessWorkStartedAt = deriveRunlessWorkStartedAt(projection);
  const isWorking = derivePhase(runtime) === "running" || runlessWorkStartedAt !== null;
  const workStartedAt =
    deriveActiveWorkStartedAt(activityRun, runtime, null) ?? runlessWorkStartedAt;
  const runningRunId = runtime?.activeRunId ?? null;

  const follow = useTimelineFollow({
    legendListRef: listRef,
    composerTimelineInset: 0,
    routeThreadKey: itemKey,
    activeThreadKey: itemKey,
    isServerThread: true,
    detailLoaded: true,
    conversationRows: items,
    workRows: items,
    threadStatus: "live",
    activeActivityRun: activityRun,
    activeRunningTurnId: runningRunId,
    timelineEntries: entries,
    timelineAnchorMessageId: null,
    setTimelineAnchor: ignore,
  });

  const scrollToEndStable = useStableCallback(follow.scrollToEnd);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls timeline to bottom whenever user fires a new message
  useEffect(() => {
    if (scrollTrigger > 0) {
      scrollToEndStable(true);
    }
  }, [scrollTrigger, scrollToEndStable]);

  return (
    <div className="relative min-h-0 flex-1">
      <MessagesTimeline
        listRef={listRef}
        timelineEntries={entries}
        isWorking={isWorking}
        activeTurnStartedAt={workStartedAt}
        latestRun={activityRun}
        runningRunId={runningRunId}
        turnDiffSummaries={NO_TURN_DIFFS}
        runs={projection.runs}
        routeThreadKey={itemKey}
        onOpenThread={ignore}
        supportsConversationRollback={false}
        onRevertToTurnCount={ignore}
        isRevertingCheckpoint={false}
        onImageExpand={(preview) => openExpandedImagePreview(itemKey, preview)}
        onFileOpen={onFileOpen}
        onFileDownload={onFileOpen}
        turnItemSource={turnItemSource}
        historyControls={historyControls}
        pendingApprovals={pendingApprovals}
        respondingRequestIds={respondingRequestIds}
        onRespondToApproval={onRespondToApproval}
        {...(onCiteAssistantText ? { onCiteAssistantText } : {})}
        {...(onAskAssistantTextInSideChat ? { onAskAssistantTextInSideChat } : {})}
        activeThreadEnvironmentId={environmentId}
        markdownCwd={workspaceRoot ?? undefined}
        resolvedTheme={resolvedTheme}
        timestampFormat="locale"
        workspaceRoot={workspaceRoot ?? undefined}
        anchorMessageId={null}
        onAnchorReady={ignore}
        onAnchorSizeChanged={ignore}
        contentInsetEndAdjustment={0}
        emptyPlaceholderInset={0}
        liveFollowEnabled={follow.timelineLiveFollowEnabled}
        onIsAtEndChange={follow.onIsAtEndChangeStable}
        onViewportAttach={follow.attachTimelineViewport}
        onFooterGrow={follow.onTimelineFooterGrowStable}
        footer={null}
      />
      {follow.showScrollToBottom ? (
        <ScrollToEndButton
          summary={null}
          bottom={4}
          onScrollToEnd={() => follow.scrollToEnd(true)}
        />
      ) : null}
      <ExpandedImageDialogHost threadKey={itemKey} />
    </div>
  );
}

function KanbanSideChatPane({
  lang,
  environmentId,
  sideThreadId,
  workspaceRoot,
  modelSelection,
  runtimeMode,
  onFileOpen,
}: {
  readonly lang: KanbanLang;
  readonly environmentId: EnvironmentId;
  readonly sideThreadId: EnvironmentThreadShell["id"];
  readonly workspaceRoot: string | null;
  readonly modelSelection: ModelSelection | null;
  readonly runtimeMode: RuntimeMode;
  readonly onFileOpen: (file: ChatFileAttachment) => void;
}) {
  const sideThreadRef = scopeThreadRef(environmentId, sideThreadId);
  const sideItemKey = `${environmentId}:${sideThreadId}`;
  const threadState = useEnvironmentThread(environmentId, sideThreadId);
  const startThreadTurn = useOrchestrationCommand(threadEnvironment.startTurn);
  const interruptThreadTurn = useOrchestrationCommand(threadEnvironment.interruptTurn);
  const [draft, setDraftState] = useState(
    () => useComposerDraftStore.getState().getComposerDraft(sideThreadRef)?.prompt ?? "",
  );
  const setDraft = (next: string) => {
    setDraftState(next);
    useComposerDraftStore.getState().setPrompt(sideThreadRef, next);
  };
  const [optimisticMessages, setOptimisticMessages] = useState<readonly ChatMessage[]>([]);
  const [scrollTrigger, setScrollTrigger] = useState(0);

  const projection = Option.getOrUndefined(threadState.data) ?? null;
  const isWorking = projection
    ? derivePhase(deriveThreadStructureRuntime(projection)) === "running" ||
      deriveRunlessWorkStartedAt(projection) !== null
    : false;
  const [turnItemSource] = useState<TurnItemSource>(() => ({
    detail: (input) => orchestrationEnvironment.turnItem({ environmentId, input }),
  }));

  const handleSend = async () => {
    const text = draft.trim();
    if (!text) return;
    const messageId = newMessageId();
    const nowIso = new Date().toISOString();
    setDraft("");
    setOptimisticMessages((prev) => [
      ...prev,
      {
        id: messageId,
        role: "user",
        text,
        runId: null,
        streaming: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]);
    setScrollTrigger((n) => n + 1);
    const result = await startThreadTurn({
      environmentId,
      input: {
        threadId: sideThreadId,
        message: { messageId, role: "user", text, attachments: [] },
        ...(modelSelection ? { modelSelection } : {}),
        runtimeMode,
        interactionMode: "default",
        dispatchMode: "auto",
      },
    });
    if (result._tag === "Failure") {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== messageId));
      setDraft(text);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div
        data-chat-canvas
        className="flex min-h-0 flex-1 flex-col bg-background [--chat-lane-inset-end:0px] [--chat-lane-inset-start:0px] [--chat-timeline-gutter:0px]"
      >
        {projection ? (
          <KanbanNativeTimeline
            itemKey={sideItemKey}
            environmentId={environmentId}
            workspaceRoot={workspaceRoot}
            projection={projection}
            turnItemSource={turnItemSource}
            optimisticMessages={optimisticMessages}
            scrollTrigger={scrollTrigger}
            historyControls={undefined}
            respondingRequestIds={[]}
            onRespondToApproval={async () => undefined}
            onFileOpen={onFileOpen}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin text-primary" />
            <span>{tk(lang, "Memuat side chat…", "Loading side chat…")}</span>
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-border/55 bg-card px-3 py-2.5">
        <div className="flex flex-col gap-1.5 rounded-lg border border-input bg-background px-2.5 py-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20 dark:bg-input/32">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={tk(
              lang,
              "Lanjutkan side chat (/btw)…",
              "Follow up in side chat (/btw)…",
            )}
            className="min-h-8 max-h-28 w-full resize-none bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/65"
          />
          <div className="flex items-center justify-end gap-1.5">
            {isWorking ? (
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  void interruptThreadTurn({
                    environmentId,
                    input: { threadId: sideThreadId },
                  })
                }
              >
                <SquareIcon className="size-3" />
                {tk(lang, "Stop", "Stop")}
              </Button>
            ) : null}
            <Button size="xs" disabled={!draft.trim()} onClick={() => void handleSend()}>
              <SendHorizontalIcon className="size-3" />
              {tk(lang, "Kirim", "Send")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function KanbanPreviewDrawer({
  lang,
  item,
  remainingConfirmCount = 0,
  pipeline = null,
  pipelineColumns,
  threebotSkills = [],
  onAdvancePipelineStage,
  onTogglePipelineDirect,
  onAttachDefaultPipeline,
  onPrev,
  onNext,
  onClose,
  onOpenFull,
  onSettle,
  onSettleAndNext,
  onMarkViewedAndNext,
  onUnsettle,
  onDelete,
  onTogglePin,
  onRename,
  schedule,
  onChangeSchedule,
}: KanbanPreviewDrawerProps) {
  const { environmentId, id: threadId } = item.thread;
  const threadRef = scopeThreadRef(environmentId, threadId);
  const serverConfigs = useAtomValue(environmentServerConfigsAtom);
  const serverConfig = serverConfigs.get(environmentId);
  const threadState = useEnvironmentThread(environmentId, threadId);
  const serverThreadHistory = useThreadHistory(threadRef);
  const startThreadTurn = useOrchestrationCommand(threadEnvironment.startTurn);
  const interruptThreadTurn = useOrchestrationCommand(threadEnvironment.interruptTurn);
  const cancelQueuedRun = useOrchestrationCommand(threadEnvironment.cancelQueuedRun);
  const promoteQueuedRun = useOrchestrationCommand(threadEnvironment.promoteQueuedRun);
  const resumeThreadQueue = useOrchestrationCommand(threadEnvironment.resumeThreadQueue);
  const setThreadInteractionMode = useOrchestrationCommand(threadEnvironment.setInteractionMode, {
    reportFailure: false,
  });
  const setThreadRuntimeMode = useOrchestrationCommand(threadEnvironment.setRuntimeMode, {
    reportFailure: false,
  });
  const respondToThreadApproval = useOrchestrationCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const respondToThreadUserInput = useOrchestrationCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const dismissThreadUserInput = useAtomCommand(threadEnvironment.dismissUserInput, {
    reportFailure: false,
  });
  const loadEarlierThreadHistory = useAtomCommand(threadEnvironment.loadEarlierHistory, {
    reportFailure: false,
  });

  const activeRightSurface = useRightPanelStore((state) =>
    selectActiveRightPanelSurface(state.byThreadKey, threadRef),
  );
  const activeTerminalSurface = useRightPanelStore((state) => {
    const active = selectActiveRightPanelSurface(state.byThreadKey, threadRef);
    if (active && active.kind === "terminal") return active;
    const panel = selectThreadRightPanelState(state.byThreadKey, threadRef);
    return panel.surfaces.find((s) => s.kind === "terminal") ?? null;
  });
  const rightPanelRevision = useRightPanelStore(
    (state) => state.userActionRevisionByThreadKey[item.key] ?? 0,
  );
  const [dismissedPanelRev, setDismissedPanelRev] = useState(
    () => useRightPanelStore.getState().userActionRevisionByThreadKey[item.key] ?? 0,
  );
  const [showDiffSplitPane, setShowDiffSplitPane] = useState(false);
  const [showFilesSplitPane, setShowFilesSplitPane] = useState(false);
  const [showTerminalSplitPane, setShowTerminalSplitPane] = useState(false);
  const terminalActions = useThreadTerminalActions(threadRef);
  const threadWorkspace = useThreadWorkspace(threadRef);
  const gitCwd = threadWorkspace?.worktreePath ?? item.workspaceRoot;
  const [projectSearchMode, setProjectSearchMode] = useState<ProjectSearchMode | null>(null);
  const [splitWidthPct, setSplitWidthPct] = useState<number>(loadSplitWidthPct);
  const splitBodyRef = useRef<HTMLDivElement | null>(null);
  const activeFileSurface =
    activeRightSurface && activeRightSurface.kind === "file" ? activeRightSurface : null;
  const activeSideChatSurface =
    activeRightSurface && activeRightSurface.kind === "thread" ? activeRightSurface : null;
  const showFileSplitPane = activeFileSurface !== null && rightPanelRevision > dismissedPanelRev;
  const showSideChatSplitPane =
    activeSideChatSurface !== null && rightPanelRevision > dismissedPanelRev;
  const showAnySplitPane =
    showFileSplitPane ||
    showSideChatSplitPane ||
    showDiffSplitPane ||
    showFilesSplitPane ||
    showTerminalSplitPane;

  const ensurePanelTerminalOpen = () => {
    if (activeTerminalSurface) return;
    if (!terminalActions.canWrite()) {
      toastManager.add({
        type: "error",
        title: tk(
          lang,
          "Tidak memiliki izin membuka terminal di host ini.",
          "Missing permission to open a terminal on this host.",
        ),
      });
      return;
    }
    const launched = terminalActions.launchTerminal({
      place: (terminalId) => {
        useRightPanelStore.getState().openTerminal(threadRef, terminalId);
        // Prevent opening a terminal from also popping the file preview branch.
        setDismissedPanelRev(
          useRightPanelStore.getState().userActionRevisionByThreadKey[item.key] ?? 0,
        );
      },
    });
    if (!launched) {
      toastManager.add({
        type: "error",
        title: tk(
          lang,
          "Gagal membuka terminal untuk proyek ini.",
          "Failed to open a terminal for this project.",
        ),
      });
    }
  };

  const handleLaunchNewPanelTerminal = () => {
    if (!terminalActions.canWrite()) return;
    terminalActions.launchTerminal({
      place: (terminalId) => {
        useRightPanelStore.getState().openTerminal(threadRef, terminalId);
        setDismissedPanelRev(
          useRightPanelStore.getState().userActionRevisionByThreadKey[item.key] ?? 0,
        );
      },
    });
  };

  const handleSplitPanelTerminal = (direction: "horizontal" | "vertical") => {
    if (!activeTerminalSurface || !terminalActions.canWrite()) return;
    terminalActions.launchTerminal({
      place: (terminalId) => {
        useRightPanelStore
          .getState()
          .splitTerminal(threadRef, activeTerminalSurface.id, terminalId, direction);
        setDismissedPanelRev(
          useRightPanelStore.getState().userActionRevisionByThreadKey[item.key] ?? 0,
        );
      },
    });
  };

  const handleClosePanelTerminal = (terminalId: string) => {
    if (activeTerminalSurface) {
      useRightPanelStore.getState().closeTerminal(threadRef, activeTerminalSurface.id, terminalId);
    }
    terminalActions.closeTerminalSession(terminalId, threadRef);
  };

  const [replyText, setReplyTextState] = useState(
    () => useComposerDraftStore.getState().getComposerDraft(threadRef)?.prompt ?? "",
  );
  const [pendingCitations, setPendingCitations] = useState<readonly PendingCitation[]>(
    () => modalCitationDrafts.get(item.key) ?? [],
  );
  const [pendingThreadContexts, setPendingThreadContexts] = useState<
    readonly ThreadContextRecord[]
  >(() => useComposerDraftStore.getState().getComposerDraft(threadRef)?.threadContexts ?? []);
  const m = useMessages();
  const canOperateEnv = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const confirmThreadDelete = useClientSettings((settings) => settings.confirmThreadDelete);
  const deleteThreadCmd = useAtomCommand(threadEnvironment.delete, { reportFailure: false });
  const [deletingSideChat, setDeletingSideChat] = useState(false);
  const [sideChatsListOpen, setSideChatsListOpen] = useState(false);
  const allThreadShells = useQuietThreadShells(true);
  const activeSideChatRef =
    activeSideChatSurface !== null
      ? scopeThreadRef(environmentId, activeSideChatSurface.threadId)
      : null;
  const activeSideChatShell = useQuietThreadShell(activeSideChatRef);
  const canAddSideChatToChat =
    activeSideChatShell !== null && activeSideChatShell.latestUserMessageAt !== null;
  const pendingCitationsRef = useRef<readonly PendingCitation[]>(pendingCitations);
  pendingCitationsRef.current = pendingCitations;
  const citationInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const updatePendingCitations = (
    updater: (prev: readonly PendingCitation[]) => readonly PendingCitation[],
  ) => {
    setPendingCitations((prev) => {
      const next = updater(prev);
      pendingCitationsRef.current = next;
      if (next.length > 0) modalCitationDrafts.set(item.key, next);
      else modalCitationDrafts.delete(item.key);
      return next;
    });
  };
  const handleCiteAssistantText = useStableCallback((citation: AssistantCitation): boolean => {
    const key = citationIdentityKey(citation);
    const existing = pendingCitationsRef.current.find((c) => citationIdentityKey(c.citation) === key);
    if (existing) {
      window.setTimeout(() => citationInputRefs.current.get(existing.id)?.focus(), 0);
      return true;
    }
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    updatePendingCitations((prev) => [...prev, { id, citation, comment: "" }]);
    window.setTimeout(() => citationInputRefs.current.get(id)?.focus(), 0);
    return true;
  });
  const handleRemoveThreadContext = (contextId: ThreadContextRecord["contextId"]) => {
    const remaining = pendingThreadContexts.filter((entry) => entry.contextId !== contextId);
    useComposerDraftStore.getState().setThreadContexts(threadRef, remaining);
    const nextDraft = useComposerDraftStore.getState().getComposerDraft(threadRef);
    setReplyTextState(nextDraft?.prompt ?? "");
    setPendingThreadContexts(nextDraft?.threadContexts ?? []);
  };
  const handleAddSideChatToChat = () => {
    if (!activeSideChatRef || !activeSideChatShell || !canAddSideChatToChat) return;
    useComposerDraftStore
      .getState()
      .addThreadContexts(
        threadRef,
        [threadContextRecord(activeSideChatRef, activeSideChatShell.title)],
        { insertAtCaret: false },
      );
    const nextDraft = useComposerDraftStore.getState().getComposerDraft(threadRef);
    setReplyTextState(nextDraft?.prompt ?? "");
    setPendingThreadContexts(nextDraft?.threadContexts ?? []);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
    toastManager.add({
      type: "success",
      title: tk(lang, "Ditambahkan ke chat utama", "Added to main chat"),
    });
  };
  const deleteSideChatById = async (
    targetThreadId: EnvironmentThreadShell["id"],
    targetTitle: string,
  ) => {
    if (!canOperateEnv || deletingSideChat) return;
    if (confirmThreadDelete) {
      const promptText = [
        tk(lang, `Hapus side chat "${targetTitle}"?`, `Delete side chat "${targetTitle}"?`),
        tk(
          lang,
          "Riwayat percakapan side chat ini akan dihapus permanen.",
          "This permanently clears its conversation history.",
        ),
      ].join("\n");
      const dialogResult = requestConfirmDialog(promptText, { variant: "destructive" });
      const confirmed = dialogResult
        ? await dialogResult
        : typeof window !== "undefined"
          ? window.confirm(promptText)
          : false;
      if (!confirmed) return;
    }
    setDeletingSideChat(true);
    const result = await deleteThreadCmd({
      environmentId,
      input: { threadId: targetThreadId },
    });
    setDeletingSideChat(false);
    if (result._tag === "Success") {
      const targetRef = scopeThreadRef(environmentId, targetThreadId);
      releaseComposerDraftUploads(targetRef);
      useComposerDraftStore.getState().clearDraftThread(targetRef);
      const currentContexts =
        useComposerDraftStore.getState().getComposerDraft(threadRef)?.threadContexts ?? [];
      const filteredContexts = currentContexts.filter(
        (record) => record.threadId !== targetThreadId,
      );
      if (filteredContexts.length !== currentContexts.length) {
        useComposerDraftStore.getState().setThreadContexts(threadRef, filteredContexts);
        const nextDraft = useComposerDraftStore.getState().getComposerDraft(threadRef);
        setReplyTextState(nextDraft?.prompt ?? "");
        setPendingThreadContexts(nextDraft?.threadContexts ?? []);
      }
      const panelState = selectThreadRightPanelState(
        useRightPanelStore.getState().byThreadKey,
        threadRef,
      );
      const matchingSurface = panelState.surfaces.find(
        (s) => s.kind === "thread" && s.threadId === targetThreadId,
      );
      if (matchingSurface) {
        useRightPanelStore.getState().closeSurface(threadRef, matchingSurface.id);
        useClosedViewStore.getState().forget({
          kind: "panel-tab",
          threadRef,
          surface: matchingSurface,
        });
      }
      if (activeSideChatSurface?.threadId === targetThreadId) {
        setDismissedPanelRev(
          useRightPanelStore.getState().userActionRevisionByThreadKey[item.key] ?? 0,
        );
      }
      toastManager.add({
        type: "success",
        title: tk(lang, "Side chat dihapus", "Side chat deleted"),
      });
    } else if (!isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal menghapus side chat", "Could not delete the side chat"),
        description: thrownErrorMessage(error, m),
      });
    }
  };
  const handleDeleteSideChat = async () => {
    if (!activeSideChatSurface || !activeSideChatShell) return;
    await deleteSideChatById(activeSideChatSurface.threadId, activeSideChatShell.title);
  };
  const setReplyText = (next: string | ((prev: string) => string)) => {
    setReplyTextState((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      useComposerDraftStore.getState().setPrompt(threadRef, resolved);
      return resolved;
    });
  };
  const [replyAttachments, setReplyAttachments] = useState<readonly KanbanStagedAttachment[]>(() =>
    getModalAttachmentDraft(item.key),
  );
  const [selectedModel, setSelectedModel] = useState<ModelSelection | null>(
    () => item.thread.modelSelection ?? null,
  );
  const [interactionMode, setInteractionMode] = useState<ProviderInteractionMode>(
    () => item.thread.interactionMode ?? DEFAULT_INTERACTION_MODE,
  );
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>(
    () => item.thread.runtimeMode ?? DEFAULT_RUNTIME_MODE,
  );
  const [dragOverReply, setDragOverReply] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [implementingPlan, setImplementingPlan] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<readonly ChatMessage[]>([]);
  const [localSentPrompts, setLocalSentPrompts] = useState<readonly string[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number | null>(null);
  const sideChatsOffered =
    item.thread.lineage?.sideChat !== true &&
    item.thread.lineage?.relationshipToParent !== "subagent" &&
    serverConfig?.environment.capabilities.sideChats === true;
  const threadFamilyQuery = useEnvironmentQuery(
    sideChatsOffered && sideChatsListOpen
      ? orchestrationEnvironment.threadFamily({
          environmentId,
          input: { threadId },
        })
      : null,
  );
  const sideChatSummariesMap = new Map<
    EnvironmentThreadShell["id"],
    {
      readonly id: EnvironmentThreadShell["id"];
      readonly title: string;
      readonly updatedAt: string;
      readonly isWorking: boolean;
    }
  >();
  for (const shell of allThreadShells) {
    if (
      shell.environmentId === environmentId &&
      shell.deletedAt == null &&
      shell.lineage?.sideChat === true &&
      shell.lineage?.parentThreadId === threadId
    ) {
      sideChatSummariesMap.set(shell.id, {
        id: shell.id,
        title: shell.title,
        updatedAt: shell.updatedAt,
        isWorking: isThreadWorking(shell),
      });
    }
  }
  for (const fam of threadFamilyQuery.data?.threads ?? []) {
    if (
      fam.deletedAt == null &&
      fam.lineage?.sideChat === true &&
      fam.lineage?.parentThreadId === threadId &&
      !sideChatSummariesMap.has(fam.id)
    ) {
      sideChatSummariesMap.set(fam.id, {
        id: fam.id,
        title: fam.title,
        updatedAt: fam.updatedAt,
        isWorking: false,
      });
    }
  }
  const sideChatList = [...sideChatSummariesMap.values()].toSorted((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
  );
  const sideChat = useSideChat({
    threadRef: sideChatsOffered ? threadRef : null,
    readSettings: () => ({
      runtimeMode,
      modelSelection: selectedModel ?? undefined,
    }),
    onError: (message) => {
      toastManager.add({
        type: "error",
        title: tk(lang, "Side chat gagal", "Side chat failed"),
        description: message,
      });
    },
  });
  const askInSideChatStable = useStableCallback((citation: AssistantCitation) =>
    sideChat.openDraft(formatAssistantCitationForComposer(citation)),
  );
  const [scrollTrigger, setScrollTrigger] = useState(0);
  const [respondingRequestIds, setRespondingRequestIds] = useState<readonly RuntimeRequestId[]>([]);
  const [respondingUserInputIds, setRespondingUserInputIds] = useState<RuntimeRequestId[]>([]);
  const [userInputAnswersByReq, setUserInputAnswersByReq] = useState<
    Record<string, Record<string, PendingUserInputDraftAnswer>>
  >({});
  const [userInputIndexByReq, setUserInputIndexByReq] = useState<Record<string, number>>({});
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const renameHandledRef = useRef(false);
  const attachmentsRef = useRef<readonly KanbanStagedAttachment[]>(
    getModalAttachmentDraft(item.key),
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [turnItemSource] = useState<TurnItemSource>(() => ({
    detail: (input) => orchestrationEnvironment.turnItem({ environmentId, input }),
  }));

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- capture-phase listener catches Ctrl/Cmd+P and Ctrl/Cmd+Shift+F before browser print or CodeMirror handlers
  useEffect(() => {
    if (!item.workspaceRoot) return;
    const onSearchShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      const isQuickOpen = !event.shiftKey && (key === "p" || event.code === "KeyP");
      const isContentSearch = event.shiftKey && (key === "f" || event.code === "KeyF");
      if (!isQuickOpen && !isContentSearch) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setProjectSearchMode(isQuickOpen ? "files" : "contents");
    };
    window.addEventListener("keydown", onSearchShortcut, { capture: true });
    return () => window.removeEventListener("keydown", onSearchShortcut, { capture: true });
  }, [item.workspaceRoot]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for Escape, Alt+Arrow, Cmd+Shift+A, and Cmd+Shift+D modal shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditingTitle || event.defaultPrevented || projectSearchMode !== null) return;
      if (document.querySelector("[data-model-picker-content], [data-model-picker-option-menu]")) {
        return;
      }
      if (event.key === "Escape") {
        if (showFileSplitPane) {
          setDismissedPanelRev(rightPanelRevision);
        } else if (showTerminalSplitPane) {
          setShowTerminalSplitPane(false);
        } else if (showDiffSplitPane) {
          setShowDiffSplitPane(false);
        } else if (showFilesSplitPane) {
          setShowFilesSplitPane(false);
        } else {
          onClose();
        }
      } else if (event.altKey && event.key === "ArrowLeft" && onPrev) {
        event.preventDefault();
        onPrev();
      } else if (event.altKey && event.key === "ArrowRight" && onNext) {
        event.preventDefault();
        onNext();
      } else if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "a" &&
        item.column !== "archived"
      ) {
        event.preventDefault();
        (onSettleAndNext ?? onSettle)();
      } else if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "d" &&
        onMarkViewedAndNext
      ) {
        event.preventDefault();
        onMarkViewedAndNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isEditingTitle,
    projectSearchMode,
    showFileSplitPane,
    showTerminalSplitPane,
    showDiffSplitPane,
    showFilesSplitPane,
    rightPanelRevision,
    item.column,
    item.workspaceRoot,
    onClose,
    onPrev,
    onNext,
    onSettle,
    onSettleAndNext,
    onMarkViewedAndNext,
  ]);

  const startTitleEdit = () => {
    renameHandledRef.current = false;
    setIsEditingTitle(true);
  };

  const cancelTitleEdit = () => {
    renameHandledRef.current = true;
    setIsEditingTitle(false);
  };

  const commitTitleEdit = (rawTitle: string) => {
    if (renameHandledRef.current) return;
    renameHandledRef.current = true;
    setIsEditingTitle(false);
    void onRename(rawTitle);
  };

  const addReplyFiles = async (rawFiles: readonly File[]) => {
    if (rawFiles.length === 0) return;
    const { added, warnings } = await stageKanbanFiles(
      rawFiles,
      attachmentsRef.current.length,
      lang,
    );
    for (const warning of warnings) {
      toastManager.add({ type: "error", title: warning });
    }
    if (added.length > 0) {
      setReplyAttachments((prev) => {
        const next = [...prev, ...added];
        attachmentsRef.current = next;
        setModalAttachmentDraft(item.key, next);
        return next;
      });
    }
  };

  const removeReplyAttachment = (id: string) => {
    setReplyAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target) revokeKanbanAttachments([target]);
      const next = prev.filter((a) => a.id !== id);
      attachmentsRef.current = next;
      setModalAttachmentDraft(item.key, next);
      return next;
    });
  };

  const projection = Option.getOrUndefined(threadState.data);
  const loadError = Option.getOrUndefined(threadState.error);
  const isLoading =
    !projection && (threadState.status === "synchronizing" || threadState.status === "empty");
  const queueWorkflow = projection ? deriveThreadQueueWorkflowState(projection) : null;
  const queuedRuns = queueWorkflow?.queuedRuns ?? [];
  const activeRunId = queueWorkflow?.activeRun?.id ?? null;

  const threadHistoryControls = (() => {
    const historyGaps = serverThreadHistory.gaps ?? [];
    if (!shouldShowLoadEarlierControl(serverThreadHistory) && historyGaps.length === 0) {
      return undefined;
    }
    return {
      hasMoreHistory: serverThreadHistory.hasMoreHistory,
      loading: serverThreadHistory.loading,
      error: serverThreadHistory.error,
      gaps: historyGaps,
      onLoadEarlier: (throughEntryId, runId) => {
        void loadEarlierThreadHistory({
          environmentId,
          input: {
            threadId,
            ...(throughEntryId === undefined ? {} : { throughEntryId, detach: true }),
            ...(runId === undefined ? {} : { runId }),
          },
        });
      },
      onLoadGap: (gapSeamItemId) =>
        loadEarlierThreadHistory({
          environmentId,
          input: { threadId, gapSeamItemId },
        }),
    };
  })() as MessagesTimelineHistoryControls | undefined;

  const handleRespondToApproval = async (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
    feedback?: string,
  ) => {
    setRespondingRequestIds((existing) =>
      existing.includes(requestId) ? existing : [...existing, requestId],
    );
    try {
      const result = await respondToThreadApproval({
        environmentId,
        input: {
          threadId,
          requestId,
          decision,
          ...(feedback === undefined ? {} : { feedback }),
        },
      });
      if (result._tag === "Failure") {
        const err = squashAtomCommandFailure(result);
        toastManager.add({
          type: "error",
          title: tk(lang, "Persetujuan gagal", "Approval failed"),
          description:
            err instanceof Error
              ? err.message
              : tk(lang, "Silakan coba lagi", "Please try again"),
        });
      }
    } finally {
      setRespondingRequestIds((existing) => existing.filter((id) => id !== requestId));
    }
  };

  const handleSendReply = async (mode: "auto" | "queue" = "auto") => {
    const text = replyText.trim();
    const staged = replyAttachments;
    const citations = pendingCitationsRef.current;
    const attachedThreadContexts = referencedThreadContexts({
      prompt: text,
      threadContexts: pendingThreadContexts,
    });
    if (!text && staged.length === 0 && citations.length === 0 && attachedThreadContexts.length === 0) {
      return;
    }

    const messageId = newMessageId();
    const sideChatCommand = parseSideChatCommand(text);
    if (sideChatCommand !== null && citations.length === 0 && pendingThreadContexts.length === 0) {
      if (!sideChat.available) {
        toastManager.add({
          type: "error",
          title: tk(lang, "Side chat tidak tersedia", "Side chat unavailable"),
          description: tk(
            lang,
            "Server ini atau tipe thread ini belum mendukung /btw.",
            "This server or thread does not support /btw.",
          ),
        });
        return;
      }
      setReplyText("");
      setHistoryCursor(null);
      attachmentsRef.current = [];
      setReplyAttachments([]);
      clearModalAttachmentDraft(item.key);
      if (staged.length > 0) setUploadingCount((c) => c + 1);
      try {
        const uploadedAttachments = await uploadKanbanAttachmentsForTurn(
          environmentId,
          staged,
          lang,
        );
        const sidePrompt = sideChatCommand.prompt.trim();
        const ok =
          sidePrompt || uploadedAttachments.length > 0
            ? await sideChat.open({
                text:
                  sidePrompt ||
                  tk(
                    lang,
                    "Silakan periksa gambar atau file terlampir.",
                    "Please review the attached image or file.",
                  ),
                attachments: uploadedAttachments,
                titleSeed: (sidePrompt || "Side chat").slice(0, 60),
                draftAttachments: [],
              })
            : await sideChat.open();
        if (ok) {
          setShowDiffSplitPane(false);
          setShowFilesSplitPane(false);
          setShowTerminalSplitPane(false);
          for (const att of staged) {
            if (att.type === "image" && att.previewUrl.startsWith("blob:")) {
              URL.revokeObjectURL(att.previewUrl);
            }
          }
        } else {
          setReplyText((curr) => (curr ? curr : text));
          if (staged.length > 0) {
            setReplyAttachments((curr) => {
              const next = [...staged, ...curr];
              attachmentsRef.current = next;
              setModalAttachmentDraft(item.key, next);
              return next;
            });
          }
        }
      } catch (err) {
        setReplyText((curr) => (curr ? curr : text));
        if (staged.length > 0) {
          setReplyAttachments((curr) => {
            const next = [...staged, ...curr];
            attachmentsRef.current = next;
            setModalAttachmentDraft(item.key, next);
            return next;
          });
        }
        toastManager.add({
          type: "error",
          title: tk(lang, "Gagal membuka side chat", "Could not start side chat"),
          description:
            err instanceof Error
              ? err.message
              : tk(lang, "Silakan coba lagi", "Please try again"),
        });
      } finally {
        if (staged.length > 0) setUploadingCount((c) => Math.max(0, c - 1));
      }
      return;
    }

    const serializedCitations = citations
      .map((c) =>
        serializeAssistantCitation(withAssistantCitationComment(c.citation, c.comment)),
      )
      .join(" ");
    const combinedText = [serializedCitations, text].filter(Boolean).join("\n\n");
    const effectiveText =
      combinedText ||
      tk(
        lang,
        "Silakan periksa gambar atau file terlampir.",
        "Please review the attached image or file.",
      );
    const nowIso = new Date().toISOString();

    setReplyText("");
    setHistoryCursor(null);
    if (text) {
      setLocalSentPrompts((prev) => (prev[prev.length - 1] === text ? prev : [...prev, text]));
    }
    if (citations.length > 0) {
      updatePendingCitations(() => []);
    }
    if (pendingThreadContexts.length > 0) {
      useComposerDraftStore.getState().setThreadContexts(threadRef, []);
      setPendingThreadContexts([]);
    }
    attachmentsRef.current = [];
    setReplyAttachments([]);
    clearModalAttachmentDraft(item.key);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }

    if (mode === "auto") {
      setOptimisticMessages((prev) => [
        ...prev,
        {
          id: messageId,
          role: "user",
          text: effectiveText,
          runId: null,
          streaming: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ]);
      setScrollTrigger((n) => n + 1);
    }

    if (staged.length > 0) {
      setUploadingCount((c) => c + 1);
    }

    try {
      const uploadedAttachments = await uploadKanbanAttachmentsForTurn(
        environmentId,
        staged,
        lang,
      );
      const result = await startThreadTurn({
        environmentId,
        input: {
          threadId,
          message: {
            messageId,
            role: "user",
            text: effectiveText,
            attachments: uploadedAttachments,
            ...(attachedThreadContexts.length > 0
              ? { context: { version: 1 as const, records: attachedThreadContexts } }
              : {}),
          },
          ...(selectedModel ? { modelSelection: selectedModel } : {}),
          runtimeMode,
          interactionMode,
          dispatchMode: mode,
        },
      });
      if (result._tag === "Failure") {
        setOptimisticMessages((prev) => prev.filter((m) => m.id !== messageId));
        setReplyText((curr) => (curr ? curr : text));
        if (citations.length > 0) {
          updatePendingCitations((curr) => [...citations, ...curr]);
        }
        if (attachedThreadContexts.length > 0) {
          useComposerDraftStore.getState().addThreadContexts(threadRef, attachedThreadContexts, {
            insertAtCaret: false,
          });
          const restored = useComposerDraftStore.getState().getComposerDraft(threadRef);
          setReplyTextState(restored?.prompt ?? "");
          setPendingThreadContexts(restored?.threadContexts ?? []);
        }
        if (staged.length > 0) {
          setReplyAttachments((curr) => {
            const next = [...staged, ...curr];
            attachmentsRef.current = next;
            setModalAttachmentDraft(item.key, next);
            return next;
          });
        }
        const err = squashAtomCommandFailure(result);
        toastManager.add({
          type: "error",
          title: tk(lang, "Gagal mengirim", "Send failed"),
          description:
            err instanceof Error
              ? err.message
              : tk(lang, "Silakan coba lagi", "Please try again"),
        });
      } else {
        for (const att of staged) {
          if (att.type === "image" && att.previewUrl.startsWith("blob:")) {
            URL.revokeObjectURL(att.previewUrl);
          }
        }
      }
    } catch (err) {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== messageId));
      setReplyText((curr) => (curr ? curr : text));
      if (citations.length > 0) {
        updatePendingCitations((curr) => [...citations, ...curr]);
      }
      if (attachedThreadContexts.length > 0) {
        useComposerDraftStore.getState().addThreadContexts(threadRef, attachedThreadContexts, {
          insertAtCaret: false,
        });
        const restored = useComposerDraftStore.getState().getComposerDraft(threadRef);
        setReplyTextState(restored?.prompt ?? "");
        setPendingThreadContexts(restored?.threadContexts ?? []);
      }
      if (staged.length > 0) {
        setReplyAttachments((curr) => {
          const next = [...staged, ...curr];
          attachmentsRef.current = next;
          setModalAttachmentDraft(item.key, next);
          return next;
        });
      }
      toastManager.add({
        type: "error",
        title: tk(lang, "Gagal unggah atau kirim", "Upload or send failed"),
        description:
          err instanceof Error
            ? err.message
            : tk(lang, "Silakan coba lagi", "Please try again"),
      });
    } finally {
      if (staged.length > 0) {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const handlePromoteQueued = async (runId: RunId) => {
    if (queueWorkflow?.canSendNow) {
      await resumeThreadQueue({ environmentId, input: { threadId, runId } });
    } else if (queueWorkflow?.canPromoteToSteer && activeRunId) {
      await promoteQueuedRun({
        environmentId,
        input: { threadId, queuedRunId: runId, targetRunId: activeRunId },
      });
    }
  };

  const handleCancelQueued = async (runId: RunId) => {
    await cancelQueuedRun({ environmentId, input: { threadId, runId } });
  };

  const handleStopRun = async () => {
    await interruptThreadTurn({ environmentId, input: { threadId } });
  };

  const handleToggleRuntimeMode = async () => {
    const nextMode: RuntimeMode =
      runtimeMode === "approval-required" ? "full-access" : "approval-required";
    setRuntimeMode(nextMode);
    await setThreadRuntimeMode({
      environmentId,
      input: {
        threadId,
        runtimeMode: nextMode,
        createdAt: new Date().toISOString(),
      },
    });
  };

  const latestCheckpointFileCount = (() => {
    const checkpoints = projection?.checkpoints;
    if (!checkpoints || checkpoints.length === 0) return 0;
    const latest = checkpoints[checkpoints.length - 1];
    return latest?.files.length ?? 0;
  })();

  const userPromptHistory = (() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const msg of projection?.messages ?? []) {
      if (msg.role !== "user") continue;
      const trimmed = msg.text.trim();
      if (!trimmed || trimmed.startsWith(PLAN_IMPLEMENTATION_PROMPT_PREFIX)) continue;
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        list.push(trimmed);
      }
    }
    for (const sent of localSentPrompts) {
      if (!seen.has(sent)) {
        seen.add(sent);
        list.push(sent);
      }
    }
    return list;
  })();

  const startSplitResize = (startEvent: React.PointerEvent<HTMLDivElement>) => {
    const container = splitBodyRef.current;
    if (!container) return;
    startEvent.preventDefault();
    const rect = container.getBoundingClientRect();
    const onMove = (moveEvent: PointerEvent) => {
      if (rect.width <= 0) return;
      const rightPx = rect.right - moveEvent.clientX;
      const nextPct = Math.round(Math.min(68, Math.max(35, (rightPx / rect.width) * 100)));
      setSplitWidthPct(nextPct);
      try {
        localStorage.setItem(SPLIT_WIDTH_STORAGE_KEY, String(nextPct));
      } catch {
        // ignore
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleToggleInteractionMode = async () => {
    const nextMode: ProviderInteractionMode = interactionMode === "plan" ? "default" : "plan";
    setInteractionMode(nextMode);
    await setThreadInteractionMode({
      environmentId,
      input: {
        threadId,
        interactionMode: nextMode,
        createdAt: new Date().toISOString(),
      },
    });
  };

  const pendingRequests = projection ? derivePendingThreadRequests(projection) : null;
  const pendingUserInputs =
    pendingRequests && pendingRequests.userInputs.length > 0
      ? derivePendingUserInputs(pendingRequests.userInputs)
      : [];
  const activeUserInput = pendingUserInputs[0] ?? null;
  const activeUserInputAnswers = activeUserInput
    ? (userInputAnswersByReq[activeUserInput.requestId] ?? {})
    : {};
  const activeUserInputIndex = activeUserInput
    ? (userInputIndexByReq[activeUserInput.requestId] ?? 0)
    : 0;
  const activeUserInputProgress = activeUserInput
    ? derivePendingUserInputProgress(
        activeUserInput.questions,
        activeUserInputAnswers,
        activeUserInputIndex,
      )
    : null;

  const submitPendingUserInput = async (
    requestId: RuntimeRequestId,
    answersMap: Record<string, PendingUserInputDraftAnswer>,
  ) => {
    if (!activeUserInput || activeUserInput.requestId !== requestId) return;
    const built = buildPendingUserInputAnswers(activeUserInput.questions, answersMap);
    if (!built) {
      toastManager.add({
        type: "error",
        title: tk(
          lang,
          "Lengkapi pilihan atau ketik jawaban terlebih dahulu",
          "Please select an option or enter an answer first",
        ),
      });
      return;
    }
    setRespondingUserInputIds((prev) => (prev.includes(requestId) ? prev : [...prev, requestId]));
    try {
      const result = await respondToThreadUserInput({
        environmentId,
        input: {
          threadId,
          requestId,
          answers: built,
        },
      });
      if (result._tag === "Failure") {
        const err = squashAtomCommandFailure(result);
        toastManager.add({
          type: "error",
          title: tk(lang, "Gagal mengirim jawaban", "Failed to submit answer"),
          description:
            err instanceof Error
              ? err.message
              : tk(lang, "Silakan coba lagi", "Please try again"),
        });
      }
    } finally {
      setRespondingUserInputIds((prev) => prev.filter((id) => id !== requestId));
    }
  };

  const handleToggleUserInputOption = (questionId: string, optionValue: string): boolean => {
    if (!activeUserInput) return false;
    const question = activeUserInput.questions.find((q) => q.id === questionId);
    if (!question) return false;
    const reqId = activeUserInput.requestId;
    const currAnswers = userInputAnswersByReq[reqId] ?? {};
    const nextAnswer = togglePendingUserInputOptionSelection(
      question,
      currAnswers[questionId],
      optionValue,
    );
    const nextMap = { ...currAnswers, [questionId]: nextAnswer };
    setUserInputAnswersByReq((prev) => ({ ...prev, [reqId]: nextMap }));
    return true;
  };

  const handleAdvanceUserInput = () => {
    if (!activeUserInput || !activeUserInputProgress) return;
    const reqId = activeUserInput.requestId;
    const currAnswers = userInputAnswersByReq[reqId] ?? {};
    const activeQuestion = activeUserInputProgress.activeQuestion;
    let effectiveAnswers = currAnswers;
    if (
      activeQuestion &&
      replyText.trim().length > 0 &&
      activeQuestion.allowCustomAnswer !== false
    ) {
      effectiveAnswers = {
        ...currAnswers,
        [activeQuestion.id]: setPendingUserInputCustomAnswer(
          activeQuestion,
          currAnswers[activeQuestion.id],
          replyText.trim(),
        ),
      };
      setUserInputAnswersByReq((prev) => ({ ...prev, [reqId]: effectiveAnswers }));
      setReplyText("");
    }
    if (!activeUserInputProgress.isLastQuestion) {
      setUserInputIndexByReq((prev) => ({
        ...prev,
        [reqId]: Math.min(activeUserInput.questions.length - 1, activeUserInputIndex + 1),
      }));
      return;
    }
    void submitPendingUserInput(reqId, effectiveAnswers);
  };

  const handleDismissUserInput = (requestId: RuntimeRequestId) => {
    setRespondingUserInputIds((prev) => (prev.includes(requestId) ? prev : [...prev, requestId]));
    void dismissThreadUserInput({ environmentId, input: { threadId, requestId } }).finally(() => {
      setRespondingUserInputIds((prev) => prev.filter((id) => id !== requestId));
    });
  };

  const latestProposedPlan =
    projection &&
    !item.isWorking &&
    item.thread.hasActionableProposedPlan &&
    pendingUserInputs.length === 0
      ? ([...projection.plans].reverse().find((plan) => plan.kind === "proposed_plan") ?? null)
      : null;

  const handleImplementProposedPlan = async () => {
    if (!latestProposedPlan || latestProposedPlan.kind !== "proposed_plan" || implementingPlan)
      return;
    setImplementingPlan(true);
    try {
      setInteractionMode("default");
      await setThreadInteractionMode({
        environmentId,
        input: {
          threadId,
          interactionMode: "default",
          createdAt: new Date().toISOString(),
        },
      });
      const result = await startThreadTurn({
        environmentId,
        input: {
          threadId,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: `${PLAN_IMPLEMENTATION_PROMPT_PREFIX}${latestProposedPlan.markdown}`,
            attachments: [],
          },
          ...(selectedModel ? { modelSelection: selectedModel } : {}),
          runtimeMode,
          interactionMode: "default",
          dispatchMode: "auto",
        },
      });
      if (result._tag === "Failure") {
        const err = squashAtomCommandFailure(result);
        toastManager.add({
          type: "error",
          title: tk(lang, "Gagal menjalankan rencana", "Failed to execute plan"),
          description:
            err instanceof Error
              ? err.message
              : tk(lang, "Silakan coba lagi", "Please try again"),
        });
      } else {
        setScrollTrigger((n) => n + 1);
      }
    } finally {
      setImplementingPlan(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.thread.title || tk(lang, "Pratinjau thread", "Thread preview")}
      onClick={onClose}
      className={cn(DIALOG_BACKDROP_CLASS, "flex items-center justify-center p-3 sm:p-6")}
    >
      <ThreadVisitWatermark threadRef={threadRef} />
      <RightPanelTerminalReconciler threadRef={threadRef} />
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          DIALOG_SURFACE_CLASS,
          "flex h-[90dvh] w-full flex-col overflow-hidden transition-[max-width] duration-200",
          showAnySplitPane ? "max-w-[94vw]" : "max-w-5xl",
        )}
      >
        {/* Minimal Single-Row Header */}
        <div className="flex shrink-0 flex-col gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 rounded-full", item.isWorking && "animate-status-pulse")}
                style={{ backgroundColor: item.projectColor }}
              />
              {isEditingTitle ? (
                <input
                  autoFocus
                  dir="auto"
                  aria-label={tk(lang, "Edit judul thread", "Edit thread title")}
                  defaultValue={item.thread.title}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => commitTitleEdit(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitTitleEdit(e.currentTarget.value);
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      cancelTitleEdit();
                    }
                  }}
                  className="min-w-0 flex-1 rounded-md border border-primary/55 bg-background px-2 py-0.5 text-sm font-semibold tracking-tight text-foreground outline-none ring-1 ring-inset ring-primary/25"
                />
              ) : (
                <div className="group/modal-title flex min-w-0 items-center gap-1.5">
                  <h2
                    onDoubleClick={startTitleEdit}
                    className="min-w-0 cursor-text select-text truncate text-sm font-semibold tracking-tight text-foreground"
                  >
                    {item.thread.title || tk(lang, "(Tanpa judul)", "(Untitled)")}
                  </h2>
                  <button
                    type="button"
                    aria-label={tk(lang, "Ubah nama thread", "Rename thread")}
                    onClick={startTitleEdit}
                    className="inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground/50 opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover/modal-title:opacity-100 focus-visible:opacity-100"
                  >
                    <PencilIcon className="size-3" />
                  </button>
                </div>
              )}
              <span className="hidden shrink-0 rounded-md bg-muted/55 px-1.5 py-0.5 text-2xs font-medium text-muted-foreground sm:inline-block">
                {item.projectTitle}
              </span>
              {onChangeSchedule ? (
                <KanbanDateRangePicker
                  lang={lang}
                  compact
                  placement="bottom"
                  startDate={schedule?.startDate}
                  dueDate={schedule?.dueDate}
                  overdue={isOverdueDate(
                    schedule?.dueDate,
                    item.column === "archived" || item.column === "viewed",
                  )}
                  onChange={onChangeSchedule}
                />
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {remainingConfirmCount > 0 ? (
                <span className="mr-1 hidden rounded-md bg-success/12 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-success md:inline-block">
                  {tk(
                    lang,
                    `${remainingConfirmCount} perlu ditinjau`,
                    `${remainingConfirmCount} to review`,
                  )}
                </span>
              ) : null}
              {item.workspaceRoot ? (
                <>
                  <Button
                    size="xs"
                    variant={
                      showDiffSplitPane &&
                      !showFileSplitPane &&
                      !showFilesSplitPane &&
                      !showTerminalSplitPane
                        ? "secondary"
                        : "ghost"
                    }
                    aria-label={tk(lang, "Tampilkan/sembunyikan Git Diff", "Toggle Git Diff pane")}
                    onClick={() => {
                      if (showFileSplitPane || showSideChatSplitPane) {
                        setDismissedPanelRev(rightPanelRevision);
                      }
                      setShowFilesSplitPane(false);
                      setShowTerminalSplitPane(false);
                      setShowDiffSplitPane((v) => !v);
                    }}
                  >
                    <FileDiffIcon className="size-3.5" />
                    {latestCheckpointFileCount > 0 ? `Diff (${latestCheckpointFileCount})` : "Diff"}
                  </Button>
                  <Tooltip>
                    <TooltipTrigger
                      delay={200}
                      closeDelay={80}
                      render={
                        <Button
                          size="icon-xs"
                          variant={
                            showFilesSplitPane && !showFileSplitPane && !showTerminalSplitPane
                              ? "secondary"
                              : "ghost"
                          }
                          aria-label={tk(
                            lang,
                            "Tampilkan/sembunyikan Files",
                            "Toggle Files browser pane",
                          )}
                          onClick={() => {
                            if (showFileSplitPane || showSideChatSplitPane) {
                              setDismissedPanelRev(rightPanelRevision);
                            }
                            setShowDiffSplitPane(false);
                            setShowTerminalSplitPane(false);
                            setShowFilesSplitPane((v) => !v);
                          }}
                        />
                      }
                    >
                      <FolderTreeIcon aria-hidden="true" className="size-3.5" />
                    </TooltipTrigger>
                    <TooltipPopup side="bottom">{tk(lang, "Files", "Files")}</TooltipPopup>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger
                      delay={200}
                      closeDelay={80}
                      render={
                        <Button
                          size="icon-xs"
                          variant={showTerminalSplitPane && !showFileSplitPane ? "secondary" : "ghost"}
                          aria-label={tk(
                            lang,
                            "Tampilkan/sembunyikan Terminal",
                            "Toggle Terminal pane",
                          )}
                          onClick={() => {
                            if (showFileSplitPane || showSideChatSplitPane) {
                              setDismissedPanelRev(rightPanelRevision);
                            }
                            setShowDiffSplitPane(false);
                            setShowFilesSplitPane(false);
                            const next = !showTerminalSplitPane;
                            setShowTerminalSplitPane(next);
                            if (next) ensurePanelTerminalOpen();
                          }}
                        />
                      }
                    >
                      <TerminalSquareIcon aria-hidden="true" className="size-3.5" />
                    </TooltipTrigger>
                    <TooltipPopup side="bottom">{tk(lang, "Terminal", "Terminal")}</TooltipPopup>
                  </Tooltip>
                  <Popover>
                    <Tooltip>
                      <TooltipTrigger
                        delay={200}
                        closeDelay={80}
                        render={
                          <PopoverTrigger
                            render={
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                aria-label={tk(lang, "Commit, Push & PR", "Commit, Push & PR")}
                              />
                            }
                          />
                        }
                      >
                        <GitBranchIcon aria-hidden="true" className="size-3.5" />
                      </TooltipTrigger>
                      <TooltipPopup side="bottom">
                        {tk(lang, "Commit, Push & PR", "Commit, Push & PR")}
                      </TooltipPopup>
                    </Tooltip>
                    <PopoverPopup side="bottom" align="end" width="sm" padding="compact">
                      <GitActionsControl
                        compact={false}
                        showActions
                        showChanges
                        gitCwd={gitCwd}
                        name={item.projectTitle}
                        workspaceMutationId={null}
                        activeThreadRef={threadRef}
                        onOpenChanges={() => {
                          if (showFileSplitPane || showSideChatSplitPane) {
                            setDismissedPanelRev(rightPanelRevision);
                          }
                          setShowFilesSplitPane(false);
                          setShowTerminalSplitPane(false);
                          setShowDiffSplitPane(true);
                        }}
                      />
                    </PopoverPopup>
                  </Popover>
                </>
              ) : null}
              {sideChatsOffered ? (
                <Popover open={sideChatsListOpen} onOpenChange={setSideChatsListOpen}>
                  <Tooltip>
                    <TooltipTrigger
                      delay={200}
                      closeDelay={80}
                      render={
                        <PopoverTrigger
                          render={
                            <Button
                              size="icon-xs"
                              variant={showSideChatSplitPane ? "secondary" : "ghost"}
                              aria-label={tk(
                                lang,
                                "Daftar side chat (/btw)",
                                "Side chats (/btw) list",
                              )}
                              className="relative"
                            />
                          }
                        />
                      }
                    >
                      <MessageSquareIcon aria-hidden="true" className="size-3.5" />
                      {sideChatList.length > 0 ? (
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 -right-0.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-medium leading-none text-primary-foreground tabular-nums"
                        >
                          {sideChatList.length}
                        </span>
                      ) : null}
                    </TooltipTrigger>
                    <TooltipPopup side="bottom">
                      {sideChatList.length > 0
                        ? tk(
                            lang,
                            `Side chats (${sideChatList.length})`,
                            `Side chats (${sideChatList.length})`,
                          )
                        : tk(lang, "Side chats (/btw)", "Side chats (/btw)")}
                    </TooltipPopup>
                  </Tooltip>
                  <PopoverPopup side="bottom" align="end" width="sm" padding="compact">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 border-b border-border/55 px-1 pb-1.5">
                        <span className="text-xs font-medium text-foreground">
                          {tk(lang, "Side chats (/btw)", "Side chats (/btw)")}
                        </span>
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={!sideChat.available}
                          onClick={() => {
                            setSideChatsListOpen(false);
                            setShowDiffSplitPane(false);
                            setShowFilesSplitPane(false);
                            setShowTerminalSplitPane(false);
                            void sideChat.open();
                          }}
                        >
                          <PlusIcon aria-hidden="true" className="size-3" />
                          {tk(lang, "Baru", "New")}
                        </Button>
                      </div>
                      {sideChatList.length === 0 ? (
                        <p className="px-1 py-3 text-center text-2xs text-muted-foreground">
                          {threadFamilyQuery.isPending
                            ? tk(lang, "Memuat side chat…", "Loading side chats…")
                            : tk(
                                lang,
                                "Belum ada side chat. Ketik /btw di chat atau klik Baru.",
                                "No side chats yet. Type /btw in chat or click New.",
                              )}
                        </p>
                      ) : (
                        <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                          {sideChatList.map((sc) => {
                            const isActive =
                              showSideChatSplitPane && activeSideChatSurface?.threadId === sc.id;
                            const ageHours = Math.max(
                              0,
                              (Date.now() - Date.parse(sc.updatedAt)) / 3600000,
                            );
                            return (
                              <div
                                key={sc.id}
                                className={cn(
                                  "group/sc flex items-center gap-1 rounded-md px-1.5 py-1 text-xs transition-colors",
                                  isActive
                                    ? "bg-accent text-foreground"
                                    : "text-foreground hover:bg-muted/70",
                                )}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSideChatsListOpen(false);
                                    setShowDiffSplitPane(false);
                                    setShowFilesSplitPane(false);
                                    setShowTerminalSplitPane(false);
                                    useRightPanelStore.getState().openThread(threadRef, sc.id);
                                  }}
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                >
                                  {sc.isWorking ? (
                                    <Loader2Icon
                                      aria-hidden="true"
                                      className="size-3 shrink-0 animate-spin text-primary"
                                    />
                                  ) : (
                                    <MessageSquareIcon
                                      aria-hidden="true"
                                      className="size-3 shrink-0 text-muted-foreground"
                                    />
                                  )}
                                  <span className="min-w-0 flex-1 truncate font-medium">
                                    {sc.title || tk(lang, "Side chat", "Side chat")}
                                  </span>
                                  <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                                    {formatAge(ageHours, lang)}
                                  </span>
                                </button>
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
                                          `Hapus side chat ${sc.title}`,
                                          `Delete side chat ${sc.title}`,
                                        )}
                                        disabled={!canOperateEnv || deletingSideChat}
                                        onClick={() => {
                                          setSideChatsListOpen(false);
                                          void deleteSideChatById(
                                            sc.id,
                                            sc.title || tk(lang, "Side chat", "Side chat"),
                                          );
                                        }}
                                        className="shrink-0 text-muted-foreground hover:bg-destructive/12 hover:text-destructive"
                                      />
                                    }
                                  >
                                    <Trash2Icon aria-hidden="true" className="size-3" />
                                  </TooltipTrigger>
                                  <TooltipPopup side="left">
                                    {tk(lang, "Hapus permanen", "Delete permanently")}
                                  </TooltipPopup>
                                </Tooltip>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </PopoverPopup>
                </Popover>
              ) : null}
              {item.column === "confirm" && onMarkViewedAndNext ? (
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={tk(
                    lang,
                    "Tandai dibaca & lanjut (Cmd/Ctrl+Shift+D)",
                    "Mark viewed & next (Cmd+Shift+D)",
                  )}
                  onClick={onMarkViewedAndNext}
                >
                  <EyeIcon className="size-3.5" />
                  {tk(lang, "Lanjut", "Viewed")}
                </Button>
              ) : null}
              {item.column !== "archived" ? (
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
                          "Arsipkan (Cmd/Ctrl+Shift+A)",
                          "Archive (Cmd+Shift+A)",
                        )}
                        onClick={onSettle}
                      />
                    }
                  >
                    <ArchiveIcon aria-hidden="true" className="size-3.5" />
                  </TooltipTrigger>
                  <TooltipPopup side="bottom">
                    {tk(lang, "Arsipkan (Cmd/Ctrl+Shift+A)", "Archive (Cmd+Shift+A)")}
                  </TooltipPopup>
                </Tooltip>
              ) : (
                <>
                  <Button size="xs" variant="ghost" onClick={onUnsettle}>
                    <RotateCcwIcon className="size-3.5" />
                    {tk(lang, "Pulihkan", "Restore")}
                  </Button>
                  {onDelete ? (
                    <Tooltip>
                      <TooltipTrigger
                        delay={200}
                        closeDelay={80}
                        render={
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={tk(lang, "Hapus permanen", "Delete permanently")}
                            onClick={onDelete}
                            className="text-destructive hover:bg-destructive/12 hover:text-destructive"
                          />
                        }
                      >
                        <Trash2Icon aria-hidden="true" className="size-3.5" />
                      </TooltipTrigger>
                      <TooltipPopup side="bottom">
                        {tk(lang, "Hapus permanen", "Delete permanently")}
                      </TooltipPopup>
                    </Tooltip>
                  ) : null}
                </>
              )}
              <Button
                size="icon-xs"
                variant={item.thread.pinnedAt ? "secondary" : "ghost"}
                aria-label={
                  item.thread.pinnedAt
                    ? tk(lang, "Lepas sematan", "Unpin")
                    : tk(lang, "Sematkan", "Pin")
                }
                onClick={onTogglePin}
              >
                <PinIcon className="size-3.5" />
              </Button>
              <Button size="xs" variant="outline" onClick={onOpenFull}>
                <ArrowUpRightIcon className="size-3.5" />
                {tk(lang, "Tampilan penuh", "Full view")}
              </Button>
              <span className="mx-1 h-4 w-px bg-border/60" />
              {onPrev ? (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={tk(lang, "Sebelumnya (Alt+←)", "Previous (Alt+←)")}
                  onClick={onPrev}
                >
                  <ChevronLeftIcon className="size-4" />
                </Button>
              ) : null}
              {onNext ? (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={tk(lang, "Berikutnya (Alt+→)", "Next (Alt+→)")}
                  onClick={onNext}
                >
                  <ChevronRightIcon className="size-4" />
                </Button>
              ) : null}
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={tk(lang, "Tutup modal (Esc)", "Close modal (Esc)")}
                onClick={onClose}
              >
                <XIcon className="size-4" />
              </Button>
            </div>
          </div>

          {pipeline ? (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/65 bg-muted/25 px-2.5 py-1.5 text-2xs">
              <WorkflowIcon className="size-3 shrink-0 text-muted-foreground" />
              {(() => {
                const orderedCols = (
                  pipelineColumns?.length ? pipelineColumns : DEFAULT_PIPELINE_COLUMNS
                ).filter((c) => c.visible && pipeline.stages[c.id]?.enabled !== false);
                return orderedCols.map((col, idx) => {
                  const stage = col.id;
                  const cfg = pipeline.stages[stage];
                  const isActive = pipeline.activeStage === stage;
                  const isDone = pipeline.completedStages.includes(stage);
                  const modelTag = formatModelTag(cfg?.modelSelection?.model ?? "");
                  const palette = columnColorClasses(col.color);
                  return (
                    <div key={stage} className="inline-flex items-center gap-1">
                      {idx > 0 ? (
                        <ChevronRightIcon className="size-3 text-muted-foreground/50" />
                      ) : null}
                      <button
                        type="button"
                        disabled={item.isWorking || !onAdvancePipelineStage}
                        onClick={() => onAdvancePipelineStage?.(stage)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 transition-colors disabled:opacity-60",
                          isActive
                            ? cn("font-semibold", palette.badge)
                            : isDone
                              ? "border-success/35 bg-success/10 text-success"
                              : "border-border/60 bg-background/70 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {isDone ? <CheckIcon className="size-2.5" /> : null}
                        <span>{col.label}</span>
                        {cfg?.botName ? (
                          <span className="inline-flex items-center gap-0.5 opacity-85">
                            <BotIcon className="size-2.5" />
                            {cfg.botName}
                          </span>
                        ) : null}
                        {modelTag ? (
                          <span className="font-mono text-[10px] opacity-70">{modelTag}</span>
                        ) : null}
                      </button>
                    </div>
                  );
                });
              })()}
              {onTogglePipelineDirect ? (
                <button
                  type="button"
                  onClick={onTogglePipelineDirect}
                  aria-label={tk(
                    lang,
                    "Direct: otomatis lanjut antar tahap aktif",
                    "Direct: auto-advance across active stages",
                  )}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-2xs font-medium transition-colors",
                    pipeline.direct
                      ? "border-success/45 bg-success/12 text-success"
                      : "border-border/60 bg-background/70 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <ZapIcon className="size-2.5" />
                  <span>{tk(lang, "Direct", "Direct")}</span>
                </button>
              ) : null}
              {(() => {
                const nextStage = getNextPipelineStage(pipeline, pipelineColumns);
                if (!nextStage || !onAdvancePipelineStage) return null;
                const nextCfg = pipeline.stages[nextStage];
                const nextModel = formatModelTag(nextCfg?.modelSelection?.model ?? "");
                return (
                  <button
                    type="button"
                    disabled={item.isWorking}
                    onClick={() => onAdvancePipelineStage(nextStage)}
                    className="ml-auto inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-0.5 font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <span>
                      {tk(
                        lang,
                        `Lanjut ke ${stageLabel(nextStage, lang, pipelineColumns)}`,
                        `Advance to ${stageLabel(nextStage, lang, pipelineColumns)}`,
                      )}
                      {nextModel ? ` (${nextModel})` : ""}
                    </span>
                    <ArrowRightIcon className="size-3" />
                  </button>
                );
              })()}
            </div>
          ) : null}

          {item.thread.goal?.objective ||
          item.needsInput ||
          item.isError ||
          item.thread.pullRequests.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-2xs">
              {item.needsInput ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-warning/12 px-2 py-0.5 font-medium text-warning">
                  <AlertTriangleIcon className="size-3" />
                  {tk(lang, "Menunggu input", "Waiting for input")}
                </span>
              ) : null}
              {item.isError ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-destructive/12 px-2 py-0.5 font-medium text-destructive">
                  <AlertTriangleIcon className="size-3" />
                  {item.thread.runtime?.lastError ||
                    tk(lang, "Berhenti karena error", "Previous run failed")}
                </span>
              ) : null}
              {item.thread.goal?.objective ? (
                <span className="rounded-md bg-muted/55 px-2 py-0.5 text-muted-foreground">
                  {tk(
                    lang,
                    `Target: ${item.thread.goal.objective}`,
                    `Goal: ${item.thread.goal.objective}`,
                  )}
                </span>
              ) : null}
              {item.thread.pullRequests.map((pr) => (
                <span
                  key={`${pr.repository}:${pr.number}`}
                  className="inline-flex items-center gap-1 rounded-md bg-muted/55 px-2 py-0.5 text-foreground"
                >
                  <PullRequestGlyph.pullRequest className="size-3 text-warning" />
                  <span className="font-mono">{`#${pr.number}`}</span>
                  <span className="max-w-52 truncate">{pr.snapshot?.title ?? pr.repository}</span>
                  {pr.snapshot?.state ? (
                    <span className="text-muted-foreground">{`(${pr.snapshot.state})`}</span>
                  ) : null}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Main Body: Native Timeline + Resizable Split File/PPT/Diff Pane */}
        <div ref={splitBodyRef} className="relative flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {/* Native T3 Chat Timeline */}
            <div
              data-chat-canvas
              className="flex min-h-0 flex-1 flex-col bg-background [--chat-lane-inset-end:0px] [--chat-lane-inset-start:0px] [--chat-timeline-gutter:0px]"
            >
              {loadError ? (
                <div className="mx-5 mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                  {tk(
                    lang,
                    `Gagal memuat percakapan: ${loadError}`,
                    `Failed to load thread: ${loadError}`,
                  )}
                </div>
              ) : null}

              {isLoading ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2Icon className="size-5 animate-spin text-primary" />
                  <span>
                    {tk(
                      lang,
                      `Memuat percakapan dari ${item.shortHost}…`,
                      `Loading thread from ${item.shortHost}…`,
                    )}
                  </span>
                </div>
              ) : projection ? (
                <KanbanNativeTimeline
                  itemKey={item.key}
                  environmentId={environmentId}
                  workspaceRoot={item.workspaceRoot}
                  projection={projection}
                  turnItemSource={turnItemSource}
                  optimisticMessages={optimisticMessages}
                  scrollTrigger={scrollTrigger}
                  historyControls={threadHistoryControls}
                  respondingRequestIds={respondingRequestIds}
                  onRespondToApproval={handleRespondToApproval}
                  onCiteAssistantText={handleCiteAssistantText}
                  {...(sideChat.available
                    ? { onAskAssistantTextInSideChat: askInSideChatStable }
                    : {})}
                  onFileOpen={(attachment) => {
                    useRightPanelStore.getState().openAttachment(threadRef, attachment);
                  }}
                />
              ) : (
                <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground/75">
                  <span>{tk(lang, "Belum ada pesan", "No messages yet")}</span>
                </div>
              )}
            </div>

            {/* Unified Native-Style Reply Composer */}
            <div
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes("Files")) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
                setDragOverReply(true);
              }}
              onDragLeave={(e) => {
                if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget as Node)) return;
                setDragOverReply(false);
              }}
              onDrop={(e) => {
                const files = extractDropFiles(e.dataTransfer);
                if (files.length === 0) return;
                e.preventDefault();
                e.stopPropagation();
                setDragOverReply(false);
                void addReplyFiles(files);
              }}
              className="shrink-0 border-t border-border/55 bg-card px-6 py-3.5"
            >
              {activeUserInput ? (
                <div className="mb-2.5 flex flex-col gap-2">
                  <ComposerPendingUserInputPanel
                    pendingUserInputs={pendingUserInputs}
                    cwd={item.workspaceRoot ?? undefined}
                    threadRef={threadRef}
                    respondingRequestIds={respondingUserInputIds}
                    answers={activeUserInputAnswers}
                    questionIndex={activeUserInputIndex}
                    onToggleOption={handleToggleUserInputOption}
                    onAdvance={handleAdvanceUserInput}
                    onDismiss={handleDismissUserInput}
                  />
                  {activeUserInputProgress &&
                  (activeUserInput.questions.length > 1 ||
                    activeUserInputProgress.activeQuestion?.multiSelect) ? (
                    <div className="flex items-center justify-between px-1 text-2xs text-muted-foreground">
                      <span>
                        {tk(
                          lang,
                          `Pertanyaan ${activeUserInputProgress.questionIndex + 1} / ${activeUserInput.questions.length}`,
                          `Question ${activeUserInputProgress.questionIndex + 1} / ${activeUserInput.questions.length}`,
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeUserInputIndex > 0 ? (
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() =>
                              setUserInputIndexByReq((prev) => ({
                                ...prev,
                                [activeUserInput.requestId]: Math.max(0, activeUserInputIndex - 1),
                              }))
                            }
                          >
                            {tk(lang, "Sebelumnya", "Previous")}
                          </Button>
                        ) : null}
                        <Button
                          size="xs"
                          disabled={respondingUserInputIds.includes(activeUserInput.requestId)}
                          onClick={handleAdvanceUserInput}
                        >
                          {activeUserInputProgress.isLastQuestion
                            ? tk(lang, "Kirim jawaban", "Submit")
                            : tk(lang, "Lanjut", "Next")}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {latestProposedPlan ? (
                <div className="mb-2.5 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/45 px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground">
                    <ListChecksIcon aria-hidden="true" className="size-4 shrink-0 text-foreground" />
                    <span className="truncate">
                      {tk(
                        lang,
                        "Rencana siap. Setujui untuk beralih ke mode eksekusi.",
                        "Plan ready. Approve to switch to execution mode.",
                      )}
                    </span>
                  </div>
                  <Button
                    size="xs"
                    disabled={implementingPlan}
                    onClick={() => void handleImplementProposedPlan()}
                  >
                    <PlayIcon aria-hidden="true" className="size-3" />
                    {implementingPlan
                      ? tk(lang, "Memulai…", "Starting…")
                      : tk(lang, "Setujui & jalankan", "Approve & run")}
                  </Button>
                </div>
              ) : null}

              {queuedRuns.length > 0 ? (
                <div className="mb-2.5 flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <div className="flex items-center justify-between text-2xs font-medium text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-info" />
                      <span>{tk(lang, "Antrean pesan", "Queued")}</span>
                      <Badge variant="outline" size="sm" className="tabular-nums">
                        {queuedRuns.length}
                      </Badge>
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {queuedRuns.map((entry) => {
                      const canPromote =
                        queueWorkflow?.canSendNow === true ||
                        (queueWorkflow?.canPromoteToSteer === true &&
                          !entry.stopBlocksPromotion &&
                          (!entry.startsOwnTurn || queueWorkflow.promoteSkipsCompaction === true));
                      return (
                        <div
                          key={entry.run.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-background/80 px-2.5 py-1.5 text-xs"
                        >
                          <span className="min-w-0 flex-1 truncate text-foreground">
                            {entry.text ||
                              (entry.attachments.length > 0
                                ? tk(
                                    lang,
                                    `[${entry.attachments.length} lampiran]`,
                                    `[${entry.attachments.length} attachments]`,
                                  )
                                : tk(lang, "(Pesan antrean)", "(Queued message)"))}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {canPromote ? (
                              <button
                                type="button"
                                aria-label={tk(lang, "Kirim sekarang", "Send now")}
                                onClick={() => void handlePromoteQueued(entry.run.id)}
                                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-2xs font-medium text-primary hover:bg-muted"
                              >
                                <ArrowUpIcon className="size-3" />
                                {tk(lang, "Kirim", "Send now")}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              aria-label={tk(lang, "Batalkan pesan antrean", "Cancel queued message")}
                              onClick={() => void handleCancelQueued(entry.run.id)}
                              className="rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                            >
                              <XIcon className="size-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div
                className={cn(
                  "flex flex-col gap-2.5 rounded-lg border bg-background px-3.5 py-2.5 shadow-xs/5 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-inset focus-within:ring-ring/24 dark:bg-input/32",
                  dragOverReply ? "border-ring bg-accent/25 ring-2 ring-inset ring-ring/30" : "border-input",
                )}
              >
                {pendingThreadContexts.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {pendingThreadContexts.map((record) => (
                      <span
                        key={record.contextId}
                        className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-2xs text-foreground"
                      >
                        <MessageSquareIcon
                          aria-hidden="true"
                          className="size-3 shrink-0 text-muted-foreground"
                        />
                        <span className="truncate">{record.title}</span>
                        <button
                          type="button"
                          aria-label={tk(
                            lang,
                            `Hapus konteks ${record.title}`,
                            `Remove context ${record.title}`,
                          )}
                          onClick={() => handleRemoveThreadContext(record.contextId)}
                          className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <XIcon aria-hidden="true" className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}

                {pendingCitations.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    {pendingCitations.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-col gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-2xs"
                      >
                        <div className="flex items-start gap-1.5">
                          <QuoteIcon
                            aria-hidden="true"
                            className="mt-0.5 size-3 shrink-0 text-muted-foreground"
                          />
                          <p className="min-w-0 flex-1 line-clamp-2 italic text-muted-foreground">
                            {entry.citation.text}
                          </p>
                          <button
                            type="button"
                            aria-label={tk(lang, "Hapus kutipan", "Remove quote")}
                            onClick={() =>
                              updatePendingCitations((prev) =>
                                prev.filter((item) => item.id !== entry.id),
                              )
                            }
                            className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <XIcon aria-hidden="true" className="size-3" />
                          </button>
                        </div>
                        <input
                          ref={(el) => {
                            if (el) citationInputRefs.current.set(entry.id, el);
                            else citationInputRefs.current.delete(entry.id);
                          }}
                          type="text"
                          value={entry.comment}
                          onChange={(e) => {
                            const val = e.currentTarget.value;
                            updatePendingCitations((prev) =>
                              prev.map((item) =>
                                item.id === entry.id ? { ...item, comment: val } : item,
                              ),
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              void handleSendReply("auto");
                            }
                          }}
                          placeholder={tk(
                            lang,
                            "Komentar untuk kutipan ini (opsional)…",
                            "Comment on this quote (optional)…",
                          )}
                          className="w-full rounded-sm border border-input/70 bg-background px-2 py-1 text-2xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring dark:bg-input/32"
                        />
                      </div>
                    ))}
                  </div>
                ) : null}

                {replyAttachments.length > 0 ? (
                  <KanbanAttachmentTray
                    lang={lang}
                    attachments={replyAttachments}
                    onRemove={removeReplyAttachment}
                  />
                ) : null}

                <KanbanPromptTextarea
                  lang={lang}
                  textareaRef={textareaRef}
                  rows={2}
                  value={replyText}
                  onValueChange={(next) => {
                    setReplyText(next);
                  }}
                  onResize={(el) => {
                    el.style.height = "auto";
                    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
                  }}
                  environmentId={environmentId}
                  cwd={item.workspaceRoot}
                  modelSelection={selectedModel}
                  threebotSkills={threebotSkills}
                  enableSideChatCommands={sideChat.available}
                  menuPlacement="top"
                  onPaste={(e) => {
                    const files = extractClipboardFiles(e.clipboardData);
                    if (files.length > 0) {
                      e.preventDefault();
                      void addReplyFiles(files);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (activeUserInput) {
                        handleAdvanceUserInput();
                      } else {
                        void handleSendReply("auto");
                      }
                    } else if (
                      e.key === "ArrowUp" &&
                      !e.shiftKey &&
                      !e.altKey &&
                      !e.metaKey &&
                      userPromptHistory.length > 0 &&
                      (replyText.length === 0 || historyCursor !== null)
                    ) {
                      e.preventDefault();
                      const nextIdx =
                        historyCursor === null
                          ? userPromptHistory.length - 1
                          : Math.max(0, historyCursor - 1);
                      const recalled = userPromptHistory[nextIdx];
                      if (recalled !== undefined) {
                        setHistoryCursor(nextIdx);
                        setReplyText(recalled);
                      }
                    } else if (
                      e.key === "ArrowDown" &&
                      historyCursor !== null &&
                      !e.shiftKey &&
                      !e.altKey &&
                      !e.metaKey
                    ) {
                      e.preventDefault();
                      const nextIdx = historyCursor + 1;
                      if (nextIdx >= userPromptHistory.length) {
                        setHistoryCursor(null);
                        setReplyText("");
                      } else {
                        const recalled = userPromptHistory[nextIdx];
                        if (recalled !== undefined) {
                          setHistoryCursor(nextIdx);
                          setReplyText(recalled);
                        }
                      }
                    }
                  }}
                  placeholder={
                    activeUserInput
                      ? tk(
                          lang,
                          "Ketik jawaban kustom lalu tekan Enter…",
                          "Type a custom answer and press Enter…",
                        )
                      : item.isWorking
                        ? tk(
                            lang,
                            "Tetap bisa mengetik saat AI berpikir, Enter untuk kirim…",
                            "Keep typing while thinking, press Enter to send…",
                          )
                        : tk(
                            lang,
                            "Balas (/ $ @ untuk command/skill/file), tempel screenshot, atau ↑ riwayat…",
                            "Reply (/ $ @ for command/skill/file), paste screenshots, or ↑ history…",
                          )
                  }
                  className="min-h-10 max-h-40 w-full resize-none bg-transparent text-xs leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/65"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <KanbanAttachButton
                      lang={lang}
                      label=""
                      onFilesSelected={(files) => void addReplyFiles(files)}
                    />
                    <KanbanVoiceButton
                      environmentId={environmentId}
                      projectId={item.thread.projectId}
                      projectName={item.projectTitle}
                      ownerKey={`kanban-modal:${item.key}`}
                      value={replyText}
                      textareaRef={textareaRef}
                      onChange={(nextText) => {
                        setHistoryCursor(null);
                        setReplyText(nextText);
                      }}
                      label={item.thread.title || item.projectTitle}
                    />
                    <KanbanModelPicker
                      lang={lang}
                      environmentId={environmentId}
                      value={selectedModel}
                      onChange={setSelectedModel}
                      placement="top"
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => void handleToggleInteractionMode()}
                      aria-label={
                        interactionMode === "plan"
                          ? tk(
                              lang,
                              "Mode Plan aktif, klik untuk kembali ke Default",
                              "Plan mode active, click for Default",
                            )
                          : tk(lang, "Beralih ke mode Plan", "Switch to Plan mode")
                      }
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-[var(--control-radius)] border px-2 text-2xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                        interactionMode === "plan"
                          ? "border-ring bg-accent text-foreground"
                          : "border-transparent bg-transparent text-muted-foreground hover:bg-accent/55 hover:text-foreground",
                      )}
                    >
                      <ListChecksIcon className="size-3" />
                      {interactionMode === "plan" ? "Plan" : tk(lang, "Default", "Default")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleRuntimeMode()}
                      aria-label={
                        runtimeMode === "approval-required"
                          ? tk(
                              lang,
                              "Mode konfirmasi aktif, klik untuk akses penuh",
                              "Supervised mode, click for Full access",
                            )
                          : tk(
                              lang,
                              "Akses penuh aktif, klik untuk mode konfirmasi",
                              "Full access, click for Supervised mode",
                            )
                      }
                      className={cn(
                        "inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-2xs font-medium transition-colors",
                        runtimeMode === "approval-required"
                          ? "border-warning/40 bg-warning/12 text-warning"
                          : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                      )}
                    >
                      {runtimeMode === "approval-required" ? (
                        <ShieldIcon className="size-3" />
                      ) : (
                        <ShieldCheckIcon className="size-3" />
                      )}
                      {runtimeMode === "approval-required"
                        ? tk(lang, "Tanya", "Ask")
                        : tk(lang, "Penuh", "Full")}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {item.isWorking ? (
                      <Button size="xs" variant="outline" onClick={() => void handleStopRun()}>
                        <SquareIcon className="size-3" />
                        {tk(lang, "Stop", "Stop")}
                      </Button>
                    ) : null}
                    {item.isWorking ? (
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={
                          !replyText.trim() &&
                          replyAttachments.length === 0 &&
                          pendingCitations.length === 0 &&
                          pendingThreadContexts.length === 0
                        }
                        onClick={() => void handleSendReply("queue")}
                      >
                        {tk(lang, "Antre", "Queue")}
                      </Button>
                    ) : null}
                    <Button
                      size="xs"
                      disabled={
                        !replyText.trim() &&
                        replyAttachments.length === 0 &&
                        pendingCitations.length === 0 &&
                        pendingThreadContexts.length === 0
                      }
                      onClick={() => void handleSendReply("auto")}
                    >
                      <SendHorizontalIcon className="size-3.5" />
                      {uploadingCount > 0
                        ? tk(lang, "Mengunggah", "Uploading")
                        : tk(lang, "Kirim", "Send")}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {showAnySplitPane ? (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label={tk(lang, "Seret untuk ubah lebar panel", "Resize split pane")}
                onPointerDown={startSplitResize}
                className="w-1.5 shrink-0 cursor-col-resize bg-border/40 transition-colors hover:bg-primary/50"
              />
              <div
                style={{ width: `${splitWidthPct}%` }}
                className="flex min-h-0 min-w-80 shrink-0 flex-col bg-background"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/55 bg-card px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 truncate text-xs font-medium text-foreground">
                      {showFileSplitPane && activeFileSurface
                        ? (activeFileSurface.attachment?.name ??
                          activeFileSurface.relativePath ??
                          tk(lang, "Pratinjau file", "File preview"))
                        : showSideChatSplitPane
                          ? (
                              <span className="inline-flex min-w-0 items-center gap-1.5">
                                <MessageSquareIcon className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="truncate">
                                  {activeSideChatShell?.title ??
                                    tk(lang, "Side chat (/btw)", "Side chat (/btw)")}
                                </span>
                              </span>
                            )
                          : showTerminalSplitPane
                            ? tk(lang, "Terminal", "Terminal")
                            : showFilesSplitPane
                              ? tk(lang, "Files proyek", "Project files")
                              : tk(lang, "Perubahan (Git Diff)", "Changes (Git Diff)")}
                    </span>
                    {(showFilesSplitPane || showFileSplitPane) && item.workspaceRoot ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setProjectSearchMode("files")}
                          aria-label={tk(lang, "Cari file cepat (Ctrl+P)", "Quick Open files (Ctrl+P)")}
                          className="rounded-md bg-muted/60 px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {"Ctrl+P"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setProjectSearchMode("contents")}
                          aria-label={tk(
                            lang,
                            "Cari teks dalam file (Ctrl+Shift+F)",
                            "Search in files (Ctrl+Shift+F)",
                          )}
                          className="rounded-md bg-muted/60 px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {"Find"}
                        </button>
                      </>
                    ) : null}
                    {showFileSplitPane && item.workspaceRoot ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setDismissedPanelRev(rightPanelRevision);
                            setShowDiffSplitPane(false);
                            setShowTerminalSplitPane(false);
                            setShowFilesSplitPane(true);
                          }}
                          className="rounded-md bg-muted/60 px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {"Files"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDismissedPanelRev(rightPanelRevision);
                            setShowFilesSplitPane(false);
                            setShowTerminalSplitPane(false);
                            setShowDiffSplitPane(true);
                          }}
                          className="rounded-md bg-muted/60 px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {"Diff"}
                        </button>
                      </>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {showSideChatSplitPane && activeSideChatSurface ? (
                      <>
                        <Tooltip>
                          <TooltipTrigger
                            delay={200}
                            closeDelay={80}
                            render={
                              <Button
                                size="xs"
                                variant="ghost"
                                aria-disabled={!canAddSideChatToChat || undefined}
                                onClick={handleAddSideChatToChat}
                              />
                            }
                          >
                            <MessageSquarePlusIcon aria-hidden="true" className="size-3.5" />
                            {tk(lang, "Add to chat", "Add to chat")}
                          </TooltipTrigger>
                          <TooltipPopup side="bottom">
                            {canAddSideChatToChat
                              ? tk(
                                  lang,
                                  "Tambahkan side chat ini ke pesan berikutnya di thread utama.",
                                  "Adds this side chat to the main thread's next message.",
                                )
                              : tk(
                                  lang,
                                  "Tersedia setelah pesan pertama.",
                                  "Available after the first message.",
                                )}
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
                                aria-label={tk(lang, "Hapus side chat", "Delete side chat")}
                                disabled={
                                  !canOperateEnv || activeSideChatShell === null || deletingSideChat
                                }
                                onClick={() => void handleDeleteSideChat()}
                              />
                            }
                          >
                            <Trash2Icon aria-hidden="true" className="size-3.5" />
                          </TooltipTrigger>
                          <TooltipPopup side="bottom">
                            {tk(
                              lang,
                              "Hapus side chat permanen",
                              "Permanently delete side chat",
                            )}
                          </TooltipPopup>
                        </Tooltip>
                      </>
                    ) : null}
                    <Tooltip>
                      <TooltipTrigger
                        delay={200}
                        closeDelay={80}
                        render={
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={
                              showSideChatSplitPane
                                ? tk(lang, "Tutup panel side chat", "Close side chat pane")
                                : tk(lang, "Tutup panel samping", "Close split pane")
                            }
                            onClick={() => {
                              if (showFileSplitPane || showSideChatSplitPane) {
                                setDismissedPanelRev(rightPanelRevision);
                              }
                              setShowDiffSplitPane(false);
                              setShowFilesSplitPane(false);
                              setShowTerminalSplitPane(false);
                            }}
                          />
                        }
                      >
                        <XIcon aria-hidden="true" className="size-3.5" />
                      </TooltipTrigger>
                      <TooltipPopup side="bottom">
                        {showSideChatSplitPane
                          ? tk(
                              lang,
                              "Tutup panel (riwayat tetap tersimpan)",
                              "Close pane (keeps history)",
                            )
                          : tk(lang, "Tutup panel", "Close pane")}
                      </TooltipPopup>
                    </Tooltip>
                  </div>
                </div>
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                        <Loader2Icon className="size-4 animate-spin" />
                      </div>
                    }
                  >
                    {showFileSplitPane && activeFileSurface ? (
                      <FilePreviewPanel
                        key={`${environmentId}:${activeFileSurface.id}`}
                        environmentId={environmentId}
                        cwd={item.workspaceRoot ?? ""}
                        projectName={item.projectTitle}
                        projectId={item.thread.projectId}
                        threadRef={threadRef}
                        composerDraftTarget={threadRef}
                        keybindings={serverConfig?.keybindings ?? []}
                        availableEditors={serverConfig?.availableEditors ?? []}
                        openInShortcutEnabled={false}
                        relativePath={activeFileSurface.relativePath}
                        {...(activeFileSurface.attachment
                          ? { attachment: activeFileSurface.attachment }
                          : {})}
                        revealLine={activeFileSurface.revealLine ?? null}
                        revealRequestId={activeFileSurface.revealRequestId}
                        onOpenFile={(relPath, tabMode) =>
                          useRightPanelStore
                            .getState()
                            .openFile(threadRef, relPath, undefined, tabMode)
                        }
                        onNavigateFolder={(relPath, folderTrail, keepSource) =>
                          useRightPanelStore
                            .getState()
                            .navigateFolder(
                              threadRef,
                              activeFileSurface.id,
                              relPath,
                              folderTrail,
                              keepSource,
                            )
                        }
                        folderTrail={activeFileSurface.folderTrail}
                        onPendingChange={ignore}
                        selectedFilePending={false}
                        workspaceMutationId={null}
                      />
                    ) : showSideChatSplitPane && activeSideChatSurface ? (
                      <KanbanSideChatPane
                        key={`${environmentId}:${activeSideChatSurface.threadId}`}
                        lang={lang}
                        environmentId={environmentId}
                        sideThreadId={activeSideChatSurface.threadId}
                        workspaceRoot={item.workspaceRoot}
                        modelSelection={selectedModel}
                        runtimeMode={runtimeMode}
                        onFileOpen={(attachment) => {
                          useRightPanelStore.getState().openAttachment(threadRef, attachment);
                        }}
                      />
                    ) : showTerminalSplitPane ? (
                      activeTerminalSurface ? (
                        <PersistentThreadTerminalPanel
                          visible={showTerminalSplitPane && !showFileSplitPane}
                          threadRef={threadRef}
                          surface={activeTerminalSurface}
                          launchContext={null}
                          keybindings={serverConfig?.keybindings ?? []}
                          onAddTerminalContext={(selection) => {
                            const snippet = [
                              `\`\`\`text`,
                              `# ${selection.terminalLabel} (${selection.lineStart}-${selection.lineEnd})`,
                              selection.text,
                              `\`\`\``,
                            ].join("\n");
                            setReplyText((prev) => (prev.trim() ? `${prev}\n\n${snippet}` : snippet));
                          }}
                          onSplitTerminal={() => handleSplitPanelTerminal("horizontal")}
                          onSplitTerminalVertical={() => handleSplitPanelTerminal("vertical")}
                          onNewTerminal={handleLaunchNewPanelTerminal}
                          onActiveTerminalChange={(terminalId) => {
                            useRightPanelStore
                              .getState()
                              .activateTerminal(threadRef, activeTerminalSurface.id, terminalId);
                          }}
                          onCloseTerminal={handleClosePanelTerminal}
                        />
                      ) : (
                        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                          <TerminalSquareIcon
                            aria-hidden="true"
                            className="size-6 text-muted-foreground"
                          />
                          <p className="text-xs text-muted-foreground">
                            {tk(
                              lang,
                              "Belum ada sesi terminal aktif untuk task ini.",
                              "No active terminal session for this task.",
                            )}
                          </p>
                          <Button size="xs" onClick={handleLaunchNewPanelTerminal}>
                            <TerminalSquareIcon aria-hidden="true" className="size-3.5" />
                            {tk(lang, "Buka terminal baru", "Open new terminal")}
                          </Button>
                        </div>
                      )
                    ) : showFilesSplitPane ? (
                      <FileBrowserPanel
                        key={`${environmentId}:${item.workspaceRoot ?? ""}`}
                        environmentId={environmentId}
                        cwd={item.workspaceRoot ?? ""}
                        projectName={item.projectTitle}
                        selectedPath={activeFileSurface?.relativePath ?? null}
                        selectedPathRevealId={0}
                        answersPanelFind
                        onOpenFile={(relPath, tabMode) =>
                          useRightPanelStore
                            .getState()
                            .openFile(threadRef, relPath, undefined, tabMode)
                        }
                        onOpenFilePreview={(relPath) =>
                          useRightPanelStore.getState().openFile(threadRef, relPath)
                        }
                        onRefreshSelectedFile={ignore}
                        workspaceMutationId={null}
                      />
                    ) : (
                      <DiffPanel
                        mode="embedded"
                        threadRef={threadRef}
                        composerDraftTarget={threadRef}
                        workspaceMutationId={null}
                        visible={showDiffSplitPane}
                      />
                    )}
                  </Suspense>
                </div>
              </div>
            </>
          ) : null}

          {projectSearchMode && item.workspaceRoot ? (
            <KanbanProjectSearchOverlay
              lang={lang}
              mode={projectSearchMode}
              onChangeMode={setProjectSearchMode}
              environmentId={environmentId}
              cwd={item.workspaceRoot}
              onOpenFile={(relativePath, lineNumber) => {
                setShowDiffSplitPane(false);
                setShowFilesSplitPane(false);
                setShowTerminalSplitPane(false);
                useRightPanelStore.getState().openFile(threadRef, relativePath, lineNumber);
              }}
              onClose={() => setProjectSearchMode(null)}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
