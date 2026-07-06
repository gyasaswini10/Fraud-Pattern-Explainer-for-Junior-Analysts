import pandas as pd
import numpy as np
import joblib
import json
import shap
import datetime
import os

print("Loading dataset and model...")
df = pd.read_csv("app/db/Base_csv.txt")
model = joblib.load("app/Models/b2fraud_model.pkl")
encoders = joblib.load("app/Models/label_encoders.pkl")

# Filter a mix of fraud and non-fraud
df_fraud = df[df['fraud_bool'] == 1].head(5)
df_non_fraud = df[df['fraud_bool'] == 0].head(5)
sample_df = pd.concat([df_fraud, df_non_fraud]).reset_index(drop=True)

features = [
    'income', 'name_email_similarity', 'prev_address_months_count', 'current_address_months_count',
    'customer_age', 'days_since_request', 'intended_balcon_amount', 'payment_type', 'zip_count_4w',
    'velocity_6h', 'velocity_24h', 'velocity_4w', 'bank_branch_count_8w', 'date_of_birth_distinct_emails_4w',
    'employment_status', 'credit_risk_score', 'email_is_free', 'housing_status', 'phone_home_valid',
    'phone_mobile_valid', 'bank_months_count', 'has_other_cards', 'proposed_credit_limit', 'foreign_request',
    'source', 'session_length_in_minutes', 'device_os', 'keep_alive_session', 'device_distinct_emails_8w',
    'month'
]

X = sample_df[features].copy()
cat_cols = ['payment_type', 'employment_status', 'housing_status', 'source', 'device_os']

for col in cat_cols:
    # Use existing encoder
    X[col] = X[col].astype(str)
    # Handle unseen labels
    le = encoders[col]
    X[col] = X[col].map(lambda s: s if s in le.classes_ else le.classes_[0])
    X[col] = le.transform(X[col])

print("Running predictions and SHAP...")
probs = model.predict_proba(X)[:, 1]

explainer = shap.TreeExplainer(model)
shap_values = explainer.shap_values(X)

txns = []
for i in range(len(sample_df)):
    row = sample_df.iloc[i]
    risk_score = int(probs[i] * 100)
    is_f = 1 if risk_score > 70 else 0
    
    # Feature importances map
    # Sort top 5 shap values for this instance
    sv = shap_values[i]
    # sv can be multi-class, xgboost usually returns single class for binary if objective is binary:logistic
    if len(sv.shape) > 1:
        sv = sv[:, 1] # get positive class
    
    pairs = list(zip(features, sv))
    pairs.sort(key=lambda x: abs(x[1]), reverse=True)
    
    feat_imp = {}
    total_shap = sum(abs(v) for _, v in pairs)
    if total_shap == 0: total_shap = 1
    for name, val in pairs[:5]:
        feat_imp[name] = float(round(abs(val) / total_shap, 4))
        
    # Map to UI expectations
    # amount -> intended_balcon_amount
    amount = float(row['intended_balcon_amount']) if pd.notnull(row['intended_balcon_amount']) and row['intended_balcon_amount'] >= 0 else 5000.0
    type_str = row['payment_type']
    
    # fake device age from something
    device_age = int(row['bank_months_count'] * 30) if row['bank_months_count'] > 0 else 5
    
    # fake failed logins from velocity
    failed_logins = int(row['velocity_6h'] % 4)
    
    ip_mismatch = "Yes" if row['foreign_request'] == 1 else "No"
    
    primary_flag = "Suspicious Transaction Patterns"
    if ip_mismatch == "Yes": primary_flag = "Geolocation Mismatch"
    if risk_score > 85: primary_flag = "Account Takeover Indicators"
    if amount > 5000: primary_flag = "Large Value Transfer"
    
    txn = {
        'id': f'TXN-{datetime.datetime.now().strftime("%Y%m%d%H%M%S")}-{i}',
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
        'transaction_time': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    txns.append(txn)

db_path = "app/DataBaseSubstitute/transactions.json"
os.makedirs("app/DataBaseSubstitute", exist_ok=True)
with open(db_path, "w") as f:
    json.dump(txns, f, indent=2)

print(f"Populated {len(txns)} transactions into {db_path}.")
