import { generatePreparationPlanDeterministic } from '../../src/utils/adaptivePlanner';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { opportunity, student, skillScores, practiceHistory, existingPlan } = req.body || {};
  if (!opportunity || !student) {
    return res.status(400).json({ error: 'Missing opportunity or student.' });
  }
  const plan = generatePreparationPlanDeterministic({
    opportunity,
    student,
    skillScores: skillScores || {},
    practiceHistory: practiceHistory || [],
    existingPlan: existingPlan || null,
    generatedBy: 'deterministic',
  });
  return res.status(200).json({ plan });
}
