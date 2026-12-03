import React, { useState } from 'react';
import { Plus, Trash2, UserCheck } from 'lucide-react';
import {
  DiningSection,
  FloorTable,
  FloorZone,
  SectionColorToken,
} from '../types/host';
import { ZONE_LABELS, suggestServerForTable } from '../utils/hostLogic';

interface SectionsPanelProps {
  sections: DiningSection[];
  tables: FloorTable[];
  autoAssignServer: boolean;
  onToggleAutoAssign: (enabled: boolean) => void;
  onAddSection: (input: {
    name: string;
    serverName: string;
    preferredZone: FloorZone;
    colorToken: SectionColorToken;
  }) => void;
  onUpdateSection: (
    sectionId: string,
    updates: Partial<Pick<DiningSection, 'name' | 'serverName' | 'preferredZone' | 'colorToken'>>
  ) => void;
  onDeleteSection: (sectionId: string) => void;
  onAssignTableSection: (tableId: string, sectionId: string | null) => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

const SECTION_BORDER_ACCENTS: Record<SectionColorToken, string> = {
  indigo: 'border-indigo-200 bg-indigo-50/50',
  teal: 'border-teal-200 bg-teal-50/50',
  amber: 'border-amber-200 bg-amber-50/50',
  rose: 'border-rose-200 bg-rose-50/50',
  slate: 'border-slate-200 bg-slate-50/70',
};

export function SectionsPanel({
  sections,
  tables,
  autoAssignServer,
  onToggleAutoAssign,
  onAddSection,
  onUpdateSection,
  onDeleteSection,
  onAssignTableSection,
}: SectionsPanelProps) {
  const [name, setName] = useState('');
  const [serverName, setServerName] = useState('');
  const [preferredZone, setPreferredZone] = useState<FloorZone>(FloorZone.Main);
  const [colorToken, setColorToken] = useState<SectionColorToken>('indigo');
  const [formError, setFormError] = useState<string | null>(null);

  const sortedTables = [...tables].sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true })
  );

  const handleCreateSection = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanServer = serverName.trim();
    if (!cleanName || !cleanServer) {
      setFormError('Enter both a section name and an assigned server name.');
      return;
    }
    onAddSection({
      name: cleanName,
      serverName: cleanServer,
      preferredZone,
      colorToken,
    });
    setName('');
    setServerName('');
    setFormError(null);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Auto-assign toggle bar */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Server Auto-Assignment by Table Location
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            When a party is seated, automatically assign the table&apos;s section server—or suggest the nearest server based on dining room grid coordinates.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={autoAssignServer}
          onClick={() => onToggleAutoAssign(!autoAssignServer)}
          className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
            autoAssignServer
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Auto-Assign on Seat: {autoAssignServer ? 'On' : 'Off'}
        </button>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        {/* Left: Define Sections & Servers */}
        <section
          aria-label="Dining sections and servers"
          className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Dining Sections
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {sections.length} active {sections.length === 1 ? 'section' : 'sections'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {sections.map((sec) => {
              const assignedCount = tables.filter((t) => t.sectionId === sec.id).length;
              return (
                <div
                  key={sec.id}
                  data-testid={`section-card-${sec.name}`}
                  className={`rounded-lg border p-3 ${SECTION_BORDER_ACCENTS[sec.colorToken]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-display text-sm font-semibold text-slate-900">
                        {sec.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {ZONE_LABELS[sec.preferredZone]} · {assignedCount}{' '}
                        {assignedCount === 1 ? 'table' : 'tables'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSection(sec.id)}
                      aria-label={`Remove section ${sec.name}`}
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor={`server-input-${sec.id}`}
                        className="mb-1 block text-[11px] font-medium text-slate-600"
                      >
                        Assigned Server
                      </label>
                      <input
                        id={`server-input-${sec.id}`}
                        type="text"
                        value={sec.serverName}
                        onChange={(e) =>
                          onUpdateSection(sec.id, { serverName: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`zone-select-${sec.id}`}
                        className="mb-1 block text-[11px] font-medium text-slate-600"
                      >
                        Default Zone
                      </label>
                      <select
                        id={`zone-select-${sec.id}`}
                        value={sec.preferredZone}
                        onChange={(e) =>
                          onUpdateSection(sec.id, {
                            preferredZone: e.target.value as FloorZone,
                          })
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      >
                        <option value={FloorZone.Main}>Main Dining</option>
                        <option value={FloorZone.Patio}>Patio</option>
                        <option value={FloorZone.Bar}>Bar Lounge</option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleCreateSection}
            noValidate
            className="mt-1 flex flex-col gap-3 border-t border-slate-100 pt-4"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Add Dining Section
            </h3>

            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="new-section-name" className="mb-1 block text-xs font-medium text-slate-700">
                Section Name
              </label>
              <input
                id="new-section-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setFormError(null);
                  setName(e.target.value);
                }}
                placeholder="e.g. Section C · Corner"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="new-section-server" className="mb-1 block text-xs font-medium text-slate-700">
                  Server Name
                </label>
                <input
                  id="new-section-server"
                  type="text"
                  value={serverName}
                  onChange={(e) => {
                    setFormError(null);
                    setServerName(e.target.value);
                  }}
                  placeholder="e.g. Carlos"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-section-zone" className="mb-1 block text-xs font-medium text-slate-700">
                  Zone
                </label>
                <select
                  id="new-section-zone"
                  value={preferredZone}
                  onChange={(e) => setPreferredZone(e.target.value as FloorZone)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value={FloorZone.Main}>Main Dining</option>
                  <option value={FloorZone.Patio}>Patio</option>
                  <option value={FloorZone.Bar}>Bar Lounge</option>
                </select>
              </div>
            </div>

            <div className="flex items-end justify-between gap-2">
              <div className="flex-1">
                <label htmlFor="new-section-color" className="mb-1 block text-xs font-medium text-slate-700">
                  Color Accent
                </label>
                <select
                  id="new-section-color"
                  value={colorToken}
                  onChange={(e) => setColorToken(e.target.value as SectionColorToken)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="indigo">Indigo</option>
                  <option value="teal">Teal</option>
                  <option value="amber">Amber</option>
                  <option value="rose">Rose</option>
                  <option value="slate">Slate</option>
                </select>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Section
              </button>
            </div>
          </form>
        </section>

        {/* Right: Table Assignment Matrix */}
        <section
          aria-label="Table section assignments"
          className="rounded-xl border border-slate-200 bg-white"
        >
          <div className="border-b border-slate-200 p-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Table Server Assignments
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Assign specific tables to a dining section, or leave on Auto by Location to route to the nearest section&apos;s server.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Table</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Section Assignment</th>
                  <th className="px-4 py-2.5">Effective / Suggested Server</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedTables.map((table) => {
                  const suggestion = suggestServerForTable(table, sections, tables);
                  return (
                    <tr key={table.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-display font-semibold text-slate-900">
                        {table.label}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          ({table.seats}p)
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {ZONE_LABELS[table.zone]} ·{' '}
                        <span className="font-mono">
                          {COL_LABELS[table.col]}
                          {table.row + 1}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          aria-label={`Section for table ${table.label}`}
                          value={table.sectionId ?? ''}
                          onChange={(e) =>
                            onAssignTableSection(table.id, e.target.value || null)
                          }
                          className="w-full max-w-[220px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        >
                          <option value="">Auto by Location</option>
                          {sections.map((sec) => (
                            <option key={sec.id} value={sec.id}>
                              {sec.name} ({sec.serverName})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {suggestion.serverName ? (
                          <span className="font-medium text-slate-900">
                            {suggestion.serverName}{' '}
                            <span className="font-normal text-slate-500">
                              · {suggestion.reason}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
