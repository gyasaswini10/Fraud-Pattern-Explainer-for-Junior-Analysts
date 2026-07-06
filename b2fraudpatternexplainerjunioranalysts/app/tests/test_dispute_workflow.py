import pytest
from fastapi.testclient import TestClient
import os
import json
from datetime import datetime
from app.main import app

client = TestClient(app)

import shutil

@pytest.fixture(autouse=True)
def setup_teardown_db():
    disputes_file = "app/db/disputes.json"
    transactions_file = "app/DataBaseSubstitute/transactions.json"
    
    disputes_backup = disputes_file + ".bak"
    transactions_backup = transactions_file + ".bak"
    
    if os.path.exists(disputes_file):
        shutil.copy2(disputes_file, disputes_backup)
    if os.path.exists(transactions_file):
        shutil.copy2(transactions_file, transactions_backup)
        
    import app.transaction_service
    app.transaction_service._MEM_TRANSACTIONS = None
    
    # Reset disputes.json to empty list
    os.makedirs(os.path.dirname(disputes_file), exist_ok=True)
    with open(disputes_file, "w") as f:
        json.dump([], f)
        
    # Reset transaction status back to default
    if os.path.exists(transactions_file):
        with open(transactions_file, "r") as f:
            txns = json.load(f)
        for t in txns:
            t["review_status"] = "Transaction Successful(Default)"
            t["assigned_to"] = ""
            t["case_status"] = ""
            t.pop("dispute_id", None)
            t.pop("dispute_reason", None)
            t.pop("dispute_description", None)
            t.pop("manager_resolution_notes", None)
            t.pop("junior_recommendation", None)
            t.pop("junior_justification", None)
            t.pop("junior_confidence_level", None)
            t.pop("junior_evidence_checklist", None)
            t.pop("junior_risk_factors", None)
            t.pop("senior_decision", None)
            t.pop("senior_notes", None)
            t.pop("senior_justification", None)
            t.pop("senior_timestamp", None)
            t.pop("senior_authorizations", None)
            t.pop("manager_name", None)
            t.pop("manager_decision", None)
            t.pop("manager_timestamp", None)
            t.pop("manager_justification", None)
        with open(transactions_file, "w") as f:
            json.dump(txns, f, indent=4)
            
    yield
    
    if os.path.exists(disputes_backup):
        shutil.move(disputes_backup, disputes_file)
    elif os.path.exists(disputes_file):
        os.remove(disputes_file)
        
    if os.path.exists(transactions_backup):
        shutil.move(transactions_backup, transactions_file)
        
    app.transaction_service._MEM_TRANSACTIONS = None

def get_dispute_by_id(dispute_id):
    resp = client.get("/api/disputes/queue?role=fraud_manager")
    assert resp.status_code == 200
    for d in resp.json()["data"]:
        if d["dispute_id"] == dispute_id:
            return d
    return None

def test_complete_dispute_workflow():
    # 1. Customer creates a dispute
    # Get a transaction first
    txns_resp = client.get("/api/transactions")
    assert txns_resp.status_code == 200
    txns = txns_resp.json()
    assert len(txns) > 0
    target_txn = txns[0]
    txn_id = target_txn["transaction_id"] or target_txn["id"]

    dispute_payload = {
        "transaction_id": txn_id,
        "reason": "Unauthorised transaction",
        "description": "I did not make this transaction. Please help.",
        "customer_email": "customer@example.com"
    }

    create_resp = client.post("/api/disputes", json=dispute_payload)
    assert create_resp.status_code == 200
    res_data = create_resp.json()
    assert res_data["status"] == "success"
    dispute_id = res_data["dispute_id"]
    assert dispute_id.startswith("DSP-")

    # Verify dispute is Unassigned initially
    disp = get_dispute_by_id(dispute_id)
    assert disp is not None
    assert disp["status"] == "Unassigned"

    # 2. Fraud Manager assigns dispute to Junior Analyst
    assign_payload = {
        "dispute_id": dispute_id,
        "analyst_name": "Junior Analyst A"
    }
    assign_resp = client.post("/api/disputes/claim", json=assign_payload)
    assert assign_resp.status_code == 200
    
    disp = get_dispute_by_id(dispute_id)
    assert disp["status"] == "Assigned"
    assert disp["assigned_to"] == "Junior Analyst A"

    # 3. Junior Analyst investigates
    # Verify Junior cannot directly approve/close dispute
    jr_approve_payload = {
        "transaction_id": txn_id,
        "action": "APPROVE",
        "actor_name": "Junior Analyst A",
        "notes": "Directly approving transaction",
        "confidence_level": 90,
        "evidence_checklist": ["device_verified"],
        "risk_factors": ["failed_logins"]
    }
    jr_approve_resp = client.post("/api/transactions/junior_action", json=jr_approve_payload)
    assert jr_approve_resp.status_code == 403
    assert "Junior Analyst cannot directly close or approve a dispute case." in jr_approve_resp.json()["detail"]

    # Verify Junior can escalate to Senior Analyst
    jr_escalate_payload = {
        "transaction_id": txn_id,
        "action": "ESCALATE_SENIOR",
        "actor_name": "Junior Analyst A",
        "notes": "Escalating dispute to senior analyst for review.",
        "confidence_level": 70,
        "evidence_checklist": ["ip_validated"],
        "risk_factors": ["ip_mismatch"]
    }
    jr_escalate_resp = client.post("/api/transactions/junior_action", json=jr_escalate_payload)
    assert jr_escalate_resp.status_code == 200

    disp = get_dispute_by_id(dispute_id)
    assert disp["status"] == "Pending_Senior_Review"

    # 4. Senior Analyst reviews
    # Verify Senior can send back to junior
    sr_send_back_payload = {
        "transaction_id": txn_id,
        "action": "SEND_BACK_JUNIOR",
        "notes": "Need more notes.",
        "actor_name": "Senior Analyst B",
        "authorizations": {}
    }
    sr_send_back_resp = client.post("/api/transactions/senior_action", json=sr_send_back_payload)
    assert sr_send_back_resp.status_code == 200

    disp = get_dispute_by_id(dispute_id)
    assert disp["status"] == "Under Review"

    # Re-escalate from Junior
    client.post("/api/transactions/junior_action", json=jr_escalate_payload)

    # Verify Senior Analyst confirms fraud (with freeze account checked)
    sr_confirm_payload = {
        "transaction_id": txn_id,
        "action": "CONFIRMED_FRAUD",
        "notes": "Confirmed account takeover.",
        "actor_name": "Senior Analyst B",
        "authorizations": {"freeze": True, "sar": False, "notify": True}
    }
    sr_confirm_resp = client.post("/api/transactions/senior_action", json=sr_confirm_payload)
    assert sr_confirm_resp.status_code == 200

    disp = get_dispute_by_id(dispute_id)
    assert disp["status"] == "CONFIRMED_FRAUD"

    # 5. Fraud Manager approves for Bank Operations
    fm_approve_payload = {
        "transaction_id": txn_id,
        "action": "APPROVE_BANK_OPS",
        "notes": "Confirmed manager approval for bank actions.",
        "actor_name": "Fraud Manager C"
    }
    fm_approve_resp = client.post("/api/transactions/manager_action", json=fm_approve_payload)
    assert fm_approve_resp.status_code == 200

    disp = get_dispute_by_id(dispute_id)
    assert disp["status"] == "APPROVED_FOR_BANK_OPS"

    # 6. Bank Operations executes Action (Freeze Account)
    bank_payload = {
        "dispute_id": dispute_id,
        "action": "Freeze Account",
        "analyst_name": "Bank Operations"
    }
    bank_resp = client.post("/api/disputes/bank-action", json=bank_payload)
    assert bank_resp.status_code == 200

    # 7. Verify resolved state, resolution date, and generated customer message
    disp = get_dispute_by_id(dispute_id)
    assert disp["status"] == "Resolved"
    assert disp["resolution_date"] != ""
    assert "Suspicious activity was confirmed" in disp["customer_resolution_message"]

    # Verify audit logs
    audit_resp = client.get("/api/auth/audit-logs")
    assert audit_resp.status_code == 200
    logs = [log["action"] for log in audit_resp.json()]
    assert any("Dispute raised for transaction" in l for l in logs)
    assert any("state transition: Assigned" in l for l in logs)
    assert any("state transition: Pending Senior Review" in l for l in logs)
    assert any("state transition: Under Review" in l for l in logs)
    assert any("state transition: Confirmed Fraud" in l for l in logs)
    assert any("state transition: Approved For Bank Operations" in l for l in logs)
    assert any("state transition: Account Frozen" in l for l in logs)


def test_dispute_usability_workflow():
    # 1. Customer creates a dispute
    txns_resp = client.get("/api/transactions")
    assert txns_resp.status_code == 200
    txns = txns_resp.json()
    assert len(txns) > 1
    
    target_txn = txns[0]
    txn_id = target_txn["transaction_id"] or target_txn["id"]
    
    dispute_payload = {
        "transaction_id": txn_id,
        "reason": "Unauthorised transaction",
        "description": "I did not make this transaction.",
        "customer_email": "customer2@example.com"
    }
    
    create_resp = client.post("/api/disputes", json=dispute_payload)
    assert create_resp.status_code == 200
    dispute_id = create_resp.json()["dispute_id"]
    
    # 2. Fraud Manager assigns dispute to Junior Analyst role
    assign_payload = {
        "dispute_id": dispute_id,
        "analyst_name": "Junior Analyst"
    }
    assign_resp = client.post("/api/disputes/claim", json=assign_payload)
    assert assign_resp.status_code == 200
    
    # Verify Junior Analyst can see it in queue under their role
    queue_resp = client.get("/api/disputes/queue?role=junior_analyst&username=pravalika")
    assert queue_resp.status_code == 200
    junior_disputes = [d["dispute_id"] for d in queue_resp.json()["data"]]
    assert dispute_id in junior_disputes
    
    # Verify transaction record has dispute metadata copied
    txn_get_resp = client.get(f"/api/transactions/{txn_id}")
    assert txn_get_resp.status_code == 200
    assert txn_get_resp.json()["dispute_id"] == dispute_id
    assert txn_get_resp.json()["dispute_reason"] == "Unauthorised transaction"
    assert txn_get_resp.json()["dispute_description"] == "I did not make this transaction."
    
    # 3. Junior Analyst escalates to Senior Analyst
    jr_escalate_payload = {
        "transaction_id": txn_id,
        "action": "ESCALATE_SENIOR",
        "actor_name": "Pravalika",
        "notes": "Looks suspicious.",
        "confidence_level": 70,
        "evidence_checklist": ["ip_validated"],
        "risk_factors": ["ip_mismatch"]
    }
    jr_escalate_resp = client.post("/api/transactions/junior_action", json=jr_escalate_payload)
    assert jr_escalate_resp.status_code == 200
    
    # 4. Senior Analyst confirms fraud
    sr_confirm_payload = {
        "transaction_id": txn_id,
        "action": "CONFIRMED_FRAUD",
        "notes": "Confirmed account takeover.",
        "actor_name": "Senior Analyst",
        "authorizations": {"freeze": True, "sar": False, "notify": True}
    }
    sr_confirm_resp = client.post("/api/transactions/senior_action", json=sr_confirm_payload)
    assert sr_confirm_resp.status_code == 200
    
    # 5. Fraud Manager final review with custom Manager Resolution Notes
    fm_approve_payload = {
        "transaction_id": txn_id,
        "action": "APPROVE_BANK_OPS",
        "notes": "Confirmed manager approval.",
        "actor_name": "Fraud Manager",
        "manager_resolution_notes": "Investigation confirmed suspicious activity and protective measures have been applied."
    }
    fm_approve_resp = client.post("/api/transactions/manager_action", json=fm_approve_payload)
    assert fm_approve_resp.status_code == 200
    
    # Verify notes saved on dispute
    disp = get_dispute_by_id(dispute_id)
    assert disp["manager_resolution_notes"] == "Investigation confirmed suspicious activity and protective measures have been applied."
    
    # 6. Bank Operations executes Action
    bank_payload = {
        "dispute_id": dispute_id,
        "action": "Freeze Account",
        "analyst_name": "Bank Operations"
    }
    bank_resp = client.post("/api/disputes/bank-action", json=bank_payload)
    assert bank_resp.status_code == 200
    
    # 7. Verify final customer resolution message matches Manager Resolution Notes
    disp = get_dispute_by_id(dispute_id)
    assert disp["customer_resolution_message"] == "Investigation confirmed suspicious activity and protective measures have been applied."

    # 8. Test Direct Assignment to Senior Analyst
    target_txn2 = txns[1]
    txn_id2 = target_txn2["transaction_id"] or target_txn2["id"]
    
    dispute_payload2 = {
        "transaction_id": txn_id2,
        "reason": "Direct escalation test",
        "description": "Please check urgently.",
        "customer_email": "customer3@example.com"
    }
    
    create_resp2 = client.post("/api/disputes", json=dispute_payload2)
    assert create_resp2.status_code == 200
    dispute_id2 = create_resp2.json()["dispute_id"]
    
    # FM assigns directly to Senior Analyst role
    assign_payload2 = {
        "dispute_id": dispute_id2,
        "analyst_name": "Senior Analyst"
    }
    assign_resp2 = client.post("/api/disputes/claim", json=assign_payload2)
    assert assign_resp2.status_code == 200
    
    # Verify dispute status is Pending_Senior_Review
    disp2 = get_dispute_by_id(dispute_id2)
    assert disp2["status"] == "Pending_Senior_Review"
    assert disp2["assigned_to"] == "Senior Analyst"
    
    # Verify Senior Analyst can see it in queue
    queue_resp2 = client.get("/api/disputes/queue?role=senior_analyst&username=senior")
    assert queue_resp2.status_code == 200
    senior_disputes = [d["dispute_id"] for d in queue_resp2.json()["data"]]
    assert dispute_id2 in senior_disputes

