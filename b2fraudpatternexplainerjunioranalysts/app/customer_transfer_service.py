import os
import json
import logging
from datetime import datetime, timezone
from app.customer_transfer_models import TransferRequest
from app.customer_service import get_customers, save_customers
from app.transaction_service import get_transactions, add_transaction, predict_transaction_risk

logger = logging.getLogger("FraudReasoner.CustomerTransferService")

def process_transfer(req: TransferRequest) -> dict:
    customers = get_customers()
    
    # 1. Load and validate sender
    sender = next((c for c in customers if c["account_number"] == req.sender_account_number), None)
    if not sender:
        raise ValueError("Sender account not found.")
        
    sender_bal = float(sender["balance"])
    if sender_bal < req.transaction_amount:
        raise ValueError("Insufficient balance.")
        
    # 2. Load and validate beneficiary
    beneficiary = next((c for c in customers if c["account_number"] == req.beneficiary_account_number), None)
    txns = get_transactions()
    
    if not beneficiary:
        # Check if beneficiary account has historical transaction history in DataSet
        beneficiary_exists_in_dataset = False
        for t in txns:
            from_acc = str(t.get("from_account_number", "")).strip()
            to_acc = str(t.get("to_account_number", "")).strip()
            if from_acc == req.beneficiary_account_number or to_acc == req.beneficiary_account_number:
                beneficiary_exists_in_dataset = True
                break
        
        if not beneficiary_exists_in_dataset:
            raise ValueError("Beneficiary account not found.")

    # 3. Calculate new balances
    sender_balance_before = sender_bal
    sender_balance_after = sender_bal - req.transaction_amount
    
    # Update sender in list
    sender["balance"] = sender_balance_after
    
    # Update receiver if receiver is local
    if beneficiary:
        beneficiary["balance"] = float(beneficiary["balance"]) + req.transaction_amount
        
    # Save back to customers.json
    save_customers(customers)
    
    # 4. Clone profile features from sender's last historical transaction
    sender_age = 35
    sender_income = 50000
    sender_proposed_credit_limit = 0
    sender_occupation = "Unknown"
    sender_employment_status = "Employed"
    sender_housing_status = "Own"
    sender_account_holder_type = "Standard"
    sender_credit_risk_score = 650
    sender_device_age_days = 90
    sender_device_os = "Android"
    sender_bank_months_count = 12
    sender_payment_behaviour = "Standard"
    
    for t in txns:
        if t.get("customer_name") == sender["customer_name"] or str(t.get("from_account_number")).strip() == sender["account_number"]:
            try:
                sender_age = int(float(t.get("customer_age", sender_age)))
            except (ValueError, TypeError):
                pass
            try:
                sender_income = int(float(t.get("income", sender_income)))
            except (ValueError, TypeError):
                pass
            try:
                sender_proposed_credit_limit = int(float(t.get("proposed_credit_limit", sender_proposed_credit_limit)))
            except (ValueError, TypeError):
                pass
            sender_occupation = str(t.get("occupation", sender_occupation))
            sender_employment_status = str(t.get("employment_status", sender_employment_status))
            sender_housing_status = str(t.get("housing_status", sender_housing_status))
            sender_account_holder_type = str(t.get("account_holder_type", sender_account_holder_type))
            try:
                sender_credit_risk_score = int(float(t.get("credit_risk_score", sender_credit_risk_score)))
            except (ValueError, TypeError):
                pass
            try:
                sender_device_age_days = int(float(t.get("device_age_days", sender_device_age_days)))
            except (ValueError, TypeError):
                pass
            sender_device_os = str(t.get("device_os", sender_device_os))
            try:
                sender_bank_months_count = int(float(t.get("bank_months_count", sender_bank_months_count)))
            except (ValueError, TypeError):
                pass
            sender_payment_behaviour = str(t.get("payment_behaviour", sender_payment_behaviour))
            break

    # 4b. Resolve beneficiary name
    beneficiary_name = "Unknown Beneficiary"
    if beneficiary:
        beneficiary_name = beneficiary["customer_name"]
    else:
        for t in txns:
            if str(t.get("to_account_number", "")).strip() == req.beneficiary_account_number:
                if t.get("beneficiary_name"):
                    beneficiary_name = t.get("beneficiary_name")
                    break

    # 5. Build transaction dictionary
    now_str = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    txn_id = f"TXN-{datetime.now().strftime('%Y%m%d%H%M%S')}-M"
    
    # Base transaction fields
    txn_data = {
        "id": txn_id,
        "transaction_time": now_str,
        "customer_name": sender["customer_name"],
        "customer_age": sender_age,
        "income": sender_income,
        "occupation": sender_occupation,
        "employment_status": sender_employment_status,
        "housing_status": sender_housing_status,
        "account_holder_type": sender_account_holder_type,
        "amount": req.transaction_amount,
        "type": req.payment_type,
        "balance_before_txn": sender_balance_before,
        "balance_after_txn": sender_balance_after,
        "payment_behaviour": sender_payment_behaviour,
        "credit_risk_score": sender_credit_risk_score,
        "device_age_days": sender_device_age_days,
        "device_os": sender_device_os,
        "device_fraud_count": 0,
        "ip_country_mismatch": "No",
        "foreign_request": 0,
        "failed_logins": 0,
        "velocity_6h": 1.0,
        "velocity_24h": 1.5,
        "velocity_4w": 3.0,
        "name_email_similarity": 0.9,
        "zip_count_4w": 1,
        "bank_months_count": sender_bank_months_count,
        "has_other_cards": 0,
        "proposed_credit_limit": sender_proposed_credit_limit,
        "credit_utilization_ratio": 0.0,
        "num_bank_accounts": 1,
        "num_credit_cards": 0,
        "num_credit_inquiries": 0,
        "session_length_in_minutes": 5.0,
        
        # Mapping accounts
        "from_account_number": req.sender_account_number,
        "to_account_number": req.beneficiary_account_number,
        
        # Initialize workflow/reserved fields to empty strings as required
        "assigned_to": "",
        "assigned_by": "",
        "review_notes": "",
        "decision": "",
        "analyst_id": "",
        "escalation_level": "",
        "reviewed_by": "",
        "date_of_review": "",
        "case_status": "",

        # Audit parameters
        "created_by": sender["email"],
        "created_at": datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        "transaction_source": "CUSTOMER_PORTAL",
        "transaction_direction": "DEBIT",
        "beneficiary_name": beneficiary_name
    }

    # 6. Predict ML risk score and set dynamic fields
    prediction = predict_transaction_risk(txn_data)
    risk_score = float(prediction["risk_score"])
    fraud_probability = risk_score / 100.0
    
    txn_data["risk_score"] = risk_score
    txn_data["model_risk_score"] = float(prediction.get("model_risk_score", risk_score))
    txn_data["risk_adjustment_reason"] = prediction.get("risk_adjustment_reason", "")
    txn_data["is_fraud"] = 1 if risk_score > 85 else 0
    txn_data["primary_flag"] = prediction["primary_flag"]
    txn_data["feature_importances"] = json.dumps(prediction["feature_importances"])
    txn_data["similarity_rate"] = min(int(risk_score), 99)

    # 6b. Apply state routing based on fraud_probability threshold (0.40)
    if fraud_probability >= 0.40:
        status = "PROCESSING"
        review_status = "PENDING_TRIAGE"
        case_status = "OPEN"
    else:
        status = "COMPLETED"
        review_status = "COMPLETED"
        case_status = ""

    txn_data["status"] = status
    txn_data["review_status"] = review_status
    txn_data["case_status"] = case_status

    # 7. Ingest into memory/local-cache/Supabase
    add_transaction(txn_data)
    
    return {
        "status": status,
        "transaction_id": txn_id,
        "message": "Transfer initiated successfully." if status == "PROCESSING" else "Transfer completed successfully."
    }
