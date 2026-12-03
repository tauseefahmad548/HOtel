import React, { useState } from 'react';
import { Check, Plus, RefreshCw, Utensils } from 'lucide-react';
import {
  DiningSection,
  FloorTable,
  FloorZone,
  TableShape,
  TableStatus,
  WaitlistEntry,
} from '../types/host';
import {
  GRID_COLS,
  GRID_ROWS,
  STATUS_LABELS,
  ZONE_LABELS,
  canPlaceTable,
  formatElapsedTimer,
  getElapsedMs,
  getSeatingPace,
  suggestServerForTable,
} from '../utils/hostLogic';

interface FloorGridProps {
  tables: FloorTable[];
  sections: DiningSection[];
  now: number;
  isEditMode: boolean;
  isQuickToggle: boolean;
  zoneFilter: FloorZone | 'all';
  selectedTableId: string | null;
  pendingCell: { col: number; row: number } | null;
  movingTableId: string | null;
  seatingWaitlistEntry: WaitlistEntry | null;
  onSelectTable: (tableId: string) => void;
  onSelectEmptyCell: (col: number, row: number) => void;
  onMoveTableToCell: (tableId: string, col: number, row: number) => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

export function FloorGrid({
  tables,
  sections,
  now,
  isEditMode,
  isQuickToggle,
  zoneFilter,
  selectedTableId,
  pendingCell,
  movingTableId,
  seatingWaitlistEntry,
  onSelectTable,
  onSelectEmptyCell,
  onMoveTableToCell,
}: FloorGridProps) {
  const [dragOverCell, setDragOverCell] = useState<{ col: number; row: number } | null>(null);

  const visibleTables =
    zoneFilter === 'all' ? tables : tables.filter((t) => t.zone === zoneFilter);

  const occupiedLookup = new Set<string>();
  for (const t of tables) {
    for (let r = t.row; r < t.row + t.rowSpan; r += 1) {
      for (let c = t.col; c < t.col + t.colSpan; c += 1) {
        occupiedLookup.add(`${c},${r}`);
      }
    }
  }

  const movingTable = movingTableId ? tables.find((t) => t.id === movingTableId) ?? null : null;

  const cells: { col: number; row: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      cells.push({ col, row });
    }
  }

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, table: FloorTable) => {
    if (!isEditMode) return;
    e.dataTransfer.setData('text/plain', table.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnCell = (e: React.DragEvent<HTMLButtonElement>, col: number, row: number) => {
    e.preventDefault();
    setDragOverCell(null);
    if (!isEditMode) return;
    const draggedId = e.dataTransfer.getData('text/plain');
    if (draggedId) {
      onMoveTableToCell(draggedId, col, row);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-slate-700">
            {zoneFilter === 'all' ? 'All Dining Zones' : ZONE_LABELS[zoneFilter]}
          </span>
          <span aria-hidden="true">·</span>
          <span>12 × 8 Floor Grid</span>
          {isEditMode && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-900">
                {movingTable
                  ? `Click an open cell to move ${movingTable.label}`
                  : 'Click any open cell to place a table, or drag a table to move'}
              </span>
            </>
          )}
          {!isEditMode && seatingWaitlistEntry && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-blue-700">
                Select a highlighted Open table ({seatingWaitlistEntry.partySize}+ seats) to seat{' '}
                {seatingWaitlistEntry.partyName}
              </span>
            </>
          )}
          {!isEditMode && !seatingWaitlistEntry && isQuickToggle && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700">
                1-Tap Cycle active: click any table to cycle Open, Seated, Clearing
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Open
          </span>
          <span className="inline-flex items-center gap-1">
            <Utensils className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            Seated
          </span>
          <span className="inline-flex items-center gap-1">
            <RefreshCw className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            Clearing
          </span>
        </div>
      </div>

      {/* Architectural Floor Map Surface */}
      <div className="overflow-x-auto pb-1">
        <div
          data-testid="floor-grid"
          className="relative min-w-[820px] rounded-lg border border-slate-200 bg-slate-100/80 p-2.5 sm:p-3"
        >
          {/* Architectural room cues */}
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-medium tracking-wide text-slate-400">
            <span>Kitchen Pass &amp; Service Line</span>
            <span>Patio Terrace (Cols I–L)</span>
          </div>

          <div
            className="relative grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${GRID_ROWS}, minmax(54px, 1fr))`,
            }}
          >
            {/* Subtle Patio Divider Line between column 8 and 9 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 border-l border-dashed border-slate-300"
              style={{ left: 'calc((8 / 12) * 100% - 2px)' }}
            />

            {/* Grid background cells */}
            {cells.map(({ col, row }) => {
              const key = `${col},${row}`;
              const isOccupied = occupiedLookup.has(key);
              const isPending = pendingCell?.col === col && pendingCell?.row === row;
              const isDragTarget = dragOverCell?.col === col && dragOverCell?.row === row;

              const canMoveHere =
                movingTable !== null &&
                canPlaceTable(tables, {
                  id: movingTable.id,
                  col,
                  row,
                  colSpan: movingTable.colSpan,
                  rowSpan: movingTable.rowSpan,
                });

              if (isEditMode && !isOccupied) {
                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`grid-cell-${col}-${row}`}
                    aria-label={
                      movingTable
                        ? `Move ${movingTable.label} to ${COL_LABELS[col]}${row + 1}`
                        : `Place table at ${COL_LABELS[col]}${row + 1}`
                    }
                    style={{ gridColumn: `${col + 1} / span 1`, gridRow: `${row + 1} / span 1` }}
                    onClick={() => {
                      if (movingTable) {
                        onMoveTableToCell(movingTable.id, col, row);
                      } else {
                        onSelectEmptyCell(col, row);
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverCell({ col, row });
                    }}
                    onDragLeave={() => setDragOverCell(null)}
                    onDrop={(e) => handleDropOnCell(e, col, row)}
                    className={`group flex flex-col items-center justify-center rounded-md border border-dashed text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                      isPending
                        ? 'border-slate-900 bg-slate-900/10 text-slate-900 font-medium'
                        : isDragTarget || canMoveHere
                        ? 'border-blue-500 bg-blue-50/70 text-blue-700'
                        : 'border-slate-300/90 bg-white/55 text-slate-400 hover:border-slate-400 hover:bg-white hover:text-slate-700'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
                    <span className="font-mono text-[10px]">
                      {COL_LABELS[col]}
                      {row + 1}
                    </span>
                  </button>
                );
              }

              return (
                <div
                  key={key}
                  aria-hidden="true"
                  style={{ gridColumn: `${col + 1} / span 1`, gridRow: `${row + 1} / span 1` }}
                  className="rounded-md border border-slate-200/60 bg-white/40"
                />
              );
            })}

            {/* Placed Tables */}
            {visibleTables.map((table) => {
              const elapsedMs = getElapsedMs(table, now);
              const timerText = formatElapsedTimer(elapsedMs);
              const pace = table.status === TableStatus.Seated ? getSeatingPace(elapsedMs) : 'nominal';
              const isSelected = selectedTableId === table.id;
              const isMovingThis = movingTableId === table.id;

              const isCompatibleSeatingTarget =
                !isEditMode &&
                seatingWaitlistEntry !== null &&
                table.status === TableStatus.Open &&
                table.seats >= seatingWaitlistEntry.partySize;

              const isDimmedForSeating =
                !isEditMode && seatingWaitlistEntry !== null && !isCompatibleSeatingTarget;

              let statusCardStyles =
                'border-emerald-300 bg-emerald-50/90 text-slate-900 hover:border-emerald-500';
              let statusTextClass = 'text-emerald-800';
              let timerTextClass = 'text-emerald-800';

              if (table.status === TableStatus.Seated) {
                if (pace === 'overdue') {
                  statusCardStyles =
                    'border-red-300 bg-red-50/95 text-slate-900 hover:border-red-500';
                  statusTextClass = 'text-red-800';
                  timerTextClass = 'text-red-700 font-semibold';
                } else if (pace === 'turn-soon') {
                  statusCardStyles =
                    'border-amber-300 bg-amber-50/95 text-slate-900 hover:border-amber-500';
                  statusTextClass = 'text-amber-900';
                  timerTextClass = 'text-amber-800 font-semibold';
                } else {
                  statusCardStyles =
                    'border-blue-300 bg-blue-50/90 text-slate-900 hover:border-blue-500';
                  statusTextClass = 'text-blue-800';
                  timerTextClass = 'text-blue-900';
                }
              } else if (table.status === TableStatus.Clearing) {
                statusCardStyles =
                  'border-amber-300 bg-amber-50/80 text-slate-900 hover:border-amber-500';
                statusTextClass = 'text-amber-800';
                timerTextClass = 'text-amber-800';
              }

              const shapeRadius =
                table.shape === TableShape.Round
                  ? 'rounded-2xl'
                  : table.shape === TableShape.Booth
                  ? 'rounded-lg'
                  : 'rounded-xl';

              const serverSuggestion = suggestServerForTable(table, sections, tables);
              const effectiveServer = table.serverName || serverSuggestion.serverName;

              const ariaSummary = [
                `Table ${table.label}`,
                `${table.seats} seats`,
                ZONE_LABELS[table.zone],
                effectiveServer ? `Server ${effectiveServer}` : null,
                STATUS_LABELS[table.status],
                table.partyName ? `Party ${table.partyName}` : null,
                table.status !== TableStatus.Open ? `Elapsed ${timerText}` : null,
              ]
                .filter(Boolean)
                .join(', ');

              return (
                <button
                  key={table.id}
                  type="button"
                  data-testid={`table-node-${table.label}`}
                  data-status={table.status}
                  aria-label={ariaSummary}
                  draggable={isEditMode}
                  onDragStart={(e) => handleDragStart(e, table)}
                  onClick={() => onSelectTable(table.id)}
                  style={{
                    gridColumn: `${table.col + 1} / span ${table.colSpan}`,
                    gridRow: `${table.row + 1} / span ${table.rowSpan}`,
                    zIndex: isSelected ? 20 : 10,
                  }}
                  className={`relative flex min-w-0 flex-col justify-between overflow-hidden border p-1.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 ${shapeRadius} ${statusCardStyles} ${
                    isSelected || isMovingThis
                      ? 'ring-2 ring-slate-900 ring-offset-1 shadow-sm'
                      : ''
                  } ${
                    isCompatibleSeatingTarget
                      ? 'ring-2 ring-blue-600 ring-offset-1'
                      : ''
                  } ${isDimmedForSeating ? 'opacity-45' : 'opacity-100'} ${
                    isEditMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                  }`}
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-1">
                    <span className="truncate font-display text-xs font-bold leading-none text-slate-900 sm:text-sm">
                      {table.label}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-medium text-slate-600 tabular-nums sm:text-[11px]">
                      {table.seats}p
                    </span>
                  </div>

                  {table.status === TableStatus.Seated ? (
                    <div className="mt-0.5 flex min-w-0 flex-col gap-0.5">
                      <div className="flex min-w-0 items-center gap-1">
                        <Utensils className={`h-2.5 w-2.5 shrink-0 ${statusTextClass}`} aria-hidden="true" />
                        <span className="truncate text-[11px] font-medium leading-tight text-slate-900">
                          {table.partyName || 'Seated'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className={`font-mono text-[10px] leading-none tabular-nums sm:text-[11px] ${timerTextClass}`}>
                          {timerText}
                        </span>
                        {pace === 'overdue' && (
                          <span className="shrink-0 text-[10px] font-semibold text-red-700">90m+</span>
                        )}
                        {pace === 'turn-soon' && (
                          <span className="shrink-0 text-[10px] font-semibold text-amber-800">60m+</span>
                        )}
                      </div>
                    </div>
                  ) : table.status === TableStatus.Clearing ? (
                    <div className="mt-0.5 flex min-w-0 flex-col gap-0.5">
                      <span className={`inline-flex min-w-0 items-center gap-1 text-[10px] font-medium leading-tight sm:text-[11px] ${statusTextClass}`}>
                        <RefreshCw className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Clearing</span>
                      </span>
                      <span className={`font-mono text-[10px] leading-none tabular-nums sm:text-[11px] ${timerTextClass}`}>
                        {timerText}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-0.5 flex min-w-0 flex-col gap-0.5">
                      <span className={`inline-flex min-w-0 items-center gap-1 text-[10px] font-medium leading-tight sm:text-[11px] ${statusTextClass}`}>
                        <Check className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {isCompatibleSeatingTarget ? 'Seat' : 'Open'}
                        </span>
                      </span>
                      {effectiveServer && (
                        <span className="truncate text-[10px] leading-none text-slate-500">
                          {effectiveServer}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-medium tracking-wide text-slate-400">
            <span>Host Stand &amp; Bar Lounge</span>
            <span>Patio Walk-Out</span>
          </div>
        </div>
      </div>
    </div>
  );
}
