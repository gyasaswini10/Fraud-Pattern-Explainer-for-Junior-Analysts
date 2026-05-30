import os
import pytest
from fastapi.testclient import TestClient
from app.server.main import app, load_transactions_from_csv

# Setup the TestClient
client = TestClient(app)

def test_health_check():
    """Asserts that the system health endpoint answers with success and status metrics."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["database_connected"] is True
    assert "timestamp" in data

def test_get_all_transactions():
    """Verifies retrieval of the transaction CSV logs as structured objects."""
    response = client.get("/api/transactions")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) > 0
    
    # Assert core properties exist in parsed database schema
    first_item = data[0]
    assert "id" in first_item
    assert "customer_name" in first_item
    assert "amount" in first_item
    assert "risk_score" in first_item
    assert "feature_importances" in first_item
    assert isinstance(first_item["feature_importances"], dict)

def test_get_single_transaction_valid():
    """Verifies that a valid transaction ID successfully loads details."""
    response = client.get("/api/transactions/TXN-1001")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == "TXN-1001"
    assert data["customer_name"] == "Eleanor Vance"

def test_get_single_transaction_invalid():
    """Asserts 404 error when querying an unrecognized transaction ID."""
    response = client.get("/api/transactions/TXN-UNKNOWN")
    assert response.status_code == 404
    data = response.json()
    assert "detail" in data

def test_explain_endpoint_valid():
    """Tests the structured explainability narrative compiler for high-risk flags."""
    response = client.post("/api/explain/TXN-1001")
    assert response.status_code == 200
    data = response.json()
    
    assert data["transaction_id"] == "TXN-1001"
    assert "executive_summary" in data
    assert "key_risk_drivers" in data
    assert "similar_case_context" in data
    assert "analyst_checklist" in data
    
    assert isinstance(data["key_risk_drivers"], list)
    assert len(data["key_risk_drivers"]) > 0
    assert "Device Age" in [item["factor"] for item in data["key_risk_drivers"]]

def test_explain_endpoint_invalid():
    """Asserts error when seeking transaction explanation for non-existent alerts."""
    response = client.post("/api/explain/TXN-UNKNOWN")
    assert response.status_code == 404

def test_chat_endpoint_valid():
    """Tests chatbot interaction requesting contextual details for high-risk patterns."""
    payload = {
        "transaction_id": "TXN-1001",
        "message": "Explain the significance of the device age in this alert.",
        "history": []
    }
    response = client.post("/api/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["transaction_id"] == "TXN-1001"
    assert "response" in data
    assert "device" in data["response"].lower() or "age" in data["response"].lower()

def test_submit_review_valid():
    """Asserts that high-quality manual determinations are validated and logged."""
    payload = {
        "transaction_id": "TXN-1001",
        "analyst_decision": "ESCALATE",
        "notes": "Escalating Eleanor Vance transaction because device age is only 2 days and country IP location mismatches our profile.",
        "analyst_name": "Test Junior Analyst"
    }
    response = client.post("/api/reviews", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["status"] == "success"
    assert "recorded successfully" in data["message"]

def test_submit_review_invalid_decision():
    """Verifies that unauthorized manual review decisions are strictly rejected."""
    payload = {
        "transaction_id": "TXN-1001",
        "analyst_decision": "COMPROMISED",  # Unauthorized label
        "notes": "Declined transaction outright.",
        "analyst_name": "Test Junior Analyst"
    }
    response = client.post("/api/reviews", json=payload)
    assert response.status_code == 400

def test_submit_review_missing_notes():
    """Asserts that review submissions without notes are blocked for auditing compliance."""
    payload = {
        "transaction_id": "TXN-1001",
        "analyst_decision": "APPROVE",
        "notes": "",  # Empty notes
        "analyst_name": "Test Junior Analyst"
    }
    response = client.post("/api/reviews", json=payload)
    assert response.status_code == 400
