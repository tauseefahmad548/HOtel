import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  ActiveNavView,
  DiningSection,
  FloorTable,
  FloorZone,
  HostStandState,
  PartySizeFilter,
  SectionColorToken,
  TableShape,
  TableStatus,
  WaitlistEntry,
} from './types/host';
import {
  DEFAULT_SMS_TEMPLATE,
  NEXT_TABLE_STATUS,
  canPlaceTable,
  createInitialSeedState,
  findCompatibleOpenTables,
  getFloorMetrics,
  getTableSpan,
  suggestServerForTable,
  transitionTableStatus,
} from './utils/hostLogic';
import {
  fetchSmsProviderStatus,
  sendReadySmsNotification,
} from './services/waitlistMessaging';
import { TopBar } from './components/TopBar';
import { FloorGrid } from './components/FloorGrid';
import { TableInspector } from './components/TableInspector';
import { WaitlistPanel } from './components/WaitlistPanel';
import { TableLedger } from './components/TableLedger';
import { SectionsPanel } from './components/SectionsPanel';
import { AddWalkInModal } from './components/AddWalkInModal';

const STORAGE_KEY = 'tableline_host_state_v1';

function loadInitialState(): HostStandState {
  const fallback = createInitialSeedState(Date.now());
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HostStandState>;
      if (Array.isArray(parsed.tables) && Array.isArray(parsed.waitlist)) {
        return {
          tables: parsed.tables,
          waitlist: parsed.waitlist,
          sections: Array.isArray(parsed.sections) ? parsed.sections : fallback.sections,
          autoAssignServer:
            typeof parsed.autoAssignServer === 'boolean'
              ? parsed.autoAssignServer
              : true,
          smsTemplate:
            typeof parsed.smsTemplate === 'string' && parsed.smsTemplate.trim()
              ? parsed.smsTemplate
              : DEFAULT_SMS_TEMPLATE,
        };
      }
    }
  } catch {
    // Fall back to deterministic seed state
  }
  return fallback;
}

export default function App() {
  const [hostState, setHostState] = useState<HostStandState>(loadInitialState);
  const [now, setNow] = useState<number>(() => Date.now());
  const [activeView, setActiveView] = useState<ActiveNavView>('board');
  const [isEditMode, setIsEditMode] = useState(false);
  const [isQuickToggle, setIsQuickToggle] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<string | null>('tbl-2');
  const [pendingCell, setPendingCell] = useState<{ col: number; row: number } | null>(null);
  const [movingTableId, setMovingTableId] = useState<string | null>(null);
  const [layoutError, setLayoutError] = useState<string | null>(null);
  const [sizeFilter, setSizeFilter] = useState<PartySizeFilter>('all');
  const [seatingWaitlistId, setSeatingWaitlistId] = useState<string | null>(null);
  const [isAddWalkInOpen, setIsAddWalkInOpen] = useState(false);
  const [smsProviderConfigured, setSmsProviderConfigured] = useState(false);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [notifyFeedback, setNotifyFeedback] = useState<{
    entryId: string;
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Check SMS provider configuration on mount
  useEffect(() => {
    let mounted = true;
    fetchSmsProviderStatus()
      .then((status) => {
        if (mounted) {
          setSmsProviderConfigured(status.configured);
        }
      })
      .catch(() => {
        // Keep preview mode default
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Tick every 1 second for live elapsed seating & clearing timers
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hostState));
    } catch {
      // Ignore storage quota errors
    }
  }, [hostState]);

  const zoneFilter: FloorZone | 'all' =
    activeView === 'main'
      ? FloorZone.Main
      : activeView === 'patio'
      ? FloorZone.Patio
      : 'all';

  const metrics = useMemo(() => getFloorMetrics(hostState.tables), [hostState.tables]);

  const selectedTable = useMemo(
    () => hostState.tables.find((t) => t.id === selectedTableId) ?? null,
    [hostState.tables, selectedTableId]
  );

  const seatingWaitlistEntry = useMemo(
    () => hostState.waitlist.find((w) => w.id === seatingWaitlistId) ?? null,
    [hostState.waitlist, seatingWaitlistId]
  );

  const handleSelectView = (view: ActiveNavView) => {
    setActiveView(view);
    if (view === 'ledger' || view === 'sections') {
      setIsEditMode(false);
      setPendingCell(null);
      setMovingTableId(null);
    }
  };

  const handleToggleMode = (edit: boolean) => {
    setIsEditMode(edit);
    setLayoutError(null);
    setPendingCell(null);
    setMovingTableId(null);
    setSeatingWaitlistId(null);
  };

  const resolveAutoServerForTable = (
    table: FloorTable,
    explicitServer?: string
  ): string | undefined => {
    if (explicitServer !== undefined && explicitServer.trim()) {
      return explicitServer.trim();
    }
    if (!hostState.autoAssignServer) {
      return table.serverName;
    }
    const suggestion = suggestServerForTable(table, hostState.sections, hostState.tables);
    return suggestion.serverName || table.serverName;
  };

  const handleChangeTableStatus = (
    tableId: string,
    status: TableStatus,
    party?: { partyName: string; partySize: number; serverName?: string }
  ) => {
    const timestamp = Date.now();
    setNow(timestamp);
    setHostState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id !== tableId) return t;
        if (status === TableStatus.Seated) {
          const assignedServer = resolveAutoServerForTable(t, party?.serverName);
          return transitionTableStatus(t, status, timestamp, {
            partyName: party?.partyName ?? t.partyName ?? 'Walk-In',
            partySize: party?.partySize ?? t.partySize ?? Math.min(t.seats, 2),
            serverName: assignedServer,
          });
        }
        return transitionTableStatus(t, status, timestamp, party);
      }),
    }));
  };

  const handleCycleTableStatus = (tableId: string) => {
    const table = hostState.tables.find((t) => t.id === tableId);
    if (!table) return;
    handleChangeTableStatus(tableId, NEXT_TABLE_STATUS[table.status]);
  };

  const handleSeatWaitlistAtTable = (entryId: string, tableId: string) => {
    const entry = hostState.waitlist.find((w) => w.id === entryId);
    if (!entry) return;
    const timestamp = Date.now();
    setNow(timestamp);
    setHostState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id !== tableId) return t;
        const assignedServer = prev.autoAssignServer
          ? suggestServerForTable(t, prev.sections, prev.tables).serverName || t.serverName
          : t.serverName;
        return transitionTableStatus(t, TableStatus.Seated, timestamp, {
          partyName: entry.partyName,
          partySize: entry.partySize,
          serverName: assignedServer,
        });
      }),
      waitlist: prev.waitlist.filter((w) => w.id !== entryId),
    }));
    setSeatingWaitlistId(null);
    setSelectedTableId(tableId);
  };

  const handleSelectTable = (tableId: string) => {
    setLayoutError(null);
    if (isEditMode) {
      setPendingCell(null);
      setMovingTableId(null);
      setSelectedTableId(tableId);
      return;
    }

    if (seatingWaitlistEntry) {
      const targetTable = hostState.tables.find((t) => t.id === tableId);
      if (targetTable && targetTable.status === TableStatus.Open) {
        handleSeatWaitlistAtTable(seatingWaitlistEntry.id, tableId);
        return;
      }
    }

    if (isQuickToggle) {
      handleCycleTableStatus(tableId);
      setSelectedTableId(tableId);
      return;
    }

    setSelectedTableId(tableId);
  };

  const handleSelectEmptyCell = (col: number, row: number) => {
    setLayoutError(null);
    setSelectedTableId(null);
    setMovingTableId(null);
    setPendingCell({ col, row });
  };

  const handlePlaceNewTable = (input: {
    label: string;
    seats: number;
    shape: TableShape;
    zone: FloorZone;
    col: number;
    row: number;
    sectionId: string | null;
  }) => {
    const span = getTableSpan(input.seats, input.shape);
    const fits = canPlaceTable(hostState.tables, {
      col: input.col,
      row: input.row,
      colSpan: span.colSpan,
      rowSpan: span.rowSpan,
    });

    if (!fits) {
      setLayoutError(
        `A ${input.seats}-seat ${input.shape} table (${span.colSpan}×${span.rowSpan}) overlaps an existing table or grid edge at that cell.`
      );
      return;
    }

    const suggested = suggestServerForTable(
      {
        id: 'new',
        col: input.col,
        row: input.row,
        colSpan: span.colSpan,
        rowSpan: span.rowSpan,
        zone: input.zone,
        sectionId: input.sectionId,
        serverName: undefined,
      },
      hostState.sections,
      hostState.tables
    );

    const newTable: FloorTable = {
      id: `tbl-${Date.now()}`,
      label: input.label,
      seats: input.seats,
      shape: input.shape,
      zone: input.zone,
      col: input.col,
      row: input.row,
      colSpan: span.colSpan,
      rowSpan: span.rowSpan,
      status: TableStatus.Open,
      seatedAt: null,
      clearingAt: null,
      partyName: null,
      partySize: null,
      sectionId: input.sectionId ?? suggested.sectionId,
      serverName: suggested.serverName || undefined,
    };

    setHostState((prev) => ({
      ...prev,
      tables: [...prev.tables, newTable],
    }));
    setLayoutError(null);
    setPendingCell(null);
    setSelectedTableId(newTable.id);
  };

  const handleUpdateTableMeta = (
    tableId: string,
    updates: {
      label: string;
      seats: number;
      shape: TableShape;
      zone: FloorZone;
      sectionId: string | null;
    }
  ) => {
    const existing = hostState.tables.find((t) => t.id === tableId);
    if (!existing) return;
    const span = getTableSpan(updates.seats, updates.shape);
    const fits = canPlaceTable(hostState.tables, {
      id: tableId,
      col: existing.col,
      row: existing.row,
      colSpan: span.colSpan,
      rowSpan: span.rowSpan,
    });

    if (!fits) {
      setLayoutError(
        `Resizing ${existing.label} to ${updates.seats} seats (${span.colSpan}×${span.rowSpan}) overlaps a neighboring table or grid boundary. Move the table to an open space first.`
      );
      return;
    }

    const assignedSec = updates.sectionId
      ? hostState.sections.find((s) => s.id === updates.sectionId)
      : undefined;

    setHostState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              label: updates.label,
              seats: updates.seats,
              shape: updates.shape,
              zone: updates.zone,
              colSpan: span.colSpan,
              rowSpan: span.rowSpan,
              sectionId: updates.sectionId,
              serverName: assignedSec ? assignedSec.serverName : t.serverName,
            }
          : t
      ),
    }));
    setLayoutError(null);
  };

  const handleMoveTableToCell = (tableId: string, col: number, row: number) => {
    const existing = hostState.tables.find((t) => t.id === tableId);
    if (!existing) return;

    const fits = canPlaceTable(hostState.tables, {
      id: tableId,
      col,
      row,
      colSpan: existing.colSpan,
      rowSpan: existing.rowSpan,
    });

    if (!fits) {
      setLayoutError(
        `${existing.label} (${existing.colSpan}×${existing.rowSpan}) cannot fit at that cell without overlapping another table or edge.`
      );
      return;
    }

    setHostState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => (t.id === tableId ? { ...t, col, row } : t)),
    }));
    setLayoutError(null);
    setMovingTableId(null);
    setSelectedTableId(tableId);
  };

  const handleDeleteTable = (tableId: string) => {
    setHostState((prev) => ({
      ...prev,
      tables: prev.tables.filter((t) => t.id !== tableId),
    }));
    setSelectedTableId(null);
    setMovingTableId(null);
    setLayoutError(null);
  };

  const handleAddSection = (input: {
    name: string;
    serverName: string;
    preferredZone: FloorZone;
    colorToken: SectionColorToken;
  }) => {
    const newSection: DiningSection = {
      id: `sec-${Date.now()}`,
      name: input.name,
      serverName: input.serverName,
      preferredZone: input.preferredZone,
      colorToken: input.colorToken,
    };
    setHostState((prev) => ({
      ...prev,
      sections: [...prev.sections, newSection],
    }));
  };

  const handleUpdateSection = (
    sectionId: string,
    updates: Partial<Pick<DiningSection, 'name' | 'serverName' | 'preferredZone' | 'colorToken'>>
  ) => {
    setHostState((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? { ...s, ...updates } : s
      ),
      tables: prev.tables.map((t) =>
        t.sectionId === sectionId && updates.serverName !== undefined
          ? { ...t, serverName: updates.serverName }
          : t
      ),
    }));
  };

  const handleDeleteSection = (sectionId: string) => {
    setHostState((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== sectionId),
      tables: prev.tables.map((t) =>
        t.sectionId === sectionId ? { ...t, sectionId: null } : t
      ),
    }));
  };

  const handleAssignTableSection = (tableId: string, sectionId: string | null) => {
    const sec = sectionId ? hostState.sections.find((s) => s.id === sectionId) : undefined;
    setHostState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              sectionId,
              serverName: sec ? sec.serverName : undefined,
            }
          : t
      ),
    }));
  };

  const handleAddWalkInParty = (input: {
    partyName: string;
    partySize: number;
    phone?: string;
    notes?: string;
    quotedMinutes: number;
  }) => {
    const timestamp = Date.now();
    setNow(timestamp);
    const entry: WaitlistEntry = {
      id: `wl-${timestamp}`,
      partyName: input.partyName,
      partySize: input.partySize,
      phone: input.phone,
      notes: input.notes,
      addedAt: timestamp,
      quotedMinutes: input.quotedMinutes,
      notifiedAt: null,
      notifyMode: null,
      lastSmsMessage: null,
    };
    setHostState((prev) => ({
      ...prev,
      waitlist: [...prev.waitlist, entry],
    }));
  };

  const handleUpdateWaitlistPhone = (entryId: string, phone: string) => {
    setHostState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.map((w) => (w.id === entryId ? { ...w, phone } : w)),
    }));
  };

  const handleNotifyWaitlistEntry = async (
    entry: WaitlistEntry,
    phoneOverride?: string
  ): Promise<boolean> => {
    setNotifyingId(entry.id);
    setNotifyFeedback(null);

    const readyTables = findCompatibleOpenTables(hostState.tables, entry.partySize);
    const readyTableLabel = readyTables[0]?.label;

    const result = await sendReadySmsNotification({
      entry,
      template: hostState.smsTemplate,
      readyTableLabel,
      phoneOverride,
    });

    setNotifyingId(null);

    if (!result.ok) {
      setNotifyFeedback({
        entryId: entry.id,
        type: 'error',
        text: result.error || 'Could not send SMS notification.',
      });
      return false;
    }

    setHostState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.map((w) =>
        w.id === entry.id
          ? {
              ...w,
              phone: phoneOverride ?? w.phone,
              notifiedAt: result.sentAt,
              notifyMode: result.mode,
              lastSmsMessage: result.body,
            }
          : w
      ),
    }));

    setNotifyFeedback({
      entryId: entry.id,
      type: 'success',
      text: `SMS dispatched to ${result.to}: "${result.body}"`,
    });
    return true;
  };

  const handleRemoveWaitlistEntry = (entryId: string) => {
    setHostState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.filter((w) => w.id !== entryId),
    }));
    if (seatingWaitlistId === entryId) {
      setSeatingWaitlistId(null);
    }
  };

  const handleResetDemo = () => {
    const timestamp = Date.now();
    setNow(timestamp);
    setHostState(createInitialSeedState(timestamp));
    setSelectedTableId('tbl-2');
    setPendingCell(null);
    setMovingTableId(null);
    setSeatingWaitlistId(null);
    setLayoutError(null);
    setNotifyFeedback(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeView={activeView}
        onSelectView={handleSelectView}
        onOpenAddWalkIn={() => setIsAddWalkInOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        {/* Workspace Toolbar */}
        <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
              {activeView === 'ledger'
                ? 'Dining Room Table Ledger'
                : activeView === 'sections'
                ? 'Dining Sections & Server Assignment'
                : 'Dining Room Floor & Waitlist'}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span>{metrics.totalTables} Tables</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-medium text-emerald-700">{metrics.open} Open</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-medium text-blue-700">{metrics.seated} Seated</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-medium text-amber-800">{metrics.clearing} Clearing</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                {metrics.seatedCovers}/{metrics.totalSeats} Covers
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{hostState.sections.length} Sections</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeView !== 'ledger' && activeView !== 'sections' && (
              <>
                <div
                  role="group"
                  aria-label="Floor mode"
                  className="flex items-center gap-1 rounded-lg bg-slate-200/75 p-1"
                >
                  <button
                    type="button"
                    aria-pressed={!isEditMode}
                    onClick={() => handleToggleMode(false)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      !isEditMode
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Service Mode
                  </button>
                  <button
                    type="button"
                    aria-pressed={isEditMode}
                    onClick={() => handleToggleMode(true)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      isEditMode
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Edit Layout
                  </button>
                </div>

                {!isEditMode && (
                  <button
                    type="button"
                    aria-pressed={isQuickToggle}
                    onClick={() => setIsQuickToggle((v) => !v)}
                    className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isQuickToggle
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    1-Tap Cycle: {isQuickToggle ? 'On' : 'Off'}
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Floor
            </button>
          </div>
        </div>

        {/* Main Workspace */}
        {activeView === 'sections' ? (
          <SectionsPanel
            sections={hostState.sections}
            tables={hostState.tables}
            autoAssignServer={hostState.autoAssignServer}
            onToggleAutoAssign={(enabled) =>
              setHostState((prev) => ({ ...prev, autoAssignServer: enabled }))
            }
            onAddSection={handleAddSection}
            onUpdateSection={handleUpdateSection}
            onDeleteSection={handleDeleteSection}
            onAssignTableSection={handleAssignTableSection}
          />
        ) : activeView === 'ledger' ? (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_410px]">
            <TableLedger
              tables={hostState.tables}
              sections={hostState.sections}
              now={now}
              onChangeTableStatus={(tableId, status) => handleChangeTableStatus(tableId, status)}
            />
            <WaitlistPanel
              waitlist={hostState.waitlist}
              tables={hostState.tables}
              sections={hostState.sections}
              now={now}
              sizeFilter={sizeFilter}
              seatingWaitlistId={seatingWaitlistId}
              smsTemplate={hostState.smsTemplate}
              smsProviderConfigured={smsProviderConfigured}
              notifyingId={notifyingId}
              notifyFeedback={notifyFeedback}
              onChangeSizeFilter={setSizeFilter}
              onToggleSeatingMode={setSeatingWaitlistId}
              onSeatWaitlistAtTable={handleSeatWaitlistAtTable}
              onNotifyWaitlistEntry={handleNotifyWaitlistEntry}
              onUpdateWaitlistPhone={handleUpdateWaitlistPhone}
              onUpdateSmsTemplate={(template) =>
                setHostState((prev) => ({ ...prev, smsTemplate: template }))
              }
              onRemoveWaitlistEntry={handleRemoveWaitlistEntry}
              onOpenAddWalkIn={() => setIsAddWalkInOpen(true)}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_410px]">
            <div className="flex flex-col gap-4">
              <FloorGrid
                tables={hostState.tables}
                sections={hostState.sections}
                now={now}
                isEditMode={isEditMode}
                isQuickToggle={isQuickToggle}
                zoneFilter={zoneFilter}
                selectedTableId={selectedTableId}
                pendingCell={pendingCell}
                movingTableId={movingTableId}
                seatingWaitlistEntry={seatingWaitlistEntry}
                onSelectTable={handleSelectTable}
                onSelectEmptyCell={handleSelectEmptyCell}
                onMoveTableToCell={handleMoveTableToCell}
              />

              <TableInspector
                isEditMode={isEditMode}
                selectedTable={selectedTable}
                pendingCell={pendingCell}
                movingTableId={movingTableId}
                allTables={hostState.tables}
                sections={hostState.sections}
                autoAssignServer={hostState.autoAssignServer}
                now={now}
                layoutError={layoutError}
                onClearError={() => setLayoutError(null)}
                onChangeTableStatus={handleChangeTableStatus}
                onCycleTableStatus={handleCycleTableStatus}
                onPlaceNewTable={handlePlaceNewTable}
                onUpdateTableMeta={handleUpdateTableMeta}
                onStartMoveTable={(id) => setMovingTableId(id)}
                onDeleteTable={handleDeleteTable}
                onCancelPendingCell={() => setPendingCell(null)}
              />
            </div>

            <WaitlistPanel
              waitlist={hostState.waitlist}
              tables={hostState.tables}
              sections={hostState.sections}
              now={now}
              sizeFilter={sizeFilter}
              seatingWaitlistId={seatingWaitlistId}
              smsTemplate={hostState.smsTemplate}
              smsProviderConfigured={smsProviderConfigured}
              notifyingId={notifyingId}
              notifyFeedback={notifyFeedback}
              onChangeSizeFilter={setSizeFilter}
              onToggleSeatingMode={setSeatingWaitlistId}
              onSeatWaitlistAtTable={handleSeatWaitlistAtTable}
              onNotifyWaitlistEntry={handleNotifyWaitlistEntry}
              onUpdateWaitlistPhone={handleUpdateWaitlistPhone}
              onUpdateSmsTemplate={(template) =>
                setHostState((prev) => ({ ...prev, smsTemplate: template }))
              }
              onRemoveWaitlistEntry={handleRemoveWaitlistEntry}
              onOpenAddWalkIn={() => setIsAddWalkInOpen(true)}
            />
          </div>
        )}
      </main>

      <AddWalkInModal
        isOpen={isAddWalkInOpen}
        waitlist={hostState.waitlist}
        onClose={() => setIsAddWalkInOpen(false)}
        onAddParty={handleAddWalkInParty}
      />
    </div>
  );
}
