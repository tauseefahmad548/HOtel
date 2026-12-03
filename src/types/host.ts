export enum TableStatus {
  Open = 'open',
  Seated = 'seated',
  Clearing = 'clearing',
}

export enum TableShape {
  Square = 'square',
  Round = 'round',
  Booth = 'booth',
}

export enum FloorZone {
  Main = 'main',
  Patio = 'patio',
  Bar = 'bar',
}

export type ActiveNavView = 'board' | 'main' | 'patio' | 'sections' | 'ledger';

export type PartySizeFilter = 'all' | '1-2' | '3-4' | '5+';

export type SectionColorToken = 'indigo' | 'teal' | 'rose' | 'amber' | 'slate';

export interface DiningSection {
  id: string;
  name: string;
  serverName: string;
  preferredZone: FloorZone;
  colorToken: SectionColorToken;
}

export interface FloorTable {
  id: string;
  label: string;
  seats: number;
  shape: TableShape;
  zone: FloorZone;
  col: number; // 0-indexed column on grid
  row: number; // 0-indexed row on grid
  colSpan: number;
  rowSpan: number;
  status: TableStatus;
  seatedAt: number | null;
  clearingAt: number | null;
  partyName: string | null;
  partySize: number | null;
  sectionId?: string | null;
  serverName?: string;
}

export interface WaitlistEntry {
  id: string;
  partyName: string;
  partySize: number;
  phone?: string;
  notes?: string;
  addedAt: number;
  quotedMinutes: number;
  notifiedAt?: number | null;
  notifyMode?: 'twilio' | 'preview' | null;
  lastSmsMessage?: string | null;
}

export interface HostStandState {
  tables: FloorTable[];
  waitlist: WaitlistEntry[];
  sections: DiningSection[];
  autoAssignServer: boolean;
  smsTemplate: string;
}
