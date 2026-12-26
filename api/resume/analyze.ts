import { ResumeAnalyzeRequestSchema } from '../../server/schemas/agentSchemas';
import { analyzeResumeDeterministic } from '../../src/utils/resumeAnalyzer';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const parsed = ResumeAnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid resume request', details: parsed.error.flatten() });
  }
  if (!parsed.data.consentGranted) {
    return res.status(403).json({ error: 'Student consent is required.' });
  }
  const result = analyzeResumeDeterministic({
    resumeText: parsed.data.resumeText,
    resumeFileName: parsed.data.resumeFileName,
    opportunity: parsed.data.opportunity,
    student: parsed.data.student,
    consentGranted: true,
  });
  return res.status(200).json({ result, mode: 'deterministic' });
}
