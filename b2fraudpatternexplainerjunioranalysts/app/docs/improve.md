# Integration Requirements: Fraud Manager & Customer Data with Risk-Wise Division

## Current State Analysis

**What exists:**
- Customer portal (`customer.html`) - basic transfer, balance, transactions
- Pattern Intelligence Hub (`pattern_intelligence_hub.html`) - separate standalone page
- Fraud Signal Dashboard (`fraud_signal_dashboard.html`) - separate analytics page
- Main index.html with landing page and role-based login
- Multiple Python API endpoints in `app/api/endpoints/`
- Temporary AI code in `app/Aitemp_code/` with various feature additions

**What the workflow specifies:**
- 5 roles: customer, fraud_manager, junior_analyst, senior_analyst, bank_ops
- Pattern Intelligence Hub should be integrated as a TAB inside Fraud Manager portal (not separate)
- Complete risk-wise division based on primary_flag patterns
- Customer transactions should flow through ML model → risk scoring → pattern assignment → analyst routing

## Required Changes

### 1. Integrate Pattern Intelligence Hub into Fraud Manager Portal
- Move `pattern_intelligence_hub.html` content into index.html as a tab/section
- The three department cards (Fraud Strategy, Banking Operations, Policy & Strategy) should be sub-tabs within Fraud Manager view
- Remove separate login for Pattern Hub - it should be accessible after Fraud Manager login

### 2. Implement Risk-Wise Division (Primary Flag Based)
The workflow specifies 8 pattern types from the dataset:
- Suspicious Transaction Patterns
- Velocity Spike
- High Risk Score
- Foreign Request
- Ring Pattern
- Behavioral Anomaly
- Device Anomaly
- Synthetic Identity Indicator

**Changes needed:**
- Group transactions in Fraud Manager by these primary_flag values
- Create pattern cards showing fraud rate and case volume per pattern
- Implement assignment engine that routes transactions to analysts based on pattern expertise

### 3. Complete Customer → Pattern Analysis Flow
```
Customer sends money → ML model scores → risk_score + primary_flag assigned
→ If risk_score > threshold → PENDING_TRIAGE
→ Fraud Manager sees in Pattern Intelligence tab (grouped by primary_flag)
→ Fraud Manager assigns to Junior Analyst based on pattern type
→ Junior investigates with LLM explanation
→ Junior decides: Approve/Flag/Escalate
→ If escalated → Senior reviews
→ Senior decides → Bank Ops executes
→ Customer sees outcome
```

### 4. Database Schema Updates
The workflow specifies adding 13 missing columns to the DataSet table for the ML model:
- prev_address_months_count
- current_address_months_count
- days_since_request
- intended_balcon_amount
- bank_branch_count_8w
- date_of_birth_distinct_emails_4w
- email_is_free
- phone_home_valid
- phone_mobile_valid
- source
- keep_alive_session
- device_distinct_emails_8w
- month

### 5. Supabase Table Setup
Create the full schema with:
- profiles table with role-based RLS
- customers table
- transactions table with state lifecycle
- assignments table
- reviews table
- disputes table
- account_holds table
- compliance_exports table
- case_embeddings table (for pgvector similarity search)

### 6. Role-Based Access Control
Implement proper RLS policies:
- Customer sees only their own transactions
- Junior sees only assigned transactions
- Fraud Manager and Senior see all transactions
- Each role has restricted chatbot access scoped to their data

### 7. Missing Features to Add
Based on workflow spec:
- **Customer Portal:** Dispute raising, ticket tracking, trusted beneficiaries, scheduled transfers
- **Fraud Manager:** Daily Claude briefing, assignment reasoning panel, analyst workload heatmap
- **Junior Analyst:** Training mode with score guessing, "Ask senior" inline comments
- **Senior Analyst:** Delta narrative comparing junior notes vs SHAP, pattern clustering
- **Bank Ops:** Account holds execution, reversals ledger, compliance exports, system rules editor

### 8. Real-time Updates
- Implement auto-polling or WebSockets for live transaction queues
- When customer initiates transfer, it should appear in analyst queue in real-time
- Cross-role visibility (Junior sees when Senior resolves their escalated case)

### 9. Login System
- Replace dropdown role-switching with proper mock login screen
- Store persona in localStorage
- Lock UI to specific role tools

## Summary

The main integration needed is:
1. **Pattern Intelligence Hub → Fraud Manager tab** (not separate page)
2. **Customer transactions → ML scoring → Pattern grouping → Analyst assignment** (complete flow)
3. **Risk-wise division** based on the 8 primary_flag patterns from the dataset
4. **Database schema completion** with missing columns and proper RLS
5. **Role-based features** as specified in workflow for each of the 5 roles

The temporary AI code in `app/Aitemp_code/` contains various feature additions that need to be reviewed and integrated into the main codebase following the workflow architecture.
