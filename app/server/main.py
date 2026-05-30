import os
import json
import logging
from datetime import datetime
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
import pandas as pd
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

# Initialize FastAPI
app = FastAPI(
    title="FraudReasoner API",
    description="Explainable AI backend for Junior Fraud Analysts",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_headers=["*"],
    allow_methods=["*"],
)

# Define paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(BASE_DIR, "db", "transactions.csv")
LOG_DIR = os.path.join(BASE_DIR, "server", "logs")
REVIEWS_LOG_PATH = os.path.join(BASE_DIR, "db", "submitted_reviews.csv")

# Create directories if they do not exist
os.makedirs(LOG_DIR, exist_ok=True)
os.makedirs(os.path.join(BASE_DIR, "db"), exist_ok=True)

# Logger Configuration
def setup_logger(name: str, log_file: str, level: int = logging.INFO) -> logging.Logger:
    """Sets up a file-based logger with a clean format."""
    formatter = logging.Formatter(
        '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    )
    handler = logging.FileHandler(os.path.join(LOG_DIR, log_file))
    handler.setFormatter(formatter)
    
    logger = logging.getLogger(name)
    logger.setLevel(level)
    logger.addHandler(handler)
    return logger

# Separate development and deployment logs
dev_logger = setup_logger("development", "development.log", logging.DEBUG)
dep_logger = setup_logger("deployment", "deployment.log", logging.INFO)

# Models
class ReviewSubmit(BaseModel):
    transaction_id: str
    analyst_decision: str  # APPROVE, ESCALATE, FLAG_FOR_REVIEW
    notes: str
    analyst_name: Optional[str] = "Junior Analyst"

class ChatRequest(BaseModel):
    transaction_id: str
    message: str
    history: List[Dict[str, str]] = []

# Core Logic: CSV Database Helper
def load_transactions_from_csv() -> List[Dict[str, Any]]:
    """Loads transactions from CSV, handles parsing JSON string columns safely."""
    if not os.path.exists(CSV_PATH):
        dev_logger.error(f"Database file not found at {CSV_PATH}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Transaction database file is missing."
        )
    
    try:
        df = pd.read_csv(CSV_PATH)
        records = []
        for _, row in df.iterrows():
            record = row.to_dict()
            
            # Parse feature importances JSON string to dict
            if isinstance(record.get("feature_importances"), str):
                try:
                    record["feature_importances"] = json.loads(record["feature_importances"])
                except Exception as e:
                    dev_logger.warning(f"Error parsing feature_importances for {record.get('id')}: {e}")
                    record["feature_importances"] = {}
            
            # Handle float conversions for JSON serialization safety
            record["amount"] = float(record["amount"])
            record["risk_score"] = int(record["risk_score"])
            record["similarity_rate"] = int(record["similarity_rate"])
            record["device_age_days"] = int(record["device_age_days"])
            record["failed_logins"] = int(record["failed_logins"])
            record["is_fraud"] = int(record["is_fraud"])
            
            records.append(record)
        return records
    except Exception as e:
        dev_logger.error(f"Error loading transactions from CSV: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error accessing transactions storage."
        )

# Endpoint 1: Health Check
@app.get("/health", status_code=status.HTTP_200_OK)
def get_health() -> Dict[str, Any]:
    """Provides backend status, database checks, and log statistics for DevOps integration."""
    db_ok = os.path.exists(CSV_PATH)
    status_msg = "healthy" if db_ok else "degraded"
    
    log_data = {
        "status": status_msg,
        "timestamp": datetime.utcnow().isoformat(),
        "environment": "sandbox",
        "database_connected": db_ok,
        "logs_path": LOG_DIR
    }
    
    dev_logger.debug("Health check invoked - system healthy.")
    return log_data

# Endpoint 2: Get all flagged transactions
@app.get("/api/transactions", response_model=List[Dict[str, Any]])
def get_transactions() -> List[Dict[str, Any]]:
    """Retrieves all flagged transactions for the dashboard analyst workspace."""
    dev_logger.debug("Retrieving all flagged transactions.")
    transactions = load_transactions_from_csv()
    dep_logger.info(f"Retrieved {len(transactions)} transactions successfully.")
    return transactions

# Endpoint 3: Get specific transaction details
@app.get("/api/transactions/{transaction_id}", response_model=Dict[str, Any])
def get_transaction(transaction_id: str) -> Dict[str, Any]:
    """Retrieves full details of a specific transaction flag."""
    dev_logger.debug(f"Fetching transaction details for ID: {transaction_id}")
    transactions = load_transactions_from_csv()
    txn = next((t for t in transactions if t["id"] == transaction_id), None)
    
    if not txn:
        dev_logger.warning(f"Transaction ID {transaction_id} not found in database.")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaction with ID {transaction_id} does not exist."
        )
    
    return txn

# Endpoint 4: Generate plain-language explainability narrative
@app.post("/api/explain/{transaction_id}", response_model=Dict[str, Any])
def post_explain(transaction_id: str) -> Dict[str, Any]:
    """Generates structured, plain-language risk explanations using explainable AI models."""
    dev_logger.info(f"Generating explanation narrative for transaction: {transaction_id}")
    
    # Fetch transaction from database
    transactions = load_transactions_from_csv()
    txn = next((t for t in transactions if t["id"] == transaction_id), None)
    
    if not txn:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaction with ID {transaction_id} not found."
        )
    
    # Extract parameters for narrative compilation
    score = txn["risk_score"]
    amount = txn["amount"]
    failed_logins = txn["failed_logins"]
    device_age = txn["device_age_days"]
    ip_mismatch = txn["ip_country_mismatch"]
    similar_rate = txn["similarity_rate"]
    flag_reason = txn["primary_flag"]
    features = txn["feature_importances"]
    
    # Sort features to identify the primary drivers
    sorted_features = sorted(features.items(), key=lambda x: x[1], reverse=True)
    top_feature_name, top_feature_weight = sorted_features[0] if sorted_features else ("unknown", 0.0)
    
    # Translate feature names into human-readable descriptions
    feature_labels = {
        "device_age_days": "newly active or unrecognized device",
        "ip_country_mismatch": "geographic location mismatch between device and account registration profile",
        "amount": "unusually high transaction transfer amount",
        "failed_logins": "abrupt spike in failed account login attempts"
    }
    
    top_feature_desc = feature_labels.get(top_feature_name, top_feature_name)
    
    # 1. Executive Summary
    summary = (
        f"This transaction was flagged with a High Risk Score of {score}/100. "
        f"The primary driver behind this alert is the **{top_feature_desc}**, which accounts for "
        f"{top_feature_weight:.0%} of the risk model's flagging confidence. It represents a potential {flag_reason.lower()} pattern."
    )
    
    # 2. Key Risk Drivers Breakdown
    risk_drivers = []
    for feat_name, feat_weight in sorted_features:
        weight_pct = f"{feat_weight:.0%}"
        if feat_name == "device_age_days":
            detail = f"The accessing device is registered as only **{device_age} days old**. Newly activated devices are statistically heavily associated with account takeover fraud."
            risk_drivers.append({"factor": "Device Age", "weight": weight_pct, "explanation": detail})
        elif feat_name == "ip_country_mismatch":
            status_desc = "active" if ip_mismatch == "Yes" else "inactive"
            detail = f"IP Country Mismatch is **{ip_mismatch}** (Transaction originated from outside the client's home registration country). This geolocation anomaly is a classic fraudulent indicator."
            risk_drivers.append({"factor": "Location Mismatch", "weight": weight_pct, "explanation": detail})
        elif feat_name == "amount":
            detail = f"The requested transfer amount of **${amount:,.2f}** significantly deviates from this customer's standard spending baseline limits."
            risk_drivers.append({"factor": "Transaction Size", "weight": weight_pct, "explanation": detail})
        elif feat_name == "failed_logins":
            detail = f"An anomaly of **{failed_logins} failed login attempts** occurred within 24 hours prior to initiating this transfer, hinting at potential credential brute-forcing."
            risk_drivers.append({"factor": "Authentication Failures", "weight": weight_pct, "explanation": detail})

    # 3. Similar-Case Context
    case_context = (
        f"Historical database analysis shows that transactions exhibiting this specific pattern of "
        f"location anomalies and rapid login attempts were verified as **actual fraud cases {similar_rate}% of the time**. "
        f"Junior analysts are strongly advised to review authentication logs carefully before clearing this flag."
    )
    
    # 4. Actionable Analyst Checklist
    recommendations = [
        "Cross-reference the transaction IP address with the customer's travel logs or registered contact phone number.",
        "Initiate out-of-band confirmation (SMS OTP or interactive phone confirmation) to authorize the new device registration.",
        "Ensure the funds destination account has not been recently associated with rapid money-mule activity.",
        "If unresolved, escalate the alert to the Tier-2 Senior Fraud Investigation squad."
    ]
    
    explanation_response = {
        "transaction_id": transaction_id,
        "risk_score": score,
        "executive_summary": summary,
        "key_risk_drivers": risk_drivers,
        "similar_case_context": case_context,
        "analyst_checklist": recommendations
    }
    
    dev_logger.debug(f"Explanation generated successfully for {transaction_id}.")
    return explanation_response

# Endpoint 5: Chatbot Coaching & RAG Assistant
@app.post("/api/chat", response_model=Dict[str, Any])
def post_chat(request: ChatRequest) -> Dict[str, Any]:
    """Provides a coaching chatbot helper using contextual knowledge (RAG concept) to train junior analysts."""
    txn_id = request.transaction_id
    user_msg = request.message.lower()
    
    dev_logger.info(f"Analyst queried chatbot for transaction {txn_id}: {request.message}")
    
    # Fetch contextual data
    transactions = load_transactions_from_csv()
    txn = next((t for t in transactions if t["id"] == txn_id), None)
    
    if not txn:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction context not found."
        )
    
    # RAG: Integrate transaction parameters in answer compile
    score = txn["risk_score"]
    amount = txn["amount"]
    device_age = txn["device_age_days"]
    failed_logins = txn["failed_logins"]
    ip_mismatch = txn["ip_country_mismatch"]
    flag_reason = txn["primary_flag"]
    customer = txn["customer_name"]
    
    # Rule-based contextually-aware conversational engine
    if "device" in user_msg or "age" in user_msg or "phone" in user_msg:
        reply = (
            f"The risk model flagged {customer}'s device because it was registered just **{device_age} days ago**. "
            "Fraud syndicates often clear browser cache cookies or use virtual private emulators, resulting in 'newly active' signatures. "
            "For standard accounts, a sudden transaction on a 1-2 day old device is highly suspicious."
        )
    elif "ip" in user_msg or "location" in user_msg or "country" in user_msg or "mismatch" in user_msg:
        reply = (
            f"Yes, the IP location mismatch is currently flagged as **{ip_mismatch}**. "
            f"This transaction was initiated from an IP registered outside {customer}'s registration country profile. "
            "If they did not declare their travel status, this could indicate compromised credentials accessed via remote proxy servers."
        )
    elif "login" in user_msg or "fail" in user_msg or "attempt" in user_msg:
        reply = (
            f"Our system recorded **{failed_logins} failed login attempts** in the 24 hours preceding this transaction. "
            "Brute forcing passwords or stuffing credentials typically causes an immediate spike in failures right before the fraudster logs in successfully. "
            "This behavior pattern heavily validates an Account Takeover (ATO) risk scenario."
        )
    elif "amount" in user_msg or "value" in user_msg or "limit" in user_msg:
        reply = (
            f"The transaction amount is **${amount:,.2f}**. This represents an exceptionally high velocity spike. "
            "Once fraudsters take over an account, they seek to drain funds quickly before detection, "
            "which matches this sudden high-value transfer."
        )
    elif "action" in user_msg or "do" in user_msg or "recommend" in user_msg or "approve" in user_msg or "reject" in user_msg:
        reply = (
            f"Given the high risk score of **{score}/100** and a verified historical fraud rate of **{txn['similarity_rate']}%** "
            "for this signature, **do not approve this transaction without verification**. "
            f"I recommend you **Escalate to Tier-2 Review** or place a **Temporary Hold** while contacting {customer} "
            "to confirm they authorized this device and amount."
        )
    elif "hello" in user_msg or "hi" in user_msg or "hey" in user_msg:
        reply = (
            f"Hello! I am your FraudReasoner Coaching Assistant. I am here to help you analyze **{txn_id}** "
            f"({customer}, ${amount:,.2f}). Ask me about its specific risk scores, failed logins, location details, "
            "or what action you should take!"
        )
    else:
        # Fallback to smart general response containing the RAG context
        reply = (
            f"Analyzing your question against the transaction file for **{txn_id}** ({customer}). "
            f"The system is flagged for **'{flag_reason}'** with a risk score of **{score}/100**. "
            f"The transaction parameters include a transfer size of **${amount:,.2f}**, **{failed_logins} failed logins**, "
            f"and an IP mismatch status of **{ip_mismatch}**. Could you clarify if you'd like details on the device footprint, "
            "geographics, or recommended next steps?"
        )
        
    chat_response = {
        "transaction_id": txn_id,
        "response": reply,
        "timestamp": datetime.utcnow().isoformat()
    }
    
    return chat_response

# Endpoint 6: Submit Analyst Review
@app.post("/api/reviews", status_code=status.HTTP_201_CREATED)
def post_review(review: ReviewSubmit) -> Dict[str, Any]:
    """Logs the final manual determination made by the junior analyst."""
    txn_id = review.transaction_id
    decision = review.analyst_decision.upper()
    notes = review.notes.strip()
    
    # Check if transaction exists
    transactions = load_transactions_from_csv()
    txn = next((t for t in transactions if t["id"] == txn_id), None)
    if not txn:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaction with ID {txn_id} does not exist."
        )
    
    # Validation
    if decision not in ["APPROVE", "ESCALATE", "FLAG_FOR_REVIEW"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid analyst decision. Must be APPROVE, ESCALATE, or FLAG_FOR_REVIEW."
        )
    
    if not notes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Review decision notes are required for SonarQube audit compliance."
        )
    
    # Log to CSV File (Append mode)
    review_data = {
        "transaction_id": txn_id,
        "customer_name": txn["customer_name"],
        "amount": txn["amount"],
        "decision": decision,
        "notes": notes,
        "analyst_name": review.analyst_name,
        "timestamp": datetime.utcnow().isoformat()
    }
    
    try:
        new_row = pd.DataFrame([review_data])
        if not os.path.exists(REVIEWS_LOG_PATH):
            new_row.to_csv(REVIEWS_LOG_PATH, index=False)
        else:
            new_row.to_csv(REVIEWS_LOG_PATH, mode='a', header=False, index=False)
    except Exception as e:
        dev_logger.error(f"Failed to record review to CSV database: {e}")
        # We don't break the api, just keep going and rely on file logger.
        
    # Standard loggers
    dev_logger.debug(f"Review submitted for {txn_id}: {decision} - Notes: {notes[:50]}...")
    dep_logger.info(f"Analyst '{review.analyst_name}' logged review for {txn_id} with outcome: {decision}")
    
    return {
        "status": "success",
        "message": f"Review for transaction {txn_id} recorded successfully.",
        "logged_at": review_data["timestamp"]
    }
