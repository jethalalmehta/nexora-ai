import { getGeminiConfig, extractNoticeWithGemini } from '../../server/agents/orchestrator';
import { parseNoticeDeterministic } from '../../src/utils/noticeParser';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { rawText, attachment } = req.body || {};
  if (!rawText && !attachment) {
    return res.status(400).json({ error: 'Provide either rawText or a file attachment.' });
  }
  const gemini = getGeminiConfig();
  if (gemini.configured) {
    try {
      const draft = await extractNoticeWithGemini({ rawText, attachment });
      return res.status(200).json({ draft, mode: 'gemini', model: gemini.model });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Gemini extraction failed',
        mode: 'gemini_failed',
      });
    }
  }
  if (attachment && attachment.mimeType !== 'text/plain' && !rawText) {
    return res.status(503).json({
      error: 'PDF/image extraction requires GEMINI_API_KEY configured on the server.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
  }
  const draft = parseNoticeDeterministic(String(rawText || ''));
  return res.status(200).json({
    draft,
    mode: 'deterministic',
    notice: 'Extracted using deterministic parser because GEMINI_API_KEY is not configured.',
  });
}
