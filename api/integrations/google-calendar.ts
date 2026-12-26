import { getGoogleCalendarConfig, buildGoogleOAuthUrl, createOrUpdateGoogleCalendarEvent } from '../../server/services/googleCalendar';

export default async function handler(req: any, res: any) {
  const gcal = getGoogleCalendarConfig();
  if (req.method === 'GET') {
    if (req.query?.action === 'auth_url') {
      if (!gcal.configured) {
        return res.status(503).json({
          configured: false,
          error: 'Google Calendar OAuth is not configured on the server.',
        });
      }
      return res.status(200).json({ configured: true, url: buildGoogleOAuthUrl('nexora_gcal_state') });
    }
    return res.status(200).json({ configured: gcal.configured });
  }
  if (req.method === 'POST') {
    if (!gcal.configured) {
      return res.status(503).json({ configured: false, error: 'Google Calendar OAuth is not configured.' });
    }
    const { accessToken, eventId, title, description, startDate } = req.body || {};
    if (!accessToken || !title || !startDate) {
      return res.status(400).json({ error: 'accessToken, title, and startDate are required.' });
    }
    try {
      const event = await createOrUpdateGoogleCalendarEvent({ accessToken, eventId, title, description: description || '', startDate });
      return res.status(200).json({ ok: true, event });
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Calendar sync failed' });
    }
  }
  return res.status(405).json({ error: 'Method not allowed' });
}
