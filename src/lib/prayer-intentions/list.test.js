import assert from "node:assert/strict";
import { describe, it } from "node:test";

import ExcelJS from "exceljs";

import {
  assertExportDateRange,
  filterPrayerIntentions,
  parseExportDate,
  prayerIntentionToExportRow,
  prayerIntentionsExportFilename,
  PRAYER_INTENTION_EXPORT_HEADERS,
} from "./list.js";
import { buildPrayerIntentionsWorkbook } from "./xlsx.js";

function atLocal(isoLocal) {
  return new Date(isoLocal).toISOString();
}

describe("filterPrayerIntentions", () => {
  const rows = [
    {
      id: "early",
      submittedAt: atLocal("2026-02-28T23:59:59.999"),
      status: "approved",
      groupIds: ["clergy"],
      intention: "before range",
    },
    {
      id: "start",
      submittedAt: atLocal("2026-03-01T00:00:00"),
      status: "approved",
      groupIds: [],
      intention: "range start",
    },
    {
      id: "mid",
      submittedAt: atLocal("2026-03-15T12:00:00"),
      status: "rejected",
      groupIds: ["staff"],
      intention: "middle",
    },
    {
      id: "end",
      submittedAt: atLocal("2026-03-31T23:59:59.999"),
      status: "approved",
      groupIds: ["clergy", "staff"],
      intention: "range end",
    },
    {
      id: "after",
      submittedAt: atLocal("2026-04-01T00:00:00"),
      status: "approved",
      groupIds: ["clergy"],
      intention: "after range",
    },
    {
      id: "undated",
      status: "approved",
      groupIds: ["clergy"],
      intention: "no date",
    },
  ];

  it("includes the inclusive local date range and drops undated rows", () => {
    const filtered = filterPrayerIntentions(rows, {
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
    });
    assert.deepEqual(
      filtered.map((row) => row.id),
      ["end", "mid", "start"],
    );
  });

  it("filters by status", () => {
    const filtered = filterPrayerIntentions(rows, {
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
      status: "approved",
    });
    assert.deepEqual(
      filtered.map((row) => row.id),
      ["end", "start"],
    );
  });

  it("treats legacy approved rows without groups as every group", () => {
    const filtered = filterPrayerIntentions(rows, {
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
      groupId: "clergy",
    });
    assert.deepEqual(
      filtered.map((row) => row.id),
      ["end", "start"],
    );
  });

  it("excludes rejected rows that have no groups", () => {
    const filtered = filterPrayerIntentions(
      [{ id: "blank", submittedAt: atLocal("2026-03-02T00:00:00"), status: "rejected", groupIds: [] }],
      { groupId: "clergy" },
    );
    assert.equal(filtered.length, 0);
  });

  it("ignores an unrecognized status and empty dates", () => {
    const filtered = filterPrayerIntentions(rows, { status: "other", dateFrom: "", dateTo: "" });
    assert.equal(filtered.length, rows.length);
    assert.equal(filtered[0].id, "after");
  });
});

describe("prayerIntentionToExportRow", () => {
  it("maps group ids to names and matches the CSV columns", () => {
    const names = new Map([
      ["clergy", "Clergy"],
      ["staff", "Staff"],
    ]);
    const cells = prayerIntentionToExportRow(
      {
        submittedAt: "2026-03-01T00:00:00.000Z",
        status: "approved",
        name: "Ada",
        email: "ada@parish.org",
        phone: "555",
        ipAddress: "1.2.3.4",
        ipCountry: "US",
        ipCity: "Boise",
        intention: "For healing",
        groupIds: ["clergy", "missing"],
        moderation: { reason: "Prayer request" },
        includedInDigestAt: null,
      },
      names,
    );

    assert.equal(cells.length, PRAYER_INTENTION_EXPORT_HEADERS.length);
    assert.deepEqual(cells, [
      "2026-03-01T00:00:00.000Z",
      "approved",
      "Ada",
      "ada@parish.org",
      "555",
      "1.2.3.4",
      "US",
      "Boise",
      "For healing",
      "Clergy; missing",
      "Prayer request",
      "",
    ]);
  });

  it("leaves assigned groups empty when groupIds is not a list", () => {
    const cells = prayerIntentionToExportRow({ groupIds: "clergy", moderation: null }, new Map());
    assert.equal(cells[9], "");
    assert.equal(cells[10], "");
  });
});

describe("assertExportDateRange", () => {
  it("accepts an ordered YYYY-MM-DD range", () => {
    assert.deepEqual(assertExportDateRange("2026-01-01", "2026-01-31"), {
      dateFrom: "2026-01-01",
      dateTo: "2026-01-31",
    });
    assert.equal(parseExportDate("2026-02-28", "dateFrom"), "2026-02-28");
  });

  it("rejects invalid or reversed dates", () => {
    assert.throws(() => assertExportDateRange("2026-02-31", "2026-03-01"), /dateFrom must be YYYY-MM-DD/);
    assert.throws(() => assertExportDateRange("03/01/2026", "2026-03-02"), /dateFrom must be YYYY-MM-DD/);
    assert.throws(() => assertExportDateRange("2026-03-02", "2026-03-01"), /on or before/);
  });

  it("builds the workbook filename", () => {
    assert.equal(
      prayerIntentionsExportFilename("2026-01-01", "2026-01-31"),
      "prayer-intentions-2026-01-01-to-2026-01-31.xlsx",
    );
  });
});

describe("buildPrayerIntentionsWorkbook", () => {
  it("writes the header and mapped cells, and a header-only sheet when empty", async () => {
    const buffer = await buildPrayerIntentionsWorkbook(
      [
        {
          submittedAt: "2026-03-01T00:00:00.000Z",
          status: "approved",
          intention: "For healing",
          groupIds: ["clergy"],
        },
      ],
      [{ id: "clergy", name: "Clergy" }],
    );
    assert.equal(buffer.subarray(0, 2).toString(), "PK");

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.getWorksheet("Prayer Intentions");
    assert.equal(sheet.getRow(1).getCell(1).value, "Submitted At");
    assert.equal(sheet.getRow(1).getCell(12).value, "Included In Digest At");
    assert.equal(sheet.getRow(2).getCell(9).value, "For healing");
    assert.equal(sheet.getRow(2).getCell(10).value, "Clergy");

    const empty = await buildPrayerIntentionsWorkbook([], []);
    const emptyBook = new ExcelJS.Workbook();
    await emptyBook.xlsx.load(empty);
    const emptySheet = emptyBook.getWorksheet("Prayer Intentions");
    assert.equal(emptySheet.getRow(1).getCell(1).value, "Submitted At");
    assert.equal(emptySheet.getRow(2).getCell(1).value, null);
  });
});
