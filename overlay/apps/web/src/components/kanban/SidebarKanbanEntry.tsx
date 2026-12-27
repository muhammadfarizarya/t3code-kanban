import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { KanbanSquareIcon } from "lucide-react";
import { memo, useEffect, useState } from "react";

import { cn } from "~/lib/utils";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useVisibleThreadShells } from "../../state/entities";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { useNavigateToMainApp } from "../sidebar/mainAppLocation";
import { useSidebarMobile } from "../ui/sidebar";
import { tk, useKanbanLang } from "./kanbanI18n";
import { loadKanbanPrefs, subscribeKanbanPrefsChanged } from "./kanbanStorage";
import { classifyThreadAttention, isAutomatedThread } from "./kanbanTypes";

export const SidebarKanbanEntry = memo(function SidebarKanbanEntry() {
  const [prefs, setPrefs] = useState(loadKanbanPrefs);
  useEffect(() => subscribeKanbanPrefsChanged(() => setPrefs(loadKanbanPrefs())), []);
  const lang = useKanbanLang(prefs.lang);
  const navigate = useNavigate();
  const navigateToMainApp = useNavigateToMainApp();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const isActive = useLocation({
    select: (loc) => loc.pathname === "/kanban" || loc.pathname === "/kanban/",
  });
  const threads = useVisibleThreadShells();
  const threadLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const nowIso = useNowMinute();

  let runningCount = 0;
  let attentionCount = 0;
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    if (thread.settledOverride === "settled") continue;
    if (effectiveSnoozed(thread, { now: nowIso })) continue;
    const isAuto = isAutomatedThread(thread);
    if (prefs.scope === "human" && isAuto) continue;
    if (prefs.scope === "auto" && !isAuto) continue;
    if (isThreadWorking(thread)) {
      runningCount += 1;
      continue;
    }
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const lastVisitedAt = resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      threadLastVisitedAtById[key],
    );
    if (classifyThreadAttention(thread, lastVisitedAt).needsAttention) {
      attentionCount += 1;
    }
  }

  const handleClick = () => {
    if (isMobile) setOpenMobile(false);
    if (isActive) {
      void navigateToMainApp();
    } else {
      void navigate({ to: "/kanban" });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      data-slot="sidebar-kanban-entry"
      className={cn(
        "mt-1.5 flex h-8 w-full items-center justify-between gap-2 rounded-md px-2 text-sm font-medium transition-colors",
        isActive
          ? "bg-sidebar-row-active text-sidebar-foreground shadow-xs"
          : "text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <KanbanSquareIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />
        <span className="truncate">{tk(lang, "Papan Kanban", "Kanban Board")}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-2xs tabular-nums">
        {runningCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-info/15 px-1.5 py-0.5 font-medium text-info">
            <span className="size-1.5 animate-pulse rounded-full bg-info" />
            {runningCount}
          </span>
        ) : null}
        {attentionCount > 0 ? (
          <span className="rounded-full bg-warning/15 px-1.5 py-0.5 font-medium text-warning">
            {attentionCount}
          </span>
        ) : null}
      </span>
    </button>
  );
});
