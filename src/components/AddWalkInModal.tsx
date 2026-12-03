import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { WaitlistEntry } from '../types/host';
import { estimateWaitMinutes } from '../utils/hostLogic';

interface AddWalkInModalProps {
  isOpen: boolean;
  waitlist: WaitlistEntry[];
  onClose: () => void;
  onAddParty: (input: {
    partyName: string;
    partySize: number;
    phone?: string;
    notes?: string;
    quotedMinutes: number;
  }) => void;
}

const QUICK_SIZES = [2, 4, 6, 8];

export function AddWalkInModal({
  isOpen,
  waitlist,
  onClose,
  onAddParty,
}: AddWalkInModalProps) {
  const [partyName, setPartyName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [quotedMinutes, setQuotedMinutes] = useState(15);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPartyName('');
      setPartySize(2);
      setPhone('');
      setNotes('');
      setQuotedMinutes(estimateWaitMinutes(waitlist, 2));
      setError(null);
    }
  }, [isOpen, waitlist]);

  if (!isOpen) return null;

  const handleSizeChange = (nextSize: number) => {
    const clamped = Math.max(1, Math.min(16, nextSize));
    setPartySize(clamped);
    setQuotedMinutes(estimateWaitMinutes(waitlist, clamped));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = partyName.trim();
    if (!trimmed) {
      setError('Please enter a party name before adding to the waitlist.');
      return;
    }
    onAddParty({
      partyName: trimmed,
      partySize,
      phone: phone.trim() || undefined,
      notes: notes.trim() || undefined,
      quotedMinutes: Math.max(1, quotedMinutes),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-walkin-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 id="add-walkin-title" className="font-display text-lg font-bold text-slate-900">
            Add Walk-In Party
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add walk-in dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="walkin-party-name" className="mb-1 block text-xs font-medium text-slate-700">
              Party Name
            </label>
            <input
              id="walkin-party-name"
              type="text"
              autoFocus
              value={partyName}
              onChange={(e) => {
                setError(null);
                setPartyName(e.target.value);
              }}
              placeholder="e.g. Nguyen"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="walkin-party-size" className="mb-1 block text-xs font-medium text-slate-700">
              Party Size
            </label>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                {QUICK_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleSizeChange(size)}
                    className={`rounded-lg border px-3 py-2 font-mono text-xs font-medium transition-colors ${
                      partySize === size
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <input
                id="walkin-party-size"
                type="number"
                min={1}
                max={16}
                value={partySize}
                onChange={(e) => handleSizeChange(Number(e.target.value))}
                className="w-20 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="walkin-quoted-wait" className="mb-1 block text-xs font-medium text-slate-700">
                Quoted Wait (min)
              </label>
              <input
                id="walkin-quoted-wait"
                type="number"
                min={5}
                max={180}
                value={quotedMinutes}
                onChange={(e) => setQuotedMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="walkin-phone" className="mb-1 block text-xs font-medium text-slate-700">
                Phone (optional)
              </label>
              <input
                id="walkin-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="555-0123"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="walkin-notes" className="mb-1 block text-xs font-medium text-slate-700">
              Seating Notes (optional)
            </label>
            <input
              id="walkin-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Patio, booth, high chair..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="mt-1 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Add to Waitlist
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
