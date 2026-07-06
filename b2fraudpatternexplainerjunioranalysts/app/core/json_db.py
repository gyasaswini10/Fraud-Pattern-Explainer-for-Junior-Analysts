import os
import csv
import json
import logging
from datetime import datetime
from typing import List, Dict, Any

logger = logging.getLogger("FraudReasoner.JSON_DB")

# Locate directory path (parent of core is app)
parent_dir_path = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DB_SUB_DIR = os.path.abspath(os.path.join(parent_dir_path, "DataBaseSubstitute"))
os.makedirs(DB_SUB_DIR, exist_ok=True)

USERS_JSON = os.path.join(DB_SUB_DIR, "users.json")
REVIEWS_JSON = os.path.join(DB_SUB_DIR, "submitted_reviews.json")
AUDIT_JSON = os.path.join(DB_SUB_DIR, "audit_logs.json")
RULES_JSON = os.path.join(DB_SUB_DIR, "system_rules.json")

# Migration function to initialize JSON database from legacy app/db CSV files
def initialize_json_db():
    # 1. Users
    if not os.path.exists(USERS_JSON) or os.path.getsize(USERS_JSON) == 0:
        users = []
        old_users_csv = os.path.join(parent_dir_path, "db", "users.csv")
        if os.path.exists(old_users_csv):
            with open(old_users_csv, mode='r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    users.append(row)
        with open(USERS_JSON, 'w', encoding='utf-8') as f:
            json.dump(users, f, indent=2)
            
    # 2. Reviews
    if not os.path.exists(REVIEWS_JSON) or os.path.getsize(REVIEWS_JSON) == 0:
        reviews = []
        old_reviews_csv = os.path.join(parent_dir_path, "db", "submitted_reviews.csv")
        if os.path.exists(old_reviews_csv):
            with open(old_reviews_csv, mode='r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    try:
                        row["amount"] = float(row["amount"]) if row.get("amount") else 0.0
                    except ValueError:
                        row["amount"] = 0.0
                    reviews.append(row)
        with open(REVIEWS_JSON, 'w', encoding='utf-8') as f:
            json.dump(reviews, f, indent=2)
            
    # 3. Audit Logs
    if not os.path.exists(AUDIT_JSON) or os.path.getsize(AUDIT_JSON) == 0:
        logs = []
        old_audit_csv = os.path.join(parent_dir_path, "db", "audit_logs.csv")
        if os.path.exists(old_audit_csv):
            with open(old_audit_csv, mode='r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    logs.append(row)
        with open(AUDIT_JSON, 'w', encoding='utf-8') as f:
            json.dump(logs, f, indent=2)
            
    # 4. Rules
    if not os.path.exists(RULES_JSON) or os.path.getsize(RULES_JSON) == 0:
        rules = {
            "min_risk_score_escalation": 80,
            "max_failed_logins_allowed": 4,
            "mismatch_geolocation_flag": "Yes",
            "amount_threshold": 7500.0
        }
        old_rules_json = os.path.join(parent_dir_path, "db", "system_rules.json")
        if os.path.exists(old_rules_json):
            with open(old_rules_json, 'r', encoding='utf-8') as f:
                try:
                    rules = json.load(f)
                except Exception:
                    pass
        with open(RULES_JSON, 'w', encoding='utf-8') as f:
            json.dump(rules, f, indent=2)

# Trigger initialization
initialize_json_db()

# Helper Functions using JSON DB substitute
def get_users() -> List[Dict[str, str]]:
    if not os.path.exists(USERS_JSON):
        return []
    try:
        with open(USERS_JSON, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Error reading users JSON: {e}")
        return []

def save_user(user_dict: Dict[str, str]):
    users = get_users()
    users.append(user_dict)
    try:
        with open(USERS_JSON, 'w', encoding='utf-8') as f:
            json.dump(users, f, indent=2)
    except Exception as e:
        logger.error(f"Error writing users JSON: {e}")

def get_audit_logs() -> List[Dict[str, str]]:
    if not os.path.exists(AUDIT_JSON):
        return []
    try:
        with open(AUDIT_JSON, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Error reading audit logs JSON: {e}")
        return []

def save_audit_log(username: str, role: str, action: str):
    logs = get_audit_logs()
    log_dict = {
        "timestamp": datetime.now().isoformat(),
        "username": username,
        "role": role,
        "action": action
    }
    logs.append(log_dict)
    try:
        with open(AUDIT_JSON, 'w', encoding='utf-8') as f:
            json.dump(logs, f, indent=2)
    except Exception as e:
        logger.error(f"Error writing audit logs JSON: {e}")

def get_reviews() -> List[Dict[str, Any]]:
    if not os.path.exists(REVIEWS_JSON):
        return []
    try:
        with open(REVIEWS_JSON, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Error reading reviews JSON: {e}")
        return []

def save_reviews_list(reviews: List[Dict[str, Any]]):
    fieldnames = [
        "transaction_id", "customer_name", "amount", "decision", "notes",
        "analyst_name", "analyst_role", "status", "senior_decision",
        "senior_notes", "senior_name", "timestamp"
    ]
    clean_reviews = []
    for rev in reviews:
        clean_rev = {k: rev.get(k, "") for k in fieldnames}
        try:
            if clean_rev["amount"] != "":
                clean_rev["amount"] = float(clean_rev["amount"])
        except ValueError:
            clean_rev["amount"] = 0.0
        clean_reviews.append(clean_rev)
    try:
        with open(REVIEWS_JSON, 'w', encoding='utf-8') as f:
            json.dump(clean_reviews, f, indent=2)
    except Exception as e:
        logger.error(f"Error writing reviews JSON: {e}")

def get_rules() -> Dict[str, Any]:
    if not os.path.exists(RULES_JSON):
        return {
            "min_risk_score_escalation": 80,
            "max_failed_logins_allowed": 4,
            "mismatch_geolocation_flag": "Yes",
            "amount_threshold": 7500.0
        }
    try:
        with open(RULES_JSON, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Error reading rules JSON: {e}")
        return {}

def save_rules(rules_dict: Dict[str, Any]):
    try:
        with open(RULES_JSON, 'w', encoding='utf-8') as f:
            json.dump(rules_dict, f, indent=2)
    except Exception as e:
        logger.error(f"Error writing rules JSON: {e}")
