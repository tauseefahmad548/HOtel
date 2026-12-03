import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dispatchWaitlistSms } from './src/services/smsProvider.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/sms/status', (_req, res) => {
    const configured = Boolean(
      process.env.TWILIO_ACCOUNT_SID?.trim() &&
        process.env.TWILIO_AUTH_TOKEN?.trim() &&
        process.env.TWILIO_FROM_NUMBER?.trim()
    );
    res.json({
      provider: configured ? 'twilio' : 'preview',
      configured,
    });
  });

  app.post('/api/sms/notify', async (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid request payload.' });
      return;
    }

    const partyId = typeof body.partyId === 'string' ? body.partyId : '';
    const partyName = typeof body.partyName === 'string' ? body.partyName.trim() : '';
    const partySize =
      typeof body.partySize === 'number' && Number.isFinite(body.partySize)
        ? body.partySize
        : 1;
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const tableLabel = typeof body.tableLabel === 'string' ? body.tableLabel.trim() : undefined;

    if (!partyName || !phone || !message) {
      res.status(400).json({
        ok: false,
        error: 'Party name, phone number, and SMS message are required.',
      });
      return;
    }

    try {
      const result = await dispatchWaitlistSms({
        partyId,
        partyName,
        partySize,
        phone,
        message,
        tableLabel,
      });

      if (!result.ok) {
        res.status(400).json(result);
        return;
      }

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to dispatch SMS notification.';
      res.status(502).json({ ok: false, error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tableline server listening on http://localhost:${PORT}`);
  });
}

startServer();
