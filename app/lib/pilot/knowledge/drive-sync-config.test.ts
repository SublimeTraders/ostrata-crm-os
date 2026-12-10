import { describe, expect, it } from "vitest";

import {
  buildDriveSyncListQuery,
  canManualRefreshDriveIndex,
  DRIVE_SYNC_STALE_RUNNING_MS,
  folderKnowledgeText,
  getDriveIndexRefreshCooldownExpiresAt,
  isActiveDriveSyncRunning,
  isDriveFileIndexable,
  isDriveIndexRefreshClickable,
  isDriveListingFullyExhausted,
  isDriveListingPageExhausted,
  isDriveSyncRunningStale,
  isNearlyCompleteDriveSyncCursor,
  orderDriveSyncCronOrganizations,
  planDriveSyncCronBatch,
  resolveIncrementalModifiedAfter,
} from "@/lib/pilot/knowledge/drive-sync-config";

describe("isDriveFileIndexable", () => {
  it("indexes folders and common document types", () => {
    expect(
      isDriveFileIndexable("application/vnd.google-apps.folder", "Invoices"),
    ).toBe(true);
    expect(isDriveFileIndexable("application/pdf", "invoice.pdf")).toBe(true);
    expect(
      isDriveFileIndexable(
        "application/vnd.google-apps.document",
        "Notes",
      ),
    ).toBe(true);
    expect(isDriveFileIndexable("text/plain", "readme.txt")).toBe(true);
  });

  it("skips media files", () => {
    expect(isDriveFileIndexable("image/png", "photo.png")).toBe(false);
    expect(isDriveFileIndexable("video/mp4", "clip.mp4")).toBe(false);
  });
});

describe("buildDriveSyncListQuery", () => {
  it("adds modifiedTime filter for incremental sync", () => {
    const q = buildDriveSyncListQuery({
      accessFilter: "trashed = false",
      modifiedAfter: "2026-06-01T00:00:00Z",
    });
    expect(q).toContain("modifiedTime > '2026-06-01T00:00:00Z'");
    expect(q).toContain("trashed = false");
  });
});

describe("canManualRefreshDriveIndex", () => {
  const now = Date.parse("2026-06-24T12:00:00Z");

  it("allows refresh when never synced to idle", () => {
    expect(
      canManualRefreshDriveIndex({
        lastSyncFinishedAt: null,
        now,
      }),
    ).toBe(true);
  });

  it("blocks workspace admin within cooldown after last idle sync", () => {
    expect(
      canManualRefreshDriveIndex({
        lastSyncFinishedAt: "2026-06-24T11:30:00Z",
        phase: "idle",
        now,
      }),
    ).toBe(false);
  });

  it("allows workspace admin after cooldown", () => {
    expect(
      canManualRefreshDriveIndex({
        lastSyncFinishedAt: "2026-06-24T10:00:00Z",
        phase: "idle",
        now,
      }),
    ).toBe(true);
  });

  it("allows refresh when never indexed regardless of recent finish", () => {
    expect(
      canManualRefreshDriveIndex({
        lastSyncFinishedAt: "2026-06-24T11:59:00Z",
        phase: "never",
        now,
      }),
    ).toBe(true);
  });
});

describe("isDriveIndexRefreshClickable", () => {
  const now = Date.parse("2026-06-24T12:00:00Z");

  it("is not clickable while indexing is running", () => {
    expect(
      isDriveIndexRefreshClickable({
        phase: "running",
        lastSyncFinishedAt: "2026-06-24T10:00:00Z",
        now,
      }),
    ).toBe(false);
  });

  it("is clickable on error regardless of cooldown", () => {
    expect(
      isDriveIndexRefreshClickable({
        phase: "error",
        lastSyncFinishedAt: "2026-06-24T11:59:00Z",
        now,
      }),
    ).toBe(true);
  });

  it("is not clickable within cooldown after status became idle", () => {
    expect(
      isDriveIndexRefreshClickable({
        phase: "idle",
        lastSyncFinishedAt: "2026-06-24T11:30:00Z",
        now,
      }),
    ).toBe(false);
  });

  it("is clickable after cooldown when idle", () => {
    expect(
      isDriveIndexRefreshClickable({
        phase: "idle",
        lastSyncFinishedAt: "2026-06-24T10:00:00Z",
        now,
      }),
    ).toBe(true);
  });
});

describe("getDriveIndexRefreshCooldownExpiresAt", () => {
  it("returns one hour after last idle sync finish", () => {
    const expiresAt = getDriveIndexRefreshCooldownExpiresAt("2026-06-24T11:30:00Z");
    expect(expiresAt?.toISOString()).toBe("2026-06-24T12:30:00.000Z");
  });

  it("returns null when no prior finish", () => {
    expect(getDriveIndexRefreshCooldownExpiresAt(null)).toBeNull();
  });
});

describe("folderKnowledgeText", () => {
  it("includes folder name for semantic search", () => {
    expect(folderKnowledgeText("Factures 2026")).toContain("Factures 2026");
  });
});

describe("isDriveSyncRunningStale", () => {
  const now = Date.parse("2026-06-24T12:00:00Z");

  it("treats missing updated_at as stale", () => {
    expect(isDriveSyncRunningStale(null, now)).toBe(true);
    expect(isDriveSyncRunningStale(undefined, now)).toBe(true);
  });

  it("treats old heartbeats as stale", () => {
    const staleAt = new Date(now - DRIVE_SYNC_STALE_RUNNING_MS - 1).toISOString();
    expect(isDriveSyncRunningStale(staleAt, now)).toBe(true);
  });

  it("treats recent heartbeats as active", () => {
    const freshAt = new Date(now - 60_000).toISOString();
    expect(isDriveSyncRunningStale(freshAt, now)).toBe(false);
  });
});

describe("isActiveDriveSyncRunning", () => {
  const now = Date.parse("2026-06-24T12:00:00Z");

  it("is false when status is not running", () => {
    expect(
      isActiveDriveSyncRunning({
        status: "idle",
        updatedAt: new Date(now).toISOString(),
        now,
      }),
    ).toBe(false);
  });

  it("is false when running heartbeat is stale", () => {
    const staleAt = new Date(now - DRIVE_SYNC_STALE_RUNNING_MS - 1).toISOString();
    expect(
      isActiveDriveSyncRunning({
        status: "running",
        updatedAt: staleAt,
        now,
      }),
    ).toBe(false);
  });

  it("is true for a fresh running sync", () => {
    const freshAt = new Date(now - 60_000).toISOString();
    expect(
      isActiveDriveSyncRunning({
        status: "running",
        updatedAt: freshAt,
        now,
      }),
    ).toBe(true);
  });
});

describe("isDriveListingPageExhausted", () => {
  it("is true when cursor is past the last file on a page with no next page", () => {
    expect(
      isDriveListingPageExhausted({
        listOffset: 76,
        pageFileCount: 76,
        nextPageToken: null,
      }),
    ).toBe(true);
  });

  it("is false when more files remain on the current page", () => {
    expect(
      isDriveListingPageExhausted({
        listOffset: 76,
        pageFileCount: 100,
        nextPageToken: null,
      }),
    ).toBe(false);
  });

  it("is false when another Drive page exists", () => {
    expect(
      isDriveListingPageExhausted({
        listOffset: 100,
        pageFileCount: 100,
        nextPageToken: "next-page",
      }),
    ).toBe(false);
  });
});

describe("isDriveListingFullyExhausted", () => {
  it("treats an empty Drive as complete", () => {
    expect(
      isDriveListingFullyExhausted({
        listOffset: 0,
        pageFileCount: 0,
        nextPageToken: null,
      }),
    ).toBe(true);
  });
});

describe("resolveIncrementalModifiedAfter", () => {
  it("falls back to last full sync when watermark is missing", () => {
    expect(
      resolveIncrementalModifiedAfter({
        incrementalWatermark: null,
        lastFullSyncAt: "2026-07-07T14:03:11.77Z",
      }),
    ).toBe("2026-07-07T14:03:11.77Z");
  });
});

describe("isNearlyCompleteDriveSyncCursor", () => {
  it("is true on the final page with a non-zero offset", () => {
    expect(
      isNearlyCompleteDriveSyncCursor({
        listOffset: 75,
        pageToken: null,
      }),
    ).toBe(true);
  });
});

describe("orderDriveSyncCronOrganizations", () => {
  it("prioritizes stuck and never-started orgs before active resume", () => {
    expect(
      orderDriveSyncCronOrganizations({
        nearlyCompleteOrgIds: ["almost-done"],
        activeResumeOrgIds: ["active-org"],
        staleResumeOrgIds: ["stale-org"],
        initialFull: ["new-org", "active-org"],
        dueIncremental: ["incr-org"],
        maxOrgs: 5,
      }),
    ).toEqual(["almost-done", "stale-org", "new-org", "incr-org", "active-org"]);
  });
});

describe("planDriveSyncCronBatch", () => {
  it("splits cron wall budget across org slots", () => {
    const plan = planDriveSyncCronBatch(5);
    expect(plan.perOrgRuntimeMs).toBe(56_000);
    expect(plan.perOrgMaxFiles).toBeGreaterThanOrEqual(10);
    expect(plan.perOrgMaxFiles).toBeLessThanOrEqual(75);
  });
});
