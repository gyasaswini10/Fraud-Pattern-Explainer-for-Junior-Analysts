#!/usr/bin/env python3
"""
FraudReasoner - REST Endpoint Verification Tool
Author: FraudReasoner DevOps
Description: Checks REST endpoints of the running FastAPI server at http://localhost:8080.
             Emulates client-level curl requests and outputs full system metrics.
"""
import sys
import json
import httpx

API_URL = "http://localhost:8080"

def test_endpoint(name: str, method: str, path: str, json_data: dict = None) -> bool:
    url = f"{API_URL}{path}"
    print(f"[*] Testing {name}...")
    print(f"    curl -X {method} {url}" + (f" -H \"Content-Type: application/json\" -d '{json.dumps(json_data)}'" if json_data else ""))
    
    try:
        if method == "GET":
            response = httpx.get(url, timeout=5.0)
        elif method == "POST":
            response = httpx.post(url, json=json_data, timeout=5.0)
        else:
            print(f"    [ERROR] Method {method} not supported in script.")
            return False
            
        if response.status_code in [200, 201]:
            print(f"    [SUCCESS] Status: {response.status_code}")
            # print a snippet of response
            content = response.json()
            snippet = str(content)[:90] + "..." if len(str(content)) > 90 else str(content)
            print(f"    [RESPONSE] {snippet}\n")
            return True
        else:
            print(f"    [FAILED] Status: {response.status_code}")
            print(f"    [RESPONSE] {response.text}\n")
            return False
    except httpx.ConnectError:
        print("    [CRITICAL] Connection refused! Make sure your FastAPI backend is running at http://localhost:8080.\n")
        return False
    except Exception as e:
        print(f"    [CRITICAL] Error encountered: {e}\n")
        return False

def verify_all():
    print("==================================================")
    print("   FraudReasoner - Endpoints Verification Tool   ")
    print("==================================================")
    
    success = True
    
    # 1. Health check verification
    success &= test_endpoint("Health Check", "GET", "/health")
    
    # 2. Get transactions lists
    success &= test_endpoint("Transactions List", "GET", "/api/transactions")
    
    # 3. Get single transaction details
    success &= test_endpoint("Fetch Details for TXN-1001", "GET", "/api/transactions/TXN-1001")
    
    # 4. Generate plain-language XAI explanation
    success &= test_endpoint("Generate AI Explanation (XAI)", "POST", "/api/explain/TXN-1001")
    
    # 5. RAG Coach conversational query
    chat_payload = {
        "transaction_id": "TXN-1001",
        "message": "Explain why device age is risky.",
        "history": []
    }
    success &= test_endpoint("RAG Conversational Chatbot", "POST", "/api/chat", json_data=chat_payload)
    
    # 6. Submit analyst manual review logs
    review_payload = {
        "transaction_id": "TXN-1001",
        "analyst_decision": "ESCALATE",
        "notes": "Verified location mismatch and device age spike. Escalate immediately.",
        "analyst_name": "DevOps Verification Tool"
    }
    success &= test_endpoint("Manual Review Submit", "POST", "/api/reviews", json_data=review_payload)
    
    print("==================================================")
    if success:
        print("   [VERDICT] All REST API Endpoints OPERATIONAL   ")
    else:
        print("   [VERDICT] Degradation detected in API routes   ")
    print("==================================================")

if __name__ == "__main__":
    verify_all()
