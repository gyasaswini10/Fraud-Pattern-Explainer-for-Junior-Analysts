import os
import json
import logging
import pickle
import ast
import pandas as pd
from datetime import datetime
from typing import List, Dict, Any

logger = logging.getLogger("FraudReasoner.TransactionService")

# Locate directories
parent_dir_path = os.path.dirname(os.path.realpath(__file__))
DB_SUB_DIR = os.path.abspath(os.path.join(parent_dir_path, "DataBaseSubstitute"))
TRANSACTIONS_JSON = os.path.join(DB_SUB_DIR, "transactions.json")

# Model and Encoder paths
MODEL_PATH = os.path.join(parent_dir_path, "b2fraud_model.pkl")
ENCODERS_PATH = os.path.join(parent_dir_path, "label_encoders.pkl")

# Global in-memory cache
_MEM_TRANSACTIONS = None

def get_supabase_client():
    from app.core.config import supabase_client
    return supabase_client

def get_transactions() -> List[Dict[str, Any]]:
    global _MEM_TRANSACTIONS
    if _MEM_TRANSACTIONS is not None:
        return _MEM_TRANSACTIONS

    # Load local transactions first to merge
    local_txns = []
    if os.path.exists(TRANSACTIONS_JSON):
        try:
            with open(TRANSACTIONS_JSON, 'r', encoding='utf-8') as f:
                local_txns = json.load(f)
        except Exception as e:
            logger.error(f"Failed to read transactions.json: {e}")

    # 1. Fetch from Supabase
    supabase_client = get_supabase_client()
    supabase_txns = []
    fetched_from_supabase = False
    if supabase_client:
        logger.info("Fetching transactions from Supabase (TransactionService)...")
        try:
            table_name = os.getenv('SUPABASE_TABLE', 'DataSet')
            all_rows = []
            page_size = 1000
            offset = 0
            while True:
                res = supabase_client.table(table_name).select('*').range(offset, offset + page_size - 1).execute()
                if not res.data:
                    break
                all_rows.extend(res.data)
                if len(res.data) < page_size or offset >= 9000:
                    break
                offset += page_size
            logger.info(f"Fetched {len(all_rows)} rows from Supabase.")
            
            for i, row in enumerate(all_rows):
                fi_raw = row.get('feature_importances', '{}')
                if isinstance(fi_raw, dict):
                    fi_str = json.dumps(fi_raw)
                elif isinstance(fi_raw, str):
                    try:
                        json.loads(fi_raw)
                        fi_str = fi_raw
                    except Exception:
                        try:
                            # Handle single-quoted python dict strings
                            parsed = ast.literal_eval(fi_raw)
                            if isinstance(parsed, dict):
                                fi_str = json.dumps(parsed)
                            else:
                                fi_str = '{}'
                        except Exception:
                            fi_str = '{}'
                else:
                    fi_str = '{}'

                raw_ip = row.get('ip_country_mismatch', 0)
                ip_mismatch = "Yes" if raw_ip in (1, '1', True, 'Yes', 'yes') else "No"

                txn = {
                    'id': row.get('transaction_id', f'TXN-{datetime.now().strftime("%Y%m%d%H%M%S")}-{i}'),
                    'transaction_time': row.get('transaction_time', datetime.now().strftime('%Y-%m-%d %H:%M:%S')),
                    'customer_name': row.get('customer_name', f'Customer_{i}'),
                    'customer_age': int(row.get('customer_age', 0)) if row.get('customer_age') else 0,
                    'income': float(row.get('income', 0)) if row.get('income') else 0.0,
                    'occupation': row.get('occupation', 'Unknown'),
                    'employment_status': row.get('employment_status', 'Unknown'),
                    'housing_status': row.get('housing_status', 'Unknown'),
                    'account_holder_type': row.get('account_holder_type', 'Standard'),
                    'amount': float(row.get('transaction_amount', 5000.0)),
                    'type': row.get('payment_type', 'Net Banking'),
                    'balance_before_txn': float(row.get('balance_before_txn', 0)) if row.get('balance_before_txn') else 0.0,
                    'balance_after_txn': float(row.get('balance_after_txn', 0)) if row.get('balance_after_txn') else 0.0,
                    'payment_behaviour': row.get('payment_behaviour', 'Unknown'),
                    'risk_score': float(row.get('risk_score', 0)) if row.get('risk_score') else 0.0,
                    'credit_risk_score': int(row.get('credit_risk_score', 0)) if row.get('credit_risk_score') else 0,
                    'primary_flag': row.get('primary_flag', 'Suspicious Transaction Patterns'),
                    'is_fraud': int(row.get('is_fraud', 1)),
                    'feature_importances': fi_str,
                    'similarity_rate': float(row.get('similarity_rate', 0)) if row.get('similarity_rate') else 0.0,
                    'device_age_days': int(row.get('device_age_days', 0)) if row.get('device_age_days') else 0,
                    'device_os': row.get('device_os', 'Unknown'),
                    'device_fraud_count': int(row.get('device_fraud_count', 0)) if row.get('device_fraud_count') else 0,
                    'ip_country_mismatch': ip_mismatch,
                    'foreign_request': int(row.get('foreign_request', 0)) if row.get('foreign_request') else 0,
                    'failed_logins': int(row.get('failed_logins', 0)) if row.get('failed_logins') else 0,
                    'velocity_6h': float(row.get('velocity_6h', 0)) if row.get('velocity_6h') else 0.0,
                    'velocity_24h': float(row.get('velocity_24h', 0)) if row.get('velocity_24h') else 0.0,
                    'velocity_4w': float(row.get('velocity_4w', 0)) if row.get('velocity_4w') else 0.0,
                    'name_email_similarity': float(row.get('name_email_similarity', 0)) if row.get('name_email_similarity') else 0.0,
                    'zip_count_4w': int(row.get('zip_count_4w', 0)) if row.get('zip_count_4w') else 0,
                    'bank_months_count': int(row.get('bank_months_count', 0)) if row.get('bank_months_count') else 0,
                    'has_other_cards': int(row.get('has_other_cards', 0)) if row.get('has_other_cards') else 0,
                    'proposed_credit_limit': float(row.get('proposed_credit_limit', 0)) if row.get('proposed_credit_limit') else 0.0,
                    'credit_utilization_ratio': float(row.get('credit_utilization_ratio', 0)) if row.get('credit_utilization_ratio') else 0.0,
                    'num_bank_accounts': int(row.get('num_bank_accounts', 0)) if row.get('num_bank_accounts') else 0,
                    'num_credit_cards': int(row.get('num_credit_cards', 0)) if row.get('num_credit_cards') else 0,
                    'num_credit_inquiries': int(row.get('num_credit_inquiries', 0)) if row.get('num_credit_inquiries') else 0,
                    'session_length_in_minutes': float(row.get('session_length_in_minutes', 0)) if row.get('session_length_in_minutes') else 0.0,
                    'review_status': row.get('review_status', 'Transaction Successful(Default)'),
                    'reviewed_by': row.get('reviewed_by', 'Pending'),
                    'date_of_review': row.get('date_of_review', 'Pending'),
                    'from_account_number': row.get('from_account_number', ''),
                    'to_account_number': row.get('to_account_number', ''),
                    # Supabase has no dedicated assigned_to column — reviewed_by holds the analyst name after a claim
                    'assigned_to': row.get('assigned_to') or (
                        row.get('reviewed_by', '')
                        if row.get('reviewed_by', '') not in ('', 'Pending', 'Not Reviewed')
                        else ''
                    ),
                    'assigned_by': row.get('assigned_by', ''),
                    'analyst_notes': row.get('analyst_notes', ''),
                    'analyst_name': row.get('analyst_name', ''),
                    'escalation_timestamp': row.get('escalation_timestamp', ''),
                    'junior_confidence_level': row.get('junior_confidence_level', 50),
                    'junior_evidence_checklist': row.get('junior_evidence_checklist', []),
                    'junior_risk_factors': row.get('junior_risk_factors', []),
                    'senior_decision': row.get('senior_decision', ''),
                    'senior_notes': row.get('senior_notes', ''),
                    'senior_justification': row.get('senior_justification', ''),
                    'senior_timestamp': row.get('senior_timestamp', ''),
                    'senior_authorizations': row.get('senior_authorizations', {}),
                    'review_notes': row.get('review_notes', ''),
                    'decision': row.get('decision', ''),
                    'analyst_id': row.get('analyst_id', ''),
                    'escalation_level': row.get('escalation_level', ''),
                    'case_status': row.get('case_status', 'OPEN' if 'pending' in str(row.get('review_status', '')).lower() else ''),
                    'created_by': row.get('created_by') or ("bhanu@fraudreasoner.com" if str(row.get('from_account_number', '')).strip() == "ACC0927914560" else ("usha@fraudreasoner.com" if str(row.get('from_account_number', '')).strip() == "ACC4103865719" else ("sneha@fraudreasoner.com" if str(row.get('from_account_number', '')).strip() == "ACC4685366498" else ("customer@fraudreasoner.com" if str(row.get('transaction_id', '')).startswith("TXN-") and str(row.get('transaction_id', '')).endswith("-M") else "DATASET")))),
                    'created_at': row.get('created_at') or row.get('transaction_time') or datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                    'transaction_source': row.get('transaction_source') or ("CUSTOMER_PORTAL" if str(row.get('transaction_id', '')).startswith("TXN-") and str(row.get('transaction_id', '')).endswith("-M") else "DATASET"),
                    'transaction_direction': row.get('transaction_direction') or ("DEBIT" if str(row.get('transaction_id', '')).startswith("TXN-") and str(row.get('transaction_id', '')).endswith("-M") else "DEBIT"),
                    'beneficiary_name': row.get('beneficiary_name') or ("Bhanu Teja" if str(row.get('to_account_number', '')).strip() == "ACC0927914560" else ("Usha Srinivasan" if str(row.get('to_account_number', '')).strip() == "ACC4103865719" else ("Sneha Menon" if str(row.get('to_account_number', '')).strip() == "ACC4685366498" else ("Unknown Customer" if not str(row.get('transaction_id', '')).startswith("TXN-") else "Unknown Beneficiary"))))
                }
                supabase_txns.append(txn)
            fetched_from_supabase = True
        except Exception as e:
            logger.error(f"Supabase fetch failed in TransactionService: {e}")
            pass

    base_txns = supabase_txns if fetched_from_supabase else []

    if not fetched_from_supabase:
        if local_txns:
            base_txns = local_txns
        else:
            logger.info("No cached local transactions, fallback to generate fresh from Base_csv.txt...")
            csv_path = os.path.join(parent_dir_path, "db", "Base_csv.txt")
            if os.path.exists(csv_path):
                try:
                    import numpy as np
                    df = pd.read_csv(csv_path)
                    sample_df = df[df['fraud_bool'] == 1].copy()
                    
                    np.random.seed(42)
                    sample_df['risk_score_tmp'] = np.random.randint(75, 100, size=len(sample_df))
                    sample_df = sample_df.sort_values(by='risk_score_tmp', ascending=False).reset_index(drop=True)

                    for i in range(len(sample_df)):
                        row = sample_df.iloc[i]
                        risk_score = int(row['risk_score_tmp'])
                        is_f = 1
                        feat_imp = {
                            'foreign_request': 0.35,
                            'velocity_6h': 0.25,
                            'device_os': 0.15,
                            'income': 0.15,
                            'days_since_request': 0.10
                        }
                        amount = float(row['intended_balcon_amount']) if pd.notnull(row['intended_balcon_amount']) and row['intended_balcon_amount'] >= 0 else 5000.0
                        type_str = row['payment_type']
                        device_age = int(row['bank_months_count'] * 30) if row['bank_months_count'] > 0 else 5
                        failed_logins = int(row['velocity_6h'] % 4)
                        ip_mismatch = "Yes" if row['foreign_request'] == 1 else "No"

                        primary_flag = "Suspicious Transaction Patterns"
                        if ip_mismatch == "Yes": primary_flag = "Geolocation Mismatch"
                        if risk_score > 85: primary_flag = "Account Takeover Indicators"
                        if amount > 5000: primary_flag = "Large Value Transfer"

                        txn = {
                            'id': row['transaction_id'] if 'transaction_id' in row else f'TXN-{datetime.now().strftime("%Y%m%d%H%M%S")}-{i}',
                            'customer_name': f'Customer_{i}',
                            'amount': amount,
                            'type': type_str,
                            'device_age_days': device_age,
                            'failed_logins': failed_logins,
                            'ip_country_mismatch': ip_mismatch,
                            'risk_score': risk_score,
                            'primary_flag': primary_flag,
                            'feature_importances': json.dumps(feat_imp),
                            'similarity_rate': min(risk_score + np.random.randint(-10, 10), 99),
                            'is_fraud': is_f,
                            'transaction_time': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                            'created_by': 'DATASET',
                            'created_at': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
                            'transaction_source': 'DATASET'
                        }
                        base_txns.append(txn)
                except Exception as e:
                    logger.error(f"Failed fallback CSV parsing: {e}")

    # Build unique map using id or transaction_id
    txn_map = {}

    # 1. Populate with base (Supabase or fallback) transactions
    for t in base_txns:
        tid = t.get("id") or t.get("transaction_id")
        if tid:
            txn_map[tid] = t

    # 2. Merge local cache transactions, overlaying them
    # Local cache always wins for assignment/review fields because:
    # - Supabase has no dedicated 'assigned_to' column (only reviewed_by)
    # - Claim updates local cache immediately; Supabase update may lag
    for t in local_txns:
        tid = t.get("id") or t.get("transaction_id")
        if tid:
            local_assigned = (t.get("assigned_to") or t.get("reviewed_by", "")).strip()
            supa_record = txn_map.get(tid, {})
            supa_assigned = (supa_record.get("assigned_to") or supa_record.get("reviewed_by", "")).strip()
            local_has_claim = local_assigned and local_assigned not in ('', 'Pending', 'Not Reviewed')
            supa_has_claim = supa_assigned and supa_assigned not in ('', 'Pending', 'Not Reviewed')

            if (
                tid not in txn_map
                or t.get("transaction_source") == "CUSTOMER_PORTAL"
                or t.get("review_status") != txn_map[tid].get("review_status")
                or (local_has_claim and not supa_has_claim)
            ):
                txn_map[tid] = t
            elif local_has_claim:
                # Overlay assignment fields from local onto the Supabase record
                txn_map[tid]["assigned_to"] = t.get("assigned_to", "")
                txn_map[tid]["reviewed_by"] = t.get("reviewed_by", "")
                txn_map[tid]["review_status"] = t.get("review_status", txn_map[tid].get("review_status", ""))
                txn_map[tid]["status"] = t.get("status", txn_map[tid].get("status", ""))
                txn_map[tid]["case_status"] = t.get("case_status", txn_map[tid].get("case_status", ""))
                # ADD THESE LINES:
                txn_map[tid]["analyst_notes"] = t.get("analyst_notes", "")
                txn_map[tid]["analyst_name"] = t.get("analyst_name", "")
                txn_map[tid]["escalation_timestamp"] = t.get("escalation_timestamp", "")
                txn_map[tid]["junior_recommendation"] = t.get("junior_recommendation", "")
                txn_map[tid]["junior_justification"] = t.get("junior_justification", "")
                txn_map[tid]["junior_confidence_level"] = t.get("junior_confidence_level", 50)
                txn_map[tid]["junior_evidence_checklist"] = t.get("junior_evidence_checklist", [])
                txn_map[tid]["junior_risk_factors"] = t.get("junior_risk_factors", [])
                txn_map[tid]["junior_contact_log"] = t.get("junior_contact_log", {})
                txn_map[tid]["junior_followup_actions"] = t.get("junior_followup_actions", [])
                txn_map[tid]["junior_regulatory_flags"] = t.get("junior_regulatory_flags", [])
                txn_map[tid]["junior_requests"] = t.get("junior_requests", [])
                txn_map[tid]["junior_timestamp"] = t.get("junior_timestamp", "")
                txn_map[tid]["bank_ops_requests"] = t.get("bank_ops_requests", [])
                txn_map[tid]["senior_decision"] = t.get("senior_decision", "")
                txn_map[tid]["senior_notes"] = t.get("senior_notes", "")
                txn_map[tid]["senior_justification"] = t.get("senior_justification", "")
                txn_map[tid]["senior_timestamp"] = t.get("senior_timestamp", "")
                txn_map[tid]["senior_name"] = t.get("senior_name", "")
                txn_map[tid]["senior_authorizations"] = t.get("senior_authorizations", {})
                txn_map[tid]["manager_name"] = t.get("manager_name", "")
                txn_map[tid]["manager_decision"] = t.get("manager_decision", "")
                txn_map[tid]["manager_timestamp"] = t.get("manager_timestamp", "")
                txn_map[tid]["manager_justification"] = t.get("manager_justification", "")

    merged = list(txn_map.values())

    # Sort merged transactions by: risk_score descending, then created_at descending
    def get_sort_key(x):
        risk = float(x.get("risk_score", 0) or 0)
        c_at = str(x.get("created_at") or x.get("transaction_time") or "")
        return (risk, c_at)

    merged.sort(key=get_sort_key, reverse=True)

    _MEM_TRANSACTIONS = merged
    return _MEM_TRANSACTIONS

def save_transactions(txns: List[Dict[str, Any]]):
    global _MEM_TRANSACTIONS
    _MEM_TRANSACTIONS = txns
    os.makedirs(DB_SUB_DIR, exist_ok=True)
    try:
        with open(TRANSACTIONS_JSON, 'w', encoding='utf-8') as f:
            json.dump(txns, f, indent=2)
        logger.info(f"Persisted {len(txns)} transactions to {TRANSACTIONS_JSON}")
    except Exception as e:
        logger.warning(f"Could not persist updated transactions: {e}")

_EXPLAINER = None

def get_explainer():
    global _EXPLAINER
    if _EXPLAINER is not None:
        return _EXPLAINER
    # explainer is located inside app/ml_artifacts/
    explainer_path = os.path.join(parent_dir_path, "ml_artifacts", "explainer.pkl")
    if os.path.exists(explainer_path):
        try:
            with open(explainer_path, "rb") as f:
                _EXPLAINER = pickle.load(f)
        except Exception as e:
            logger.error(f"Failed to load explainer: {e}")
    return _EXPLAINER

def predict_transaction_risk(txn_dict: Dict[str, Any]) -> Dict[str, Any]:
    """Tries to predict risk using pre-loaded XGBoost model and label encoders.
    Falls back to a rule-based heuristics engine if pkl files are missing."""
    risk_score = 35.0
    prob = 0.35
    risk_level = "Low"
    primary_flag = "Suspicious Transaction Patterns"
    feature_importances = {
        'foreign_request': 0.35,
        'velocity_6h': 0.25,
        'device_os': 0.15,
        'income': 0.15,
        'days_since_request': 0.10
    }

    model_loaded = False
    
    # 1. Attempt to load PKL files
    if os.path.exists(MODEL_PATH) and os.path.exists(ENCODERS_PATH):
        try:
            import joblib
            clf = joblib.load(MODEL_PATH)
            encoders = joblib.load(ENCODERS_PATH)
            
            # Construct a row DataFrame with 30 target features
            features = [
                'income', 'name_email_similarity', 'prev_address_months_count',
                'current_address_months_count', 'customer_age', 'days_since_request',
                'intended_balcon_amount', 'payment_type', 'zip_count_4w',
                'velocity_6h', 'velocity_24h', 'velocity_4w', 'bank_branch_count_8w',
                'date_of_birth_distinct_emails_4w', 'employment_status', 'credit_risk_score',
                'email_is_free', 'housing_status', 'phone_home_valid', 'phone_mobile_valid',
                'bank_months_count', 'has_other_cards', 'proposed_credit_limit',
                'foreign_request', 'source', 'session_length_in_minutes', 'device_os',
                'keep_alive_session', 'device_distinct_emails_8w', 'month'
            ]
            cat_cols = ['payment_type', 'employment_status', 'housing_status', 'source', 'device_os']
            
            row_dict = {}
            for col in features:
                # Map names to dataset feature key differences
                val = txn_dict.get(col)
                if val is None:
                    if col == 'intended_balcon_amount':
                        val = txn_dict.get('amount', 5000.0)
                    elif col == 'payment_type':
                        val = txn_dict.get('type', 'UPI')
                    elif col == 'velocity_6h':
                        val = txn_dict.get('velocity_6h', 0.1)
                    elif col == 'velocity_24h':
                        val = txn_dict.get('velocity_24h', 0.5)
                    elif col == 'velocity_4w':
                        val = txn_dict.get('velocity_4w', 1.0)
                    elif col == 'email_is_free':
                        val = 1
                    elif col == 'phone_home_valid':
                        val = 1
                    elif col == 'phone_mobile_valid':
                        val = 1
                    elif col == 'keep_alive_session':
                        val = 1
                    elif col == 'month':
                        val = datetime.now().month
                    else:
                        val = 0
                row_dict[col] = val

            df = pd.DataFrame([row_dict], columns=features)
            
            # Run Encoders
            for col in cat_cols:
                le = encoders[col]
                val_str = str(df.loc[0, col]).strip()
                if val_str not in le.classes_:
                    # Pick a default class
                    val_str = le.classes_[0]
                df[col] = le.transform([val_str])
            
            # Predict
            prob = float(clf.predict_proba(df)[0, 1])
            risk_score = int(prob * 100)
            model_loaded = True
            logger.info(f"Model inference executed successfully: risk_score={risk_score}")
            
            # Calculate dynamic SHAP with failsafe
            try:
                exp = get_explainer()
                if exp is not None:
                    shap_values = exp.shap_values(df)
                    if isinstance(shap_values, list):
                        sv = shap_values[1][0]
                    else:
                        sv = shap_values[0]
                    
                    feature_impacts = list(zip(features, sv))
                    feature_impacts.sort(key=lambda x: abs(x[1]), reverse=True)
                    
                    # Normalize SHAP values to sum to 1.0 for percentage display
                    total_abs_shap = sum(abs(impact) for _, impact in feature_impacts[:5])
                    if total_abs_shap == 0:
                        total_abs_shap = 1  # Avoid division by zero
                    
                    feature_importances = {feat: float(abs(impact) / total_abs_shap) for feat, impact in feature_impacts[:5]}
            except Exception as shap_err:
                logger.warning(f"SHAP calculation failed, using heuristics fallback: {shap_err}")
        except Exception as e:
            logger.error(f"XGBoost PKL loading or prediction failed, falling back to heuristics: {e}")
            model_loaded = False

    # 2. Heuristics fallback
    if not model_loaded:
        logger.info("Executing Heuristics Fallback pipeline...")
        amount = float(txn_dict.get("amount", txn_dict.get("transaction_amount", 5000.0)))
        risk_score = 35.0
        
        if amount > 10000:
            risk_score += 35.0
        elif amount > 5000:
            risk_score += 15.0
            
        pay_type = str(txn_dict.get("type", txn_dict.get("payment_type", "UPI")))
        if pay_type in ("Credit Card", "Debit Card") and amount > 5000:
            risk_score += 15.0
            
        failed_logins = int(txn_dict.get("failed_logins", 0))
        if failed_logins > 2:
            risk_score += 20.0
            
        ip_mismatch = txn_dict.get("ip_country_mismatch", "No")
        if ip_mismatch == "Yes":
            risk_score += 20.0
            
        risk_score = min(max(risk_score, 5.0), 99.0)
        prob = float(risk_score / 100.0)

    # Set risk levels and amount-based adjustments using Settings
    from app.core.config import settings
    
    amount_val = float(txn_dict.get("amount", txn_dict.get("transaction_amount", 5000.0)))
    
    min_risk = 0
    reason = ""
    if amount_val > 100000:
        min_risk = 75
        reason = "Amount exceeds Rs. 1 Lakh Threshold"
    elif amount_val > 50000:
        min_risk = 60
        reason = "Amount exceeds Rs. 50K Threshold"
    elif amount_val > settings.LARGE_TRANSFER_THRESHOLD:
        min_risk = settings.MEDIUM_RISK_THRESHOLD
        reason = "Large Value Transfer"

    model_risk_score = risk_score
    risk_adjustment_reason = ""
    if model_risk_score < min_risk:
        risk_score = float(min_risk)
        risk_adjustment_reason = reason
    else:
        risk_score = float(model_risk_score)

    if risk_score >= settings.HIGH_RISK_THRESHOLD:
        risk_level = "High"
    elif risk_score >= settings.MEDIUM_RISK_THRESHOLD:
        risk_level = "Medium"
    else:
        risk_level = "Low"

    # Dynamic Primary Flag Generator
    velocity_24h_val = float(txn_dict.get("velocity_24h", 0.0))
    foreign_request_val = int(txn_dict.get("foreign_request", 0))
    device_fraud_count_val = int(txn_dict.get("device_fraud_count", 0))
    failed_logins_val = int(txn_dict.get("failed_logins", 0))

    if amount_val > settings.LARGE_TRANSFER_THRESHOLD:
        primary_flag = "Large Value Transfer"
    elif velocity_24h_val > 3.0:
        primary_flag = "High Velocity Pattern"
    elif foreign_request_val == 1:
        primary_flag = "Foreign Request"
    elif device_fraud_count_val > 0:
        primary_flag = "Known Fraud Device"
    elif failed_logins_val > 3:
        primary_flag = "Suspicious Login Activity"
    else:
        primary_flag = "Suspicious Transaction Patterns"

    return {
        "risk_score": float(risk_score),
        "model_risk_score": float(model_risk_score),
        "risk_adjustment_reason": risk_adjustment_reason,
        "fraud_probability": float(risk_score / 100.0),
        "risk_level": risk_level,
        "primary_flag": primary_flag,
        "feature_importances": feature_importances
    }

def add_transaction(txn: Dict[str, Any]):
    txns = get_transactions()
    # Add new item to cache list
    txns.insert(0, txn)
    
    # Write to local cache json file
    save_transactions(txns)
    
    # Save to Supabase if configured
    supabase_client = get_supabase_client()
    if supabase_client:
        logger.info("Ingesting new transaction into Supabase DataSet table...")
        try:
            table_name = os.getenv('SUPABASE_TABLE', 'DataSet')
            # Transform dict keys matching Supabase column formats
            db_row = {
                "transaction_id": txn["id"],
                "transaction_time": txn["transaction_time"],
                "customer_name": txn["customer_name"],
                "customer_age": txn["customer_age"],
                "income": txn["income"],
                "occupation": txn["occupation"],
                "employment_status": txn["employment_status"],
                "housing_status": txn["housing_status"],
                "account_holder_type": txn["account_holder_type"],
                "transaction_amount": txn["amount"],
                "payment_type": txn["type"],
                "balance_before_txn": txn["balance_before_txn"],
                "balance_after_txn": txn["balance_after_txn"],
                "payment_behaviour": txn["payment_behaviour"],
                "risk_score": txn["risk_score"],
                "credit_risk_score": txn["credit_risk_score"],
                "primary_flag": txn["primary_flag"],
                "is_fraud": txn["is_fraud"],
                "feature_importances": json.loads(txn["feature_importances"]) if isinstance(txn["feature_importances"], str) else txn["feature_importances"],
                "similarity_rate": txn["similarity_rate"],
                "device_age_days": txn["device_age_days"],
                "device_os": txn["device_os"],
                "device_fraud_count": txn["device_fraud_count"],
                "ip_country_mismatch": 1 if txn["ip_country_mismatch"] == "Yes" else 0,
                "foreign_request": txn["foreign_request"],
                "failed_logins": txn["failed_logins"],
                "velocity_6h": txn["velocity_6h"],
                "velocity_24h": txn["velocity_24h"],
                "velocity_4w": txn["velocity_4w"],
                "name_email_similarity": txn["name_email_similarity"],
                "zip_count_4w": txn["zip_count_4w"],
                "bank_months_count": txn["bank_months_count"],
                "has_other_cards": txn["has_other_cards"],
                "proposed_credit_limit": txn["proposed_credit_limit"],
                "credit_utilization_ratio": txn["credit_utilization_ratio"],
                "num_bank_accounts": txn["num_bank_accounts"],
                "num_credit_cards": txn["num_credit_cards"],
                "num_credit_inquiries": txn["num_credit_inquiries"],
                "session_length_in_minutes": txn["session_length_in_minutes"],
                "review_status": txn["review_status"],
                "reviewed_by": txn["reviewed_by"],
                "date_of_review": txn["date_of_review"],
                "from_account_number": txn["from_account_number"],
                "to_account_number": txn["to_account_number"]
            }
            supabase_client.table(table_name).insert(db_row).execute()
            logger.info("Successfully uploaded transaction to Supabase.")
        except Exception as e:
            logger.error(f"Failed to upload transaction to Supabase: {e}")
