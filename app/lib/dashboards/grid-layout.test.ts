import { describe, expect, it } from "vitest";

import {
  clampGridPosition,
  gridRectsOverlap,
  moveWidgetOnGrid,
  previewWidgetPosition,
  resizeWidgetOnGrid,
} from "@/lib/dashboards/grid-layout";

describe("gridRectsOverlap", () => {
  it("detects overlap and adjacency", () => {
    expect(
      gridRectsOverlap(
        { column: 0, columnSpan: 6, row: 0, rowSpan: 4 },
        { column: 5, columnSpan: 6, row: 0, rowSpan: 4 },
      ),
    ).toBe(true);
    expect(
      gridRectsOverlap(
        { column: 0, columnSpan: 6, row: 0, rowSpan: 4 },
        { column: 6, columnSpan: 6, row: 0, rowSpan: 4 },
      ),
    ).toBe(false);
  });
});

describe("clampGridPosition", () => {
  it("keeps widget inside 12 columns with min spans", () => {
    expect(
      clampGridPosition({ column: 10, columnSpan: 6, row: -2, rowSpan: 1 }),
    ).toEqual({ column: 6, columnSpan: 6, row: 0, rowSpan: 2 });
  });
});

describe("moveWidgetOnGrid", () => {
  it("moves onto another widget and pushes it down", () => {
    const widgets = [
      {
        id: "a",
        gridPosition: { column: 0, columnSpan: 6, row: 0, rowSpan: 4 },
      },
      {
        id: "b",
        gridPosition: { column: 6, columnSpan: 6, row: 0, rowSpan: 4 },
      },
    ];

    const next = moveWidgetOnGrid(widgets, "a", 6, 0);
    expect(next.find((w) => w.id === "a")?.gridPosition).toEqual({
      column: 6,
      columnSpan: 6,
      row: 0,
      rowSpan: 4,
    });
    expect(next.find((w) => w.id === "b")?.gridPosition).toEqual({
      column: 6,
      columnSpan: 6,
      row: 4,
      rowSpan: 4,
    });
  });

  it("moves into empty space without changing others", () => {
    const widgets = [
      {
        id: "a",
        gridPosition: { column: 0, columnSpan: 6, row: 0, rowSpan: 4 },
      },
      {
        id: "b",
        gridPosition: { column: 6, columnSpan: 6, row: 0, rowSpan: 4 },
      },
    ];
    const next = moveWidgetOnGrid(widgets, "a", 0, 4);
    expect(next.find((w) => w.id === "a")?.gridPosition).toEqual({
      column: 0,
      columnSpan: 6,
      row: 4,
      rowSpan: 4,
    });
    expect(next.find((w) => w.id === "b")?.gridPosition.column).toBe(6);
    expect(next.find((w) => w.id === "b")?.gridPosition.row).toBe(0);
  });

  it("cascades push-down through multiple widgets", () => {
    const widgets = [
      {
        id: "a",
        gridPosition: { column: 0, columnSpan: 12, row: 0, rowSpan: 2 },
      },
      {
        id: "b",
        gridPosition: { column: 0, columnSpan: 12, row: 2, rowSpan: 2 },
      },
      {
        id: "c",
        gridPosition: { column: 0, columnSpan: 12, row: 4, rowSpan: 2 },
      },
    ];
    const next = moveWidgetOnGrid(widgets, "a", 0, 2);
    expect(next.find((w) => w.id === "a")?.gridPosition.row).toBe(2);
    expect(next.find((w) => w.id === "b")?.gridPosition.row).toBe(4);
    expect(next.find((w) => w.id === "c")?.gridPosition.row).toBe(6);
  });
});

describe("resizeWidgetOnGrid", () => {
  it("grows into free space", () => {
    const widgets = [
      {
        id: "a",
        gridPosition: { column: 0, columnSpan: 4, row: 0, rowSpan: 4 },
      },
      {
        id: "b",
        gridPosition: { column: 6, columnSpan: 4, row: 0, rowSpan: 4 },
      },
    ];
    const grown = resizeWidgetOnGrid(widgets, "a", 6, 5);
    expect(grown.find((w) => w.id === "a")?.gridPosition).toEqual({
      column: 0,
      columnSpan: 6,
      row: 0,
      rowSpan: 5,
    });
    expect(grown.find((w) => w.id === "b")?.gridPosition.row).toBe(0);
  });

  it("grows over another widget and pushes it down", () => {
    const widgets = [
      {
        id: "a",
        gridPosition: { column: 0, columnSpan: 4, row: 0, rowSpan: 4 },
      },
      {
        id: "b",
        gridPosition: { column: 4, columnSpan: 4, row: 0, rowSpan: 4 },
      },
    ];
    const grown = resizeWidgetOnGrid(widgets, "a", 8, 4);
    expect(grown.find((w) => w.id === "a")?.gridPosition).toEqual({
      column: 0,
      columnSpan: 8,
      row: 0,
      rowSpan: 4,
    });
    expect(grown.find((w) => w.id === "b")?.gridPosition).toEqual({
      column: 4,
      columnSpan: 4,
      row: 4,
      rowSpan: 4,
    });
  });
});

describe("previewWidgetPosition", () => {
  it("previews with push-down collisions", () => {
    const widgets = [
      {
        id: "a",
        gridPosition: { column: 0, columnSpan: 6, row: 0, rowSpan: 4 },
      },
      {
        id: "b",
        gridPosition: { column: 6, columnSpan: 6, row: 0, rowSpan: 4 },
      },
    ];
    const next = previewWidgetPosition(widgets, "a", {
      column: 6,
      columnSpan: 6,
      row: 0,
      rowSpan: 4,
    });
    expect(next.find((w) => w.id === "b")?.gridPosition.row).toBe(4);
  });
});
