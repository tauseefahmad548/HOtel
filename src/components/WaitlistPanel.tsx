import React, { useState } from 'react';
import {
  CheckCircle2,
  MessageSquare,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DiningSection,
  FloorTable,
  PartySizeFilter,
  TableStatus,
  WaitlistEntry,
} from '../types/host';
import {
  DEFAULT_SMS_TEMPLATE,
  ZONE_LABELS,
  filterWaitlistBySize,
  findCompatibleOpenTables,
  formatWaitMinutes,
  suggestServerForTable,
} from '../utils/hostLogic';

interface WaitlistPanelProps {
  waitlist: WaitlistEntry[];
  tables: FloorTable[];
  sections: DiningSection[];
  now: number;
  sizeFilter: PartySizeFilter;
  seatingWaitlistId: string | null;
  smsTemplate: string;
  smsProviderConfigured: boolean;
  notifyingId: string | null;
  notifyFeedback: { entryId: string; type: 'success' | 'error'; text: string } | null;
  onChangeSizeFilter: (filter: PartySizeFilter) => void;
  onToggleSeatingMode: (entryId: string | null) => void;
  onSeatWaitlistAtTable: (entryId: string, tableId: string) => void;
  onNotifyWaitlistEntry: (entry: WaitlistEntry, phoneOverride?: string) => Promise<boolean>;
  onUpdateWaitlistPhone: (entryId: string, phone: string) => void;
  onUpdateSmsTemplate: (template: string) => void;
  onRemoveWaitlistEntry: (entryId: string) => void;
  onOpenAddWalkIn: () => void;
}

const SIZE_FILTER_TABS: { id: PartySizeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: '1-2', label: '1–2' },
  { id: '3-4', label: '3–4' },
  { id: '5+', label: '5+' },
];

function formatShortTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function WaitlistPanel({
  waitlist,
  tables,
  sections,
  now,
  sizeFilter,
  seatingWaitlistId,
  smsTemplate,
  smsProviderConfigured,
  notifyingId,
  notifyFeedback,
  onChangeSizeFilter,
  onToggleSeatingMode,
  onSeatWaitlistAtTable,
  onNotifyWaitlistEntry,
  onUpdateWaitlistPhone,
  onUpdateSmsTemplate,
  onRemoveWaitlistEntry,
  onOpenAddWalkIn,
}: WaitlistPanelProps) {
  const [isMessagingOpen, setIsMessagingOpen] = useState(false);
  const [editingPhoneForId, setEditingPhoneForId] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const filteredEntries = filterWaitlistBySize(waitlist, sizeFilter);
  const totalGuests = waitlist.reduce((sum, entry) => sum + entry.partySize, 0);

  const handleNotifyClick = async (entry: WaitlistEntry) => {
    setPhoneError(null);
    if (!entry.phone || !entry.phone.trim()) {
      setEditingPhoneForId(entry.id);
      setPhoneDraft('');
      return;
    }
    await onNotifyWaitlistEntry(entry);
  };

  const handlePhoneAndNotifySubmit = async (e: React.FormEvent, entry: WaitlistEntry) => {
    e.preventDefault();
    const trimmed = phoneDraft.trim();
    if (!trimmed) {
      setPhoneError('Enter a guest mobile number to send an SMS.');
      return;
    }
    onUpdateWaitlistPhone(entry.id, trimmed);
    const ok = await onNotifyWaitlistEntry({ ...entry, phone: trimmed }, trimmed);
    if (ok) {
      setEditingPhoneForId(null);
      setPhoneDraft('');
      setPhoneError(null);
    }
  };

  return (
    <aside
      aria-label="Walk-in waitlist"
      className="flex flex-col rounded-xl border border-slate-200 bg-white"
    >
      <div className="border-b border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Walk-In Waitlist</h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {waitlist.length} {waitlist.length === 1 ? 'party' : 'parties'} · {totalGuests} guests
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMessagingOpen((v) => !v)}
              aria-expanded={isMessagingOpen}
              aria-label="SMS template and messaging settings"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                isMessagingOpen
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              SMS
            </button>
            <button
              type="button"
              onClick={onOpenAddWalkIn}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Party
            </button>
          </div>
        </div>

        {/* Expandable SMS Messaging Configuration Drawer */}
        {isMessagingOpen && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-900">
                SMS Dispatch: {smsProviderConfigured ? 'Twilio Live' : 'Preview Queue'}
              </span>
              <button
                type="button"
                onClick={() => onUpdateSmsTemplate(DEFAULT_SMS_TEMPLATE)}
                className="text-[11px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
              >
                Reset template
              </button>
            </div>
            <label
              htmlFor="sms-template-input"
              className="mt-2 mb-1 block text-[11px] font-medium text-slate-600"
            >
              Automated Ready Message ({'{party}'}, {'{size}'}, {'{table}'})
            </label>
            <textarea
              id="sms-template-input"
              rows={2}
              value={smsTemplate}
              onChange={(e) => onUpdateSmsTemplate(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        )}

        {/* Party size filter segmented tabs */}
        <div
          role="group"
          aria-label="Filter waitlist by party size"
          className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1"
        >
          {SIZE_FILTER_TABS.map((tab) => {
            const count = filterWaitlistBySize(waitlist, tab.id).length;
            const isActive = sizeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onChangeSizeFilter(tab.id)}
                className={`whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label} <span className="font-mono text-[11px] text-slate-400 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Queue list */}
      <div className="flex-1 divide-y divide-slate-100">
        {waitlist.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Users className="mb-3 h-7 w-7 text-slate-300" aria-hidden="true" />
            <p className="font-display text-sm font-semibold text-slate-900">Waitlist is clear</p>
            <p className="mt-1 max-w-[240px] text-xs text-slate-500">
              No walk-in parties are waiting right now. Add a party when the dining room fills up.
            </p>
            <button
              type="button"
              onClick={onOpenAddWalkIn}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              + Add Walk-In
            </button>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No waiting parties in size {sizeFilter}.
            </p>
            <button
              type="button"
              onClick={() => onChangeSizeFilter('all')}
              className="mt-2 text-xs font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700"
            >
              Show all waiting parties
            </button>
          </div>
        ) : (
          filteredEntries.map((entry, idx) => {
            const waitedMins = formatWaitMinutes(entry.addedAt, now);
            const isOverQuote = waitedMins >= entry.quotedMinutes;
            const isSelectingTable = seatingWaitlistId === entry.id;
            const isNotifying = notifyingId === entry.id;
            const isEditingPhone = editingPhoneForId === entry.id;
            const rowFeedback =
              notifyFeedback?.entryId === entry.id ? notifyFeedback : null;
            const compatibleTables = findCompatibleOpenTables(tables, entry.partySize);
            const openTablesAnySize = tables
              .filter((t) => t.status === TableStatus.Open)
              .sort((a, b) => b.seats - a.seats);

            return (
              <div
                key={entry.id}
                data-testid={`waitlist-row-${entry.partyName}`}
                className={`p-4 transition-colors ${isSelectingTable ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <h3 className="truncate font-display text-sm font-semibold text-slate-900">
                        {entry.partyName}
                      </h3>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {entry.partySize} {entry.partySize === 1 ? 'guest' : 'guests'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          isOverQuote ? 'font-semibold text-amber-700' : 'text-slate-600'
                        }`}
                      >
                        {waitedMins}m / {entry.quotedMinutes}m quoted
                      </span>
                    </div>

                    {entry.phone && (
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {entry.phone}
                      </p>
                    )}

                    {entry.notes && (
                      <p className="mt-1 text-xs text-slate-500">{entry.notes}</p>
                    )}

                    {entry.notifiedAt && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Notified via SMS at {formatShortTime(entry.notifiedAt)}
                        {entry.notifyMode === 'preview' ? ' (Preview)' : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isNotifying}
                      onClick={() => handleNotifyClick(entry)}
                      aria-label={`Notify ${entry.partyName} by SMS`}
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                        entry.notifiedAt
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <MessageSquare className="h-3 w-3" aria-hidden="true" />
                      {isNotifying ? 'Sending...' : entry.notifiedAt ? 'Resend' : 'Notify'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleSeatingMode(isSelectingTable ? null : entry.id)}
                      aria-label={`Seat ${entry.partyName}, party of ${entry.partySize}`}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        isSelectingTable
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isSelectingTable ? 'Cancel' : 'Seat'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveWaitlistEntry(entry.id)}
                      aria-label={`Remove ${entry.partyName} from waitlist`}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Inline SMS confirmation or error message */}
                {rowFeedback && (
                  <div
                    role={rowFeedback.type === 'error' ? 'alert' : 'status'}
                    className={`mt-2 rounded-md border px-2.5 py-1.5 text-xs ${
                      rowFeedback.type === 'error'
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    {rowFeedback.text}
                  </div>
                )}

                {/* Inline phone capture if Notify was clicked on a party without a phone number */}
                {isEditingPhone && (
                  <form
                    onSubmit={(e) => handlePhoneAndNotifySubmit(e, entry)}
                    className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5"
                  >
                    <label
                      htmlFor={`notify-phone-${entry.id}`}
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      Add mobile number to notify {entry.partyName}
                    </label>
                    {phoneError && (
                      <p role="alert" className="mb-1.5 text-xs text-red-700">
                        {phoneError}
                      </p>
                    )}
                    <div className="flex items-center gap-1.5">
                      <input
                        id={`notify-phone-${entry.id}`}
                        type="tel"
                        autoFocus
                        value={phoneDraft}
                        onChange={(e) => {
                          setPhoneError(null);
                          setPhoneDraft(e.target.value);
                        }}
                        placeholder="555-234-0199"
                        className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isNotifying}
                        className="whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Send SMS
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPhoneForId(null);
                          setPhoneError(null);
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Inline compatible table picker */}
                {isSelectingTable && (
                  <div className="mt-3 rounded-lg border border-blue-200 bg-white p-3">
                    {compatibleTables.length > 0 ? (
                      <>
                        <p className="mb-2 text-xs font-medium text-slate-700">
                          Choose an open table (or click one on the floor map):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {compatibleTables.map((t) => {
                            const sug = suggestServerForTable(t, sections, tables);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => onSeatWaitlistAtTable(entry.id, t.id)}
                                className="whitespace-nowrap rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:border-emerald-500 hover:bg-emerald-100"
                              >
                                {t.label} ({t.seats}p · {ZONE_LABELS[t.zone]}
                                {sug.serverName ? ` · ${sug.serverName}` : ''})
                              </button>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <p className="text-xs text-amber-800">
                          No open tables currently seat {entry.partySize}+ guests.
                        </p>
                        {openTablesAnySize.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">Seat anyway at:</span>
                            {openTablesAnySize.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => onSeatWaitlistAtTable(entry.id, t.id)}
                                className="whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                {t.label} ({t.seats}p)
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
