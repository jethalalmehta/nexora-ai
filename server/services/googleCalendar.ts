/**
 * Real Google Calendar OAuth integration helper.
 * Reports unconfigured honestly when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set.
 */
export function getGoogleCalendarConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || '';
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || '';
  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret && redirectUri),
  };
}

export function buildGoogleOAuthUrl(stateToken: string): string {
  const { clientId, redirectUri, configured } = getGoogleCalendarConfig();
  if (!configured) {
    throw new Error('Google Calendar OAuth credentials are not configured on the server.');
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: 'https://www.googleapis.com/auth/calendar.events',
    state: stateToken,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function createOrUpdateGoogleCalendarEvent(params: {
  accessToken: string;
  eventId?: string;
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD
}): Promise<{ id: string; htmlLink?: string }> {
  const endDateObj = new Date(params.startDate);
  endDateObj.setDate(endDateObj.getDate() + 1);
  const endDate = endDateObj.toISOString().slice(0, 10);

  const body = {
    summary: params.title,
    description: params.description,
    start: { date: params.startDate },
    end: { date: endDate },
    reminders: {
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 24 * 60 }],
    },
  };

  const base = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
  const url = params.eventId ? `${base}/${encodeURIComponent(params.eventId)}` : base;
  const method = params.eventId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errText}`);
  }

  return res.json() as Promise<{ id: string; htmlLink?: string }>;
}
