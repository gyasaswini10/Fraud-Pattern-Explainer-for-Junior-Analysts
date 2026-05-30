#!/usr/bin/env python3
"""
FraudReasoner - Database Reset Utility Tool
Author: FraudReasoner DevOps
Description: Restores the CSV transactions database to its default seeder records 
             and archives/resets any manual analyst review logs.
"""
import os
import shutil
import pandas as pd
from datetime import datetime

# Define base paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_DIR = os.path.join(BASE_DIR, "db")
CSV_PATH = os.path.join(DB_DIR, "transactions.csv")
REVIEWS_PATH = os.path.join(DB_DIR, "submitted_reviews.csv")

# Standard transaction seeder database records
SEED_DATA = [
  {
    "id": "TXN-1001",
    "customer_name": "Eleanor Vance",
    "amount": 4500.00,
    "type": "Transfer",
    "device_age_days": 2,
    "failed_logins": 3,
    "ip_country_mismatch": "Yes",
    "risk_score": 87,
    "primary_flag": "New Device Mismatch & High Amount",
    "feature_importances": '{"device_age_days": 0.45, "ip_country_mismatch": 0.30, "amount": 0.15, "failed_logins": 0.10}',
    "similarity_rate": 82,
    "is_fraud": 1,
    "transaction_time": "2026-05-30 14:10:22"
  },
  {
    "id": "TXN-1002",
    "customer_name": "Marcus Chen",
    "amount": 120.00,
    "type": "Cash-Out",
    "device_age_days": 120,
    "failed_logins": 0,
    "ip_country_mismatch": "No",
    "risk_score": 15,
    "primary_flag": "Low Risk Transaction",
    "feature_importances": '{"amount": 0.40, "device_age_days": 0.30, "failed_logins": 0.20, "ip_country_mismatch": 0.10}',
    "similarity_rate": 3,
    "is_fraud": 0,
    "transaction_time": "2026-05-30 14:15:45"
  },
  {
    "id": "TXN-1003",
    "customer_name": "Sarah Jenkins",
    "amount": 8900.00,
    "type": "Transfer",
    "device_age_days": 5,
    "failed_logins": 1,
    "ip_country_mismatch": "Yes",
    "risk_score": 78,
    "primary_flag": "IP Location Anomaly",
    "feature_importances": '{"ip_country_mismatch": 0.50, "amount": 0.30, "device_age_days": 0.15, "failed_logins": 0.05}',
    "similarity_rate": 68,
    "is_fraud": 1,
    "transaction_time": "2026-05-30 14:22:11"
  },
  {
    "id": "TXN-1004",
    "customer_name": "David Patel",
    "amount": 650.00,
    "type": "Payment",
    "device_age_days": 0,
    "failed_logins": 4,
    "ip_country_mismatch": "No",
    "risk_score": 62,
    "primary_flag": "Failed Login Spike on New Device",
    "feature_importances": '{"failed_logins": 0.55, "device_age_days": 0.30, "amount": 0.10, "ip_country_mismatch": 0.05}',
    "similarity_rate": 59,
    "is_fraud": 0,
    "transaction_time": "2026-05-30 14:35:00"
  },
  {
    "id": "TXN-1005",
    "customer_name": "Sophia Alvarez",
    "amount": 12500.00,
    "type": "Transfer",
    "device_age_days": 450,
    "failed_logins": 0,
    "ip_country_mismatch": "Yes",
    "risk_score": 71,
    "primary_flag": "Unusually Large Foreign Transfer",
    "feature_importances": '{"amount": 0.60, "ip_country_mismatch": 0.30, "device_age_days": 0.07, "failed_logins": 0.03}',
    "similarity_rate": 74,
    "is_fraud": 1,
    "transaction_time": "2026-05-30 14:48:19"
  },
  {
    "id": "TXN-1006",
    "customer_name": "James Sterling",
    "amount": 350.00,
    "type": "Cash-Out",
    "device_age_days": 1,
    "failed_logins": 2,
    "ip_country_mismatch": "Yes",
    "risk_score": 65,
    "primary_flag": "Suspicious Velocity & Device Change",
    "feature_importances": '{"device_age_days": 0.40, "ip_country_mismatch": 0.30, "failed_logins": 0.20, "amount": 0.10}',
    "similarity_rate": 61,
    "is_fraud": 1,
    "transaction_time": "2026-05-30 14:52:03"
  },
  {
    "id": "TXN-1007",
    "customer_name": "Emily Watson",
    "amount": 95.00,
    "type": "Payment",
    "device_age_days": 730,
    "failed_logins": 0,
    "ip_country_mismatch": "No",
    "risk_score": 8,
    "primary_flag": "Routine Card Payment",
    "feature_importances": '{"amount": 0.50, "device_age_days": 0.30, "failed_logins": 0.15, "ip_country_mismatch": 0.05}',
    "similarity_rate": 1,
    "is_fraud": 0,
    "transaction_time": "2026-05-30 15:01:10"
  },
  {
    "id": "TXN-1008",
    "customer_name": "Li Wei",
    "amount": 15000.00,
    "type": "Transfer",
    "device_age_days": 14,
    "failed_logins": 5,
    "ip_country_mismatch": "No",
    "risk_score": 84,
    "primary_flag": "Failed Logins & High Volume",
    "feature_importances": '{"failed_logins": 0.45, "amount": 0.35, "device_age_days": 0.15, "ip_country_mismatch": 0.05}',
    "similarity_rate": 79,
    "is_fraud": 1,
    "transaction_time": "2026-05-30 15:11:44"
  },
  {
    "id": "TXN-1009",
    "customer_name": "Grace O'Malley",
    "amount": 2800.00,
    "type": "Payment",
    "device_age_days": 3,
    "failed_logins": 0,
    "ip_country_mismatch": "No",
    "risk_score": 42,
    "primary_flag": "Moderate Risk New Account Activity",
    "feature_importances": '{"device_age_days": 0.50, "amount": 0.35, "failed_logins": 0.10, "ip_country_mismatch": 0.05}',
    "similarity_rate": 32,
    "is_fraud": 0,
    "transaction_time": "2026-05-30 15:20:55"
  },
  {
    "id": "TXN-1010",
    "customer_name": "Carlos Santana",
    "amount": 5200.00,
    "type": "Cash-Out",
    "device_age_days": 8,
    "failed_logins": 2,
    "ip_country_mismatch": "Yes",
    "risk_score": 80,
    "primary_flag": "Suspicious Large Cash-Out Pattern",
    "feature_importances": '{"amount": 0.40, "ip_country_mismatch": 0.30, "device_age_days": 0.20, "failed_logins": 0.10}',
    "similarity_rate": 76,
    "is_fraud": 1,
    "transaction_time": "2026-05-30 15:32:01"
  }
]

def reset_db():
    print("==================================================")
    print("    FraudReasoner - Database Reset Utility Tool    ")
    print("==================================================")
    
    # 1. Recreate db directory if missing
    os.makedirs(DB_DIR, exist_ok=True)
    
    # 2. Reset transactions.csv
    try:
        df = pd.DataFrame(SEED_DATA)
        df.to_csv(CSV_PATH, index=False)
        print(f"[SUCCESS] Re-seeded transaction file at: {CSV_PATH}")
    except Exception as e:
        print(f"[ERROR] Failed to seed transactions.csv: {e}")
        return

    # 3. Reset/Archive submitted_reviews.csv if exists
    if os.path.exists(REVIEWS_PATH):
        try:
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            archive_path = os.path.join(DB_DIR, f"submitted_reviews_archive_{timestamp}.csv")
            shutil.move(REVIEWS_PATH, archive_path)
            print(f"[SUCCESS] Archived old analyst reviews to: {archive_path}")
        except Exception as e:
            print(f"[WARNING] Failed to archive old reviews: {e}")
            
    print("==================================================")
    print("   Reset Completed. Database fully operational!   ")
    print("==================================================")

if __name__ == "__main__":
    reset_db()
