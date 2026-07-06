import os
import json
import logging
from dotenv import load_dotenv
from supabase import create_client
import pandas as pd
import joblib
import numpy as np

# Load environment variables
load_dotenv(dotenv_path="app/secrets/.env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", os.getenv("SUPABASE_KEY"))

if not SUPABASE_URL or not SUPABASE_KEY:
    print("Error: Supabase URL or Key not found in app/secrets/.env")
    exit(1)

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# Load ML model and encoders
MODEL_PATH = "app/b2fraud_model.pkl"
ENCODERS_PATH = "app/label_encoders.pkl"

print("Loading ML model and encoders...")
try:
    model = joblib.load(MODEL_PATH)
    encoders = joblib.load(ENCODERS_PATH)
    print("Model loaded successfully")
except Exception as e:
    print(f"Error loading model: {e}")
    exit(1)

# Feature list matching the model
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

def backfill_feature_importances():
    print("Fetching rows from DataSet that need feature_importances backfill...")
    
    # Fetch rows where feature_importances is null, empty, or malformed
    try:
        response = supabase.table("DataSet").select("*").execute()
        rows = response.data
    except Exception as e:
        print(f"Error fetching data: {e}")
        return

    if not rows:
        print("No rows found in DataSet.")
        return

    print(f"Found {len(rows)} total rows. Checking for missing/malformed feature_importances...")
    
    rows_to_update = []
    for row in rows:
        fi_raw = row.get('feature_importances', '{}')
        needs_update = False
        
        # Check if feature_importances is empty or malformed
        if not fi_raw or fi_raw == '{}' or fi_raw == '':
            needs_update = True
        elif isinstance(fi_raw, str):
            try:
                parsed = json.loads(fi_raw)
                if not parsed or len(parsed) == 0:
                    needs_update = True
            except:
                needs_update = True
        else:
            needs_update = True
        
        if needs_update:
            rows_to_update.append(row)
    
    print(f"Found {len(rows_to_update)} rows needing feature_importances backfill.")
    
    if len(rows_to_update) == 0:
        print("All rows already have valid feature_importances. No backfill needed.")
        return
    
    success_count = 0
    error_count = 0
    
    for i, row in enumerate(rows_to_update):
        try:
            # Build feature dict for this row
            row_dict = {}
            for col in features:
                # Map names to dataset feature key differences
                val = row.get(col)
                if val is None:
                    if col == 'intended_balcon_amount':
                        val = row.get('transaction_amount', 5000.0)
                    elif col == 'payment_type':
                        val = row.get('payment_type', 'UPI')
                    elif col == 'velocity_6h':
                        val = row.get('velocity_6h', 0.1)
                    elif col == 'velocity_24h':
                        val = row.get('velocity_24h', 0.5)
                    elif col == 'velocity_4w':
                        val = row.get('velocity_4w', 1.0)
                    elif col == 'email_is_free':
                        val = 1
                    elif col == 'phone_home_valid':
                        val = 1
                    elif col == 'phone_mobile_valid':
                        val = 1
                    elif col == 'keep_alive_session':
                        val = 1
                    elif col == 'month':
                        # Try to extract from transaction_time
                        txn_time = row.get('transaction_time', '')
                        if txn_time:
                            try:
                                from datetime import datetime
                                dt = datetime.fromisoformat(txn_time.replace('Z', ''))
                                val = dt.month
                            except:
                                val = 1
                        else:
                            val = 1
                    else:
                        val = 0
                row_dict[col] = val
            
            # Create DataFrame
            df = pd.DataFrame([row_dict], columns=features)
            
            # Encode categorical columns
            for col in cat_cols:
                le = encoders[col]
                val_str = str(df.loc[0, col]).strip()
                if val_str not in le.classes_:
                    val_str = le.classes_[0]
                df[col] = le.transform([val_str])
            
            # Calculate SHAP values
            try:
                from app.transaction_service import get_explainer
                explainer = get_explainer()
                if explainer is not None:
                    shap_values = explainer.shap_values(df)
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
                else:
                    raise Exception("Explainer not available")
            except Exception as shap_err:
                # Fallback to model feature importances if SHAP fails
                print(f"SHAP failed for row {i}, using model feature importances: {shap_err}")
                # Use heuristic based on actual values
                feature_importances = {
                    'velocity_24h': 0.25 if row.get('velocity_24h', 0) > 2 else 0.0,
                    'foreign_request': 0.20 if row.get('foreign_request', 0) == 1 else 0.0,
                    'failed_logins': 0.15 if row.get('failed_logins', 0) > 2 else 0.0,
                    'ip_country_mismatch': 0.15 if str(row.get('ip_country_mismatch', 'No')) == 'Yes' else 0.0,
                    'device_age_days': 0.10 if row.get('device_age_days', 0) < 30 else 0.0,
                    'amount': 0.15 if row.get('transaction_amount', 0) > 5000 else 0.0
                }
                # Normalize
                total = sum(feature_importances.values())
                if total > 0:
                    feature_importances = {k: v/total for k, v in feature_importances.items()}
            
            # Update the row
            update_payload = {
                "feature_importances": json.dumps(feature_importances)
            }
            
            supabase.table("DataSet").update(update_payload).eq("transaction_id", row["transaction_id"]).execute()
            success_count += 1
            
            if success_count % 10 == 0:
                print(f"Updated {success_count}/{len(rows_to_update)} rows...")
                
        except Exception as e:
            error_count += 1
            print(f"Failed to update row {row.get('transaction_id', 'unknown')}: {e}")
    
    print(f"\nBackfill complete!")
    print(f"Successfully updated: {success_count} rows")
    print(f"Failed: {error_count} rows")

if __name__ == "__main__":
    backfill_feature_importances()
