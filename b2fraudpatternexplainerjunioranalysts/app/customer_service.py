import os
import json
import logging
from datetime import datetime
from typing import List, Dict, Any, Optional

logger = logging.getLogger("FraudReasoner.Customer")

def mask_account(acc: str) -> str:
    if not acc:
        return acc
    acc_str = str(acc).strip()
    if len(acc_str) >= 7:
        prefix = "ACC" if acc_str.startswith("ACC") else acc_str[:3]
        return f"{prefix}****{acc_str[-4:]}"
    return "****"

DB_SUB_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "DataBaseSubstitute"))
CUSTOMERS_JSON = os.path.join(DB_SUB_DIR, "customers.json")

def get_supabase_client():
    from app.core.config import supabase_client
    return supabase_client

def get_customers() -> List[Dict[str, Any]]:
    if not os.path.exists(CUSTOMERS_JSON):
        return []
    try:
        with open(CUSTOMERS_JSON, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Error reading customers JSON: {e}")
        return []

def save_customers(customers: List[Dict[str, Any]]):
    os.makedirs(DB_SUB_DIR, exist_ok=True)
    try:
        with open(CUSTOMERS_JSON, 'w', encoding='utf-8') as f:
            json.dump(customers, f, indent=2)
    except Exception as e:
        logger.error(f"Error saving customers JSON: {e}")

def parse_txn_time(time_str: Any) -> datetime:
    if not time_str:
        return datetime.min
    if isinstance(time_str, datetime):
        return time_str
    time_str = str(time_str).strip()
    for fmt in ("%d-%m-%Y %H:%M", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(time_str, fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(time_str)
    except ValueError:
        return datetime.min

def sync_customers():
    """Queries transactions from Supabase DataSet, extracts unique (name, from_account),
    and builds/updates customers.json dynamically."""
    logger.info("Initializing customer synchronization from Supabase...")
    supabase_client = get_supabase_client()
    
    all_rows = []
    if supabase_client:
        try:
            table_name = os.getenv('SUPABASE_TABLE', 'DataSet')
            page_size = 1000
            offset = 0
            while True:
                res = supabase_client.table(table_name).select('*').range(offset, offset + page_size - 1).execute()
                if not res.data:
                    break
                all_rows.extend(res.data)
                # Cap sync to 10k rows for efficiency, but fetch all if smaller
                if len(res.data) < page_size or offset >= 9000:
                    break
                offset += page_size
            logger.info(f"Fetched {len(all_rows)} rows from Supabase for customer sync.")
        except Exception as e:
            logger.error(f"Supabase query during customer sync failed: {e}")
            
    # Fallback if Supabase fails or not configured
    if not all_rows:
        logger.info("Falling back to local transactions for customer sync...")
        from app.transaction_service import get_transactions
        all_rows = get_transactions()
        
    if not all_rows:
        logger.warning("No transactions found to synchronize customers.")
        return

    # Group by (customer_name, from_account_number)
    customer_groups = {}
    for row in all_rows:
        name = row.get("customer_name")
        from_acc = row.get("from_account_number")
        if not name or not from_acc:
            # Fallback to general mapping if fields are empty
            continue
            
        name = str(name).strip()
        from_acc = str(from_acc).strip()
        key = (name, from_acc)
        
        if key not in customer_groups:
            customer_groups[key] = []
        customer_groups[key].append(row)

    logger.info(f"Identified {len(customer_groups)} unique customer accounts.")
    
    customers_list = []
    used_emails = set()
    
    # We want to keep demo accounts distinct and stable
    used_emails.add("bhanu@fraudreasoner.com")
    used_emails.add("usha@fraudreasoner.com")
    used_emails.add("sneha@fraudreasoner.com")
    
    # 1. Bhanu Teja
    bhanu_acc_num = "ACC0927914560"
    bhanu_balance = 500000.00
    for (name, acc_num), txns in customer_groups.items():
        if acc_num == "ACC0927914560" or "bhanu" in name.lower() or "teja" in name.lower():
            bhanu_acc_num = acc_num
            sorted_txns = sorted(txns, key=lambda x: parse_txn_time(x.get("transaction_time")), reverse=True)
            latest_txn = sorted_txns[0]
            try:
                bhanu_balance = max(float(latest_txn.get("balance_after_txn", 500000.00)), 500000.00)
            except (ValueError, TypeError):
                bhanu_balance = 500000.00
            break
        
    customers_list.append({
        "customer_id": "CUST-1000",
        "customer_name": "Bhanu Teja",
        "email": "bhanu@fraudreasoner.com",
        "password": "welcome123",
        "account_number": "ACC0927914560",
        "phone_number": "+919876541001",
        "balance": bhanu_balance
    })

    # 2. Usha Srinivasan
    usha_acc_num = "ACC4103865719"
    usha_balance = 500000.00
    for (name, acc_num), txns in customer_groups.items():
        if acc_num == "ACC4103865719" or ("usha" in name.lower() and "srinivasan" in name.lower()):
            usha_acc_num = acc_num
            sorted_txns = sorted(txns, key=lambda x: parse_txn_time(x.get("transaction_time")), reverse=True)
            latest_txn = sorted_txns[0]
            try:
                usha_balance = max(float(latest_txn.get("balance_after_txn", 500000.00)), 500000.00)
            except (ValueError, TypeError):
                usha_balance = 500000.00
            break
            
    customers_list.append({
        "customer_id": "CUST-1001",
        "customer_name": "Usha Srinivasan",
        "email": "usha@fraudreasoner.com",
        "password": "welcome123",
        "account_number": "ACC4103865719",
        "phone_number": "+919876541002",
        "balance": usha_balance
    })

    # 3. Sneha Menon
    sneha_acc_num = "ACC4685366498"
    sneha_balance = 500000.00
    for (name, acc_num), txns in customer_groups.items():
        if acc_num == "ACC4685366498" or ("sneha" in name.lower() and "menon" in name.lower()):
            sneha_acc_num = acc_num
            sorted_txns = sorted(txns, key=lambda x: parse_txn_time(x.get("transaction_time")), reverse=True)
            latest_txn = sorted_txns[0]
            try:
                sneha_balance = max(float(latest_txn.get("balance_after_txn", 500000.00)), 500000.00)
            except (ValueError, TypeError):
                sneha_balance = 500000.00
            break
            
    customers_list.append({
        "customer_id": "CUST-1002",
        "customer_name": "Sneha Menon",
        "email": "sneha@fraudreasoner.com",
        "password": "welcome123",
        "account_number": "ACC4685366498",
        "phone_number": "+919876541003",
        "balance": sneha_balance
    })
    
    counter = 1003
    for (name, acc_num), txns in customer_groups.items():
        # Enforce limit of exactly 25 demo customers
        if len(customers_list) >= 25:
            break
            
        clean_name = " ".join(name.split())
        first_name = clean_name.split()[0].strip()
        email = first_name.lower() + "@fraudreasoner.com"
        
        # Enforce unique emails/first-names to avoid collision
        if email in used_emails:
            continue
            
        used_emails.add(email)
        
        # Sort transactions by date descending to find the latest balance_after_txn
        sorted_txns = sorted(txns, key=lambda x: parse_txn_time(x.get("transaction_time")), reverse=True)
        latest_txn = sorted_txns[0]
        balance = latest_txn.get("balance_after_txn", 52000.0)
        try:
            balance = float(balance)
        except (ValueError, TypeError):
            balance = 52000.0
            
        mock_phone = f"+91987654{counter:04d}"
        
        customers_list.append({
            "customer_id": f"CUST-{counter}",
            "customer_name": clean_name,
            "email": email,
            "password": "welcome123",
            "account_number": acc_num,
            "phone_number": mock_phone,
            "balance": balance
        })
        counter += 1
        
    save_customers(customers_list)
    logger.info(f"Saved {len(customers_list)} customers to {CUSTOMERS_JSON}.")

def authenticate_customer(email: str, password: str) -> Optional[Dict[str, Any]]:
    customers = get_customers()
    email_clean = email.strip().lower()
    for c in customers:
        if c["email"].lower() == email_clean and c["password"] == password:
            return c
    return None

def fetch_transactions_for_customer(account_number: str) -> List[Dict[str, Any]]:
    """Retrieves all transactions from DataSet in Supabase where the customer's
    account number appears as sender or receiver."""
    supabase_client = get_supabase_client()
    txns = []
    
    if supabase_client:
        try:
            table_name = os.getenv('SUPABASE_TABLE', 'DataSet')
            # Query transactions where from_account_number = account_number OR to_account_number = account_number
            res = supabase_client.table(table_name).select('*').or_(
                f"from_account_number.eq.{account_number},to_account_number.eq.{account_number}"
            ).execute()
            if res.data:
                txns = res.data
                logger.info(f"Fetched {len(txns)} transactions for account {mask_account(account_number)} from Supabase.")
        except Exception as e:
            logger.error(f"Failed to query customer transactions from Supabase: {e}")
            
    # Fallback to local files if Supabase is offline/not configured
    if not txns:
        logger.info("Falling back to local transaction filtering...")
        from app.transaction_service import get_transactions
        local_txns = get_transactions()
        txns = [
            t for t in local_txns 
            if str(t.get("from_account_number", "")).strip() == account_number 
            or str(t.get("to_account_number", "")).strip() == account_number
        ]
        
    return txns
