-- NEXORA AI — Autonomous Placement Intelligence Agent
-- Supabase PostgreSQL Schema with Row-Level Security (RLS)
-- NEVER expose SUPABASE_SERVICE_ROLE_KEY in frontend code.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Student Profiles
CREATE TABLE IF NOT EXISTS student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  college TEXT,
  degree TEXT DEFAULT 'B.Tech',
  branch TEXT NOT NULL,
  graduation_year INTEGER,
  cgpa NUMERIC(4,2) CHECK (cgpa >= 0 AND cgpa <= 10),
  active_backlogs INTEGER DEFAULT 0 CHECK (active_backlogs >= 0),
  skills TEXT[] DEFAULT '{}',
  available_documents TEXT[] DEFAULT '{}',
  target_role TEXT,
  daily_study_hours NUMERIC(4,2) DEFAULT 3,
  resume_file_name TEXT,
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id)
);

-- 2. Opportunities (with version history)
CREATE TABLE IF NOT EXISTS opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  ctc TEXT DEFAULT 'Not specified',
  location TEXT DEFAULT 'Not specified',
  min_cgpa NUMERIC(4,2),
  allowed_branches TEXT[] DEFAULT '{}',
  max_active_backlogs INTEGER,
  graduation_year INTEGER,
  required_skills TEXT[] DEFAULT '{}',
  rounds TEXT[] DEFAULT '{}',
  required_documents TEXT[] DEFAULT '{}',
  application_deadline DATE,
  assessment_date DATE,
  interview_date DATE,
  apply_url TEXT,
  notice_hash TEXT,
  source TEXT DEFAULT 'Parsed Circular',
  version INTEGER DEFAULT 1,
  version_history JSONB DEFAULT '[]'::jsonb,
  source_excerpts JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Applications (9 statuses, duplicate-safe)
CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES opportunities(id) ON DELETE SET NULL,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'Saved','Application Opened','Awaiting Confirmation','Applied',
    'Assessment Scheduled','Interview','Selected','Rejected','Withdrawn'
  )),
  current_stage TEXT,
  application_url TEXT,
  opened_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  verification_source TEXT,
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, company, role)
);

-- 4. Assessment Results
CREATE TABLE IF NOT EXISTS assessment_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  difficulty TEXT,
  correct INTEGER NOT NULL,
  incorrect INTEGER NOT NULL,
  attempted INTEGER NOT NULL,
  total INTEGER NOT NULL,
  accuracy INTEGER NOT NULL,
  elapsed_seconds INTEGER,
  weak_topics JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Skill Progress
CREATE TABLE IF NOT EXISTS skill_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, topic)
);

-- 6. Preparation Plans
CREATE TABLE IF NOT EXISTS preparation_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES opportunities(id) ON DELETE SET NULL,
  company TEXT NOT NULL,
  role TEXT,
  total_days INTEGER NOT NULL,
  assessment_date DATE,
  daily_study_minutes INTEGER NOT NULL,
  prioritized_topics JSONB DEFAULT '[]'::jsonb,
  days JSONB DEFAULT '[]'::jsonb,
  postponed_tasks JSONB DEFAULT '[]'::jsonb,
  replan_diff JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 7. Daily Tasks
CREATE TABLE IF NOT EXISTS daily_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES preparation_plans(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  topic TEXT,
  difficulty TEXT,
  estimated_minutes INTEGER,
  priority TEXT,
  deadline TEXT,
  reason TEXT,
  completed BOOLEAN DEFAULT false,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 8. Agent Activities
CREATE TABLE IF NOT EXISTS agent_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tool_name TEXT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL,
  explanation TEXT,
  result JSONB,
  source TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 9. Rejection Analyses
CREATE TABLE IF NOT EXISTS rejection_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT,
  stage TEXT NOT NULL,
  confirmed_feedback JSONB DEFAULT '[]'::jsonb,
  possible_explanations JSONB DEFAULT '[]'::jsonb,
  recovery_plan JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 10. Document Metadata
CREATE TABLE IF NOT EXISTS document_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  doc_type TEXT,
  notice_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 11. Calendar Events
CREATE TABLE IF NOT EXISTS calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES opportunities(id) ON DELETE SET NULL,
  company TEXT NOT NULL,
  title TEXT NOT NULL,
  event_type TEXT,
  start_date DATE NOT NULL,
  description TEXT,
  external_event_id TEXT,
  provider TEXT DEFAULT 'local',
  revision_count INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 12. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel TEXT DEFAULT 'in_app',
  title TEXT NOT NULL,
  body TEXT,
  sent_at TIMESTAMPTZ,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Row-Level Security on ALL user-scoped tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'student_profiles','opportunities','applications','assessment_results',
    'skill_progress','preparation_plans','daily_tasks','agent_activities',
    'rejection_analyses','document_metadata','calendar_events','notifications'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format(
      'CREATE POLICY %I_owner_all ON %I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
      tbl, tbl
    );
  END LOOP;
END $$;
