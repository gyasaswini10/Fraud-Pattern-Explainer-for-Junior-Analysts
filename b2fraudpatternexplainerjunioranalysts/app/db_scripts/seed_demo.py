import os
import random
from dotenv import load_dotenv
from supabase import create_client, Client

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(__file__), '..', 'secrets', '.env'))

url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_KEY")

if not url or not key:
    print("Error: Missing Supabase credentials.")
    exit(1)

supabase: Client = create_client(url, key)

def seed_transactions():
    print("Fetching from DataSet...")
    res = supabase.table("DataSet").select("*").limit(50).execute()
    dataset_rows = res.data
    
    if not dataset_rows:
        print("DataSet is empty.")
        return

    print(f"Found {len(dataset_rows)} rows. Inserting into transactions...")
    
    # Let's map DataSet rows to transactions schema
    for row in dataset_rows:
        # Determine state
        state = "PENDING"
        if row.get("review_status") == "Under Review":
            state = "UNDER_REVIEW"
        elif row.get("review_status") == "Escalated":
            state = "ESCALATED"
        elif row.get("review_status") == "Approved":
            state = "APPROVED"
        elif row.get("review_status") == "Confirmed Fraud":
            state = "CONFIRMED_FRAUD"
        
        severity = "High" if row.get("risk_score", 0) > 85 else ("Medium" if row.get("risk_score", 0) > 50 else "Low")
            
        txn_data = {
            "id": row.get("transaction_id"),
            "amount": row.get("transaction_amount"),
            "type": row.get("payment_type"),
            "risk_score": row.get("risk_score"),
            "severity": severity,
            "shap_top_features": row.get("feature_importances"),
            "state": state
        }
        
        # Insert or upsert
        try:
            supabase.table("transactions").upsert(txn_data).execute()
        except Exception as e:
            print(f"Error inserting {row.get('transaction_id')}: {e}")

    print("Seeding complete.")

if __name__ == "__main__":
    seed_transactions()
