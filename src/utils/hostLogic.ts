import {
  DiningSection,
  FloorTable,
  FloorZone,
  HostStandState,
  PartySizeFilter,
  TableShape,
  TableStatus,
  WaitlistEntry,
} from '../types/host';

export const GRID_COLS = 12;
export const GRID_ROWS = 8;

export const DEFAULT_SMS_TEMPLATE =
  'Hi {party}, your table for {size} at Tableline is ready! Please check in at the host stand.';

export const ZONE_LABELS: Record<FloorZone, string> = {
  [FloorZone.Main]: 'Main Dining',
  [FloorZone.Patio]: 'Patio',
  [FloorZone.Bar]: 'Bar Lounge',
};

export const STATUS_LABELS: Record<TableStatus, string> = {
  [TableStatus.Open]: 'Open',
  [TableStatus.Seated]: 'Seated',
  [TableStatus.Clearing]: 'Clearing',
};

export const NEXT_TABLE_STATUS: Record<TableStatus, TableStatus> = {
  [TableStatus.Open]: TableStatus.Seated,
  [TableStatus.Seated]: TableStatus.Clearing,
  [TableStatus.Clearing]: TableStatus.Open,
};

export interface ServerSuggestion {
  serverName: string;
  sectionId: string | null;
  sectionName: string | null;
  reason: 'Assigned section' | 'Nearest table location' | 'Zone match' | 'Unassigned';
}

export function getTableSpan(seats: number, shape: TableShape): { colSpan: number; rowSpan: number } {
  if (seats >= 8) {
    return { colSpan: 2, rowSpan: 2 };
  }
  if (seats >= 5 || shape === TableShape.Booth) {
    return { colSpan: 2, rowSpan: 1 };
  }
  return { colSpan: 1, rowSpan: 1 };
}

export function canPlaceTable(
  tables: FloorTable[],
  candidate: { id?: string; col: number; row: number; colSpan: number; rowSpan: number },
  gridCols = GRID_COLS,
  gridRows = GRID_ROWS
): boolean {
  if (
    candidate.col < 0 ||
    candidate.row < 0 ||
    candidate.col + candidate.colSpan > gridCols ||
    candidate.row + candidate.rowSpan > gridRows
  ) {
    return false;
  }

  for (const existing of tables) {
    if (candidate.id && existing.id === candidate.id) continue;
    const overlapX =
      candidate.col < existing.col + existing.colSpan &&
      candidate.col + candidate.colSpan > existing.col;
    const overlapY =
      candidate.row < existing.row + existing.rowSpan &&
      candidate.row + candidate.rowSpan > existing.row;
    if (overlapX && overlapY) {
      return false;
    }
  }

  return true;
}

export function suggestServerForTable(
  table: Pick<FloorTable, 'id' | 'col' | 'row' | 'colSpan' | 'rowSpan' | 'zone' | 'sectionId' | 'serverName'>,
  sections: DiningSection[],
  allTables: FloorTable[]
): ServerSuggestion {
  if (table.sectionId) {
    const directSection = sections.find((s) => s.id === table.sectionId);
    if (directSection) {
      return {
        serverName: directSection.serverName,
        sectionId: directSection.id,
        sectionName: directSection.name,
        reason: 'Assigned section',
      };
    }
  }

  // Location-based nearest table that already belongs to a valid section
  const centerX = table.col + table.colSpan / 2;
  const centerY = table.row + table.rowSpan / 2;
  const sectionMap = new Map(sections.map((s) => [s.id, s]));

  const assignedPeers = allTables.filter(
    (other) => other.id !== table.id && other.sectionId && sectionMap.has(other.sectionId)
  );

  const sameZonePeers = assignedPeers.filter((other) => other.zone === table.zone);
  const candidatePeers = sameZonePeers.length > 0 ? sameZonePeers : assignedPeers;

  if (candidatePeers.length > 0) {
    let bestPeer = candidatePeers[0];
    let bestDist = Infinity;

    for (const peer of candidatePeers) {
      const peerCenterX = peer.col + peer.colSpan / 2;
      const peerCenterY = peer.row + peer.rowSpan / 2;
      const dist = Math.hypot(centerX - peerCenterX, centerY - peerCenterY);
      if (dist < bestDist) {
        bestDist = dist;
        bestPeer = peer;
      }
    }

    const nearestSection = bestPeer.sectionId ? sectionMap.get(bestPeer.sectionId) : undefined;
    if (nearestSection) {
      return {
        serverName: nearestSection.serverName,
        sectionId: nearestSection.id,
        sectionName: nearestSection.name,
        reason: 'Nearest table location',
      };
    }
  }

  // Zone match fallback
  const zoneSection = sections.find((s) => s.preferredZone === table.zone);
  if (zoneSection) {
    return {
      serverName: zoneSection.serverName,
      sectionId: zoneSection.id,
      sectionName: zoneSection.name,
      reason: 'Zone match',
    };
  }

  if (table.serverName) {
    return {
      serverName: table.serverName,
      sectionId: null,
      sectionName: null,
      reason: 'Unassigned',
    };
  }

  return {
    serverName: '',
    sectionId: null,
    sectionName: null,
    reason: 'Unassigned',
  };
}

export function transitionTableStatus(
  table: FloorTable,
  nextStatus: TableStatus,
  now: number,
  party?: { partyName: string; partySize: number; serverName?: string }
): FloorTable {
  if (nextStatus === TableStatus.Open) {
    return {
      ...table,
      status: TableStatus.Open,
      seatedAt: null,
      clearingAt: null,
      partyName: null,
      partySize: null,
    };
  }

  if (nextStatus === TableStatus.Seated) {
    const resolvedSize = party?.partySize ?? table.partySize ?? Math.min(table.seats, 2);
    const resolvedName = party?.partyName?.trim() || table.partyName || 'Walk-In';
    const resolvedServer =
      party?.serverName !== undefined ? party.serverName : table.serverName;
    return {
      ...table,
      status: TableStatus.Seated,
      seatedAt: table.status === TableStatus.Seated && !party ? table.seatedAt ?? now : now,
      clearingAt: null,
      partyName: resolvedName,
      partySize: resolvedSize,
      serverName: resolvedServer,
    };
  }

  // Clearing
  return {
    ...table,
    status: TableStatus.Clearing,
    seatedAt: null,
    clearingAt: now,
    partyName: null,
    partySize: null,
  };
}

export function getElapsedMs(table: FloorTable, now: number): number {
  if (table.status === TableStatus.Seated && table.seatedAt !== null) {
    return Math.max(0, now - table.seatedAt);
  }
  if (table.status === TableStatus.Clearing && table.clearingAt !== null) {
    return Math.max(0, now - table.clearingAt);
  }
  return 0;
}

export function formatElapsedTimer(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatWaitMinutes(addedAt: number, now: number): number {
  return Math.max(0, Math.floor((now - addedAt) / 60000));
}

export type SeatingPace = 'nominal' | 'turn-soon' | 'overdue';

export function getSeatingPace(elapsedMs: number): SeatingPace {
  const minutes = elapsedMs / 60000;
  if (minutes >= 90) return 'overdue';
  if (minutes >= 60) return 'turn-soon';
  return 'nominal';
}

export function filterWaitlistBySize(
  entries: WaitlistEntry[],
  filter: PartySizeFilter
): WaitlistEntry[] {
  if (filter === 'all') return entries;
  if (filter === '1-2') return entries.filter((e) => e.partySize <= 2);
  if (filter === '3-4') return entries.filter((e) => e.partySize >= 3 && e.partySize <= 4);
  return entries.filter((e) => e.partySize >= 5);
}

export function findCompatibleOpenTables(tables: FloorTable[], partySize: number): FloorTable[] {
  return tables
    .filter((t) => t.status === TableStatus.Open && t.seats >= partySize)
    .sort((a, b) => {
      const wasteA = a.seats - partySize;
      const wasteB = b.seats - partySize;
      if (wasteA !== wasteB) return wasteA - wasteB;
      return a.label.localeCompare(b.label, undefined, { numeric: true });
    });
}

export function formatSmsMessage(
  template: string,
  entry: Pick<WaitlistEntry, 'partyName' | 'partySize'>,
  readyTableLabel?: string
): string {
  const base = (template.trim() || DEFAULT_SMS_TEMPLATE)
    .replace(/\{party\}/gi, entry.partyName)
    .replace(/\{size\}/gi, String(entry.partySize))
    .replace(/\{table\}/gi, readyTableLabel || 'your table');

  if (readyTableLabel && !/\{table\}/i.test(template)) {
    return `${base} (Table ${readyTableLabel})`;
  }
  return base;
}

export function getFloorMetrics(tables: FloorTable[]) {
  let open = 0;
  let seated = 0;
  let clearing = 0;
  let totalSeats = 0;
  let seatedCovers = 0;

  for (const t of tables) {
    totalSeats += t.seats;
    if (t.status === TableStatus.Open) open += 1;
    if (t.status === TableStatus.Seated) {
      seated += 1;
      seatedCovers += t.partySize ?? t.seats;
    }
    if (t.status === TableStatus.Clearing) clearing += 1;
  }

  return {
    totalTables: tables.length,
    open,
    seated,
    clearing,
    totalSeats,
    seatedCovers,
  };
}

export function getNextTableLabel(tables: FloorTable[]): string {
  const used = new Set(tables.map((t) => t.label.toUpperCase()));
  let idx = 1;
  while (used.has(`T${idx}`)) {
    idx += 1;
  }
  return `T${idx}`;
}

export function estimateWaitMinutes(waitlist: WaitlistEntry[], partySize: number): number {
  const aheadSameOrLarger = waitlist.filter((w) => Math.abs(w.partySize - partySize) <= 2).length;
  return Math.max(10, 10 + aheadSameOrLarger * 10);
}

export function createInitialSeedState(now = Date.now()): HostStandState {
  const min = 60 * 1000;

  const sections: DiningSection[] = [
    {
      id: 'sec-1',
      name: 'Section A · Window',
      serverName: 'Maya',
      preferredZone: FloorZone.Main,
      colorToken: 'indigo',
    },
    {
      id: 'sec-2',
      name: 'Section B · Center',
      serverName: 'Julian',
      preferredZone: FloorZone.Main,
      colorToken: 'teal',
    },
    {
      id: 'sec-3',
      name: 'Patio Terrace',
      serverName: 'Elena',
      preferredZone: FloorZone.Patio,
      colorToken: 'amber',
    },
    {
      id: 'sec-4',
      name: 'Bar Lounge',
      serverName: 'Devon',
      preferredZone: FloorZone.Bar,
      colorToken: 'rose',
    },
  ];

  const tables: FloorTable[] = [
    {
      id: 'tbl-1',
      label: 'T1',
      seats: 2,
      shape: TableShape.Round,
      zone: FloorZone.Main,
      col: 1,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
      status: TableStatus.Seated,
      seatedAt: now - 28 * min - 14 * 1000,
      clearingAt: null,
      partyName: 'Alvarez',
      partySize: 2,
      sectionId: 'sec-1',
      serverName: 'Maya',
    },
    {
      id: 'tbl-2',
      label: 'T2',
      seats: 4,
      shape: TableShape.Square,
      zone: FloorZone.Main,
      col: 3,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
      status: TableStatus.Open,
      seatedAt: null,
      clearingAt: null,
      partyName: null,
      partySize: null,
      sectionId: 'sec-1',
      serverName: 'Maya',
    },
    {
      id: 'tbl-3',
      label: 'T3',
      seats: 4,
      shape: TableShape.Booth,
      zone: FloorZone.Main,
      col: 5,
      row: 1,
      colSpan: 2,
      rowSpan: 1,
      status: TableStatus.Seated,
      seatedAt: now - 64 * min - 40 * 1000,
      clearingAt: null,
      partyName: 'Chen',
      partySize: 4,
      sectionId: 'sec-2',
      serverName: 'Julian',
    },
    {
      id: 'tbl-4',
      label: 'T4',
      seats: 6,
      shape: TableShape.Booth,
      zone: FloorZone.Main,
      col: 1,
      row: 3,
      colSpan: 2,
      rowSpan: 1,
      status: TableStatus.Seated,
      seatedAt: now - 93 * min - 12 * 1000,
      clearingAt: null,
      partyName: 'Kowalski',
      partySize: 5,
      sectionId: 'sec-1',
      serverName: 'Maya',
    },
    {
      id: 'tbl-5',
      label: 'T5',
      seats: 4,
      shape: TableShape.Square,
      zone: FloorZone.Main,
      col: 4,
      row: 3,
      colSpan: 1,
      rowSpan: 1,
      status: TableStatus.Clearing,
      seatedAt: null,
      clearingAt: now - 3 * min - 20 * 1000,
      partyName: null,
      partySize: null,
      sectionId: 'sec-2',
      serverName: 'Julian',
    },
    {
      id: 'tbl-6',
      label: 'T6',
      seats: 8,
      shape: TableShape.Square,
      zone: FloorZone.Main,
      col: 5,
      row: 4,
      colSpan: 2,
      rowSpan: 2,
      status: TableStatus.Seated,
      seatedAt: now - 19 * min - 5 * 1000,
      clearingAt: null,
      partyName: 'Okafor',
      partySize: 7,
      sectionId: 'sec-2',
      serverName: 'Julian',
    },
    {
      id: 'tbl-7',
      label: 'T7',
      seats: 2,
      shape: TableShape.Round,
      zone: FloorZone.Bar,
      col: 1,
      row: 6,
      colSpan: 1,
      rowSpan: 1,
      status: TableStatus.Open,
      seatedAt: null,
      clearingAt: null,
      partyName: null,
      partySize: null,
      sectionId: 'sec-4',
      serverName: 'Devon',
    },
    {
      id: 'tbl-8',
      label: 'T8',
      seats: 2,
      shape: TableShape.Round,
      zone: FloorZone.Bar,
      col: 3,
      row: 6,
      colSpan: 1,
      rowSpan: 1,
      status: TableStatus.Seated,
      seatedAt: now - 11 * min - 45 * 1000,
      clearingAt: null,
      partyName: 'Brooks',
      partySize: 2,
      sectionId: 'sec-4',
      serverName: 'Devon',
    },
    {
      id: 'tbl-9',
      label: 'P1',
      seats: 4,
      shape: TableShape.Round,
      zone: FloorZone.Patio,
      col: 9,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
      status: TableStatus.Open,
      seatedAt: null,
      clearingAt: null,
      partyName: null,
      partySize: null,
      sectionId: 'sec-3',
      serverName: 'Elena',
    },
    {
      id: 'tbl-10',
      label: 'P2',
      seats: 6,
      shape: TableShape.Booth,
      zone: FloorZone.Patio,
      col: 9,
      row: 3,
      colSpan: 2,
      rowSpan: 1,
      status: TableStatus.Seated,
      seatedAt: now - 41 * min - 8 * 1000,
      clearingAt: null,
      partyName: 'Sato',
      partySize: 6,
      sectionId: 'sec-3',
      serverName: 'Elena',
    },
  ];

  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-1',
      partyName: 'Patel',
      partySize: 4,
      phone: '555-234-0148',
      notes: 'Main room preferred',
      addedAt: now - 18 * min,
      quotedMinutes: 20,
      notifiedAt: null,
      notifyMode: null,
      lastSmsMessage: null,
    },
    {
      id: 'wl-2',
      partyName: 'Mercer',
      partySize: 2,
      phone: '555-234-0192',
      notes: 'High-top OK',
      addedAt: now - 11 * min,
      quotedMinutes: 15,
      notifiedAt: null,
      notifyMode: null,
      lastSmsMessage: null,
    },
    {
      id: 'wl-3',
      partyName: 'Delgado',
      partySize: 6,
      phone: '555-234-0174',
      notes: 'Celebrating birthday',
      addedAt: now - 6 * min,
      quotedMinutes: 30,
      notifiedAt: null,
      notifyMode: null,
      lastSmsMessage: null,
    },
  ];

  return {
    tables,
    waitlist,
    sections,
    autoAssignServer: true,
    smsTemplate: DEFAULT_SMS_TEMPLATE,
  };
}
