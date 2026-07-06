import pytest
from fastapi.testclient import TestClient
import os
import json
import time
from app.main import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "Operational"

def test_static_routes():
    # Test index.html serving
    response = client.get("/")
    assert response.status_code == 200
    assert b"FraudReasoner" in response.content

    # Test CSS serving
    response = client.get("/style.css")
    assert response.status_code == 200

    # Test JS serving
    response = client.get("/app.js")
    assert response.status_code == 200

def test_auth_flow():
    # Dynamic test username to prevent conflict
    test_user = f"testuser_{int(time.time() * 1000)}"
    
    # 1. Register User
    reg_data = {
        "username": test_user,
        "password": "password123",
        "fullname": "Test User Analyst",
        "role": "junior"
    }
    response = client.post("/api/auth/register", json=reg_data)
    assert response.status_code == 200
    assert response.json()["status"] == "success"

    # Register duplicate
    response = client.post("/api/auth/register", json=reg_data)
    assert response.status_code == 400

    # 2. Login User
    login_data = {
        "username": test_user,
        "password": "password123"
    }
    response = client.post("/api/auth/login", json=login_data)
    assert response.status_code == 200
    data = response.json()
    assert data["username"] == test_user
    assert data["role"] == "junior"
    assert "token" in data

    # Login failed
    response = client.post("/api/auth/login", json={"username": test_user, "password": "wrong"})
    assert response.status_code == 400

    # 3. Logout
    logout_data = {
        "username": test_user,
        "role": "junior"
    }
    response = client.post("/api/auth/logout", json=logout_data)
    assert response.status_code == 200

def test_audit_logs():
    response = client.get("/api/auth/audit-logs")
    assert response.status_code == 200
    logs = response.json()
    assert len(logs) >= 0

def test_transactions():
    # Get all transactions
    response = client.get("/api/transactions")
    assert response.status_code == 200
    txns = response.json()
    assert len(txns) > 0
    first_id = txns[0]["transaction_id"]

    # Get single transaction
    response = client.get(f"/api/transactions/{first_id}")
    assert response.status_code == 200
    assert response.json()["transaction_id"] == first_id

    # Get non-existent transaction
    response = client.get("/api/transactions/TXN-UNKNOWN")
    assert response.status_code == 404

def test_explanations():
    # Explain transaction
    response = client.get("/api/transactions")
    first_id = response.json()[0]["transaction_id"]

    response = client.post(f"/api/explain/{first_id}")
    assert response.status_code == 200
    data = response.json()
    assert "executive_summary" in data
    assert "key_risk_drivers" in data
    assert "analyst_checklist" in data

    # Non-existent
    response = client.post("/api/explain/TXN-UNKNOWN")
    assert response.status_code == 404

def test_chatbot():
    # Chat success
    chat_data = {
        "transaction_id": "TXN-1001",
        "message": "Explain the risk score and geolocation mismatch",
        "role": "junior",
        "history": []
    }
    response = client.post("/api/chat", json=chat_data)
    assert response.status_code == 200
    assert "response" in response.json()

def test_rules():
    # 1. Fetch current rules
    response = client.get("/api/rules")
    assert response.status_code == 200
    current_rules = response.json()
    assert "min_risk_score_escalation" in current_rules

    # 2. Update rules
    updated_rules = {
        "min_risk_score_escalation": 85,
        "max_failed_logins_allowed": 5,
        "mismatch_geolocation_flag": "Yes",
        "amount_threshold": 8000.0
    }
    response = client.post("/api/rules", json=updated_rules)
    assert response.status_code == 200
    assert response.json()["status"] == "success"

    # Restore rules
    client.post("/api/rules", json=current_rules)

def test_reviews_flow():
    # Get first transaction ID
    tx_resp = client.get("/api/transactions")
    first_txn = tx_resp.json()[0]
    txn_id = first_txn["transaction_id"]

    # 1. Create junior review
    review_data = {
        "transaction_id": txn_id,
        "analyst_decision": "ESCALATE",
        "notes": "Escalating for senior analysis because of mismatch.",
        "analyst_name": "Test Junior Analyst",
        "analyst_role": "junior"
    }
    response = client.post("/api/reviews", json=review_data)
    assert response.status_code == 200
    assert response.json()["status"] == "success"

    # Verify junior review exists in reviews list
    response = client.get("/api/reviews")
    assert response.status_code == 200
    reviews = response.json()
    matching = [r for r in reviews if r["transaction_id"] == txn_id and r["status"] == "PENDING_SENIOR_REVIEW"]
    assert len(matching) > 0

    # 2. Senior review approval override
    senior_data = {
        "transaction_id": txn_id,
        "analyst_decision": "APPROVE",
        "notes": "Override approved after verifying customer identity.",
        "analyst_name": "Test Senior Analyst",
        "analyst_role": "senior"
    }
    response = client.post("/api/reviews", json=senior_data)
    assert response.status_code == 200
    assert response.json()["status"] == "success"

    # Verify review is RESOLVED
    response = client.get("/api/reviews")
    reviews = response.json()
    resolved_matching = [r for r in reviews if r["transaction_id"] == txn_id and r["status"] == "RESOLVED"]
    assert len(resolved_matching) > 0
    assert resolved_matching[-1]["senior_decision"] == "APPROVE"

def test_metrics():
    response = client.get("/api/metrics")
    assert response.status_code == 200
    metrics = response.json()
    assert "total_reviews" in metrics
    assert "active_juniors" in metrics
    assert "pending_reviews" in metrics
    assert "trends" in metrics
    assert "productivity" in metrics

def test_customer_portal():
    # 1. Verify customer synchronization was completed on startup
    from app.customer_service import sync_customers, get_customers
    sync_customers()
    customers = get_customers()
    assert len(customers) >= 20 and len(customers) <= 30, f"Demo customer count should be between 20 and 30, found {len(customers)}"
    
    # Verify Bhanu Teja is present with ID CUST-1000 and email bhanu@fraudreasoner.com
    bhanu_cust = None
    for c in customers:
        if c["email"] == "bhanu@fraudreasoner.com":
            bhanu_cust = c
            break
            
    assert bhanu_cust is not None, "Bhanu Teja demo user not found in sync list"
    assert bhanu_cust["customer_name"] == "Bhanu Teja"
    assert bhanu_cust["customer_id"] == "CUST-1000"
    assert len(bhanu_cust["account_number"]) > 0, "Bhanu Teja account number cannot be empty"
    
    # Verify that email format is simplified (no spaces or periods in first names)
    for c in customers:
        email_local = c["email"].split("@")[0]
        # Should be a single token (simplified)
        assert "." not in email_local, f"Email local part should be simplified, found period in: {c['email']}"
    
    test_cust = customers[0]
    email = test_cust["email"]
    account_number = test_cust["account_number"]
    
    # 2. Test Customer Login Success
    login_payload = {
        "email": email,
        "password": "welcome123"
    }
    response = client.post("/api/customer/login", json=login_payload)
    assert response.status_code == 200, f"Customer login failed: {response.text}"
    session_data = response.json()
    assert session_data["customer"]["email"] == email
    assert session_data["customer"]["account_number"] == account_number
    
    # 3. Test Customer Login Fail
    response = client.post("/api/customer/login", json={"email": email, "password": "wrongpassword"})
    assert response.status_code == 400
    
    # 4. Test Customer Profile retrieval
    response = client.get(f"/api/customer/profile?email={email}")
    assert response.status_code == 200
    profile = response.json()
    assert profile["email"] == email
    assert profile["account_number"] == account_number
    
    # 5. Test Customer Transactions retrieval
    response = client.get(f"/api/customer/transactions?email={email}")
    assert response.status_code == 200
    txns = response.json()
    assert len(txns) >= 0
    if len(txns) > 0:
        first_txn = txns[0]
        assert "direction" in first_txn
        assert first_txn["direction"] in ("→", "←", "OUTGOING", "INCOMING")
        assert "partner_account_number" in first_txn
        assert "transaction_amount" in first_txn
        
    # 6. Test Customer Transfer Money Success
    # Find two synchronized customers with different accounts
    sender_cust = customers[0]
    receiver_cust = None
    for c in customers[1:]:
        if c["account_number"] != sender_cust["account_number"]:
            receiver_cust = c
            break
            
    assert receiver_cust is not None, "Could not find receiver customer with a different account number than sender"
    
    sender_email = sender_cust["email"]
    sender_acc = sender_cust["account_number"]
    sender_initial_bal = float(sender_cust["balance"])
    
    receiver_acc = receiver_cust["account_number"]
    receiver_initial_bal = float(receiver_cust["balance"])
    
    transfer_amount = 100.0
    transfer_payload = {
        "sender_account_number": sender_acc,
        "beneficiary_account_number": receiver_acc,
        "transaction_amount": transfer_amount,
        "payment_type": "UPI",
        "remarks": "Test Transfer"
    }
    
    response = client.post("/api/customer/transfer", json=transfer_payload)
    assert response.status_code == 200, f"Transfer failed: {response.text}"
    transfer_res = response.json()
    assert transfer_res["status"] in ("PROCESSING", "COMPLETED")
    assert "transaction_id" in transfer_res
    
    # Reload customers and verify balance updates
    from app.customer_service import get_customers as reloaded_customers
    updated_custs = reloaded_customers()
    sender_updated = next(c for c in updated_custs if c["account_number"] == sender_acc)
    receiver_updated = next(c for c in updated_custs if c["account_number"] == receiver_acc)
    
    assert float(sender_updated["balance"]) == sender_initial_bal - transfer_amount
    assert float(receiver_updated["balance"]) == receiver_initial_bal + transfer_amount
    
    # Verify transaction appears in previous transactions list of sender
    response = client.get(f"/api/customer/transactions?email={sender_email}")
    assert response.status_code == 200
    sender_txns = response.json()
    matching_txn = next((t for t in sender_txns if t["transaction_id"] == transfer_res["transaction_id"]), None)
    assert matching_txn is not None, "New transaction not found in customer transaction history"
    assert matching_txn["status"] in ("PROCESSING", "COMPLETED")
    assert matching_txn["direction"] == "OUTGOING"
    assert matching_txn["partner_account_number"] == receiver_acc
    
    # Verify transaction appears in Fraud Manager dashboard (/api/transactions)
    response = client.get("/api/transactions")
    assert response.status_code == 200
    manager_txns = response.json()
    matching_mgr_txn = next((t for t in manager_txns if t["transaction_id"] == transfer_res["transaction_id"]), None)
    assert matching_mgr_txn is not None, "New transaction not found in Fraud Manager dashboard"
    assert matching_mgr_txn["case_status"] in ("OPEN", "")
    assert "assigned_to" in matching_mgr_txn
    
    # 7. Test Customer Transfer Money Insufficient Balance Failure
    large_transfer_payload = {
        "sender_account_number": sender_acc,
        "beneficiary_account_number": receiver_acc,
        "transaction_amount": sender_initial_bal * 2,  # exceeds balance
        "payment_type": "UPI",
        "remarks": "Large Transfer"
    }
    response = client.post("/api/customer/transfer", json=large_transfer_payload)
    assert response.status_code == 400
    assert "Insufficient balance" in response.text

def test_junior_escalation_notes_persistence():
    tx_resp = client.get("/api/transactions")
    assert tx_resp.status_code == 200
    txns = tx_resp.json()
    assert len(txns) > 0
    txn_id = txns[0]["transaction_id"]

    notes_val = "Persisting notes for testing junior escalation E2E"
    actor_val = "Yasaswini Junior Analyst"
    payload = {
        "transaction_id": txn_id,
        "action": "ESCALATE_SENIOR",
        "actor_role": "junior_analyst",
        "actor_name": actor_val,
        "notes": notes_val,
        "confidence_level": 85,
        "evidence_checklist": ["ip_mismatch", "velocity_spike"],
        "risk_factors": ["High Transaction Amount"],
        "followup_actions": [],
        "regulatory_flags": []
    }
    action_resp = client.post("/api/transactions/junior_action", json=payload)
    assert action_resp.status_code == 200
    assert action_resp.json()["status"] == "success"

    detail_resp = client.get(f"/api/transactions/{txn_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()

    assert detail["analyst_notes"] == notes_val
    assert detail["analyst_name"] == actor_val
    assert len(detail["escalation_timestamp"]) > 0
    assert detail["junior_confidence_level"] == 85
    assert detail["junior_evidence_checklist"] == ["ip_mismatch", "velocity_spike"]
    assert detail["junior_risk_factors"] == ["High Transaction Amount"]

def test_bank_ops_redesign_flow():
    # 1. Fetch first transaction
    tx_resp = client.get("/api/transactions")
    assert tx_resp.status_code == 200
    txns = tx_resp.json()
    assert len(txns) > 0
    txn = txns[0]
    txn_id = txn["transaction_id"]
    from_acc = txn.get("from_account_number") or ""

    # 2. Junior Analyst Escalation
    junior_payload = {
        "transaction_id": txn_id,
        "action": "ESCALATE_SENIOR",
        "actor_role": "junior_analyst",
        "actor_name": "Pravalika Junior Analyst",
        "notes": "Escalating suspicious large transfer",
        "confidence_level": 90,
        "evidence_checklist": ["ip_mismatch"],
        "risk_factors": ["High Transaction Amount"],
        "followup_actions": [],
        "regulatory_flags": []
    }
    jr_resp = client.post("/api/transactions/junior_action", json=junior_payload)
    assert jr_resp.status_code == 200

    # 3. Senior Analyst Escalation to Bank Ops (Approved with authorizations)
    senior_payload = {
        "transaction_id": txn_id,
        "action": "APPROVED",
        "notes": "Approved for operations containment",
        "analyst_name": "Test Senior Analyst",
        "analyst_role": "senior",
        "contact_log": {},
        "authorizations": {
            "freeze": True,
            "sar": True,
            "notify": False
        }
    }
    sr_resp = client.post("/api/transactions/senior_action", json=senior_payload)
    assert sr_resp.status_code == 200

    # 4. Check API returns CONFIRMED_FRAUD status and senior fields
    detail_resp = client.get(f"/api/transactions/{txn_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["status"] == "CONFIRMED_FRAUD"
    assert detail["review_status"] == "CONFIRMED_FRAUD"
    assert detail["senior_name"] == "Test Senior Analyst"
    assert detail["senior_decision"] == "APPROVED"
    assert detail["senior_authorizations"]["freeze"] is True

    # 4b. Fraud Manager Final Approval
    manager_payload = {
        "transaction_id": txn_id,
        "action": "APPROVE_BANK_OPS",
        "notes": "Approved for operations containment by Fraud Manager",
        "actor_name": "Test Fraud Manager"
    }
    mgr_resp = client.post("/api/transactions/manager_action", json=manager_payload)
    assert mgr_resp.status_code == 200

    # Verify transition to APPROVED_FOR_BANK_OPS
    detail_resp_mgr = client.get(f"/api/transactions/{txn_id}")
    assert detail_resp_mgr.status_code == 200
    detail_mgr = detail_resp_mgr.json()
    assert detail_mgr["status"] == "APPROVED_FOR_BANK_OPS"
    assert detail_mgr["review_status"] == "APPROVED_FOR_BANK_OPS"
    assert detail_mgr["manager_name"] == "Test Fraud Manager"
    assert detail_mgr["manager_justification"] == "Approved for operations containment by Fraud Manager"

    # 5. Check Bank Ops Queue Loading matches the transaction
    queue_resp = client.get("/api/transactions/queue?role=bank_ops")
    assert queue_resp.status_code == 200
    queue = queue_resp.json()["data"]
    matching = [t for t in queue if t["transaction_id"] == txn_id]
    assert len(matching) > 0
    
    bo_txn = matching[0]
    assert bo_txn.get("senior_decision") == "APPROVED"
    assert bo_txn.get("senior_notes") == "Approved for operations containment"
    assert bo_txn.get("senior_justification") == "Approved for operations containment"
    assert len(bo_txn.get("senior_timestamp")) > 0
    assert bo_txn.get("senior_authorizations") == {"freeze": True, "sar": True, "notify": False}

    # 6. Simulate operational containment action "Freeze Account"
    sim_payload = {
        "transaction_id": txn_id,
        "action_type": "Freeze Account"
    }
    sim_resp = client.post("/api/actions/simulate", json=sim_payload)
    assert sim_resp.status_code == 200
    assert sim_resp.json()["status"] == "success"

    # 7. Check status is updated to ACCOUNT_FROZEN and not in bank ops queue anymore
    detail_resp2 = client.get(f"/api/transactions/{txn_id}")
    detail2 = detail_resp2.json()
    assert detail2["status"] == "ACCOUNT_FROZEN"

    queue_resp2 = client.get("/api/transactions/queue?role=bank_ops")
    queue2 = queue_resp2.json()["data"]
    matching2 = [t for t in queue2 if t["transaction_id"] == txn_id]
    assert len(matching2) == 0

    # 8. Check customer statement status mapping maps ACCOUNT_FROZEN to Account Frozen
    # Find customer email corresponding to the from_account_number
    from_acc_cleaned = str(from_acc).strip()
    cust_email = "sneha@fraudreasoner.com"  # fallback default
    
    from app.customer_service import get_customers
    for c in get_customers():
        if c["account_number"] == from_acc_cleaned:
            cust_email = c["email"]
            break

    cust_tx_resp = client.get(f"/api/customer/transactions?email={cust_email}")
    assert cust_tx_resp.status_code == 200
    cust_txns = cust_tx_resp.json()
    cust_matching = [t for t in cust_txns if t["transaction_id"] == txn_id]
    if len(cust_matching) > 0:
        assert cust_matching[0]["status"] == "Account Frozen"