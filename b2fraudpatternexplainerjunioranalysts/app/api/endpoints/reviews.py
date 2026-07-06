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
from app.core.json_db import get_reviews, save_reviews_list
from app.transaction_service import get_transactions, save_transactions

logger = logging.getLogger(__name__)
router = APIRouter()

@router.get("/api/reviews", response_model=List[ReviewResponse])
async def list_reviews():
    reviews = get_reviews()
        
    parsed = []
    for r in reviews:
        parsed.append(ReviewResponse(
            transaction_id=r["transaction_id"],
            customer_name=r["customer_name"],
            amount=float(r["amount"]) if r.get("amount") else 0.0,
            decision=r["decision"],
            notes=r["notes"],
            analyst_name=r["analyst_name"],
            analyst_role=r["analyst_role"],
            status=r["status"],
            senior_decision=r.get("senior_decision") if r.get("senior_decision") else None,
            senior_notes=r.get("senior_notes") if r.get("senior_notes") else None,
            senior_name=r.get("senior_name") if r.get("senior_name") else None,
            timestamp=r["timestamp"]
        ))
    return parsed


@router.post("/api/reviews")
async def create_review(req: ReviewCreateRequest):
    txns = get_transactions()
    selected_t = None
    for t in txns:
        if t["id"] == req.transaction_id:
            selected_t = t
            break
            
    if not selected_t:
        raise HTTPException(status_code=404, detail="Transaction not found.")
        
    analyst_decision = req.analyst_decision or req.decision or ""
    analyst_name = req.analyst_name or req.reviewer_id or "Unknown"
    analyst_role = req.analyst_role or "junior"
    role_lower = analyst_role.lower()
    
    use_mongo = False
    reviews = get_reviews()
        
    if analyst_decision == "RESET":
        # Revert in transactions
        for txn in txns:
            if txn.get("id", txn.get("transaction_id")) == req.transaction_id:
                txn["review_status"] = "Transaction Successful(Default)"
                txn["reviewed_by"] = "Not Reviewed (default)"
                txn["date_of_review"] = "NULL"
                break
        save_transactions(txns)
        
        # Remove from reviews
        if use_mongo:
            reviews_collection.delete_many({"transaction_id": req.transaction_id})
        else:
            reviews = [r for r in reviews if r["transaction_id"] != req.transaction_id]
            save_reviews_list(reviews)
            
        return {"status": "success", "message": "Transaction reset to Not Reviewed"}
        
    status_str = "Pending Review (Senior Analyst)" if "junior" in role_lower else "Transaction Blocked – Fraud Confirmed"
    if req.notes:
        status_str += f" - Reason: {req.notes}"
        
    if "junior" in role_lower:
        new_rev = {
            "transaction_id": req.transaction_id,
            "customer_name": selected_t["customer_name"],
            "amount": float(selected_t["amount"]),
            "decision": analyst_decision,
            "notes": req.notes,
            "analyst_name": analyst_name,
            "analyst_role": analyst_role,
            "status": "PENDING_SENIOR_REVIEW",
            "senior_decision": "",
            "senior_notes": "",
            "senior_name": "",
            "timestamp": datetime.now().isoformat()
        }
        if use_mongo:
            reviews_collection.delete_many({"transaction_id": req.transaction_id, "status": "PENDING_SENIOR_REVIEW"})
            reviews_collection.insert_one(new_rev)
            transactions_collection.update_many(
                {"transaction_id": req.transaction_id},
                {"$set": {"review_status": status_str, "reviewed_by": "Junior Analyst", "date_of_review": datetime.now().isoformat()}}
            )
        else:
            reviews = [r for r in reviews if not (r["transaction_id"] == req.transaction_id and r["status"] == "PENDING_SENIOR_REVIEW")]
            reviews.append(new_rev)
            save_reviews_list(reviews)
            
            for txn in txns:
                if txn.get("id", txn.get("transaction_id")) == req.transaction_id:
                    txn["review_status"] = status_str
                    txn["reviewed_by"] = analyst_name
                    txn["date_of_review"] = datetime.now().isoformat()
                    break
            save_transactions(txns)
            
        logger.info(f"Junior review logged for txn {req.transaction_id} by {analyst_name}")
        
    elif "senior" in role_lower:
        if use_mongo:
            res = reviews_collection.update_one(
                {"transaction_id": req.transaction_id, "status": "PENDING_SENIOR_REVIEW"},
                {"$set": {
                    "status": "RESOLVED",
                    "senior_decision": analyst_decision,
                    "senior_notes": req.notes,
                    "senior_name": analyst_name,
                    "timestamp": datetime.now().isoformat()
                }}
            )
            if res.matched_count == 0:
                res2 = reviews_collection.update_one(
                    {"transaction_id": req.transaction_id, "status": "RESOLVED"},
                    {"$set": {
                        "senior_decision": analyst_decision,
                        "senior_notes": req.notes,
                        "senior_name": analyst_name,
                        "timestamp": datetime.now().isoformat()
                    }}
                )
                if res2.matched_count == 0:
                    new_rev = {
                        "transaction_id": req.transaction_id,
                        "customer_name": selected_t["customer_name"],
                        "amount": float(selected_t["amount"]),
                        "decision": "",
                        "notes": "",
                        "analyst_name": "",
                        "analyst_role": "",
                        "status": "RESOLVED",
                        "senior_decision": analyst_decision,
                        "senior_notes": req.notes,
                        "senior_name": analyst_name,
                        "timestamp": datetime.now().isoformat()
                    }
                    reviews_collection.insert_one(new_rev)
            transactions_collection.update_many(
                {"transaction_id": req.transaction_id},
                {"$set": {"review_status": status_str, "reviewed_by": "Senior Analyst", "date_of_review": datetime.now().isoformat()}}
            )
        else:
            updated = False
            for r in reviews:
                if r["transaction_id"] == req.transaction_id and r["status"] == "PENDING_SENIOR_REVIEW":
                    r["status"] = "RESOLVED"
                    r["senior_decision"] = analyst_decision
                    r["senior_notes"] = req.notes
                    r["senior_name"] = analyst_name
                    r["timestamp"] = datetime.now().isoformat()
                    updated = True
                    break
                    
            if not updated:
                new_rev = {
                    "transaction_id": req.transaction_id,
                    "customer_name": selected_t["customer_name"],
                    "amount": float(selected_t["amount"]),
                    "decision": "",
                    "notes": "",
                    "analyst_name": "",
                    "analyst_role": "",
                    "status": "RESOLVED",
                    "senior_decision": analyst_decision,
                    "senior_notes": req.notes,
                    "senior_name": analyst_name,
                    "timestamp": datetime.now().isoformat()
                }
                reviews.append(new_rev)
            save_reviews_list(reviews)
            
            for txn in txns:
                if txn.get("id", txn.get("transaction_id")) == req.transaction_id:
                    txn["review_status"] = status_str
                    txn["reviewed_by"] = analyst_name
                    txn["date_of_review"] = datetime.now().isoformat()
                    break
            save_transactions(txns)
            
        logger.info(f"Senior override/review logged for txn {req.transaction_id} by {analyst_name}")
        
    return {"status": "success"}


