import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SMS_TEMPLATE,
  canPlaceTable,
  createInitialSeedState,
  filterWaitlistBySize,
  findCompatibleOpenTables,
  formatElapsedTimer,
  formatSmsMessage,
  getFloorMetrics,
  getNextTableLabel,
  getSeatingPace,
  getTableSpan,
  suggestServerForTable,
  transitionTableStatus,
} from './hostLogic';
import { normalizePhoneForSms } from '../services/smsProvider';
import { FloorZone, TableShape, TableStatus } from '../types/host';

test('getTableSpan returns grid footprint by seat count and shape', () => {
  assert.deepEqual(getTableSpan(2, TableShape.Round), { colSpan: 1, rowSpan: 1 });
  assert.deepEqual(getTableSpan(4, TableShape.Square), { colSpan: 1, rowSpan: 1 });
  assert.deepEqual(getTableSpan(4, TableShape.Booth), { colSpan: 2, rowSpan: 1 });
  assert.deepEqual(getTableSpan(6, TableShape.Square), { colSpan: 2, rowSpan: 1 });
  assert.deepEqual(getTableSpan(8, TableShape.Square), { colSpan: 2, rowSpan: 2 });
});

test('canPlaceTable enforces grid bounds and non-overlapping footprints', () => {
  const now = 1_700_000_000_000;
  const { tables } = createInitialSeedState(now);

  assert.equal(canPlaceTable(tables, { col: 1, row: 1, colSpan: 1, rowSpan: 1 }), false);
  assert.equal(canPlaceTable(tables, { col: 4, row: 1, colSpan: 2, rowSpan: 1 }), false);
  assert.equal(canPlaceTable(tables, { col: 0, row: 0, colSpan: 1, rowSpan: 1 }), true);
  assert.equal(canPlaceTable(tables, { col: 11, row: 0, colSpan: 2, rowSpan: 1 }), false);
  assert.equal(canPlaceTable(tables, { col: -1, row: 0, colSpan: 1, rowSpan: 1 }), false);
  assert.equal(canPlaceTable(tables, { id: 'tbl-1', col: 1, row: 1, colSpan: 1, rowSpan: 1 }), true);
});

test('transitionTableStatus updates timestamps, party assignment, and assigned server cleanly', () => {
  const now = 1_700_000_000_000;
  const openTable = {
    id: 't-open',
    label: 'T9',
    seats: 4,
    shape: TableShape.Square,
    zone: FloorZone.Main,
    col: 0,
    row: 0,
    colSpan: 1,
    rowSpan: 1,
    status: TableStatus.Open,
    seatedAt: null,
    clearingAt: null,
    partyName: null,
    partySize: null,
    sectionId: 'sec-1',
    serverName: 'Maya',
  };

  const seated = transitionTableStatus(openTable, TableStatus.Seated, now, {
    partyName: 'Nguyen',
    partySize: 4,
    serverName: 'Julian',
  });
  assert.equal(seated.status, TableStatus.Seated);
  assert.equal(seated.seatedAt, now);
  assert.equal(seated.partyName, 'Nguyen');
  assert.equal(seated.partySize, 4);
  assert.equal(seated.serverName, 'Julian');

  const clearing = transitionTableStatus(seated, TableStatus.Clearing, now + 5000);
  assert.equal(clearing.status, TableStatus.Clearing);
  assert.equal(clearing.seatedAt, null);
  assert.equal(clearing.clearingAt, now + 5000);
  assert.equal(clearing.partyName, null);

  const reopened = transitionTableStatus(clearing, TableStatus.Open, now + 10000);
  assert.equal(reopened.status, TableStatus.Open);
  assert.equal(reopened.clearingAt, null);
  assert.equal(reopened.seatedAt, null);
});

test('suggestServerForTable resolves direct section and nearest location-based server', () => {
  const { tables, sections } = createInitialSeedState(1_700_000_000_000);

  // Direct section on T3 -> Julian (sec-2)
  const t3 = tables.find((t) => t.label === 'T3')!;
  const direct = suggestServerForTable(t3, sections, tables);
  assert.equal(direct.serverName, 'Julian');
  assert.equal(direct.reason, 'Assigned section');

  // Unassigned new table near T1/T2 (col 2, row 1, Main Dining) -> Maya (sec-1) by location
  const nearWindow = suggestServerForTable(
    {
      id: 'new-1',
      col: 2,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
      zone: FloorZone.Main,
      sectionId: null,
      serverName: undefined,
    },
    sections,
    tables
  );
  assert.equal(nearWindow.serverName, 'Maya');
  assert.equal(nearWindow.reason, 'Nearest table location');

  // Unassigned new table on Patio -> Elena (sec-3)
  const patioSpot = suggestServerForTable(
    {
      id: 'new-2',
      col: 10,
      row: 2,
      colSpan: 1,
      rowSpan: 1,
      zone: FloorZone.Patio,
      sectionId: null,
      serverName: undefined,
    },
    sections,
    tables
  );
  assert.equal(patioSpot.serverName, 'Elena');
});

test('formatElapsedTimer and getSeatingPace format durations accurately', () => {
  assert.equal(formatElapsedTimer(0), '00:00');
  assert.equal(formatElapsedTimer(65_000), '01:05');
  assert.equal(formatElapsedTimer(3_661_000), '1:01:01');

  assert.equal(getSeatingPace(25 * 60_000), 'nominal');
  assert.equal(getSeatingPace(60 * 60_000), 'turn-soon');
  assert.equal(getSeatingPace(90 * 60_000), 'overdue');
});

test('filterWaitlistBySize and findCompatibleOpenTables work accurately', () => {
  const now = 1_700_000_000_000;
  const state = createInitialSeedState(now);

  assert.equal(filterWaitlistBySize(state.waitlist, 'all').length, 3);
  assert.deepEqual(
    filterWaitlistBySize(state.waitlist, '1-2').map((w) => w.partyName),
    ['Mercer']
  );
  assert.deepEqual(
    filterWaitlistBySize(state.waitlist, '3-4').map((w) => w.partyName),
    ['Patel']
  );
  assert.deepEqual(
    filterWaitlistBySize(state.waitlist, '5+').map((w) => w.partyName),
    ['Delgado']
  );

  const forPartyOf2 = findCompatibleOpenTables(state.tables, 2);
  assert.equal(forPartyOf2[0].label, 'T7');

  const forPartyOf4 = findCompatibleOpenTables(state.tables, 4);
  assert.deepEqual(
    forPartyOf4.map((t) => t.label),
    ['P1', 'T2']
  );

  const forPartyOf6 = findCompatibleOpenTables(state.tables, 6);
  assert.equal(forPartyOf6.length, 0);
});

test('getFloorMetrics and getNextTableLabel compute counts and next label', () => {
  const state = createInitialSeedState(1_700_000_000_000);
  const metrics = getFloorMetrics(state.tables);
  assert.equal(metrics.totalTables, 10);
  assert.equal(metrics.open, 3);
  assert.equal(metrics.seated, 6);
  assert.equal(metrics.clearing, 1);

  assert.equal(getNextTableLabel(state.tables), 'T9');
});

test('SMS formatting and phone normalization validate and interpolate properly', () => {
  assert.equal(normalizePhoneForSms('555-234-0148'), '+15552340148');
  assert.equal(normalizePhoneForSms('+44 7911 123456'), '+447911123456');
  assert.equal(normalizePhoneForSms('123'), null);
  assert.equal(normalizePhoneForSms(''), null);

  const formatted = formatSmsMessage(
    DEFAULT_SMS_TEMPLATE,
    { partyName: 'Patel', partySize: 4 },
    'T2'
  );
  assert.equal(
    formatted,
    'Hi Patel, your table for 4 at Tableline is ready! Please check in at the host stand. (Table T2)'
  );
});
