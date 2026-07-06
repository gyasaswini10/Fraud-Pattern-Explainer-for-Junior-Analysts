-- 1. Enable pgvector for similarity search
create extension if not exists vector;

-- 2. Core Entities
create table if not exists profiles (
  id uuid primary key references auth.users,
  role text check (role in ('customer','fraud_manager','junior_analyst','senior_analyst','bank_ops')),
  full_name text,
  senior_eligible boolean default false,
  created_at timestamptz default now()
);

create table if not exists customers (
  id uuid primary key references profiles(id),
  account_number text unique,
  balance numeric default 0
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id),
  amount numeric,
  type text,                      -- Wire / UPI / Card / Cash-Out
  model_features jsonb,           -- the 30 NeurIPS BAF features
  risk_score numeric,
  severity text,                  -- Low / Medium / High
  shap_top_features jsonb,
  state text default 'PENDING',   -- PENDING / UNDER_REVIEW / LOW_CONCERN / ESCALATED / APPROVED / CONFIRMED_FRAUD
  created_at timestamptz default now()
);

-- 3. Workflows
create table if not exists assignments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  analyst_id uuid references profiles(id),
  assigned_at timestamptz default now()
);

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  analyst_id uuid references profiles(id),
  decision text,
  notes text,
  created_at timestamptz default now()
);

create table if not exists disputes (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  customer_id uuid references customers(id),
  reason text check (reason in ('wrong_amount','wrong_recipient','not_me','other')),
  description text,
  status text default 'OPEN',     -- OPEN / IN_REVIEW / REVERSAL_APPROVED / REJECTED / RESOLVED
  assigned_to uuid references profiles(id),
  created_at timestamptz default now()
);

create table if not exists account_holds (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  status text,                    -- HELD / RELEASED / REVERSED
  reason text,                    -- 'confirmed_fraud' or 'dispute_reversal'
  executed_by uuid references profiles(id),
  executed_at timestamptz
);

create table if not exists compliance_exports (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  file_url text,
  generated_at timestamptz default now()
);

-- 4. System Tables
create table if not exists training_scenarios (
  id uuid primary key default gen_random_uuid(),
  scenario_data jsonb,
  correct_score numeric,
  correct_severity text
);

create table if not exists system_rules (
  id uuid primary key default gen_random_uuid(),
  high_threshold numeric default 0.7,
  medium_threshold numeric default 0.4,
  updated_by uuid,
  updated_at timestamptz
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  role text,
  action text,
  from_state text,
  to_state text,
  created_at timestamptz default now()
);

-- For semantic "Similar Cases" search via Hugging Face embeddings
create table if not exists case_embeddings (
  transaction_id uuid primary key references transactions(id),
  embedding vector(384)            -- matches all-MiniLM-L6-v2 output size
);

-- 5. Row-Level Security (RLS)
alter table transactions enable row level security;
alter table disputes enable row level security;

-- Drop policies if they already exist to avoid errors on re-run
drop policy if exists "customer sees own transactions" on transactions;
drop policy if exists "junior sees only assigned transactions" on transactions;
drop policy if exists "fraud_manager and senior_analyst see all" on transactions;
drop policy if exists "customer sees own disputes" on disputes;

create policy "customer sees own transactions" on transactions
  for select using (customer_id = auth.uid());

create policy "junior sees only assigned transactions" on transactions
  for select using (
    exists (select 1 from assignments
            where assignments.transaction_id = transactions.id
            and assignments.analyst_id = auth.uid())
  );

create policy "fraud_manager and senior_analyst see all" on transactions
  for select using (
    exists (select 1 from profiles
            where profiles.id = auth.uid()
            and profiles.role in ('fraud_manager','senior_analyst','bank_ops'))
  );

create policy "customer sees own disputes" on disputes
  for select using (customer_id = auth.uid());

-- 6. Similar Cases RPC Match Function
create or replace function match_similar_cases(query_txn_id uuid, match_count int)
returns table (transaction_id uuid, similarity float)
language sql as $$
  select b.transaction_id, 1 - (a.embedding <=> b.embedding) as similarity
  from case_embeddings a, case_embeddings b
  where a.transaction_id = query_txn_id and b.transaction_id != query_txn_id
  order by a.embedding <=> b.embedding
  limit match_count;
$$;


-- =========================================================
-- SECTION 14: Historical DataSet Table Backfill
-- =========================================================
-- Note: It assumes public."DataSet" already exists.
-- Adding the 13 missing columns:

alter table public."DataSet"
  add column if not exists prev_address_months_count bigint,
  add column if not exists current_address_months_count bigint,
  add column if not exists days_since_request double precision,
  add column if not exists intended_balcon_amount double precision,
  add column if not exists bank_branch_count_8w bigint,
  add column if not exists date_of_birth_distinct_emails_4w bigint,
  add column if not exists email_is_free bigint,
  add column if not exists phone_home_valid bigint,
  add column if not exists phone_mobile_valid bigint,
  add column if not exists source text,
  add column if not exists keep_alive_session bigint,
  add column if not exists device_distinct_emails_8w bigint,
  add column if not exists month bigint;

-- Create lowercase view for convenience
create or replace view dataset as select * from public."DataSet";

-- =========================================================
-- PREVIOUS TABLES (Kept from old schema just in case)
-- =========================================================
CREATE TABLE IF NOT EXISTS fraud_patterns (
    pattern_id TEXT PRIMARY KEY,
    pattern_name TEXT NOT NULL,
    top_features TEXT NOT NULL,
    seen_count INTEGER DEFAULT 0,
    fraud_rate NUMERIC DEFAULT 0.0,
    previous_action TEXT DEFAULT 'None',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS pattern_actions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    pattern_id TEXT REFERENCES fraud_patterns(pattern_id),
    action_type TEXT NOT NULL,
    status TEXT DEFAULT 'SIMULATED',
    analyst_name TEXT NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);
