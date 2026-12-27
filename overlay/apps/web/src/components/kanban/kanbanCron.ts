import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  ScheduledTask,
  ScheduledTaskSchedule,
  ScheduledTaskUpsertSchedule,
} from "@t3tools/contracts/scheduledTask";

import { formatIsoDateLocal, parseIsoDateLocal } from "./KanbanDateRangePicker";
import { type KanbanLang, tk } from "./kanbanI18n";

export interface ScopedScheduledTask {
  readonly key: string;
  readonly environmentId: EnvironmentId;
  readonly hostLabel: string;
  readonly shortHost: string;
  readonly projectTitle: string;
  readonly projectColor: string;
  readonly task: ScheduledTask;
  readonly timeZone?: string | undefined;
}

export type CronParseResult =
  | { readonly ok: true; readonly schedule: ScheduledTaskUpsertSchedule }
  | { readonly ok: false; readonly errorId: string; readonly errorEn: string };

const WEEKDAY_SHORT_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;
const WEEKDAY_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function parseBoundedInt(raw: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

function parseWeekdayField(field: string): number[] | null {
  if (field === "*") return [];
  const days = new Set<number>();
  for (const part of field.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) return null;
    const rangeMatch = /^(\d+)-(\d+)$/.exec(trimmed);
    if (rangeMatch) {
      let start = parseBoundedInt(rangeMatch[1]!, 0, 7);
      let end = parseBoundedInt(rangeMatch[2]!, 0, 7);
      if (start === null || end === null) return null;
      if (start === 7) start = 0;
      if (end === 7) end = 0;
      if (start <= end) {
        for (let d = start; d <= end; d += 1) days.add(d);
      } else {
        // Wrap-around range like 5-1 (Fri..Mon)
        for (let d = start; d <= 6; d += 1) days.add(d);
        for (let d = 0; d <= end; d += 1) days.add(d);
      }
      continue;
    }
    const single = parseBoundedInt(trimmed, 0, 7);
    if (single === null) return null;
    days.add(single === 7 ? 0 : single);
  }
  return [...days].sort((a, b) => a - b);
}

/**
 * Converts common 5-field cron expressions into T3 Code's native server schedule shapes:
 * - `*\/N * * * *` -> interval (N minutes, N >= 1)
 * - `0 *\/H * * *` -> interval (H hours, H >= 1)
 * - `M H * * *`    -> fixed_time (daily HH:MM)
 * - `M H * * DOW`  -> fixed_time (HH:MM on specified weekdays, 0 or 7 = Sunday)
 */
export function parseSimpleCronToSchedule(expr: string): CronParseResult {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return {
      ok: false,
      errorId: "Format cron harus 5 bagian: menit jam tanggal bulan hari (mis. 0 9 * * 1-5).",
      errorEn: "Cron must have 5 fields: min hour dom month dow (e.g. 0 9 * * 1-5).",
    };
  }
  const [minF, hourF, domF, monthF, dowF] = parts as [string, string, string, string, string];
  if (domF !== "*" || monthF !== "*") {
    return {
      ok: false,
      errorId: "Tanggal/bulan spesifik belum didukung oleh scheduler T3 Code. Gunakan * untuk keduanya.",
      errorEn: "Specific day-of-month/month filters are not supported by T3 Code yet. Use * for both.",
    };
  }

  // Every N minutes: */N * * * *
  const everyMinMatch = /^\*\/(\d+)$/.exec(minF);
  if (everyMinMatch && hourF === "*" && dowF === "*") {
    const mins = parseBoundedInt(everyMinMatch[1]!, 1, 1440);
    if (mins === null) {
      return {
        ok: false,
        errorId: "Interval menit harus antara 1 sampai 1440.",
        errorEn: "Minute interval must be between 1 and 1440.",
      };
    }
    return {
      ok: true,
      schedule: { type: "interval", everyMs: mins * 60_000 },
    };
  }

  // Every minute: * * * * *
  if (minF === "*" && hourF === "*" && dowF === "*") {
    return {
      ok: true,
      schedule: { type: "interval", everyMs: 60_000 },
    };
  }

  // Every H hours: M */H * * *
  const everyHourMatch = /^\*\/(\d+)$/.exec(hourF);
  if (everyHourMatch && dowF === "*") {
    const minute = parseBoundedInt(minF, 0, 59);
    const hours = parseBoundedInt(everyHourMatch[1]!, 1, 24);
    if (minute === 0 && hours !== null) {
      return {
        ok: true,
        schedule: { type: "interval", everyMs: hours * 3_600_000 },
      };
    }
    return {
      ok: false,
      errorId: "Interval jam hanya mendukung menit 0 (mis. 0 */2 * * *).",
      errorEn: "Hourly intervals require minute 0 (e.g. 0 */2 * * *).",
    };
  }

  const minute = parseBoundedInt(minF, 0, 59);
  const hour = parseBoundedInt(hourF, 0, 23);
  if (minute === null || hour === null) {
    return {
      ok: false,
      errorId: "Gunakan angka jam/menit valid, */N * * * *, atau 0 */H * * *.",
      errorEn: "Use valid minute/hour numbers, */N * * * *, or 0 */H * * *.",
    };
  }

  const weekdays = parseWeekdayField(dowF);
  if (weekdays === null) {
    return {
      ok: false,
      errorId: "Hari minggu tidak valid (gunakan *, 0-6, 7=Minggu, atau daftar seperti 1,3,5).",
      errorEn: "Invalid weekday field (use *, 0-6, 7=Sunday, or comma list like 1,3,5).",
    };
  }

  const timeOfDay = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  if (weekdays.length === 0 || weekdays.length === 7) {
    return {
      ok: true,
      schedule: { type: "fixed_time", timeOfDay },
    };
  }
  return {
    ok: true,
    schedule: { type: "fixed_time", timeOfDay, weekdays },
  };
}

/** Formats ISO datetime as dd-MM-yyyy HH:MM in local browser time. */
export function formatScheduledDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = String(date.getFullYear()).padStart(4, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${d}-${m}-${y} ${hh}:${mm}`;
}

export function formatScheduledTaskSummary(
  schedule: ScheduledTaskSchedule | ScheduledTaskUpsertSchedule,
  lang: KanbanLang,
): string {
  if (schedule.type === "webhook") {
    return tk(lang, "Webhook", "Webhook");
  }
  if (schedule.type === "once") {
    return tk(
      lang,
      `Sekali ${formatScheduledDateTime(schedule.runAt)}`,
      `Once ${formatScheduledDateTime(schedule.runAt)}`,
    );
  }
  if (schedule.type === "interval") {
    const minutes = schedule.everyMs / 60_000;
    if (Number.isInteger(minutes) && minutes >= 60 && minutes % 60 === 0) {
      const hours = minutes / 60;
      return tk(lang, `Tiap ${hours} jam`, `Every ${hours}h`);
    }
    if (Number.isInteger(minutes)) {
      return tk(lang, `Tiap ${minutes} mnt`, `Every ${minutes}m`);
    }
    return tk(
      lang,
      `Tiap ${Math.round(schedule.everyMs / 1000)} dtk`,
      `Every ${Math.round(schedule.everyMs / 1000)}s`,
    );
  }

  const time = schedule.timeOfDay;
  const uniqueDays = [...new Set(schedule.weekdays ?? [])]
    .filter((d) => d >= 0 && d <= 6)
    .sort((a, b) => a - b);
  if (uniqueDays.length === 0 || uniqueDays.length === 7) {
    return tk(lang, `Harian ${time}`, `Daily ${time}`);
  }
  if (uniqueDays.length === 5 && uniqueDays.every((d) => d >= 1 && d <= 5)) {
    return tk(lang, `Sen-Jum ${time}`, `Weekdays ${time}`);
  }
  const labels = lang === "id" ? WEEKDAY_SHORT_ID : WEEKDAY_SHORT_EN;
  return `${uniqueDays.map((d) => labels[d]!).join(", ")} ${time}`;
}

export function isoToLocalDateIso(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return formatIsoDateLocal(date);
}

/**
 * Projects visible occurrence dates (YYYY-MM-DD) for a Scheduled Task inside a Gantt window.
 * - `webhook`: returns [] (no fixed time)
 * - `once`: returns [runAt / nextRunAt date]
 * - `interval`: returns [nextRunAt date] (single next marker so sub-daily jobs stay clean)
 * - `fixed_time`: returns matching days in [windowStart..windowEnd] (at most 1 per day)
 */
export function projectScheduledOccurrences(
  task: Pick<ScheduledTask, "schedule" | "nextRunAt" | "enabled">,
  windowStartIso: string,
  totalDays: number,
  todayIso: string,
): string[] {
  if (task.schedule.type === "webhook") return [];
  if (task.schedule.type === "once") {
    const d = isoToLocalDateIso(task.nextRunAt ?? task.schedule.runAt);
    return d ? [d] : [];
  }
  if (task.schedule.type === "interval") {
    const d = isoToLocalDateIso(task.nextRunAt);
    return d ? [d] : [];
  }
  if (!task.enabled) {
    const d = isoToLocalDateIso(task.nextRunAt);
    return d ? [d] : [];
  }
  const base = parseIsoDateLocal(windowStartIso);
  if (!base) return [];
  const allowed =
    task.schedule.weekdays && task.schedule.weekdays.length > 0
      ? new Set(task.schedule.weekdays)
      : null;
  const out: string[] = [];
  for (let i = 0; i < totalDays; i += 1) {
    const cur = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const iso = formatIsoDateLocal(cur);
    if (iso < todayIso) continue;
    if (allowed !== null && !allowed.has(cur.getDay())) continue;
    out.push(iso);
  }
  return out;
}
