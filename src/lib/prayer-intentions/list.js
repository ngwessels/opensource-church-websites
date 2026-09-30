/** Inclusive local-time bound, matching the admin prayer-intentions list. */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export const PRAYER_INTENTION_EXPORT_HEADERS = [
  "Submitted At",
  "Status",
  "Name",
  "Email",
  "Phone",
  "IP Address",
  "IP Country",
  "IP City",
  "Intention",
  "Assigned Groups",
  "Moderation Reason",
  "Included In Digest At",
];

/**
 * @param {unknown} raw
 * @param {boolean} endOfDay
 * @returns {number}
 */
export function parseSubmittedAtBound(raw, endOfDay) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return NaN;
  const iso = value.includes("T") ? value : endOfDay ? `${value}T23:59:59.999` : `${value}T00:00:00`;
  return new Date(iso).getTime();
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {string}
 */
export function parseExportDate(value, label) {
  if (typeof value !== "string" || !DATE_ONLY.test(value.trim())) {
    throw new Error(`${label} must be YYYY-MM-DD.`);
  }
  const date = value.trim();
  const match = DATE_ONLY.exec(date);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
    throw new Error(`${label} must be YYYY-MM-DD.`);
  }
  return date;
}

/**
 * @param {unknown} dateFrom
 * @param {unknown} dateTo
 * @returns {{ dateFrom: string, dateTo: string }}
 */
export function assertExportDateRange(dateFrom, dateTo) {
  const from = parseExportDate(dateFrom, "dateFrom");
  const to = parseExportDate(dateTo, "dateTo");
  if (from > to) {
    throw new Error("dateFrom must be on or before dateTo.");
  }
  return { dateFrom: from, dateTo: to };
}

/**
 * @param {string} dateFrom
 * @param {string} dateTo
 */
export function prayerIntentionsExportFilename(dateFrom, dateTo) {
  return `prayer-intentions-${dateFrom}-to-${dateTo}.xlsx`;
}

/**
 * @param {Record<string, unknown>} row
 * @param {{ dateFromMs: number, dateToMs: number, groupId: string, status: string }} filters
 */
function intentionMatchesFilters(row, filters) {
  if (filters.status && row.status !== filters.status) return false;

  if (Number.isFinite(filters.dateFromMs) || Number.isFinite(filters.dateToMs)) {
    const submittedMs = row.submittedAt ? new Date(String(row.submittedAt)).getTime() : NaN;
    if (!Number.isFinite(submittedMs)) return false;
    if (Number.isFinite(filters.dateFromMs) && submittedMs < filters.dateFromMs) return false;
    if (Number.isFinite(filters.dateToMs) && submittedMs > filters.dateToMs) return false;
  }

  if (filters.groupId) {
    const ids = Array.isArray(row.groupIds)
      ? row.groupIds.filter((id) => typeof id === "string")
      : [];
    // Legacy approved rows without groupIds were treated as all groups.
    if (ids.length === 0) return row.status === "approved";
    if (!ids.includes(filters.groupId)) return false;
  }

  return true;
}

/**
 * @param {Array<Record<string, unknown>>} rows
 * @param {{
 *   dateFrom?: string,
 *   dateTo?: string,
 *   groupId?: string,
 *   status?: string,
 * }} [filters]
 */
export function filterPrayerIntentions(rows, filters = {}) {
  const status = filters.status === "approved" || filters.status === "rejected" ? filters.status : "";
  const groupId = typeof filters.groupId === "string" ? filters.groupId.trim() : "";
  const bounds = {
    dateFromMs: parseSubmittedAtBound(filters.dateFrom, false),
    dateToMs: parseSubmittedAtBound(filters.dateTo, true),
    groupId,
    status,
  };

  return rows
    .filter((row) => intentionMatchesFilters(row, bounds))
    .sort((a, b) => String(b.submittedAt || "").localeCompare(String(a.submittedAt || "")));
}

/**
 * @param {Record<string, unknown>} row
 * @param {Map<string, string>} groupNameById
 * @returns {string[]}
 */
export function prayerIntentionToExportRow(row, groupNameById) {
  const assignedGroups = Array.isArray(row.groupIds)
    ? row.groupIds
        .filter((id) => typeof id === "string")
        .map((id) => groupNameById.get(id) || id)
        .join("; ")
    : "";
  const moderation =
    row.moderation && typeof row.moderation === "object"
      ? /** @type {Record<string, unknown>} */ (row.moderation)
      : null;

  return [
    cell(row.submittedAt),
    cell(row.status),
    cell(row.name),
    cell(row.email),
    cell(row.phone),
    cell(row.ipAddress),
    cell(row.ipCountry),
    cell(row.ipCity),
    cell(row.intention),
    assignedGroups,
    cell(moderation?.reason),
    cell(row.includedInDigestAt),
  ];
}

/**
 * @param {unknown} value
 */
function cell(value) {
  if (value == null) return "";
  return String(value);
}
