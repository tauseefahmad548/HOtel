import { WaitlistEntry } from '../types/host';
import { formatSmsMessage } from '../utils/hostLogic';

export interface SmsStatusResponse {
  provider: 'twilio' | 'preview';
  configured: boolean;
}

export interface SendWaitlistSmsResponse {
  ok: boolean;
  mode: 'twilio' | 'preview';
  messageSid: string;
  to: string;
  body: string;
  sentAt: number;
  notice?: string;
  error?: string;
}

export async function fetchSmsProviderStatus(): Promise<SmsStatusResponse> {
  const res = await fetch('/api/sms/status');
  if (!res.ok) {
    return { provider: 'preview', configured: false };
  }
  return (await res.json()) as SmsStatusResponse;
}

export async function sendReadySmsNotification(params: {
  entry: WaitlistEntry;
  template: string;
  readyTableLabel?: string;
  phoneOverride?: string;
}): Promise<SendWaitlistSmsResponse> {
  const phone = (params.phoneOverride ?? params.entry.phone ?? '').trim();
  const message = formatSmsMessage(params.template, params.entry, params.readyTableLabel);

  const response = await fetch('/api/sms/notify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      partyId: params.entry.id,
      partyName: params.entry.partyName,
      partySize: params.entry.partySize,
      phone,
      tableLabel: params.readyTableLabel,
      message,
    }),
  });

  const data = (await response.json().catch(() => ({
    ok: false,
    error: 'Failed to parse messaging service response.',
  }))) as SendWaitlistSmsResponse;

  if (!response.ok || !data.ok) {
    return {
      ok: false,
      mode: data.mode ?? 'preview',
      messageSid: '',
      to: phone,
      body: message,
      sentAt: Date.now(),
      error: data.error || `Messaging request failed (${response.status}).`,
    };
  }

  return data;
}
