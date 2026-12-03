import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Check, Move, RefreshCw, Trash2, Utensils } from 'lucide-react';
import {
  DiningSection,
  FloorTable,
  FloorZone,
  TableShape,
  TableStatus,
} from '../types/host';
import {
  ZONE_LABELS,
  formatElapsedTimer,
  getElapsedMs,
  getNextTableLabel,
  getSeatingPace,
  suggestServerForTable,
} from '../utils/hostLogic';

interface TableInspectorProps {
  isEditMode: boolean;
  selectedTable: FloorTable | null;
  pendingCell: { col: number; row: number } | null;
  movingTableId: string | null;
  allTables: FloorTable[];
  sections: DiningSection[];
  autoAssignServer: boolean;
  now: number;
  layoutError: string | null;
  onClearError: () => void;
  onChangeTableStatus: (
    tableId: string,
    status: TableStatus,
    party?: { partyName: string; partySize: number; serverName?: string }
  ) => void;
  onCycleTableStatus: (tableId: string) => void;
  onPlaceNewTable: (input: {
    label: string;
    seats: number;
    shape: TableShape;
    zone: FloorZone;
    col: number;
    row: number;
    sectionId: string | null;
  }) => void;
  onUpdateTableMeta: (
    tableId: string,
    updates: {
      label: string;
      seats: number;
      shape: TableShape;
      zone: FloorZone;
      sectionId: string | null;
    }
  ) => void;
  onStartMoveTable: (tableId: string | null) => void;
  onDeleteTable: (tableId: string) => void;
  onCancelPendingCell: () => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export function TableInspector({
  isEditMode,
  selectedTable,
  pendingCell,
  movingTableId,
  allTables,
  sections,
  autoAssignServer,
  now,
  layoutError,
  onClearError,
  onChangeTableStatus,
  onCycleTableStatus,
  onPlaceNewTable,
  onUpdateTableMeta,
  onStartMoveTable,
  onDeleteTable,
  onCancelPendingCell,
}: TableInspectorProps) {
  const [partyNameInput, setPartyNameInput] = useState('');
  const [partySizeInput, setPartySizeInput] = useState(2);
  const [serverInput, setServerInput] = useState('');

  // Place/Edit table form state
  const [tableLabel, setTableLabel] = useState('');
  const [tableSeats, setTableSeats] = useState(4);
  const [tableShape, setTableShape] = useState<TableShape>(TableShape.Square);
  const [tableZone, setTableZone] = useState<FloorZone>(FloorZone.Main);
  const [tableSectionId, setTableSectionId] = useState<string>('');

  useEffect(() => {
    if (selectedTable) {
      const suggestion = suggestServerForTable(selectedTable, sections, allTables);
      setPartyNameInput(selectedTable.partyName ?? '');
      setPartySizeInput(selectedTable.partySize ?? Math.min(selectedTable.seats, 2));
      setServerInput(selectedTable.serverName || suggestion.serverName);
      setTableLabel(selectedTable.label);
      setTableSeats(selectedTable.seats);
      setTableShape(selectedTable.shape);
      setTableZone(selectedTable.zone);
      setTableSectionId(selectedTable.sectionId ?? '');
    }
  }, [selectedTable, sections, allTables]);

  useEffect(() => {
    if (pendingCell) {
      setTableLabel(getNextTableLabel(allTables));
      setTableSeats(4);
      setTableShape(TableShape.Square);
      setTableZone(pendingCell.col >= 8 ? FloorZone.Patio : FloorZone.Main);
      setTableSectionId('');
    }
  }, [pendingCell, allTables]);

  if (isEditMode) {
    if (pendingCell) {
      const pendingSuggestion = suggestServerForTable(
        {
          id: 'pending',
          col: pendingCell.col,
          row: pendingCell.row,
          colSpan: 1,
          rowSpan: 1,
          zone: tableZone,
          sectionId: tableSectionId || null,
          serverName: undefined,
        },
        sections,
        allTables
      );

      const handlePlaceSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onPlaceNewTable({
          label: tableLabel.trim() || getNextTableLabel(allTables),
          seats: tableSeats,
          shape: tableShape,
          zone: tableZone,
          col: pendingCell.col,
          row: pendingCell.row,
          sectionId: tableSectionId || null,
        });
      };

      return (
        <section
          aria-label="Place new table"
          className="rounded-xl border border-slate-200 bg-white p-4"
        >
          <form onSubmit={handlePlaceSubmit} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Place Table at Cell {COL_LABELS[pendingCell.col]}
                  {pendingCell.row + 1}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure seating capacity, silhouette, zone, and section assignment.
                  {pendingSuggestion.serverName
                    ? ` Suggested server: ${pendingSuggestion.serverName} (${pendingSuggestion.reason}).`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onCancelPendingCell}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>

            {layoutError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {layoutError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div>
                <label htmlFor="new-table-label" className="mb-1 block text-xs font-medium text-slate-700">
                  Table Label
                </label>
                <input
                  id="new-table-label"
                  type="text"
                  maxLength={8}
                  value={tableLabel}
                  onChange={(e) => {
                    onClearError();
                    setTableLabel(e.target.value);
                  }}
                  placeholder="T11"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-table-seats" className="mb-1 block text-xs font-medium text-slate-700">
                  Seats
                </label>
                <select
                  id="new-table-seats"
                  value={tableSeats}
                  onChange={(e) => {
                    onClearError();
                    setTableSeats(Number(e.target.value));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={2}>2 Seats</option>
                  <option value={4}>4 Seats</option>
                  <option value={6}>6 Seats</option>
                  <option value={8}>8 Seats</option>
                </select>
              </div>

              <div>
                <label htmlFor="new-table-shape" className="mb-1 block text-xs font-medium text-slate-700">
                  Shape
                </label>
                <select
                  id="new-table-shape"
                  value={tableShape}
                  onChange={(e) => {
                    onClearError();
                    setTableShape(e.target.value as TableShape);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={TableShape.Square}>Square</option>
                  <option value={TableShape.Round}>Round</option>
                  <option value={TableShape.Booth}>Booth</option>
                </select>
              </div>

              <div>
                <label htmlFor="new-table-zone" className="mb-1 block text-xs font-medium text-slate-700">
                  Zone
                </label>
                <select
                  id="new-table-zone"
                  value={tableZone}
                  onChange={(e) => setTableZone(e.target.value as FloorZone)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={FloorZone.Main}>Main Dining</option>
                  <option value={FloorZone.Patio}>Patio</option>
                  <option value={FloorZone.Bar}>Bar Lounge</option>
                </select>
              </div>

              <div>
                <label htmlFor="new-table-section" className="mb-1 block text-xs font-medium text-slate-700">
                  Section
                </label>
                <select
                  id="new-table-section"
                  value={tableSectionId}
                  onChange={(e) => setTableSectionId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Auto by Location</option>
                  {sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name} ({sec.serverName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  Place Table
                </button>
              </div>
            </div>
          </form>
        </section>
      );
    }

    if (selectedTable) {
      const handleSaveMeta = (e: React.FormEvent) => {
        e.preventDefault();
        onUpdateTableMeta(selectedTable.id, {
          label: tableLabel.trim() || selectedTable.label,
          seats: tableSeats,
          shape: tableShape,
          zone: tableZone,
          sectionId: tableSectionId || null,
        });
      };

      const isMoving = movingTableId === selectedTable.id;

      return (
        <section
          aria-label={`Edit table ${selectedTable.label}`}
          className="rounded-xl border border-slate-200 bg-white p-4"
        >
          <form onSubmit={handleSaveMeta} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm">
                <h2 className="font-display font-semibold text-slate-900">
                  Editing {selectedTable.label}
                </h2>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono text-xs text-slate-500">
                  Cell {COL_LABELS[selectedTable.col]}
                  {selectedTable.row + 1}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartMoveTable(isMoving ? null : selectedTable.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isMoving
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Move className="h-3.5 w-3.5" aria-hidden="true" />
                  {isMoving ? 'Click destination cell...' : 'Move Table'}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTable(selectedTable.id)}
                  aria-label={`Remove table ${selectedTable.label}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>
            </div>

            {layoutError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {layoutError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div>
                <label htmlFor="edit-table-label" className="mb-1 block text-xs font-medium text-slate-700">
                  Table Label
                </label>
                <input
                  id="edit-table-label"
                  type="text"
                  maxLength={8}
                  value={tableLabel}
                  onChange={(e) => {
                    onClearError();
                    setTableLabel(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="edit-table-seats" className="mb-1 block text-xs font-medium text-slate-700">
                  Seats
                </label>
                <select
                  id="edit-table-seats"
                  value={tableSeats}
                  onChange={(e) => {
                    onClearError();
                    setTableSeats(Number(e.target.value));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={2}>2 Seats</option>
                  <option value={4}>4 Seats</option>
                  <option value={6}>6 Seats</option>
                  <option value={8}>8 Seats</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-table-shape" className="mb-1 block text-xs font-medium text-slate-700">
                  Shape
                </label>
                <select
                  id="edit-table-shape"
                  value={tableShape}
                  onChange={(e) => {
                    onClearError();
                    setTableShape(e.target.value as TableShape);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={TableShape.Square}>Square</option>
                  <option value={TableShape.Round}>Round</option>
                  <option value={TableShape.Booth}>Booth</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-table-zone" className="mb-1 block text-xs font-medium text-slate-700">
                  Zone
                </label>
                <select
                  id="edit-table-zone"
                  value={tableZone}
                  onChange={(e) => setTableZone(e.target.value as FloorZone)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={FloorZone.Main}>Main Dining</option>
                  <option value={FloorZone.Patio}>Patio</option>
                  <option value={FloorZone.Bar}>Bar Lounge</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-table-section" className="mb-1 block text-xs font-medium text-slate-700">
                  Section
                </label>
                <select
                  id="edit-table-section"
                  value={tableSectionId}
                  onChange={(e) => setTableSectionId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="">Auto by Location</option>
                  {sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {sec.name} ({sec.serverName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Save Table
                </button>
              </div>
            </div>
          </form>
        </section>
      );
    }

    return (
      <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        Click any empty <span className="font-mono text-xs">+</span> cell on the floor grid to place a new table, or select an existing table to move, resize, assign a section, or remove it.
      </section>
    );
  }

  // Service Mode Inspector
  if (!selectedTable) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        Select any table on the floor grid to toggle its state (Open, Seated, Clearing), seat a walk-in party, or inspect elapsed seating time.
      </section>
    );
  }

  const elapsedMs = getElapsedMs(selectedTable, now);
  const pace = selectedTable.status === TableStatus.Seated ? getSeatingPace(elapsedMs) : 'nominal';
  const serverSuggestion = suggestServerForTable(selectedTable, sections, allTables);
  const activeServer = selectedTable.serverName || serverSuggestion.serverName;

  const handleSeatWithParty = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedServer =
      serverInput.trim() ||
      (autoAssignServer ? serverSuggestion.serverName : undefined);
    onChangeTableStatus(selectedTable.id, TableStatus.Seated, {
      partyName: partyNameInput.trim() || 'Walk-In',
      partySize: Math.max(1, partySizeInput),
      serverName: resolvedServer,
    });
  };

  const uniqueServers = Array.from(
    new Set(sections.map((s) => s.serverName).filter(Boolean))
  );

  return (
    <section
      aria-label={`Selected table ${selectedTable.label}`}
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              Table {selectedTable.label}
            </h2>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-xs text-slate-600">
              {selectedTable.seats} seats · {ZONE_LABELS[selectedTable.zone]}
              {serverSuggestion.sectionName ? ` · ${serverSuggestion.sectionName}` : ''}
              {activeServer ? ` · Server: ${activeServer}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            {selectedTable.status === TableStatus.Seated ? (
              <>
                <span className="font-medium text-slate-900">
                  Seated: {selectedTable.partyName ?? 'Walk-In'} ({selectedTable.partySize ?? selectedTable.seats} guests)
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  data-testid="selected-table-timer"
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    pace === 'overdue'
                      ? 'text-red-700'
                      : pace === 'turn-soon'
                      ? 'text-amber-700'
                      : 'text-blue-700'
                  }`}
                >
                  {formatElapsedTimer(elapsedMs)} elapsed
                </span>
              </>
            ) : selectedTable.status === TableStatus.Clearing ? (
              <>
                <span className="font-medium text-amber-800">Clearing table</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  data-testid="selected-table-timer"
                  className="font-mono text-sm font-semibold text-amber-800 tabular-nums"
                >
                  {formatElapsedTimer(elapsedMs)} elapsed
                </span>
              </>
            ) : (
              <span className="font-medium text-emerald-700">
                Open and ready to seat
                {serverSuggestion.serverName
                  ? ` · Suggested server: ${serverSuggestion.serverName} (${serverSuggestion.reason})`
                  : ''}
              </span>
            )}
          </div>
        </div>

        {/* Direct state controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeTableStatus(selectedTable.id, TableStatus.Open)}
            aria-pressed={selectedTable.status === TableStatus.Open}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              selectedTable.status === TableStatus.Open
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Open
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeTableStatus(selectedTable.id, TableStatus.Seated, {
                partyName: partyNameInput.trim() || 'Walk-In',
                partySize: Math.max(1, partySizeInput),
                serverName:
                  serverInput.trim() ||
                  (autoAssignServer ? serverSuggestion.serverName : undefined),
              })
            }
            aria-pressed={selectedTable.status === TableStatus.Seated}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              selectedTable.status === TableStatus.Seated
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
            Seated
          </button>

          <button
            type="button"
            onClick={() => onChangeTableStatus(selectedTable.id, TableStatus.Clearing)}
            aria-pressed={selectedTable.status === TableStatus.Clearing}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              selectedTable.status === TableStatus.Clearing
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Clearing
          </button>

          <button
            type="button"
            onClick={() => onCycleTableStatus(selectedTable.id)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Next State
          </button>
        </div>
      </div>

      {/* Quick party & server assignment row for Open/Seated tables */}
      {selectedTable.status !== TableStatus.Clearing && (
        <form
          onSubmit={handleSeatWithParty}
          className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3"
        >
          <div className="min-w-[150px] flex-1">
            <label htmlFor="inspector-party-name" className="mb-1 block text-xs font-medium text-slate-600">
              Party Name
            </label>
            <input
              id="inspector-party-name"
              type="text"
              value={partyNameInput}
              onChange={(e) => setPartyNameInput(e.target.value)}
              placeholder="Walk-In"
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="w-20">
            <label htmlFor="inspector-party-size" className="mb-1 block text-xs font-medium text-slate-600">
              Guests
            </label>
            <input
              id="inspector-party-size"
              type="number"
              min={1}
              max={16}
              value={partySizeInput}
              onChange={(e) => setPartySizeInput(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="w-40">
            <label htmlFor="inspector-server-name" className="mb-1 block text-xs font-medium text-slate-600">
              Server {serverSuggestion.serverName ? `(Sugg: ${serverSuggestion.serverName})` : ''}
            </label>
            <input
              id="inspector-server-name"
              type="text"
              list="server-suggestions-list"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder={serverSuggestion.serverName || 'Assign server'}
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            <datalist id="server-suggestions-list">
              {uniqueServers.map((srv) => (
                <option key={srv} value={srv} />
              ))}
            </datalist>
          </div>

          <button
            type="submit"
            className="whitespace-nowrap rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            {selectedTable.status === TableStatus.Seated ? 'Update & Restart Timer' : 'Seat Party Here'}
          </button>
        </form>
      )}
    </section>
  );
}
