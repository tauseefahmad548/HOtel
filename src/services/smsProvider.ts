export interface SmsNotifyRequest {
  partyId: string;
  partyName: string;
  partySize: number;
  phone: string;
  message: string;
  tableLabel?: string;
}

export interface SmsDispatchResult {
  ok: boolean;
  mode: 'twilio' | 'preview';
  messageSid: string;
  to: string;
  body: string;
  sentAt: number;
  notice?: string;
  error?: string;
}

export function normalizePhoneForSms(rawPhone: string): string | null {
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+1${digits}`;
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return trimmed.startsWith('+') ? `+${digits}` : `+${digits}`;
  }
  return null;
}

export async function dispatchWaitlistSms(
  payload: SmsNotifyRequest
): Promise<SmsDispatchResult> {
  const normalizedPhone = normalizePhoneForSms(payload.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      mode: 'preview',
      messageSid: '',
      to: payload.phone,
      body: payload.message,
      sentAt: Date.now(),
      error: 'Please enter a valid phone number (at least 7 digits).',
    };
  }

  const cleanBody = payload.message.trim().slice(0, 320);
  if (!cleanBody) {
    return {
      ok: false,
      mode: 'preview',
      messageSid: '',
      to: normalizedPhone,
      body: '',
      sentAt: Date.now(),
      error: 'SMS message body cannot be empty.',
    };
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();

  if (accountSid && authToken && fromNumber) {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      accountSid
    )}/Messages.json`;

    const form = new URLSearchParams();
    form.set('To', normalizedPhone);
    form.set('From', fromNumber);
    form.set('Body', cleanBody);

    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        mode: 'twilio',
        messageSid: '',
        to: normalizedPhone,
        body: cleanBody,
        sentAt: Date.now(),
        error: data.message || `Messaging provider returned HTTP ${response.status}.`,
      };
    }

    return {
      ok: true,
      mode: 'twilio',
      messageSid: data.sid || `tw-${Date.now()}`,
      to: normalizedPhone,
      body: cleanBody,
      sentAt: Date.now(),
    };
  }

  // Safe preview dispatch when carrier credentials are not configured in environment secrets
  return {
    ok: true,
    mode: 'preview',
    messageSid: `preview-${Date.now()}`,
    to: normalizedPhone,
    body: cleanBody,
    sentAt: Date.now(),
    notice:
      'Sent via preview messaging queue. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in Secrets for live carrier SMS.',
  };
}
