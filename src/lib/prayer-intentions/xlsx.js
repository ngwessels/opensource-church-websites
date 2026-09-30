import ExcelJS from "exceljs";

import { PRAYER_INTENTION_EXPORT_HEADERS, prayerIntentionToExportRow } from "./list.js";

/**
 * @param {Array<Record<string, unknown>>} intentions
 * @param {Array<{ id: string, name: string }>} groups
 * @returns {Promise<Buffer>}
 */
export async function buildPrayerIntentionsWorkbook(intentions, groups) {
  const groupNameById = new Map(groups.map((group) => [group.id, group.name]));
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Parish site";
  const sheet = workbook.addWorksheet("Prayer Intentions");

  sheet.addRow(PRAYER_INTENTION_EXPORT_HEADERS);
  const header = sheet.getRow(1);
  header.font = { bold: true };

  for (const row of intentions) {
    sheet.addRow(prayerIntentionToExportRow(row, groupNameById));
  }

  const widths = [24, 12, 22, 28, 16, 18, 14, 16, 48, 28, 36, 24];
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });

  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
}
