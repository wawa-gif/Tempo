import type { CalendarBlockItem } from '@/types/domain';

export interface PositionedBlock {
  item: CalendarBlockItem;
  column: number;
  totalColumns: number;
}

/**
 * Sweep-line connected-component overlap layout.
 * Packs overlapping sessions side-by-side cleanly with equal column widths.
 */
export function layoutOverlappingBlocks(items: CalendarBlockItem[]): PositionedBlock[] {
  const timed = items
    .filter((i) => !i.isAllDay && i.end.getTime() > i.start.getTime())
    .sort((a, b) => {
      const startDiff = a.start.getTime() - b.start.getTime();
      if (startDiff !== 0) return startDiff;
      return b.end.getTime() - a.end.getTime();
    });

  if (timed.length === 0) return [];

  const result: PositionedBlock[] = [];
  let cluster: CalendarBlockItem[] = [];
  let clusterEnd = 0;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const assigned: { item: CalendarBlockItem; column: number }[] = [];

    for (const item of cluster) {
      const startMs = item.start.getTime();
      let placedCol = -1;
      for (let c = 0; c < colEnds.length; c++) {
        if ((colEnds[c] ?? 0) <= startMs) {
          placedCol = c;
          break;
        }
      }
      if (placedCol === -1) {
        placedCol = colEnds.length;
        colEnds.push(item.end.getTime());
      } else {
        colEnds[placedCol] = item.end.getTime();
      }
      assigned.push({ item, column: placedCol });
    }

    const totalColumns = Math.max(1, colEnds.length);
    for (const entry of assigned) {
      result.push({
        item: entry.item,
        column: entry.column,
        totalColumns,
      });
    }
    cluster = [];
    clusterEnd = 0;
  };

  for (const item of timed) {
    if (cluster.length > 0 && item.start.getTime() >= clusterEnd) {
      flushCluster();
    }
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end.getTime());
  }
  flushCluster();

  return result;
}
