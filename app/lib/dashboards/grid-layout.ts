import {
  DASHBOARD_GRID_COLUMNS,
  DASHBOARD_GRID_ROW_PX,
} from "@/lib/dashboards/constants";
import type { GridPosition } from "@/lib/dashboards/types";

export const DASHBOARD_WIDGET_MIN_COLUMN_SPAN = 2;
export const DASHBOARD_WIDGET_MIN_ROW_SPAN = 2;

export type GridMetrics = {
  padding: number;
  columnGap: number;
  rowGap: number;
  columnWidth: number;
  rowHeight: number;
  columns: number;
};

export function gridRectsOverlap(a: GridPosition, b: GridPosition): boolean {
  return !(
    a.column + a.columnSpan <= b.column ||
    b.column + b.columnSpan <= a.column ||
    a.row + a.rowSpan <= b.row ||
    b.row + b.rowSpan <= a.row
  );
}

export function clampGridPosition(position: GridPosition): GridPosition {
  const columnSpan = Math.min(
    Math.max(DASHBOARD_WIDGET_MIN_COLUMN_SPAN, position.columnSpan),
    DASHBOARD_GRID_COLUMNS,
  );
  const rowSpan = Math.max(DASHBOARD_WIDGET_MIN_ROW_SPAN, position.rowSpan);
  const column = Math.min(
    Math.max(0, position.column),
    DASHBOARD_GRID_COLUMNS - columnSpan,
  );
  const row = Math.max(0, position.row);
  return { column, columnSpan, row, rowSpan };
}

/** Read live CSS grid metrics from the canvas element. */
export function readCanvasGridMetrics(canvas: HTMLElement): GridMetrics {
  const styles = getComputedStyle(canvas);
  const padding = Number.parseFloat(styles.paddingLeft) || 8;
  const columnGap = Number.parseFloat(styles.columnGap) || 12;
  const rowGap = Number.parseFloat(styles.rowGap) || columnGap;
  const columns = DASHBOARD_GRID_COLUMNS;
  const innerWidth = Math.max(0, canvas.clientWidth - padding * 2);
  const columnWidth = (innerWidth - columnGap * (columns - 1)) / columns;
  return {
    padding,
    columnGap,
    rowGap,
    columnWidth: Math.max(1, columnWidth),
    rowHeight: DASHBOARD_GRID_ROW_PX,
    columns,
  };
}

export function clientPointToGridCell(
  clientX: number,
  clientY: number,
  canvas: HTMLElement,
  metrics: GridMetrics,
): { column: number; row: number } {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left - metrics.padding;
  const y = clientY - rect.top - metrics.padding;
  const strideX = metrics.columnWidth + metrics.columnGap;
  const strideY = metrics.rowHeight + metrics.rowGap;
  const column = Math.floor(x / strideX);
  const row = Math.floor(y / strideY);
  return {
    column: Math.min(Math.max(0, column), metrics.columns - 1),
    row: Math.max(0, row),
  };
}

/**
 * Keep `fixedId` where it is. Re-place every other widget top-to-bottom,
 * pushing each down past already-committed rects until nothing overlaps.
 */
export function resolvePushDownCollisions(
  positions: Map<string, GridPosition>,
  fixedId: string,
): void {
  const fixed = positions.get(fixedId);
  if (!fixed) return;

  const committed = new Map<string, GridPosition>([[fixedId, fixed]]);

  const others = [...positions.keys()]
    .filter((id) => id !== fixedId)
    .sort((a, b) => {
      const pa = positions.get(a)!;
      const pb = positions.get(b)!;
      return pa.row - pb.row || pa.column - pb.column;
    });

  for (const id of others) {
    let pos = { ...positions.get(id)! };
    let guard = 0;
    let overlaps = true;

    while (overlaps && guard++ < 500) {
      overlaps = false;
      for (const other of committed.values()) {
        if (gridRectsOverlap(pos, other)) {
          pos = clampGridPosition({
            ...pos,
            row: other.row + other.rowSpan,
          });
          overlaps = true;
          break;
        }
      }
    }

    committed.set(id, pos);
  }

  for (const [id, position] of committed) {
    positions.set(id, position);
  }
}

function applyPositionWithPushDown<
  T extends { id: string; gridPosition: GridPosition },
>(widgets: T[], widgetId: string, nextPosition: GridPosition): T[] {
  const positions = new Map(
    widgets.map((widget) => [widget.id, widget.gridPosition] as const),
  );
  if (!positions.has(widgetId)) {
    return widgets;
  }

  positions.set(widgetId, clampGridPosition(nextPosition));
  resolvePushDownCollisions(positions, widgetId);

  return widgets.map((widget) => {
    const position = positions.get(widget.id);
    if (!position) return widget;
    if (
      position.column === widget.gridPosition.column &&
      position.columnSpan === widget.gridPosition.columnSpan &&
      position.row === widget.gridPosition.row &&
      position.rowSpan === widget.gridPosition.rowSpan
    ) {
      return widget;
    }
    return { ...widget, gridPosition: position };
  });
}

/** Preview / commit helper: place one widget and push collisions down. */
export function previewWidgetPosition<
  T extends { id: string; gridPosition: GridPosition },
>(widgets: T[], widgetId: string, position: GridPosition): T[] {
  return applyPositionWithPushDown(widgets, widgetId, position);
}

/**
 * Place `movingId` at (column, row). Overlapping widgets are pushed down
 * on the canvas (cascading) so the layout stays overlap-free.
 */
export function moveWidgetOnGrid<
  T extends { id: string; gridPosition: GridPosition },
>(
  widgets: T[],
  movingId: string,
  column: number,
  row: number,
): T[] {
  const moving = widgets.find((widget) => widget.id === movingId);
  if (!moving) return widgets;

  const nextPosition = clampGridPosition({
    ...moving.gridPosition,
    column,
    row,
  });

  if (
    nextPosition.column === moving.gridPosition.column &&
    nextPosition.row === moving.gridPosition.row
  ) {
    return widgets;
  }

  return applyPositionWithPushDown(widgets, movingId, nextPosition);
}

/**
 * Resize widget from its top-left anchor. Overlapping widgets are pushed
 * down so the resized widget can grow into occupied space.
 */
export function resizeWidgetOnGrid<
  T extends { id: string; gridPosition: GridPosition },
>(
  widgets: T[],
  widgetId: string,
  columnSpan: number,
  rowSpan: number,
): T[] {
  const target = widgets.find((widget) => widget.id === widgetId);
  if (!target) return widgets;

  const nextPosition = clampGridPosition({
    ...target.gridPosition,
    columnSpan,
    rowSpan,
  });

  if (
    nextPosition.columnSpan === target.gridPosition.columnSpan &&
    nextPosition.rowSpan === target.gridPosition.rowSpan
  ) {
    return widgets;
  }

  return applyPositionWithPushDown(widgets, widgetId, nextPosition);
}
