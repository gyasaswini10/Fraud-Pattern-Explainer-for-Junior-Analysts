import os
import random
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from app.core.config import supabase_client
from app.schemas.domain import *
from app.services.fraud_model import predict_and_explain
from app.services.llm_client import generate_explanation, chat_with_context

logger = logging.getLogger(__name__)

def mask_email(email: str) -> str:
    if not email:
        return email
    em_str = str(email).strip()
    if "@" not in em_str:
        return em_str
    try:
        local, domain = em_str.split("@", 1)
        if len(local) <= 2:
            return f"{'*' * len(local)}@{domain}"
        return f"{local[0]}{'*' * (len(local) - 2)}{local[-1]}@{domain}"
    except Exception:
        return em_str

def mask_account(acc: str) -> str:
    if not acc:
        return acc
    acc_str = str(acc).strip()
    if len(acc_str) >= 7:
        prefix = "ACC" if acc_str.startswith("ACC") else acc_str[:3]
        return f"{prefix}****{acc_str[-4:]}"
    return "****"

router = APIRouter()

import json
import os

DISPUTES_FILE = "app/db/disputes.json"

def get_disputes():
    if not os.path.exists(DISPUTES_FILE):
        return []
    with open(DISPUTES_FILE, "r") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
            return []

def save_disputes(disputes):
    os.makedirs(os.path.dirname(DISPUTES_FILE), exist_ok=True)
    with open(DISPUTES_FILE, "w") as f:
        json.dump(disputes, f, indent=4)

def map_action_to_customer_message(action: str) -> str:
    action_upper = action.upper().replace("_", " ").replace("-", " ")
    if "FREEZE" in action_upper or "BLOCK" in action_upper or "FROZEN" in action_upper:
        return "Suspicious activity was confirmed during investigation.\nSecurity restrictions were applied to protect your account."
    elif "SAR" in action_upper:
        return "Your dispute has been escalated for regulatory review. Our compliance team is conducting additional verification."
    elif "KYC" in action_upper or "IDENT" in action_upper or "VERIF" in action_upper:
        return "Additional identity verification is required before the dispute can be closed."
    else:
        return "After reviewing the transaction and supporting evidence, we determined that the transaction was legitimate and no unauthorized activity was identified."

def map_action_to_audit_log_state(action: str) -> str:
    action_upper = action.upper()
    if "FREEZE" in action_upper or "FROZEN" in action_upper:
        return "Account Frozen"
    elif "SAR" in action_upper:
        return "SAR Filed"
    elif "KYC" in action_upper or "VERIF" in action_upper:
        return "KYC Review"
    else:
        return "Resolved"

def find_active_dispute_in_list(txn_id: str, disputes: list) -> Optional[dict]:
    for d in disputes:
        if str(d.get("transaction_id")) == str(txn_id) and d.get("status") not in ("Resolved", "Rejected", "RESOLVED", "REJECTED"):
            return d
    return None

# ==========================================
# HELPER: Map DataSet row to dict
# ==========================================
_NAME_MAP = None

def get_name_map():
    global _NAME_MAP
    if _NAME_MAP is None:
        try:
            from app.customer_service import get_customers
            custs = get_customers()
            _NAME_MAP = {c["account_number"].strip(): c["customer_name"].strip() for c in custs}
        except Exception:
            _NAME_MAP = {}
    return _NAME_MAP

def map_dataset_to_response(t: dict) -> dict:
    try:
        feat_imp = t.get("feature_importances", {}) if isinstance(t.get("feature_importances"), dict) else json.loads(t.get("feature_importances", "{}"))
    except Exception:
        feat_imp = {}
        
    status_val = t.get("review_status", "")
    if not status_val or status_val in ("Transaction Successful(Default)", "Transaction Successful", "Transaction Successful "):
        status_val = "COMPLETED"
    elif not status_val:
        status_val = t.get("state", "PENDING")
        
    state = "PENDING"
    if status_val == "Under Review":
        state = "UNDER_REVIEW"
    elif status_val == "Escalated":
        state = "ESCALATED_TO_SENIOR"
    elif status_val in ("Approved", "APPROVED"):
        state = "APPROVED"
    elif status_val in ("Confirmed Fraud", "CONFIRMED_FRAUD"):
        state = "CONFIRMED_FRAUD"
    elif status_val in ("PENDING_TRIAGE", "ASSIGNED_TO_JUNIOR", "UNDER_REVIEW", "ESCALATED_TO_SENIOR", "COMPLETED", "APPROVED_FOR_BANK_OPS", "CONFIRMED_FRAUD"):
        state = status_val
    else:
        state = "PENDING"

    risk_val = int(t.get("risk_score", 0) or 0)
    
    from app.core.config import settings
    if risk_val >= settings.HIGH_RISK_THRESHOLD:
        severity_color = "red"
        severity_label = "High"
    elif risk_val >= settings.MEDIUM_RISK_THRESHOLD:
        severity_color = "orange"
        severity_label = "Medium"
    else:
        severity_color = "green"
        severity_label = "Low"

    txn_id_val = t.get("transaction_id") or t.get("id", "")
    
    # Resolve names and format account numbers
    name_map = get_name_map()
    raw_from_acc = str(t.get("from_account_number", "")).strip()
    raw_to_acc = str(t.get("to_account_number", "")).strip()
    
    sender_name = t.get("customer_name", "").strip()
    if raw_from_acc:
        resolved_sender = name_map.get(raw_from_acc)
        if resolved_sender:
            sender_name = resolved_sender
        if not sender_name or sender_name == "Unknown":
            sender_name = "Unknown Customer"
        
        if "(" in raw_from_acc:
            from_account_display = raw_from_acc
        else:
            from_account_display = f"{sender_name} ({raw_from_acc})"
    else:
        from_account_display = "Unknown Customer"

    beneficiary_name = t.get("beneficiary_name", "").strip()
    if raw_to_acc:
        resolved_benef = name_map.get(raw_to_acc)
        if resolved_benef:
            beneficiary_name = resolved_benef
        if not beneficiary_name:
            beneficiary_name = "Unknown Customer"
            
        if "(" in raw_to_acc:
            to_account_display = raw_to_acc
        else:
            to_account_display = f"{beneficiary_name} ({raw_to_acc})"
    else:
        to_account_display = "Unknown Customer"

    return {
        "id": txn_id_val,
        "transaction_id": txn_id_val,
        "state": state,
        "status": t.get("status", status_val),
        "review_status": status_val,
        "severity": severity_label,
        "severity_color": severity_color,
        "customer_id": t.get("customer_id", "Unknown"),
        "timestamp": str(t.get("transaction_time", "Unknown")),
        "reviewed_by": t.get("reviewed_by", "Not Reviewed"),
        "date_of_review": t.get("date_of_review", "NULL"),
        "customer_name": sender_name,
        "amount": float(t.get("transaction_amount", t.get("amount", 0.0))),
        "type": t.get("payment_type", t.get("type", "Unknown")),
        "device_age_days": int(t.get("device_age_days", 0) or 0),
        "failed_logins": int(t.get("failed_logins", 0) or 0),
        "ip_country_mismatch": str(t.get("ip_country_mismatch", "False")),
        "risk_score": risk_val,
        "model_risk_score": float(t.get("model_risk_score", risk_val)),
        "risk_adjustment_reason": t.get("risk_adjustment_reason", ""),
        "primary_flag": str(t.get("primary_flag", "False")),
        "feature_importances": feat_imp,
        "similarity_rate": int(t.get("similarity_rate", 0) or 0),
        "is_fraud": int(t.get("is_fraud", 0) or 0),
        "transaction_time": str(t.get("transaction_time", "Unknown")),
        "customer_age": t.get("customer_age", 0),
        "income": float(t.get("income", 0.0) or 0.0),
        "account_holder_type": t.get("account_holder_type", "Standard"),
        "employment_status": t.get("employment_status", "Unknown"),
        "housing_status": t.get("housing_status", "Unknown"),
        "credit_risk_score": int(t.get("credit_risk_score", 0) or 0),
        "foreign_request": int(t.get("foreign_request", 0) or 0),
        "device_os": str(t.get("device_os", "Unknown")),
        "device_fraud_count": int(t.get("device_fraud_count", 0) or 0),
        "velocity_6h": float(t.get("velocity_6h", 0.0) or 0.0),
        "velocity_24h": float(t.get("velocity_24h", 0.0) or 0.0),
        "velocity_4w": float(t.get("velocity_4w", 0.0) or 0.0),
        "name_email_similarity": float(t.get("name_email_similarity", 0.0) or 0.0),
        "zip_count_4w": int(t.get("zip_count_4w", 0) or 0),
        "bank_months_count": int(t.get("bank_months_count", 0) or 0),
        "has_other_cards": int(t.get("has_other_cards", 0) or 0),
        "proposed_credit_limit": float(t.get("proposed_credit_limit", 0.0) or 0.0),
        "session_length_in_minutes": float(t.get("session_length_in_minutes", 0.0) or 0.0),
        "balance_before_txn": float(t.get("balance_before_txn", 0.0) or 0.0),
        "balance_after_txn": float(t.get("balance_after_txn", 0.0) or 0.0),
        "occupation": str(t.get("occupation", "Unknown")),
        "num_bank_accounts": int(t.get("num_bank_accounts", 0) or 0),
        "num_credit_cards": int(t.get("num_credit_cards", 0) or 0),
        "num_credit_inquiries": int(t.get("num_credit_inquiries", 0) or 0),
        "payment_behaviour": str(t.get("payment_behaviour", "Unknown")),
        "credit_utilization_ratio": float(t.get("credit_utilization_ratio", 0.0) or 0.0),
        "assigned_to": t.get("assigned_to", ""),
        "assigned_by": t.get("assigned_by", ""),
        "analyst_notes": t.get("analyst_notes", ""),
        "analyst_name": t.get("analyst_name", ""),
        "escalation_timestamp": t.get("escalation_timestamp", ""),
        "junior_confidence_level": t.get("junior_confidence_level", 50),
        "junior_evidence_checklist": t.get("junior_evidence_checklist", []),
        "junior_risk_factors": t.get("junior_risk_factors", []),
        "senior_decision": t.get("senior_decision", ""),
        "senior_notes": t.get("senior_notes", ""),
        "senior_justification": t.get("senior_justification", ""),
        "senior_timestamp": t.get("senior_timestamp", ""),
        "senior_name": t.get("senior_name", "Senior Analyst"),
        "senior_authorizations": t.get("senior_authorizations", {}),
        "bank_ops_requests": t.get("bank_ops_requests", []),
        "review_notes": t.get("review_notes", ""),
        "decision": t.get("decision", ""),
        "analyst_id": t.get("analyst_id", ""),
        "escalation_level": t.get("escalation_level", ""),
        "case_status": t.get("case_status", "OPEN" if "pending" in str(status_val).lower() or "triage" in str(status_val).lower() or "review" in str(status_val).lower() or "confirmed" in str(status_val).lower() else ""),
        "created_by": t.get("created_by", "DATASET"),
        "created_at": t.get("created_at", t.get("transaction_time", "Unknown")),
        "transaction_source": t.get("transaction_source", "DATASET"),
        "transaction_direction": t.get("transaction_direction", "DEBIT"),
        "beneficiary_name": beneficiary_name,
        "from_account_number": from_account_display,
        "to_account_number": to_account_display,
        "manager_name": t.get("manager_name", ""),
        "manager_decision": t.get("manager_decision", ""),
        "manager_timestamp": t.get("manager_timestamp", ""),
        "manager_justification": t.get("manager_justification", ""),
        "dispute_id": t.get("dispute_id", ""),
        "dispute_reason": t.get("dispute_reason", ""),
        "dispute_description": t.get("dispute_description", ""),
        "manager_resolution_notes": t.get("manager_resolution_notes", "")
    }

# ==========================================
# ROUTES
# ==========================================

@router.get("/transactions")
async def get_txns():
    from app.transaction_service import get_transactions
    txns = get_transactions()
    return [map_dataset_to_response(t) for t in txns[:3000]]

@router.get("/transactions/queue")
async def get_transactions_queue(role: str, analyst_name: str = None, assignment_type: str = "global"):
    try:
        from app.transaction_service import get_transactions
        txns = get_transactions()
        
        mapped = [map_dataset_to_response(t) for t in txns]
        out = []
        
        for t in mapped:
            rev_status = t.get("review_status", "")
            is_match = False
            
            assigned_to = t.get("assigned_to", "") or t.get("reviewed_by", "")
            is_unassigned = not assigned_to or assigned_to == "Not Reviewed" or str(assigned_to).strip() == ""
            
            if role == "junior_analyst":
                if rev_status in ("PENDING_TRIAGE", "ASSIGNED_TO_JUNIOR", "UNDER_REVIEW", "Under Review"):
                    if assignment_type == "mine":
                        if analyst_name and assigned_to == analyst_name:
                            is_match = True
                    elif assignment_type == "global":
                        if is_unassigned:
                            is_match = True
                    elif assignment_type == "all":
                        is_match = True
                    else:
                        if analyst_name:
                            if assigned_to == analyst_name: is_match = True
                elif rev_status in ("PENDING_SENIOR_REVIEW", "ESCALATED_TO_SENIOR", "ESCALATED TO MANAGER", "Escalated", "ESCALATED_TO_MANAGER"):
                    # For escalated cases, show them in 'mine' and 'history' queues so the junior can track them
                    if assignment_type in ("mine", "all", "history") or (not assignment_type in ("mine", "global", "all", "history")):
                        if analyst_name and assigned_to == analyst_name:
                            is_match = True
                elif assignment_type == "history":
                    # Show transactions this junior has already worked on
                    if analyst_name:
                        if assigned_to == analyst_name and rev_status in ("APPROVED", "DECLINED", "CONFIRMED_FRAUD", "COMPLETED"):
                            is_match = True
            elif role == "senior_analyst":
                if assignment_type == "history":
                    if t.get("senior_decision"):
                        is_match = True
                elif rev_status in ("ESCALATED_TO_SENIOR", "Escalated", "PENDING_SENIOR_REVIEW"):
                    is_match = True
            elif role == "fraud_manager":
                # Fraud managers see escalated cases AND all PENDING_TRIAGE/UNDER_REVIEW transactions that need assignment
                if rev_status in ("ESCALATED TO MANAGER", "ESCALATED_TO_MANAGER"):
                    is_match = True
                elif assignment_type == "all":
                    # Show all PENDING_TRIAGE and UNDER_REVIEW transactions (assigned and unassigned)
                    if rev_status in ("PENDING_TRIAGE", "Pending", "UNDER_REVIEW", "Under Review", "under review", "ASSIGNED_TO_JUNIOR"):
                        is_match = True
                elif assignment_type in ("pending_triage", "unassigned"):
                    # Show only unassigned PENDING_TRIAGE transactions
                    if rev_status in ("PENDING_TRIAGE", "Pending") and is_unassigned:
                        is_match = True
                elif assignment_type == "under_review":
                    # Show transactions under review (assigned to analysts) - case-insensitive check with contains
                    # Also show ANY transaction that has an assigned_to value (regardless of status)
                    rev_status_lower = rev_status.lower() if rev_status else ""
                    if (not is_unassigned) and (rev_status_lower or True):
                        # If it's assigned, show it regardless of status
                        is_match = True
                elif assignment_type == "senior_confirmed":
                    if rev_status in ("CONFIRMED_FRAUD", "Confirmed Fraud"):
                        is_match = True
                elif assignment_type == "closed":
                    # Show closed/resolved transactions
                    if rev_status in ("APPROVED", "CONFIRMED_FRAUD", "COMPLETED", "Approved", "Confirmed Fraud", "APPROVED_FOR_BANK_OPS"):
                        is_match = True
            elif role == "bank_ops":
                status_val = t.get("status")
                review_status_val = t.get("review_status")
                transaction_id = t.get("transaction_id")
                
                logger.debug("BANK OPS FILTER")
                logger.debug(f"Transaction ID: {transaction_id}")
                logger.debug(f"Status: {status_val}")
                logger.debug(f"Review Status: {review_status_val}")
                
                status_field = str(status_val).strip().upper().replace(" ", "_") if status_val else ""
                rev_status_field = str(review_status_val).strip().upper().replace(" ", "_") if review_status_val else ""
                
                if status_field == "APPROVED_FOR_BANK_OPS" or rev_status_field == "APPROVED_FOR_BANK_OPS":
                    is_match = True
                else:
                    is_match = False
            elif role == "closed":
                status_field = str(t.get("status", "")).strip().upper().replace(" ", "_")
                rev_status_field = str(t.get("review_status", "")).strip().upper().replace(" ", "_")
                if status_field in ("ACCOUNT_HELD", "SAR_FILED", "CONFIRMED_FRAUD") or rev_status_field in ("ACCOUNT_HELD", "SAR_FILED", "CONFIRMED_FRAUD"):
                    is_match = True
            else:
                is_match = True
                
            if is_match:
                out.append({
                    "id": t.get("transaction_id"),
                    "transaction_id": t.get("transaction_id"),
                    "amount": t.get("amount"),
                    "state": t.get("state"),
                    "status": t.get("status"),
                    "review_status": rev_status,
                    "score": t.get("risk_score"),
                    "risk_score": t.get("risk_score"),
                    "severity": t.get("severity"),
                    "severity_color": t.get("severity_color"),
                    "customer_name": t.get("customer_name"),
                    "created_at": t.get("created_at"),
                    "transaction_time": t.get("transaction_time"),
                    "transaction_direction": t.get("transaction_direction"),
                    "beneficiary_name": t.get("beneficiary_name"),
                    "assigned_to": assigned_to,
                    "analyst_notes": t.get("analyst_notes", ""),
                    "analyst_name": t.get("analyst_name", ""),
                    "escalation_timestamp": t.get("escalation_timestamp", ""),
                    "junior_confidence_level": t.get("junior_confidence_level", 50),
                    "junior_evidence_checklist": t.get("junior_evidence_checklist", []),
                    "junior_risk_factors": t.get("junior_risk_factors", []),
                    "senior_decision": t.get("senior_decision", ""),
                    "senior_notes": t.get("senior_notes", ""),
                    "senior_justification": t.get("senior_justification", ""),
                    "senior_timestamp": t.get("senior_timestamp", ""),
                    "senior_authorizations": t.get("senior_authorizations", {}),
                    "primary_flag": t.get("primary_flag", "Suspicious Transaction Patterns"),
                    "transaction_source": t.get("transaction_source", "DATASET"),
                    "is_unassigned": is_unassigned
                })
        
        # Sort: for fraud_manager, pin CUSTOMER_PORTAL transactions to the top,
        # then sort ALL by latest created_at so newest transactions are always visible.
        # For other roles, sort by risk_score descending.
        if role == "fraud_manager":
            def fm_sort_key(x):
                is_customer_portal = 1 if x.get("transaction_source") == "CUSTOMER_PORTAL" else 0
                # Parse created_at to a sortable value
                ts_str = x.get("created_at") or ""
                try:
                    from datetime import datetime
                    ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00")).timestamp()
                except Exception:
                    try:
                        from datetime import datetime
                        ts = datetime.strptime(ts_str[:19], "%Y-%m-%d %H:%M:%S").timestamp()
                    except Exception:
                        ts = 0
                return (is_customer_portal, ts)
            out.sort(key=fm_sort_key, reverse=True)
        else:
            out.sort(key=lambda x: (x["score"], x["created_at"] or ""), reverse=True)
        return {"status": "success", "data": out}
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Error fetching queue: {e}")
        return {"status": "error", "message": str(e)}

class ClaimRequest(BaseModel):
    transaction_id: str
    analyst_name: str

@router.post("/transactions/claim")
async def claim_transaction(req: ClaimRequest):
    try:
        table_name = os.getenv("SUPABASE_TABLE", "DataSet")
        
        # 1. Update Supabase
        if supabase_client:
            res = supabase_client.table(table_name).select("reviewed_by,review_status").eq("transaction_id", req.transaction_id).execute()
            if not res.data:
                # If not in supabase, don't crash, just update local cache!
                pass
            else:
                current_assignee = res.data[0].get("reviewed_by")
                if current_assignee and current_assignee != "Not Reviewed" and current_assignee.strip() != "":
                    if current_assignee != req.analyst_name:
                        raise HTTPException(status_code=409, detail=f"Already claimed by {current_assignee}")
                        
                new_status = res.data[0].get("review_status")
                if new_status in ("PENDING_TRIAGE", "Pending"):
                    new_status = "Under Review"
                    
                supabase_client.table(table_name).update({
                    "reviewed_by": req.analyst_name,
                    "review_status": new_status
                }).eq("transaction_id", req.transaction_id).execute()
        
        # 2. Update local cache
        from app.transaction_service import get_transactions, save_transactions
        txns = get_transactions()
        updated_local = False
        for t in txns:
            if t.get("id") == req.transaction_id or t.get("transaction_id") == req.transaction_id:
                t["reviewed_by"] = req.analyst_name
                t["assigned_to"] = req.analyst_name
                if t.get("review_status", "") in ("PENDING_TRIAGE", "Pending"):
                    t["review_status"] = "Under Review"
                updated_local = True
                break
                
        if updated_local:
            save_transactions(txns)
            
        return {"status": "success"}
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        err_msg = traceback.format_exc()
        raise HTTPException(status_code=500, detail=str(err_msg))


@router.get("/transactions/{id}")
async def get_txn_by_id(id: str):
    from app.transaction_service import get_transactions
    txns = get_transactions()
    selected = next((t for t in txns if t.get("id") == id or t.get("transaction_id") == id), None)
    if not selected:
        raise HTTPException(status_code=404, detail="Transaction not found.")
    return map_dataset_to_response(selected)

def check_junior_approval_limits(txn):
    JUNIOR_LIMIT = 50000
    JUNIOR_RISK_THRESHOLD = 40
    
    can_approve = (
        int(txn.get('risk_score', 0)) < JUNIOR_RISK_THRESHOLD and
        float(txn.get('amount', 0)) < JUNIOR_LIMIT and
        int(txn.get('device_age_days', 0)) > 30 and
        int(txn.get('failed_logins', 0)) == 0 and
        str(txn.get('ip_country_mismatch', 'No')).lower() not in ['1', 'true', 'yes'] and
        str(txn.get('foreign_request', '0')).lower() not in ['1', 'true', 'yes']
    )
    return can_approve

@router.post("/transactions/junior_action")
async def execute_junior_action(payload: dict):
    txn_id = payload.get('transaction_id')
    action = payload.get('action') # 'APPROVE', 'ESCALATE_SENIOR', etc.
    
    # Intercept dispute if active
    disputes = get_disputes()
    d = find_active_dispute_in_list(txn_id, disputes)
    if d:
        if action in ("APPROVE", "APPROVE_TRANSACTION"):
            raise HTTPException(status_code=403, detail="Junior Analyst cannot directly close or approve a dispute case.")
        
        d["junior_recommendation"] = action
        d["junior_justification"] = payload.get('notes', '')
        d["junior_confidence_level"] = payload.get('confidence_level', 50)
        d["junior_evidence_checklist"] = payload.get('evidence_checklist', [])
        d["junior_risk_factors"] = payload.get('risk_factors', [])
        d["junior_name"] = payload.get('actor_name', 'Junior Analyst')
        d["junior_timestamp"] = datetime.now().isoformat()
        
        status_map = {
            "ESCALATE_SENIOR": "Pending_Senior_Review",
            "REQUEST_INFO": "Under Review",
            "HOLD": "Under Review"
        }
        new_status = status_map.get(action, "Under Review")
        d["status"] = new_status
        save_disputes(disputes)
        
        # Log transition in audit trail
        audit_state = "Pending Senior Review" if new_status == "Pending_Senior_Review" else "Under Review"
        from app.core.json_db import save_audit_log
        save_audit_log(username=payload.get('actor_name', 'Junior Analyst'), role="junior_analyst", action=f"Dispute {d['dispute_id']} state transition: {audit_state}")

    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated_local = False
    
    for t in txns:
        if str(t.get("id")) == str(txn_id) or str(t.get("transaction_id")) == str(txn_id):
            # Record junior's recommendation data
            t["junior_recommendation"] = action
            t["junior_justification"] = payload.get('notes', '')
            t["junior_confidence_level"] = payload.get('confidence_level', 50)
            t["junior_evidence_checklist"] = payload.get('evidence_checklist', [])
            t["junior_risk_factors"] = payload.get('risk_factors', [])
            t["junior_contact_log"] = payload.get('contact_log', {})
            t["junior_followup_actions"] = payload.get('followup_actions', [])
            t["junior_regulatory_flags"] = payload.get('regulatory_flags', [])
            t["analyst_notes"] = payload.get('notes', '')
            t["analyst_name"] = payload.get('actor_name', 'Junior Analyst')
            t["escalation_timestamp"] = datetime.now().isoformat()
            
            junior_requests = payload.get('junior_requests', [])
            if junior_requests:
                t["junior_requests"] = [{
                    "action": req,
                    "status": "PENDING_APPROVAL",
                    "timestamp": datetime.now().isoformat(),
                    "analyst": payload.get('actor_name', 'Junior Analyst')
                } for req in junior_requests]
            
            t["junior_timestamp"] = datetime.now().isoformat()
            
            # Determine if escalation is required based on the selected action
            requires_escalation = action != "APPROVE"
            t["requires_escalation"] = requires_escalation
            
            # Update approval chain
            chain = t.get("approval_chain", "")
            if not chain:
                chain = f"Junior: {action}"
            else:
                chain += f" -> Junior: {action}"
            t["approval_chain"] = chain
            
            if action == "APPROVE":
                can_approve = check_junior_approval_limits(t)
                if not can_approve:
                    raise HTTPException(status_code=403, detail="Transaction exceeds junior approval limits")
                t["review_status"] = "Approved"
                t["final_decision"] = "APPROVED"
                t["decision_maker_role"] = "JUNIOR"
                t["case_status"] = "CLOSED"
                t["requires_escalation"] = False
            else:
                t["requires_escalation"] = True
                t["review_status"] = "PENDING_SENIOR_REVIEW"
                t["case_status"] = "OPEN"
                # If they escalated to Manager specifically
                if action == "ESCALATE_MANAGER":
                    t["review_status"] = "ESCALATED TO MANAGER"
            
            updated_local = True
            break
            
    if updated_local:
        save_transactions(txns)
        return {"status": "success", "message": "Junior recommendation saved"}
    
    raise HTTPException(status_code=404, detail="Transaction not found")

@router.post("/transactions/senior_action")
async def execute_senior_action(payload: dict):
    txn_id = payload.get('transaction_id')
    action = payload.get('action') # 'APPROVED', 'DECLINED', 'ESCALATED'
    
    # Intercept dispute if active
    disputes = get_disputes()
    d = find_active_dispute_in_list(txn_id, disputes)
    
    print("===== DISPUTE SENIOR ACTION =====")
    print("dispute_id:", d["dispute_id"] if d else None)
    print("transaction_id:", txn_id)
    print("action:", action)
    print("BEFORE STATUS")
    print(d["status"] if d else None)
    
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated_local = False
    
    for t in txns:
        if str(t.get("id")) == str(txn_id) or str(t.get("transaction_id")) == str(txn_id):
            t["senior_decision"] = action
            t["senior_notes"] = payload.get('notes', '')
            t["senior_justification"] = payload.get('notes', '')
            t["senior_contact_log"] = payload.get('contact_log', {})
            t["senior_authorizations"] = payload.get('authorizations', {})
            t["senior_timestamp"] = datetime.now().isoformat()
            t["senior_name"] = payload.get('actor_name') or payload.get('analyst_name') or "Senior Analyst"
            
            chain = t.get("approval_chain", "")
            t["approval_chain"] = f"{chain} -> Senior: {action}"
            
            if action == "APPROVED":
                t["final_decision"] = "APPROVED"
                
                # Auto-approve any pending junior requests
                requests = t.get('junior_requests', [])
                for req in requests:
                    if req.get('status') == 'PENDING_APPROVAL':
                        req['status'] = 'APPROVED'
                        req['decision_timestamp'] = datetime.now().isoformat()
                t['junior_requests'] = requests
                
                auths = payload.get('authorizations', {}) or {}
                if auths.get('freeze') or auths.get('sar') or auths.get('notify'):
                    status_before = t.get("status")
                    review_status_before = t.get("review_status")
                    case_status_before = t.get("case_status")
                    
                    t["status"] = "CONFIRMED_FRAUD"
                    t["review_status"] = "CONFIRMED_FRAUD"
                    t["case_status"] = "OPEN"
                    transaction_id = txn_id
                    status = t.get("status")
                    review_status = t.get("review_status")
                    
                    print("=== SENIOR ESCALATION ===")
                    print(transaction_id)
                    print(status)
                    print(review_status)
                    print(f"Status changed from {status_before} to {status}")
                    print(f"Review status changed from {review_status_before} to {review_status}")
                    print(f"Case status changed from {case_status_before} to {t.get('case_status')}")
                    
                    # Add to bank ops requests
                    bo_reqs = t.get('bank_ops_requests', [])
                    if auths.get('freeze'): bo_reqs.append({'action': 'FREEZE_ACCOUNT', 'status': 'PENDING_APPROVAL', 'timestamp': datetime.now().isoformat()})
                    if auths.get('sar'): bo_reqs.append({'action': 'FILE_SAR', 'status': 'PENDING_APPROVAL', 'timestamp': datetime.now().isoformat()})
                    if auths.get('notify'): bo_reqs.append({'action': 'NOTIFY_CUSTOMER', 'status': 'PENDING_APPROVAL', 'timestamp': datetime.now().isoformat()})
                    t['bank_ops_requests'] = bo_reqs
                else:
                    t["review_status"] = "Approved"
                    t["case_status"] = "CLOSED"
                    
            elif action in ("DECLINED", "CONFIRMED_FRAUD"):
                t["status"] = "CONFIRMED_FRAUD"
                t["review_status"] = "CONFIRMED_FRAUD"
                t["final_decision"] = "DECLINED"
                t["case_status"] = "OPEN"
                if d:
                    d["status"] = "CONFIRMED_FRAUD"
                    d["senior_notes"] = payload.get('notes', '')
                    d["senior_name"] = payload.get('actor_name') or "Senior Analyst"
                    d["senior_timestamp"] = datetime.now().isoformat()
                    d["senior_recommendations"] = payload.get('authorizations', {})
                    save_disputes(disputes)
                    from app.core.json_db import save_audit_log
                    save_audit_log(username=payload.get('actor_name', 'Senior Analyst'), role="senior_analyst", action=f"Dispute {d['dispute_id']} state transition: Confirmed Fraud")
            elif action == "ESCALATED":
                t["review_status"] = "ESCALATED TO MANAGER"
                t["final_decision"] = "ESCALATED"
                t["case_status"] = "OPEN"
            elif action == "SEND_BACK_JUNIOR":
                t["review_status"] = "Under Review"
                t["case_status"] = "OPEN"
                if d:
                    d["status"] = "Under Review"
                    d["senior_notes"] = payload.get('notes', '')
                    d["senior_name"] = payload.get('actor_name') or "Senior Analyst"
                    d["senior_timestamp"] = datetime.now().isoformat()
                    save_disputes(disputes)
                    from app.core.json_db import save_audit_log
                    save_audit_log(username=payload.get('actor_name', 'Senior Analyst'), role="senior_analyst", action=f"Dispute {d['dispute_id']} state transition: Under Review")
            
            if action == "APPROVED" and d:
                # legimate transaction
                d["status"] = "RESOLVED"
                d["resolution_date"] = datetime.now().isoformat()
                d["resolved_by"] = payload.get('actor_name') or "Senior Analyst"
                d["customer_resolution_message"] = "After reviewing the transaction and supporting evidence, we determined that the transaction was legitimate and no unauthorized activity was identified."
                d["senior_notes"] = payload.get('notes', '')
                d["senior_name"] = payload.get('actor_name') or "Senior Analyst"
                d["senior_timestamp"] = datetime.now().isoformat()
                save_disputes(disputes)
                from app.core.json_db import save_audit_log
                save_audit_log(username=payload.get('actor_name', 'Senior Analyst'), role="senior_analyst", action=f"Dispute {d['dispute_id']} state transition: Resolved")
                
                # Check recommendations. If recommended freeze/sar/notify, it must go to Fraud Manager!
                auths = payload.get('authorizations', {}) or {}
                if auths.get('freeze') or auths.get('sar') or auths.get('notify'):
                    d["status"] = "CONFIRMED_FRAUD"
                    d["senior_recommendations"] = auths
                    save_disputes(disputes)
                    # Force transaction status to PENDING_MANAGER_APPROVAL / CONFIRMED_FRAUD
                    t["status"] = "CONFIRMED_FRAUD"
                    t["review_status"] = "CONFIRMED_FRAUD"
                    t["case_status"] = "OPEN"
            
            t["decision_maker_role"] = "SENIOR"
            updated_local = True
            break
            
    if updated_local:
        save_transactions(txns)
        # Update Supabase if configured
        if supabase_client:
            try:
                table_name = os.getenv("SUPABASE_TABLE", "DataSet")
                updated_t = next((x for x in txns if str(x.get("id")) == str(txn_id) or str(x.get("transaction_id")) == str(txn_id)), None)
                if updated_t:
                    supabase_client.table(table_name).update({
                        "review_status": updated_t["review_status"],
                        "reviewed_by": updated_t["senior_name"],
                        "date_of_review": updated_t["senior_timestamp"]
                    }).eq("transaction_id", txn_id).execute()
                    print(f"Supabase updated successfully by Senior Analyst for transaction {txn_id}")
            except Exception as e:
                print(f"Failed to update Supabase in senior action: {e}")
        # Print AFTER status
        print("AFTER STATUS")
        print(d["status"] if d else None)
        return {"status": "success"}
        
    raise HTTPException(status_code=404, detail="Transaction not found")


class ManagerActionRequest(BaseModel):
    transaction_id: str
    action: str  # 'APPROVE_BANK_OPS', 'SEND_BACK_SENIOR', 'CLOSE_FALSE_POSITIVE'
    notes: Optional[str] = ""
    actor_name: Optional[str] = "Fraud Manager"
    manager_resolution_notes: Optional[str] = ""

@router.post("/transactions/manager_action")
async def execute_manager_action(req: ManagerActionRequest):
    from app.transaction_service import get_transactions, save_transactions
    from app.core.json_db import get_reviews, save_reviews_list, save_audit_log
    
    # Intercept dispute if active
    disputes = get_disputes()
    d = find_active_dispute_in_list(req.transaction_id, disputes)
    if d:
        d["manager_notes"] = req.notes
        d["manager_name"] = req.actor_name
        d["manager_timestamp"] = datetime.now().isoformat()
        d["manager_resolution_notes"] = req.manager_resolution_notes
        
        if req.action == "APPROVE_BANK_OPS":
            d["status"] = "APPROVED_FOR_BANK_OPS"
            
            # Setup bank requests in dispute from recommendations
            recs = d.get("senior_recommendations", {})
            bank_requests = d.get("bank_requests", [])
            if recs.get("freeze"):
                bank_requests.append({"action": "Freeze Account", "status": "PENDING_EXECUTION", "timestamp": datetime.now().isoformat()})
            if recs.get("sar"):
                bank_requests.append({"action": "File SAR", "status": "PENDING_EXECUTION", "timestamp": datetime.now().isoformat()})
            if recs.get("notify"):
                bank_requests.append({"action": "Enhanced KYC", "status": "PENDING_EXECUTION", "timestamp": datetime.now().isoformat()})
            
            # Fallback if no specific recommendations checked
            if not bank_requests:
                bank_requests.append({"action": "Freeze Account", "status": "PENDING_EXECUTION", "timestamp": datetime.now().isoformat()})
                
            d["bank_requests"] = bank_requests
            save_disputes(disputes)
            save_audit_log(username=req.actor_name, role="fraud_manager", action=f"Dispute {d['dispute_id']} state transition: Approved For Bank Operations")
            
        elif req.action == "SEND_BACK_SENIOR":
            d["status"] = "Pending_Senior_Review"
            save_disputes(disputes)
            save_audit_log(username=req.actor_name, role="fraud_manager", action=f"Dispute {d['dispute_id']} state transition: Pending Senior Review")
            
        elif req.action == "CLOSE_FALSE_POSITIVE":
            d["status"] = "RESOLVED"
            d["resolution_date"] = datetime.now().isoformat()
            d["resolved_by"] = req.actor_name
            if req.manager_resolution_notes:
                d["customer_resolution_message"] = req.manager_resolution_notes
            else:
                d["customer_resolution_message"] = "After reviewing the transaction and supporting evidence, we determined that the transaction was legitimate and no unauthorized activity was identified."
            save_disputes(disputes)
            save_audit_log(username=req.actor_name, role="fraud_manager", action=f"Dispute {d['dispute_id']} state transition: Resolved")

    txns = get_transactions()
    updated_local = False
    txn_id = req.transaction_id
    
    for t in txns:
        if str(t.get("id")) == str(txn_id) or str(t.get("transaction_id")) == str(txn_id):
            t["manager_name"] = req.actor_name
            t["manager_decision"] = req.action
            t["manager_justification"] = req.notes
            t["manager_timestamp"] = datetime.now().isoformat()
            t["manager_resolution_notes"] = req.manager_resolution_notes
            
            chain = t.get("approval_chain", "")
            t["approval_chain"] = f"{chain} -> Manager: {req.action}"
            
            if req.action == "APPROVE_BANK_OPS":
                t["status"] = "APPROVED_FOR_BANK_OPS"
                t["review_status"] = "APPROVED_FOR_BANK_OPS"
                t["case_status"] = "OPEN"
            elif req.action == "SEND_BACK_SENIOR":
                t["status"] = "PENDING_SENIOR_REVIEW"
                t["review_status"] = "PENDING_SENIOR_REVIEW"
                t["case_status"] = "OPEN"
            elif req.action == "CLOSE_FALSE_POSITIVE":
                t["status"] = "RESOLVED"
                t["review_status"] = "RESOLVED"
                t["case_status"] = "CLOSED"
                t["final_decision"] = "RESOLVED"
                t["resolved_by"] = req.actor_name
                t["resolution_date"] = datetime.now().isoformat()
                t["resolution_timestamp"] = datetime.now().isoformat()
                
            updated_local = True
            
            # Update submitted_reviews.json if exists
            try:
                reviews = get_reviews()
                rev_updated = False
                for r in reviews:
                    if str(r.get("transaction_id")) == str(txn_id):
                        r["status"] = t["status"]
                        r["timestamp"] = datetime.now().isoformat()
                        rev_updated = True
                if rev_updated:
                    save_reviews_list(reviews)
            except Exception as e:
                logger.error(f"Failed to update local reviews cache in manager action: {e}")
            
            # Save audit log
            try:
                save_audit_log(username=req.actor_name, role="fraud_manager", action=f"Execute {req.action} on {txn_id}")
            except Exception as e:
                logger.error(f"Failed to log audit in manager action: {e}")
                
            break
            
    if updated_local:
        save_transactions(txns)
        # Update Supabase if configured
        if supabase_client:
            try:
                table_name = os.getenv("SUPABASE_TABLE", "DataSet")
                updated_t = next((x for x in txns if str(x.get("id")) == str(txn_id) or str(x.get("transaction_id")) == str(txn_id)), None)
                if updated_t:
                    supabase_client.table(table_name).update({
                        "review_status": updated_t["review_status"],
                        "reviewed_by": req.actor_name,
                        "date_of_review": updated_t["manager_timestamp"]
                    }).eq("transaction_id", txn_id).execute()
            except Exception as e:
                logger.error(f"Failed to update Supabase in manager action: {e}")
        return {"status": "success", "message": f"Fraud Manager action {req.action} executed"}
        
    raise HTTPException(status_code=404, detail="Transaction not found")


@router.post("/transactions/action")
async def execute_action(payload: dict):
    txn_id = payload.get('transaction_id')
    action = payload.get('action')
    actor_role = payload.get('actor_role', 'Unknown')
    
    # Map API action to DataSet review_status
    state_map = {
        "UNDER_REVIEW": "Under Review",
        "ESCALATED": "Escalated",
        "APPROVED": "Approved",
        "CONFIRMED_FRAUD": "Confirmed Fraud"
    }
    
    new_status = state_map.get(action, action)
    
    # 1. Update local cache
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated_local = False
    for t in txns:
        if t.get("id") == txn_id or t.get("transaction_id") == txn_id:
            t["review_status"] = new_status
            t["reviewed_by"] = actor_role
            t["date_of_review"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            t["case_status"] = "OPEN" if "pending" in str(new_status).lower() or "triage" in str(new_status).lower() or "review" in str(new_status).lower() else ""
            updated_local = True
    if updated_local:
        save_transactions(txns)

    # 2. Update Supabase if configured
    supabase_updated_count = 0
    if supabase_client:
        try:
            table_name = os.getenv("SUPABASE_TABLE", "DataSet")
            res = supabase_client.table(table_name).update({
                "review_status": new_status,
                "reviewed_by": actor_role,
                "date_of_review": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            }).eq("transaction_id", txn_id).execute()
            supabase_updated_count = len(res.data)
        except Exception as e:
            logger.error(f"Error executing action on Supabase for {txn_id}: {e}")
            
    logger.info(f"Action {action} executed on {txn_id} by {actor_role}. Local updated: {updated_local}, Supabase updated: {supabase_updated_count}")
    return {"status": "success", "action": action, "updated": 1 if updated_local else supabase_updated_count}

@router.post("/disputes")
async def create_dispute(req: dict):
    logger.info(f"Dispute created for {req.get('transaction_id')}: {req.get('reason')}")
    disputes = get_disputes()
    
    # Get customer information from request or transaction
    from app.transaction_service import get_transactions
    txns = get_transactions()
    customer_account = ""
    customer_email = req.get("customer_email", "")
    
    for t in txns:
        if t.get("id") == req.get("transaction_id") or t.get("transaction_id") == req.get("transaction_id"):
            customer_account = t.get("from_account_number", "")
            # Use email from request first, fallback to transaction
            if not customer_email:
                customer_email = t.get("customer_email", "")
            if not customer_email:
                customer_email = t.get("email", "")
            if not customer_email:
                customer_email = t.get("sender_email", "")
            logger.info(f"Transaction {req.get('transaction_id')}: account={mask_account(customer_account)}, email={mask_email(customer_email)}")
            break
    
    new_dispute = {
        "dispute_id": f"DSP-{random.randint(1000, 9999)}",
        "transaction_id": req.get("transaction_id"),
        "reason": req.get("reason"),
        "description": req.get("description"),
        "status": "Unassigned",
        "assigned_to": "",
        "customer_account": customer_account,
        "customer_email": customer_email,
        "created_at": datetime.now().isoformat()
    }
    disputes.append(new_dispute)
    save_disputes(disputes)
    
    from app.core.json_db import save_audit_log
    save_audit_log(username=customer_email or "Customer", role="customer", action=f"Dispute raised for transaction {new_dispute['transaction_id']}")
    
    # Also update transaction local cache and supabase so it is visible in the frontend
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated_local = False
    for t in txns:
        if t.get("id") == req.get("transaction_id") or t.get("transaction_id") == req.get("transaction_id"):
            t["review_status"] = "Disputed"
            t["case_status"] = "OPEN"
            t["dispute_id"] = new_dispute["dispute_id"]
            t["dispute_reason"] = new_dispute["reason"]
            t["dispute_description"] = new_dispute["description"]
            updated_local = True
    if updated_local:
        save_transactions(txns)
        
    if supabase_client:
        try:
            table_name = os.getenv("SUPABASE_TABLE", "DataSet")
            supabase_client.table(table_name).update({
                "review_status": "Disputed"
            }).eq("transaction_id", req.get("transaction_id")).execute()
        except Exception as e:
            logger.error(f"Error updating transaction for dispute on Supabase: {e}")

    return {"status": "success", "dispute_id": new_dispute["dispute_id"]}

@router.get('/disputes/queue')
async def get_disputes_queue(role: str = "junior_analyst", username: str = ""):
    disputes = get_disputes()
    from app.transaction_service import get_transactions
    txns = get_transactions()
    txn_map = {t.get("transaction_id", t.get("id", "")): t for t in txns}
    
    out = []
    for d in disputes:
        t = txn_map.get(d["transaction_id"], {})
        # Map the customer info
        from_account = str(t.get("from_account_number", "")).strip()
        customer_name = t.get("customer_name", "Unknown Customer").strip()
        if from_account:
            name_map = get_name_map()
            resolved = name_map.get(from_account)
            if resolved: customer_name = resolved
            
        dispute_entry = {
            "dispute_id": d["dispute_id"],
            "transaction_id": d["transaction_id"],
            "reason": d["reason"],
            "description": d["description"],
            "status": d["status"],
            "assigned_to": d["assigned_to"],
            "created_at": d["created_at"],
            "customer_name": customer_name,
            "amount": float(t.get("transaction_amount", t.get("amount", 0.0))),
            "risk_score": int(t.get("risk_score", 0) or 0),
            "customer_resolution_message": d.get("customer_resolution_message", ""),
            "resolution_date": d.get("resolution_date", ""),
            "junior_resolution": d.get("junior_resolution", ""),
            "junior_resolution_notes": d.get("junior_resolution_notes", ""),
            "resolved_by": d.get("resolved_by", ""),
            "manager_resolution_notes": d.get("manager_resolution_notes", "")
        }
        
        # Filtering based on role
        if role == "customer":
            # Filter disputes by customer account or email
            # The username parameter contains the logged-in customer's email
            is_customer_dispute = False
            
            # Match by customer email (primary method)
            if d.get("customer_email") == username:
                is_customer_dispute = True
            # Match by customer account (secondary method)
            elif d.get("customer_account") == username:
                is_customer_dispute = True
            # Match by transaction account (fallback)
            elif t.get("from_account_number") == username:
                is_customer_dispute = True
            
            if is_customer_dispute:
                timeline = []
                if d.get("created_at"):
                    timeline.append({
                        "title": "Fraud Manager Assigned",
                        "timestamp": d["created_at"]
                    })
                if d.get("junior_timestamp"):
                    timeline.append({
                        "title": "Junior Analyst Reviewed",
                        "timestamp": d["junior_timestamp"]
                    })
                if d.get("senior_timestamp"):
                    timeline.append({
                        "title": "Senior Analyst Reviewed",
                        "timestamp": d["senior_timestamp"]
                    })
                if d.get("manager_timestamp"):
                    timeline.append({
                        "title": "Fraud Manager Approved",
                        "timestamp": d["manager_timestamp"]
                    })
                
                # Check for executed bank requests
                bank_executed_ts = None
                for req in d.get("bank_requests", []):
                    if req.get("status") == "EXECUTED" and req.get("execution_timestamp"):
                        bank_executed_ts = req.get("execution_timestamp")
                        break
                if bank_executed_ts:
                    timeline.append({
                        "title": "Bank Operations Executed",
                        "timestamp": bank_executed_ts
                    })
                
                # Sort timeline by timestamp
                timeline.sort(key=lambda x: x["timestamp"])
                
                cust_dispute_entry = {
                    "dispute_id": d["dispute_id"],
                    "transaction_id": d["transaction_id"],
                    "reason": d["reason"],
                    "description": d["description"],
                    "status": d["status"],
                    "created_at": d["created_at"],
                    "customer_name": customer_name,
                    "amount": float(t.get("transaction_amount", t.get("amount", 0.0))),
                    "customer_resolution_message": d.get("customer_resolution_message", ""),
                    "resolution_date": d.get("resolution_date", ""),
                    "bank_action_taken": d.get("bank_action_taken", ""),
                    "bank_action_timestamp": d.get("bank_action_timestamp", ""),
                    "bank_operations_notes": d.get("bank_operations_notes", ""),
                    "timeline": timeline,
                    "bank_requests": [
                        {
                            "action": req.get("action"),
                            "status": req.get("status"),
                            "execution_timestamp": req.get("execution_timestamp")
                        }
                        for req in d.get("bank_requests", [])
                    ] if d.get("bank_requests") else []
                }
                out.append(cust_dispute_entry)
        elif role == "fraud_manager":
            # Fraud managers see all disputes, especially those pending senior review
            out.append(dispute_entry)
        elif role == "junior_analyst":
            if d["status"] == "Unassigned" or d["assigned_to"] in ("Junior Analyst", username):
                out.append(dispute_entry)
        elif role == "senior_analyst":
            # Senior analysts see all disputes that need their review
            if d["status"] == "Pending_Senior_Review" or d["status"] == "Unassigned" or d["assigned_to"] in ("Senior Analyst", username):
                out.append(dispute_entry)
        elif role == "bank_operations":
            # Bank Operations see disputes pending account freeze
            if d["status"] in ("Pending_Bank_Operations", "APPROVED_FOR_BANK_OPS"):
                out.append(dispute_entry)
        else:
            out.append(dispute_entry)
            
    # Sort newest first
    out.sort(key=lambda x: x["created_at"], reverse=True)
    return {"status": "success", "data": out}

class ClaimDisputeRequest(BaseModel):
    dispute_id: str
    analyst_name: str

@router.post("/disputes/claim")
async def claim_dispute(req: ClaimDisputeRequest):
    disputes = get_disputes()
    for d in disputes:
        if d["dispute_id"] == req.dispute_id:
            if req.analyst_name == "Senior Analyst":
                d["status"] = "Pending_Senior_Review"
            else:
                d["status"] = "Assigned"
            d["assigned_to"] = req.analyst_name
            save_disputes(disputes)
            
            from app.core.json_db import save_audit_log
            audit_role = "senior_analyst" if req.analyst_name == "Senior Analyst" else "junior_analyst"
            audit_state = "Pending Senior Review" if req.analyst_name == "Senior Analyst" else "Assigned"
            save_audit_log(username=req.analyst_name, role=audit_role, action=f"Dispute {req.dispute_id} state transition: {audit_state}")
            
            # Also update the transaction assigned_to
            from app.transaction_service import get_transactions, save_transactions
            txns = get_transactions()
            updated_local = False
            for t in txns:
                if t.get("id") == d["transaction_id"] or t.get("transaction_id") == d["transaction_id"]:
                    t["assigned_to"] = req.analyst_name
                    t["dispute_id"] = d["dispute_id"]
                    t["dispute_reason"] = d["reason"]
                    t["dispute_description"] = d["description"]
                    if req.analyst_name == "Senior Analyst":
                        t["review_status"] = "PENDING_SENIOR_REVIEW"
                    else:
                        t["review_status"] = "Under Review"
                    updated_local = True
            if updated_local:
                save_transactions(txns)
                
            if supabase_client:
                try:
                    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
                    rev_status = "PENDING_SENIOR_REVIEW" if req.analyst_name == "Senior Analyst" else "Under Review"
                    supabase_client.table(table_name).update({
                        "assigned_to": req.analyst_name,
                        "review_status": rev_status
                    }).eq("transaction_id", d["transaction_id"]).execute()
                except Exception as e:
                    logger.error(f"Error updating transaction on Supabase: {e}")
                    
            return {"status": "success"}
    
    raise HTTPException(status_code=404, detail="Dispute not found")

@router.post("/holds/{txn_id}/execute")
async def execute_hold(txn_id: str):
    logger.info(f"Hold executed for transaction {txn_id}")
    return {"status": "success", "action": "ACCOUNT_HELD"}

@router.post("/transactions/score")
async def score_transaction(txn_id: str):
    logger.info(f"Scoring transaction {txn_id}")
    return {"status": "success", "transaction_id": txn_id}



from pydantic import BaseModel
from datetime import datetime
import uuid
import random

# NOTE: The duplicate customer portal routes (/api/customer/transactions and /api/customer/transfer)
# have been removed from here. The actual implementations are served by app/customer_api.py and app/customer_transfer_api.py.



def is_today(date_str) -> bool:
    if not date_str:
        return False
    date_str = str(date_str).strip()
    dt = None
    if 'T' in date_str:
        try:
            # Handle ISO format with potential timezone offsets or Z
            dt = datetime.fromisoformat(date_str.replace('Z', ''))
        except Exception:
            pass
    if not dt:
        for fmt in ("%d-%m-%Y %H:%M", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M", "%Y-%m-%d"):
            try:
                dt = datetime.strptime(date_str, fmt)
                break
            except ValueError:
                continue
    if not dt:
        return False
    
    now = datetime.now()
    now_utc = datetime.utcnow()
    match_local = (dt.year == now.year and dt.month == now.month and dt.day == now.day)
    match_utc = (dt.year == now_utc.year and dt.month == now_utc.month and dt.day == now_utc.day)
    return match_local or match_utc

@router.get("/dashboard/stats")
async def get_dashboard_stats():
    from app.transaction_service import get_transactions
    txns = get_transactions()
    
    total = len(txns)
    # High risk: score >= 70 or is_fraud == 1
    high_risk = sum(1 for row in txns if (row.get('risk_score') or 0) >= 70 or row.get('is_fraud') == 1)
    under_review = sum(1 for row in txns if row.get('review_status') in ('Under Review', 'PENDING_TRIAGE', 'Escalated', 'UNDER_REVIEW', 'ASSIGNED_TO_JUNIOR', 'ESCALATED_TO_SENIOR'))
    closed_cases = sum(1 for row in txns if row.get('review_status') in ('Confirmed Fraud', 'Approved', 'Transaction Successful(Default)', 'Transaction Successful ', 'APPROVED', 'CONFIRMED_FRAUD', 'COMPLETED'))
    
    # Calculate today's stats
    today_customer = sum(1 for row in txns if row.get('transaction_source') == 'CUSTOMER_PORTAL' and is_today(row.get('created_at') or row.get('transaction_time')))
    today_high = sum(1 for row in txns if (row.get('risk_score') or 0) >= 70 and is_today(row.get('created_at') or row.get('transaction_time')))
    today_review = sum(1 for row in txns if row.get('review_status') in ('Under Review', 'PENDING_TRIAGE', 'Escalated', 'UNDER_REVIEW', 'ASSIGNED_TO_JUNIOR', 'ESCALATED_TO_SENIOR') and is_today(row.get('created_at') or row.get('transaction_time')))
    today_closed = sum(1 for row in txns if row.get('review_status') in ('Confirmed Fraud', 'Approved', 'Transaction Successful(Default)', 'Transaction Successful ', 'APPROVED', 'CONFIRMED_FRAUD', 'COMPLETED') and is_today(row.get('created_at') or row.get('transaction_time')))

    flags = [row.get('primary_flag') for row in txns if row.get('primary_flag') and row.get('primary_flag') != 'None']
    top_flag = max(set(flags), key=flags.count) if flags else 'Unknown Pattern'
    
    briefing = f"Case volume based on {total} recent transactions. High risk concentration currently at {round(high_risk/total*100, 1) if total > 0 else 0}%. The leading anomaly indicator is '{top_flag}'. Currently {under_review} cases are in the active investigation queue across all analysts."
    
    return {
        "total": total,
        "high_risk": high_risk,
        "under_review": under_review,
        "closed_cases": closed_cases,
        "today_customer": today_customer,
        "today_high": today_high,
        "today_review": today_review,
        "today_closed": today_closed,
        "briefing": briefing
    }


class VerifyRequest(BaseModel):
    transaction_id: str
    action: str

@router.get("/customer/random_profile")
async def get_random_profile():
    if not supabase_client: return {"error": "No DB"}
    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
    
    # We fetch a chunk of recent rows to pick a valid customer
    # In real postgrest, we'd use .limit(10) but order randomly.
    # We will just fetch 10 and pick the first one that has a name and account.
    res = supabase_client.table(table_name).select("from_account_number,customer_name,balance_before_txn").limit(50).execute()
    for row in res.data:
        if row.get("from_account_number") and row.get("customer_name"):
            return {
                "account_number": row["from_account_number"],
                "customer_name": row["customer_name"],
                "balance": row.get("balance_before_txn", 52000.0)
            }
    
    # Fallback if somehow 50 rows have no customer data
    return {"account_number": "ACC123456", "customer_name": "Demo User", "balance": 15000.0}

@router.post("/customer/verify")
async def process_verification(req: VerifyRequest):
    if not supabase_client: return {"error": "No DB"}
    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
    
    new_status = "Customer Verified" if req.action == "yes" else "Customer Denied"
    
    supabase_client.table(table_name).update({
        "review_status": new_status,
        "reviewed_by": "Customer"
    }).eq("transaction_id", req.transaction_id).execute()
    
    return {"success": True, "new_status": new_status}


@router.get("/customer/search_profile")
async def search_profile(query: str):
    if not supabase_client: return {"error": "No DB"}
    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
    
    # Try exact match on account number
    res = supabase_client.table(table_name).select("from_account_number,customer_name,balance_before_txn").eq("from_account_number", query).limit(1).execute()
    
    if not res.data:
        # Try exact match on customer name
        res = supabase_client.table(table_name).select("from_account_number,customer_name,balance_before_txn").eq("customer_name", query).limit(1).execute()
        
    if res.data:
        row = res.data[0]
        return {
            "account_number": row["from_account_number"],
            "customer_name": row["customer_name"],
            "balance": row.get("balance_before_txn", 0.0)
        }
        
    return {"error": "Customer not found in database"}


@router.get("/patterns")
async def get_patterns():
    """
    Returns all patterns (primary_flag groups) with statistics.
    Used by Banking Operations portal and Pattern Intelligence Hub.
    """
    try:
        from app.transaction_service import get_transactions
        data = get_transactions()
        
        # Group by primary_flag
        pattern_stats = {}
        
        for row in data:
            flag = row.get("primary_flag", "Unknown")
            if not flag or flag == "None":
                flag = "Unknown"
            
            if flag not in pattern_stats:
                pattern_stats[flag] = {
                    "pattern_id": flag.lower().replace(" ", "_"),
                    "pattern_name": flag,
                    "top_features": "velocity+device+location",
                    "seen_count": 0,
                    "fraud_rate": 0.0,
                    "previous_action": "None"
                }
            
            pattern_stats[flag]["seen_count"] += 1
            
            is_fraud = row.get("is_fraud", 0)
            try:
                is_fraud = int(is_fraud)
            except Exception:
                is_fraud = 1 if is_fraud else 0
            if is_fraud == 1:
                pattern_stats[flag]["fraud_rate"] += 1
        
        # Calculate fraud rates
        patterns_list = []
        for flag, stats in pattern_stats.items():
            if stats["seen_count"] > 0:
                stats["fraud_rate"] = round((stats["fraud_rate"] / stats["seen_count"]) * 100, 2)
                patterns_list.append(stats)
        
        return patterns_list
        
    except Exception as e:
        logger.error(f"Error fetching patterns: {e}")
        return []


@router.get("/patterns/risk-division")
async def get_risk_division():
    """
    Risk-wise division endpoint: Groups transactions by primary_flag and returns
    fraud rate, volume, and statistics for each pattern type.
    This enables the Fraud Manager to see pattern-based risk distribution.
    """
    try:
        from app.transaction_service import get_transactions
        data = get_transactions()
        
        # Group by primary_flag
        pattern_stats = {}
        
        for row in data:
            flag = row.get("primary_flag", "Unknown")
            if not flag or flag == "None":
                flag = "Unknown"
            
            if flag not in pattern_stats:
                pattern_stats[flag] = {
                    "pattern_name": flag,
                    "total_cases": 0,
                    "fraud_cases": 0,
                    "fraud_rate": 0.0,
                    "avg_risk_score": 0.0,
                    "total_amount": 0.0,
                    "under_review": 0,
                    "confirmed_fraud": 0,
                    "approved": 0
                }
            
            stats = pattern_stats[flag]
            stats["total_cases"] += 1
            
            is_fraud = row.get("is_fraud", 0)
            try:
                is_fraud = int(is_fraud)
            except Exception:
                is_fraud = 1 if is_fraud else 0
            if is_fraud == 1:
                stats["fraud_cases"] += 1
            
            risk_score = row.get("risk_score", 0) or 0
            stats["avg_risk_score"] += risk_score
            
            amount = row.get("transaction_amount", row.get("amount", 0)) or 0
            stats["total_amount"] += amount
            
            review_status = row.get("review_status", "")
            if review_status == "Under Review" or review_status == "PENDING_TRIAGE":
                stats["under_review"] += 1
            elif review_status == "Confirmed Fraud":
                stats["confirmed_fraud"] += 1
            elif review_status in ["Approved", "Transaction Successful", "Transaction Successful(Default)"]:
                stats["approved"] += 1
        
        # Calculate derived statistics
        patterns_list = []
        for flag, stats in pattern_stats.items():
            if stats["total_cases"] > 0:
                stats["fraud_rate"] = round((stats["fraud_cases"] / stats["total_cases"]) * 100, 2)
                stats["avg_risk_score"] = round(stats["avg_risk_score"] / stats["total_cases"], 2)
                stats["total_amount"] = round(stats["total_amount"], 2)
                patterns_list.append(stats)
        
        # Sort by fraud rate (descending) to highlight highest-risk patterns
        patterns_list.sort(key=lambda x: x["fraud_rate"], reverse=True)
        
        return {
            "status": "success",
            "total_patterns": len(patterns_list),
            "patterns": patterns_list
        }
        
    except Exception as e:
        logger.error(f"Error calculating risk division: {e}")
        return {"status": "error", "message": str(e)}


@router.get("/patterns/{pattern_name}/transactions")
async def get_transactions_by_pattern(pattern_name: str):
    """
    Returns all transactions for a specific primary_flag pattern.
    Used by Fraud Manager to drill down into specific pattern clusters.
    """
    if not supabase_client:
        return {"error": "Supabase not configured"}
    
    try:
        table_name = os.getenv("SUPABASE_TABLE", "DataSet")
        
        res = supabase_client.table(table_name).select("*").eq("primary_flag", pattern_name).limit(500).execute()
        
        transactions = [map_dataset_to_response(t) for t in res.data]
        
        return {
            "status": "success",
            "pattern_name": pattern_name,
            "count": len(transactions),
            "transactions": transactions
        }
        
    except Exception as e:
        logger.error(f"Error fetching transactions for pattern {pattern_name}: {e}")
        return {"status": "error", "message": str(e)}


@router.post("/transactions/assign")
async def assign_transaction(payload: dict):
    """
    Assign a transaction to a specific analyst.
    Uses the reviewed_by column to store the assignment.
    """
    txn_id = payload.get('transaction_id')
    analyst_name = payload.get('analyst_name')
    assigned_by = payload.get('assigned_by', 'Fraud Manager')
    
    if not txn_id or not analyst_name:
        return {"status": "error", "message": "Missing transaction_id or analyst_name"}
    
    # 1. Update local cache
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated_local = False
    for t in txns:
        if t.get("id") == txn_id or t.get("transaction_id") == txn_id:
            t["reviewed_by"] = analyst_name
            t["assigned_to"] = analyst_name
            t["review_status"] = "Under Review"
            t["assigned_by"] = assigned_by
            t["date_of_review"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            t["case_status"] = "OPEN"
            updated_local = True
    if updated_local:
        save_transactions(txns)
        
    # 2. Update Supabase if configured
    supabase_updated_count = 0
    if supabase_client:
        try:
            table_name = os.getenv("SUPABASE_TABLE", "DataSet")
            res = supabase_client.table(table_name).update({
                "reviewed_by": analyst_name,
                "review_status": "Under Review",
                "assigned_by": assigned_by,
                "date_of_review": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            }).eq("transaction_id", txn_id).execute()
            supabase_updated_count = len(res.data)
        except Exception as e:
            logger.error(f"Error assigning transaction on Supabase for {txn_id}: {e}")
            
    logger.info(f"Transaction {txn_id} assigned to {analyst_name} by {assigned_by}. Local updated: {updated_local}, Supabase updated: {supabase_updated_count}")
    return {
        "status": "success",
        "transaction_id": txn_id,
        "assigned_to": analyst_name,
        "updated": 1 if updated_local else supabase_updated_count
    }


@router.post("/transactions/auto-assign")
async def auto_assign_transactions(payload: dict):
    """
    Auto-assign unassigned transactions to available analysts.
    Implements the assignment engine logic from the workflow:
    - Group by severity (High/Medium/Low)
    - Assign to analysts with lowest current workload
    - Consider pattern expertise for high-severity cases
    """
    try:
        # Get available analysts (mock data for now - in real system, query from profiles table)
        available_analysts = payload.get('analysts', [
            {"name": "Junior Analyst A", "senior_eligible": False},
            {"name": "Junior Analyst B", "senior_eligible": True},
            {"name": "Junior Analyst C", "senior_eligible": False}
        ])
        
        # Fetch unassigned transactions from merged local cache + Supabase
        from app.transaction_service import get_transactions, save_transactions
        txns = get_transactions()
        
        unassigned = [t for t in txns if t.get("review_status") == "PENDING_TRIAGE" or (not t.get("reviewed_by") and not t.get("assigned_to"))]
        
        if not unassigned:
            return {"status": "success", "message": "No unassigned transactions found", "assigned_count": 0}
        
        # Calculate current workload for each analyst
        workload = {a["name"]: 0 for a in available_analysts}
        for t in txns:
            analyst = t.get("assigned_to") or t.get("reviewed_by")
            if analyst in workload and t.get("review_status") in ("Under Review", "PENDING_TRIAGE", "UNDER_REVIEW"):
                workload[analyst] += 1
        
        # Assign transactions
        assigned_count = 0
        for txn in unassigned[:100]: # limit to 100
            txn_id = txn.get("id") or txn.get("transaction_id")
            risk_score = txn.get("risk_score", 0) or 0
            severity = "High" if risk_score > 85 else "Medium" if risk_score > 50 else "Low"
            
            # Select analyst based on workload and severity
            if severity == "High":
                # For high severity, prefer senior-eligible analysts
                eligible_analysts = [a for a in available_analysts if a.get("senior_eligible", False)]
                candidates = eligible_analysts if eligible_analysts else available_analysts
            else:
                candidates = available_analysts
            
            # Pick analyst with lowest workload
            chosen = min(candidates, key=lambda a: workload.get(a["name"], 0))
            
            # Update local
            txn["reviewed_by"] = chosen["name"]
            txn["assigned_to"] = chosen["name"]
            txn["review_status"] = "Under Review"
            txn["assigned_by"] = "Auto-Assignment Engine"
            txn["date_of_review"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            txn["case_status"] = "OPEN"
            
            # Update Supabase if configured
            if supabase_client:
                try:
                    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
                    supabase_client.table(table_name).update({
                        "reviewed_by": chosen["name"],
                        "review_status": "Under Review",
                        "assigned_by": "Auto-Assignment Engine",
                        "date_of_review": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    }).eq("transaction_id", txn_id).execute()
                except Exception as e:
                    logger.error(f"Error auto-assigning transaction on Supabase for {txn_id}: {e}")
            
            # Update workload
            workload[chosen["name"]] += 1
            assigned_count += 1
            
        save_transactions(txns)
        logger.info(f"Auto-assigned {assigned_count} transactions to {len(available_analysts)} analysts")
        
        return {
            "status": "success",
            "assigned_count": assigned_count,
            "analyst_workload": workload
        }
        
    except Exception as e:
        logger.error(f"Error in auto-assignment: {e}")
        return {"status": "error", "message": str(e)}

@router.post("/actions/request")
async def request_bank_ops_action(payload: dict):
    txn_id = payload.get('transaction_id')
    action = payload.get('action_type')
    
    if not txn_id or not action:
        raise HTTPException(status_code=400, detail="Missing transaction_id or action_type")
        
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated = False
    
    for t in txns:
        if str(t.get("id")) == str(txn_id) or str(t.get("transaction_id")) == str(txn_id):
            if not t.get("bank_ops_requests"):
                t["bank_ops_requests"] = []
            
            t["bank_ops_requests"].append({
                "action": action,
                "status": "PENDING_APPROVAL",
                "timestamp": datetime.now().isoformat()
            })
            
            t["review_status"] = "PENDING_MANAGER_APPROVAL"
            history = t.get("action_history", [])
            history.append({
                "action": action,
                "timestamp": datetime.now().isoformat(),
                "actor": "Bank Ops"
            })
            t["action_history"] = history
            
            updated = True
            break
            
    if updated:
        save_transactions(txns)
        return {"status": "success", "message": f"Action {action} applied to {txn_id}"}
    else:
        raise HTTPException(status_code=404, detail="Transaction not found")

@router.get('/bank-ops/approvals')
async def get_bank_ops_approvals():
    from app.transaction_service import get_transactions
    txns = get_transactions()
    pending = []
    
    for t in txns:
        if t.get('bank_ops_requests'):
            for req in t['bank_ops_requests']:
                if req.get('status') == 'PENDING_APPROVAL':
                    pending.append({
                        'transaction_id': t.get('id') or t.get('transaction_id'),
                        'action': req.get('action'),
                        'status': req.get('status'),
                        'timestamp': req.get('timestamp'),
                        'junior_justification': t.get('junior_justification') or t.get('review_notes') or '',
                        'senior_justification': t.get('senior_justification') or '',
                        'approval_chain': t.get('approval_chain') or ''
                    })
    
    # Sort by timestamp, newest first
    pending.sort(key=lambda x: x['timestamp'], reverse=True)
    return pending

@router.post('/bank-ops/approve')
async def approve_bank_ops_action(payload: dict):
    txn_id = payload.get('transaction_id')
    action = payload.get('action')
    decision = payload.get('decision') # 'APPROVED' or 'REJECTED'
    
    if not txn_id or not action or not decision:
        raise HTTPException(status_code=400, detail='Missing parameters')
        
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated = False
    
    for t in txns:
        if str(t.get('id')) == str(txn_id) or str(t.get('transaction_id')) == str(txn_id):
            requests = t.get('bank_ops_requests', [])
            for req in requests:
                if req.get('action') == action and req.get('status') == 'PENDING_APPROVAL':
                    req['status'] = decision
                    req['decision_timestamp'] = datetime.now().isoformat()
                    updated = True
                    
                    if decision == 'APPROVED':
                        # Execute the action
                        t['review_status'] = 'RESOLVED'
                        t['case_status'] = 'CLOSED'
                        t['state'] = 'RESOLVED'
                        t['decision_maker_role'] = 'BANK_OPS'
                        
                        if action == 'FREEZE_ACCOUNT' or action == 'Request Freeze Accounts':
                            t['final_decision'] = 'ACCOUNT_FROZEN'
                        elif action == 'FILE_SAR' or action == 'Request File SAR':
                            flags = t.get('junior_regulatory_flags', [])
                            if 'SAR_FILED' not in flags:
                                flags.append('SAR_FILED')
                            t['junior_regulatory_flags'] = flags
                            t['final_decision'] = 'SAR_FILED'
                        elif action == 'Enhanced KYC':
                            t['review_status'] = 'KYC_REQUESTED'
                            t['case_status'] = 'OPEN'
                        elif action == 'Escalate to FIU':
                            t['review_status'] = 'ESCALATED_FIU'
                            t['case_status'] = 'ESCALATED'
                        
                        history = t.get('action_history', [])
                        history.append({
                            'action': action.replace('Request ', ''),
                            'timestamp': datetime.now().isoformat(),
                            'actor': 'Bank Ops (Manager Approved)'
                        })
                        t['action_history'] = history
                        
            if updated:
                save_transactions(txns)
                return {"status": "success"}
                
    raise HTTPException(status_code=404, detail="Transaction not found or request not pending")

@router.get('/junior-requests')
async def get_junior_requests():
    from app.transaction_service import get_transactions
    txns = get_transactions()
    pending = []
    
    for t in txns:
        if t.get('junior_requests'):
            for req in t['junior_requests']:
                if req.get('status') == 'PENDING_APPROVAL':
                    pending.append({
                        'transaction_id': t.get('id') or t.get('transaction_id'),
                        'action': req.get('action'),
                        'status': req.get('status'),
                        'timestamp': req.get('timestamp'),
                        'analyst': t.get('analyst_name') or t.get('reviewed_by') or t.get('assigned_to') or 'Unknown Analyst',
                        'justification': t.get('junior_justification') or t.get('review_notes') or ''
                    })
    
    # Sort by timestamp, newest first
    pending.sort(key=lambda x: x['timestamp'], reverse=True)
    return pending

@router.post('/junior-requests/approve')
async def approve_junior_request(payload: dict):
    txn_id = payload.get('transaction_id')
    action = payload.get('action')
    decision = payload.get('decision') # 'APPROVED' or 'REJECTED'
    
    if not txn_id or not action or not decision:
        raise HTTPException(status_code=400, detail='Missing parameters')
        
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated = False
    
    for t in txns:
        if str(t.get('id')) == str(txn_id) or str(t.get('transaction_id')) == str(txn_id):
            requests = t.get('junior_requests', [])
            for req in requests:
                if req.get('action') == action and req.get('status') == 'PENDING_APPROVAL':
                    req['status'] = decision
                    req['decision_timestamp'] = datetime.now().isoformat()
                    updated = True
                    
                    if decision == 'APPROVED':
                        # Execute the action
                        t['review_status'] = 'RESOLVED'
                        t['case_status'] = 'CLOSED'
                        t['state'] = 'RESOLVED'
                        t['decision_maker_role'] = 'SENIOR'
                        
                        if action == 'FREEZE_ACCOUNT' or action == 'Request Freeze Accounts':
                            t['final_decision'] = 'ACCOUNT_FROZEN'
                        elif action == 'FILE_SAR' or action == 'Request File SAR':
                            flags = t.get('junior_regulatory_flags', [])
                            if 'SAR_FILED' not in flags:
                                flags.append('SAR_FILED')
                            t['junior_regulatory_flags'] = flags
                            t['final_decision'] = 'SAR_FILED'
                        elif action == 'Enhanced KYC':
                            t['review_status'] = 'KYC_REQUESTED'
                            t['case_status'] = 'OPEN'
                        elif action == 'Escalate to FIU':
                            t['review_status'] = 'ESCALATED_FIU'
                            t['case_status'] = 'ESCALATED'
                            
                        history = t.get('action_history', [])
                        history.append({
                            'action': action,
                            'timestamp': datetime.now().isoformat(),
                            'actor': 'Senior Analyst (Approved Junior Request)'
                        })
                        t['action_history'] = history
            break
            
    if updated:
        save_transactions(txns)
        return {'status': 'success'}
    else:
        raise HTTPException(status_code=404, detail='Pending request not found')


@router.post('/disputes/action')
async def execute_dispute_action(payload: dict):
    dispute_id = payload.get('dispute_id')
    decision = payload.get('decision')
    notes = payload.get('notes', '')
    evidence = payload.get('evidence', [])
    analyst_name = payload.get('analyst_name', 'Junior Analyst')
    
    if not dispute_id or not decision:
        raise HTTPException(status_code=400, detail='Missing parameters')
        
    disputes = get_disputes()
    updated = False
    txn_id = None
    
    for d in disputes:
        if str(d.get('dispute_id')) == str(dispute_id):
            d['junior_resolution'] = decision
            d['junior_resolution_notes'] = notes
            d['junior_evidence'] = evidence
            txn_id = d.get('transaction_id')
            
            if decision == 'Block Account':
                d['status'] = 'Pending_Senior_Review'
                requests = d.get('senior_requests', [])
                requests.append({
                    'action': decision,
                    'status': 'PENDING_APPROVAL',
                    'timestamp': datetime.now().isoformat(),
                    'analyst': analyst_name
                })
                d['senior_requests'] = requests
            elif decision == 'Reject Dispute':
                d['status'] = 'Rejected'
                d['resolved_by'] = analyst_name
                d['resolution_date'] = datetime.now().isoformat()
            else:
                d['status'] = 'Resolved'
                d['resolved_by'] = analyst_name
                d['resolution_date'] = datetime.now().isoformat()
            
            updated = True
            break
            
    if updated:
        save_disputes(disputes)
        
        # Sync dispute resolution to transaction
        if txn_id:
            from app.transaction_service import get_transactions, save_transactions
            txns = get_transactions()
            updated_local = False
            for t in txns:
                if t.get("id") == txn_id or t.get("transaction_id") == txn_id:
                    if decision == 'Approve Dispute':
                        t['review_status'] = 'Dispute Approved'
                        t['case_status'] = 'CLOSED'
                    elif decision == 'Reject Dispute':
                        t['review_status'] = 'Dispute Rejected'
                        t['case_status'] = 'CLOSED'
                    elif decision == 'Block Account':
                        t['review_status'] = 'Pending Senior Review'
                    t['dispute_resolution'] = decision
                    t['dispute_resolution_notes'] = notes
                    t['dispute_resolved_by'] = analyst_name
                    updated_local = True
            if updated_local:
                save_transactions(txns)
                
        return {'status': 'success'}
    else:
        raise HTTPException(status_code=404, detail='Dispute not found')

@router.get('/disputes/approvals')
async def get_dispute_approvals():
    disputes = get_disputes()
    pending = []
    
    for d in disputes:
        if d.get('senior_requests'):
            for req in d['senior_requests']:
                if req.get('status') == 'PENDING_APPROVAL':
                    pending.append({
                        'dispute_id': d.get('dispute_id'),
                        'action': req.get('action'),
                        'status': req.get('status'),
                        'timestamp': req.get('timestamp'),
                        'analyst': req.get('analyst', 'Unknown')
                    })
    
    pending.sort(key=lambda x: x['timestamp'], reverse=True)
    return pending

@router.post('/disputes/approve')
async def approve_dispute_action(payload: dict):
    dispute_id = payload.get('dispute_id')
    action = payload.get('action')
    decision = payload.get('decision') # 'APPROVED' or 'REJECTED' or 'Approve Block Account' or 'Reject Block Account'
    analyst_name = payload.get('analyst_name', 'Senior Analyst')
    
    if not dispute_id or not action or not decision:
        raise HTTPException(status_code=400, detail='Missing parameters')
        
    disputes = get_disputes()
    updated = False
    
    for d in disputes:
        if str(d.get('dispute_id')) == str(dispute_id):
            requests = d.get('senior_requests', [])
            for req in requests:
                if req.get('action') == action and req.get('status') == 'PENDING_APPROVAL':
                    req['status'] = decision
                    req['decision_timestamp'] = datetime.now().isoformat()
                    updated = True
                    
                    if decision == 'APPROVED' or decision == 'Approve Block Account':
                        if action == 'Block Account':
                            # Forward to Bank Operations for account freeze
                            d['status'] = 'Pending_Bank_Operations'
                            d['final_resolution'] = action
                            d['resolved_by'] = f"{d.get('junior_resolution', 'Junior')} -> {analyst_name}"
                            d['resolution_date'] = datetime.now().isoformat()
                            # Add bank operations request
                            bank_requests = d.get('bank_requests', [])
                            bank_requests.append({
                                'action': 'Freeze Account',
                                'status': 'PENDING_EXECUTION',
                                'timestamp': datetime.now().isoformat(),
                                'approved_by': analyst_name
                            })
                            d['bank_requests'] = bank_requests
                        else:
                            d['status'] = 'Resolved'
                            d['final_resolution'] = action
                            d['resolved_by'] = f"{d.get('junior_resolution', 'Junior')} -> {analyst_name}"
                            d['resolution_date'] = datetime.now().isoformat()
                    else:
                        d['status'] = 'Rejected'
                        d['final_resolution'] = 'Block Account Rejected'
                        d['resolved_by'] = analyst_name
                        d['resolution_date'] = datetime.now().isoformat()
            break
            
    if updated:
        save_disputes(disputes)
        return {'status': 'success'}
    else:
        raise HTTPException(status_code=404, detail='Pending request not found')


@router.post('/disputes/bank-action')
async def execute_bank_action(payload: dict):
    dispute_id = payload.get('dispute_id')
    action = payload.get('action') # 'Freeze Account', 'File SAR', 'Enhanced KYC', 'Approve Transaction'
    analyst_name = payload.get('analyst_name', 'Bank Operations')
    
    if not dispute_id or not action:
        raise HTTPException(status_code=400, detail='Missing parameters')
        
    disputes = get_disputes()
    updated = False
    txn_id = None
    
    for d in disputes:
        if str(d.get('dispute_id')) == str(dispute_id):
            txn_id = d.get('transaction_id')
            bank_requests = d.get('bank_requests', [])
            
            # If no bank_requests exist yet, create a placeholder
            if not bank_requests:
                bank_requests = [{"action": action, "status": "PENDING_EXECUTION", "timestamp": datetime.now().isoformat()}]
                d["bank_requests"] = bank_requests
                
            for req in bank_requests:
                if req.get('status') == 'PENDING_EXECUTION':
                    req['status'] = 'EXECUTED'
                    req['executed_by'] = analyst_name
                    req['execution_timestamp'] = datetime.now().isoformat()
                    updated = True
            
            if updated:
                d['status'] = 'Resolved'
                d['final_resolution'] = f"{action} Executed"
                d['resolved_by'] = f"{d.get('resolved_by', '')} -> {analyst_name}"
                d['resolution_date'] = datetime.now().isoformat()
                
                # Generate customer resolution message
                cust_msg = d.get("manager_resolution_notes")
                if not cust_msg:
                    cust_msg = map_action_to_customer_message(action)
                
                d['customer_resolution_message'] = cust_msg
                d['bank_action_taken'] = action
                d['bank_action_timestamp'] = datetime.now().isoformat()
                d['bank_operations_notes'] = cust_msg
                
                # Log audit trail
                audit_state = map_action_to_audit_log_state(action)
                from app.core.json_db import save_audit_log
                save_audit_log(username=analyst_name, role="bank_operations", action=f"Dispute {dispute_id} state transition: {audit_state}")
            break
            
    if updated:
        save_disputes(disputes)
        
        # Sync to transaction
        if txn_id:
            from app.transaction_service import get_transactions, save_transactions
            txns = get_transactions()
            updated_txn = False
            for t in txns:
                if str(t.get('id')) == str(txn_id) or str(t.get('transaction_id')) == str(txn_id):
                    t['review_status'] = 'RESOLVED'
                    t['case_status'] = 'CLOSED'
                    t['final_decision'] = 'RESOLVED'
                    updated_txn = True
                    break
            if updated_txn:
                save_transactions(txns)
                
        return {'status': 'success'}
    else:
        raise HTTPException(status_code=404, detail='Pending bank request not found')

@router.get('/api/senior/metrics')
async def get_senior_metrics():
    from app.transaction_service import get_transactions
    txns = get_transactions()
    
    juniors = {}
    
    for t in txns:
        analyst = t.get('reviewed_by')
        if not analyst or analyst == 'Not Reviewed':
            continue
            
        if analyst not in juniors:
            juniors[analyst] = {
                'name': analyst,
                'total_cases': 0,
                'escalated_cases': 0,
                'overrides': 0,
                'avg_confidence': 0,
                'confidence_sum': 0
            }
            
        juniors[analyst]['total_cases'] += 1
        
        conf = t.get('junior_confidence_level')
        if conf is not None:
            try:
                juniors[analyst]['confidence_sum'] += float(conf)
            except:
                pass
                
        rec = t.get('junior_recommendation')
        if rec and t.get('review_status') in ('PENDING_SENIOR_REVIEW', 'ESCALATED_TO_SENIOR', 'Escalated'):
            juniors[analyst]['escalated_cases'] += 1
            
        sen_dec = t.get('senior_decision')
        if sen_dec and rec:
            # Simple override heuristic: if senior decision is completely different
            if sen_dec != rec:
                juniors[analyst]['overrides'] += 1
                
    for k, v in juniors.items():
        if v['total_cases'] > 0:
            v['avg_confidence'] = round(v['confidence_sum'] / v['total_cases'], 1)
        v['accuracy'] = 100
        if v['escalated_cases'] > 0:
            v['accuracy'] = round(((v['escalated_cases'] - v['overrides']) / v['escalated_cases']) * 100, 1)
            
    return {'status': 'success', 'data': list(juniors.values())}

@router.get('/api/bank-ops/audit-logs')
async def get_audit_logs():
    from app.transaction_service import get_transactions
    txns = get_transactions()
    logs = []
    
    for t in txns:
        # Collect junior requests
        for req in t.get('junior_requests', []):
            if isinstance(req, dict):
                logs.append({
                    'transaction_id': t.get('transaction_id'),
                    'timestamp': req.get('timestamp') or req.get('decision_timestamp') or t.get('created_at'),
                    'actor': req.get('analyst', 'System'),
                    'action': req.get('action'),
                    'status': req.get('status')
                })
        # Collect bank ops requests
        for req in t.get('bank_ops_requests', []):
            if isinstance(req, dict):
                logs.append({
                    'transaction_id': t.get('transaction_id'),
                    'timestamp': req.get('timestamp') or req.get('decision_timestamp') or t.get('created_at'),
                    'actor': req.get('bank_ops_user', 'System'),
                    'action': req.get('action'),
                    'status': req.get('status')
                })
        # Record final decision if present
        if t.get('final_decision'):
            logs.append({
                'transaction_id': t.get('transaction_id'),
                'timestamp': t.get('resolution_date') or t.get('created_at'),
                'actor': t.get('resolved_by', 'System'),
                'action': 'Final Decision',
                'status': t.get('final_decision')
            })
            
    # Remove any logs missing a timestamp or action, then sort
    valid_logs = [l for l in logs if l.get('timestamp') and l.get('action')]
    valid_logs.sort(key=lambda x: x['timestamp'], reverse=True)
    return valid_logs


@router.post("/actions/simulate")
async def simulate_action(payload: dict):
    transaction_id = payload.get('transaction_id') or payload.get('pattern_id')
    action_type = payload.get('action_type')
    
    if not transaction_id or not action_type:
        raise HTTPException(status_code=400, detail="Missing transaction_id or action_type")
        
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated = False
    
    for t in txns:
        if str(t.get("id")) == str(transaction_id) or str(t.get("transaction_id")) == str(transaction_id):
            action_clean = action_type.strip().lower()
            if "freeze" in action_clean:
                t["status"] = "ACCOUNT_FROZEN"
                t["review_status"] = "ACCOUNT_FROZEN"
                t["case_status"] = "CLOSED"
            elif "sar" in action_clean:
                t["status"] = "SAR_FILED"
                t["review_status"] = "SAR_FILED"
                t["case_status"] = "CLOSED"
            elif "approve" in action_clean or "resolved" in action_clean:
                t["status"] = "RESOLVED"
                t["review_status"] = "RESOLVED"
                t["case_status"] = "CLOSED"
            elif "kyc" in action_clean or "review" in action_clean:
                t["status"] = "KYC_REVIEW"
                t["review_status"] = "KYC_REVIEW"
                t["case_status"] = "OPEN"
                
            # Log action to history
            history = t.get("action_history", [])
            history.append({
                "action": action_type,
                "timestamp": datetime.now().isoformat(),
                "actor": "Bank Operations"
            })
            t["action_history"] = history
            
            # Record final decision details
            t["final_decision"] = t["status"]
            t["resolved_by"] = "Bank Operations"
            t["resolution_date"] = datetime.now().isoformat()
            t["resolution_timestamp"] = datetime.now().isoformat()
            
            # Print logs for Step 1
            print("BANK OPS ACTION")
            print("Transaction:", transaction_id)
            print("New Status:", t.get("status"))
            print("Review Status:", t.get("review_status"))
            
            # If there are pending bank ops requests, mark them approved
            if t.get("bank_ops_requests"):
                for req in t["bank_ops_requests"]:
                    if req.get("status") == "PENDING_APPROVAL":
                        req["status"] = "APPROVED"
                        req["decision_timestamp"] = datetime.now().isoformat()
                        req["bank_ops_user"] = "Bank Operations"
            
            # Sync / Update associated dispute record in disputes.json
            dis_file = "app/db/disputes.json"
            dis_updated = False
            if os.path.exists(dis_file):
                try:
                    with open(dis_file, "r") as f:
                        disputes_list = json.load(f)
                except Exception:
                    disputes_list = []
                for disp in disputes_list:
                    if str(disp.get("transaction_id")) == str(transaction_id) and disp.get("status") not in ("Resolved", "Rejected", "RESOLVED", "REJECTED"):
                        disp["status"] = "Resolved"
                        disp["final_resolution"] = f"{action_type} Executed"
                        disp["resolved_by"] = "Bank Operations"
                        disp["resolution_date"] = datetime.now().isoformat()
                        
                        cust_msg = disp.get("manager_resolution_notes")
                        if not cust_msg:
                            cust_msg = map_action_to_customer_message(action_type)
                        
                        disp["customer_resolution_message"] = cust_msg
                        disp["bank_action_taken"] = action_type
                        disp["bank_action_timestamp"] = datetime.now().isoformat()
                        disp["bank_operations_notes"] = cust_msg
                        
                        # Mark bank requests executed
                        bank_reqs = disp.get("bank_requests", [])
                        if not bank_reqs:
                            bank_reqs = [{"action": action_type, "status": "EXECUTED", "timestamp": datetime.now().isoformat(), "executed_by": "Bank Operations", "execution_timestamp": datetime.now().isoformat()}]
                        else:
                            for r in bank_reqs:
                                r["status"] = "EXECUTED"
                                r["executed_by"] = "Bank Operations"
                                r["execution_timestamp"] = datetime.now().isoformat()
                        disp["bank_requests"] = bank_reqs
                        dis_updated = True
                        break
                if dis_updated:
                    try:
                        with open(dis_file, "w") as f:
                            json.dump(disputes_list, f, indent=4)
                        print(f"Dispute record synced and resolved for transaction {transaction_id}")
                    except Exception as e:
                        print(f"Failed to save disputes in simulate_action: {e}")
            
            # Update Supabase if configured
            if supabase_client:
                try:
                    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
                    supabase_client.table(table_name).update({
                        "review_status": t["review_status"],
                        "reviewed_by": t["resolved_by"],
                        "date_of_review": t["resolution_date"]
                    }).eq("transaction_id", transaction_id).execute()
                    print(f"Supabase updated successfully for transaction {transaction_id}")
                except Exception as e:
                    print(f"Failed to update Supabase: {e}")

            # Update submitted_reviews.json if exists
            try:
                from app.core.json_db import get_reviews, save_reviews_list, save_audit_log
                reviews = get_reviews()
                rev_updated = False
                for r in reviews:
                    if str(r.get("transaction_id")) == str(transaction_id):
                        r["status"] = t["status"]
                        r["senior_decision"] = t["status"]
                        r["timestamp"] = datetime.now().isoformat()
                        rev_updated = True
                if rev_updated:
                    save_reviews_list(reviews)
                    print(f"submitted_reviews.json updated for transaction {transaction_id}")
                
                # Update audit logs
                save_audit_log(username="Bank Operations", role="bank_operations", action=f"Execute {action_type} on {transaction_id}")
                print(f"Audit log saved for transaction {transaction_id}")
            except Exception as e:
                print(f"Failed to update local review/audit cache: {e}")
            
            updated = True
            break
            
    if updated:
        save_transactions(txns)
        return {"status": "success", "message": f"Action {action_type} executed on {transaction_id}"}
    else:
        raise HTTPException(status_code=404, detail="Transaction not found")
