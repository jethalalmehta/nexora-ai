import type { IncomingMessage, ServerResponse } from 'http';
import { getGeminiConfig } from '../server/agents/orchestrator';
import { getGoogleCalendarConfig } from '../server/services/googleCalendar';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const gemini = getGeminiConfig();
  const gcal = getGoogleCalendarConfig();
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      ok: true,
      geminiConfigured: gemini.configured,
      geminiModel: gemini.model,
      googleCalendarConfigured: gcal.configured,
      supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    })
  );
}
