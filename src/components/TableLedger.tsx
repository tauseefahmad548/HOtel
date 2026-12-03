import { useState } from 'react';
import { Check, RefreshCw, Search, Utensils } from 'lucide-react';
import { DiningSection, FloorTable, TableStatus } from '../types/host';
import {
  STATUS_LABELS,
  ZONE_LABELS,
  formatElapsedTimer,
  getElapsedMs,
  getSeatingPace,
  suggestServerForTable,
} from '../utils/hostLogic';

interface TableLedgerProps {
  tables: FloorTable[];
  sections: DiningSection[];
  now: number;
  onChangeTableStatus: (tableId: string, status: TableStatus) => void;
}

type StatusFilter = 'all' | TableStatus;

export function TableLedger({
  tables,
  sections,
  now,
  onChangeTableStatus,
}: TableLedgerProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const sortedTables = [...tables].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true })
  );

  const filtered = sortedTables.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    const suggestion = suggestServerForTable(t, sections, tables);
    const serverName = (t.serverName || suggestion.serverName || '').toLowerCase();
    return (
      t.label.toLowerCase().includes(q) ||
      (t.partyName && t.partyName.toLowerCase().includes(q)) ||
      serverName.includes(q) ||
      ZONE_LABELS[t.zone].toLowerCase().includes(q)
    );
  });

  return (
    <section
      aria-label="Table ledger"
      className="rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">Table Ledger</h2>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            {filtered.length} of {tables.length} tables
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search tables, servers, or parties"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter table, server, party..."
              className="rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter tables by status"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(['all', TableStatus.Open, TableStatus.Seated, TableStatus.Clearing] as StatusFilter[]).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={statusFilter === st}
                  onClick={() => setStatusFilter(st)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'All' : STATUS_LABELS[st]}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="px-4 py-2.5">Table</th>
              <th className="px-4 py-2.5">Zone &amp; Section</th>
              <th className="px-4 py-2.5">Server</th>
              <th className="px-4 py-2.5 text-right">Seats</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Party</th>
              <th className="px-4 py-2.5 text-right">Elapsed</th>
              <th className="px-4 py-2.5 text-right">Set State</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                  No tables match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((table) => {
                const elapsedMs = getElapsedMs(table, now);
                const pace = table.status === TableStatus.Seated ? getSeatingPace(elapsedMs) : 'nominal';
                const suggestion = suggestServerForTable(table, sections, tables);
                const displayServer = table.serverName || suggestion.serverName || '—';

                return (
                  <tr key={table.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-display font-semibold text-slate-900">
                      {table.label}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {ZONE_LABELS[table.zone]}
                      {suggestion.sectionName ? ` · ${suggestion.sectionName}` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-800">
                      {displayServer}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {table.seats}
                    </td>
                    <td className="px-4 py-2.5">
                      {table.status === TableStatus.Open && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Open
                        </span>
                      )}
                      {table.status === TableStatus.Seated && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                          <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                          Seated
                        </span>
                      )}
                      {table.status === TableStatus.Clearing && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Clearing
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-800">
                      {table.status === TableStatus.Seated
                        ? `${table.partyName ?? 'Walk-In'} (${table.partySize ?? table.seats}p)`
                        : '—'}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums ${
                        table.status === TableStatus.Seated
                          ? pace === 'overdue'
                            ? 'font-semibold text-red-700'
                            : pace === 'turn-soon'
                            ? 'font-semibold text-amber-700'
                            : 'text-slate-800'
                          : table.status === TableStatus.Clearing
                          ? 'text-amber-800'
                          : 'text-slate-400'
                      }`}
                    >
                      {table.status === TableStatus.Open ? '—' : formatElapsedTimer(elapsedMs)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeTableStatus(table.id, TableStatus.Open)}
                          aria-label={`Set ${table.label} to Open`}
                          className={`rounded border px-2 py-1 text-xs font-medium ${
                            table.status === TableStatus.Open
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTableStatus(table.id, TableStatus.Seated)}
                          aria-label={`Set ${table.label} to Seated`}
                          className={`rounded border px-2 py-1 text-xs font-medium ${
                            table.status === TableStatus.Seated
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Seated
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTableStatus(table.id, TableStatus.Clearing)}
                          aria-label={`Set ${table.label} to Clearing`}
                          className={`rounded border px-2 py-1 text-xs font-medium ${
                            table.status === TableStatus.Clearing
                              ? 'border-amber-600 bg-amber-600 text-white'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Clearing
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
