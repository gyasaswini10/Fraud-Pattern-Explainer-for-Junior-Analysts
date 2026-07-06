import os
import pickle
import pandas as pd
import numpy as np
import xgboost as xgb
import shap
from sklearn.preprocessing import LabelEncoder
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv("app/secrets/.env")

url: str = os.getenv("SUPABASE_URL")
key: str = os.getenv("SUPABASE_KEY")
supabase: Client = create_client(url, key)

print("Fetching data from Supabase 'DataSet'...")
# Supabase pagination to get all rows
all_rows = []
offset = 0
page_size = 1000
while True:
    res = supabase.table("DataSet").select("*").range(offset, offset + page_size - 1).execute()
    data = res.data
    if not data:
        break
    all_rows.extend(data)
    if len(data) < page_size:
        break
    offset += page_size

print(f"Fetched {len(all_rows)} rows.")
df = pd.DataFrame(all_rows)

target = 'is_fraud'

# Define exactly the 30 features specified in the original evaluate script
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

# Ensure all 30 features exist. If any are missing, fill with 0
for feat in features:
    if feat not in df.columns:
        df[feat] = 0

X = df[features].copy()

# Handle NaNs
X = X.fillna(0)

# Make sure target is numeric
y = pd.to_numeric(df[target], errors='coerce').fillna(0).astype(int)

cat_cols = ['payment_type', 'employment_status', 'housing_status', 'source', 'device_os']
encoders = {}

for col in cat_cols:
    le = LabelEncoder()
    X[col] = X[col].astype(str)
    X[col] = le.fit_transform(X[col])
    encoders[col] = le

print("Training XGBoost Classifier...")
clf = xgb.XGBClassifier(
    scale_pos_weight=15,
    eval_metric='aucpr',
    n_estimators=100,
    max_depth=4,
    random_state=42,
    n_jobs=-1,
    learning_rate=0.1
)
clf.fit(X, y)

print("Initializing SHAP TreeExplainer...")
explainer = shap.TreeExplainer(clf)

print("Saving models...")
with open("app/ml_artifacts/fraud_model.pkl", "wb") as f:
    pickle.dump(clf, f)

with open("app/ml_artifacts/explainer.pkl", "wb") as f:
    pickle.dump(explainer, f)

with open("app/ml_artifacts/label_encoders.pkl", "wb") as f:
    pickle.dump(encoders, f)

print("Successfully trained and saved fraud_model.pkl, explainer.pkl, and label_encoders.pkl!")
