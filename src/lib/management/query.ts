import { z } from "zod";

export const managementGranularitySchema = z.enum(["week", "month"]);
export type ManagementGranularity = z.infer<typeof managementGranularitySchema>;

export interface ManagementRangeQuery {
  from: string | null;
  to: string | null;
  granularity: ManagementGranularity;
  rawFrom: string | null;
  rawTo: string | null;
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_ONLY_REGEX.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function normalizeDateBound(
  raw: string | null,
  boundary: "start" | "end",
): { ok: true; iso: string | null } | { ok: false; message: string } {
  if (!raw || raw.trim() === "") {
    return { ok: true, iso: null };
  }

  const trimmed = raw.trim();
  if (DATE_ONLY_REGEX.test(trimmed)) {
    if (!isValidCalendarDate(trimmed)) {
      return {
        ok: false,
        message: "Format tanggal tidak valid (gunakan YYYY-MM-DD).",
      };
    }
    const suffix =
      boundary === "start" ? "T00:00:00.000+07:00" : "T23:59:59.999+07:00";
    const parsed = new Date(`${trimmed}${suffix}`);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, message: "Tanggal di luar rentang yang didukung." };
    }
    return { ok: true, iso: parsed.toISOString() };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return {
      ok: false,
      message: "Format tanggal harus berupa YYYY-MM-DD atau ISO-8601.",
    };
  }
  return { ok: true, iso: parsed.toISOString() };
}

export function parseManagementRange(
  url: string,
):
  | { ok: true; data: ManagementRangeQuery }
  | { ok: false; message: string } {
  const parsedUrl = new URL(url, "http://localhost");
  const rawFrom = parsedUrl.searchParams.get("from");
  const rawTo = parsedUrl.searchParams.get("to");
  const rawGranularity = parsedUrl.searchParams.get("granularity") ?? "month";

  const granResult = managementGranularitySchema.safeParse(rawGranularity);
  if (!granResult.success) {
    return {
      ok: false,
      message: "Parameter granularity harus bernilai 'week' atau 'month'.",
    };
  }

  const fromBound = normalizeDateBound(rawFrom, "start");
  if (!fromBound.ok) {
    return { ok: false, message: `Parameter from: ${fromBound.message}` };
  }

  const toBound = normalizeDateBound(rawTo, "end");
  if (!toBound.ok) {
    return { ok: false, message: `Parameter to: ${toBound.message}` };
  }

  if (
    fromBound.iso &&
    toBound.iso &&
    new Date(fromBound.iso).getTime() > new Date(toBound.iso).getTime()
  ) {
    return {
      ok: false,
      message: "Tanggal mulai (from) tidak boleh lebih besar dari tanggal akhir (to).",
    };
  }

  return {
    ok: true,
    data: {
      from: fromBound.iso,
      to: toBound.iso,
      granularity: granResult.data,
      rawFrom: rawFrom?.trim() || null,
      rawTo: rawTo?.trim() || null,
    },
  };
}
