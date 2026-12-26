import { RejectionAnalyzeRequestSchema } from '../../server/schemas/agentSchemas';
import { analyzeRejectionDeterministic } from '../../src/utils/rejectionAnalyzer';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const parsed = RejectionAnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid rejection request', details: parsed.error.flatten() });
  }
  const record = analyzeRejectionDeterministic({
    input: {
      company: parsed.data.company,
      role: parsed.data.role,
      stage: parsed.data.stage,
      assessmentScore: parsed.data.assessmentScore,
      questionsAttempted: parsed.data.questionsAttempted,
      interviewFeedback: parsed.data.interviewFeedback,
      difficultTopics: parsed.data.difficultTopics,
      personalObservations: parsed.data.personalObservations,
      rejectionEmail: parsed.data.rejectionEmail,
    },
    previousRejections: parsed.data.previousRejections,
    practiceHistory: parsed.data.practiceHistory,
    opportunities: parsed.data.opportunities,
  });
  return res.status(200).json({ record, mode: 'deterministic' });
}
