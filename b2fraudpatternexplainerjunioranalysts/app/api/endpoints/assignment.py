from fastapi import APIRouter
from pydantic import BaseModel
import os
import logging
from app.core.config import supabase_client

logger = logging.getLogger(__name__)
router = APIRouter()

class AssignmentRequest(BaseModel):
    pattern: str

@router.post("/api/assignment/trigger")
async def trigger_assignment(req: AssignmentRequest):
    if not supabase_client: return {"error": "No DB"}
    table_name = os.getenv("SUPABASE_TABLE", "DataSet")
    
    # 1. Find all unassigned transactions for this pattern
    # For this simulation, we'll find PENDING_TRIAGE transactions
    # But since PENDING_TRIAGE might not exist in the old dataset, we'll just pick 'Under Review' where reviewed_by is null
    
    # Supabase Python client currently doesn't support complex IS NULL easily in all versions,
    # so we just select the ones matching the pattern and limit to 10 for the simulation update
    res = supabase_client.table(table_name).select("transaction_id").eq("primary_flag", req.pattern).execute()
    
    # 2. Pick the best analyst based on pattern expertise
    analyst_name = "Junior Analyst (Demo)"
    # We assign everything to the Demo Analyst so the user can easily test the end-to-end flow without juggling logins.
        
    # 3. Update the rows
    txn_ids = [t["transaction_id"] for t in res.data[:20]] # Assign up to 20 to avoid rate limits
    if not txn_ids:
        # Check if we have local transactions matching the pattern to assign
        from app.transaction_service import get_transactions
        txns = get_transactions()
        txn_ids = [t.get("transaction_id") or t.get("id") for t in txns if t.get("primary_flag") == req.pattern and not t.get("reviewed_by")][:20]
        if not txn_ids:
            return {"success": True, "message": f"No unassigned cases found for {req.pattern}"}
        
    # Update local cache
    from app.transaction_service import get_transactions, save_transactions
    txns = get_transactions()
    updated_local = False
    for t in txns:
        tid = t.get("id") or t.get("transaction_id")
        if tid in txn_ids:
            t["reviewed_by"] = analyst_name
            t["assigned_to"] = analyst_name
            t["review_status"] = "Under Review"
            t["case_status"] = "OPEN"
            updated_local = True
    if updated_local:
        save_transactions(txns)
        
    if supabase_client:
        for txn_id in txn_ids:
            try:
                supabase_client.table(table_name).update({
                    "reviewed_by": analyst_name,
                    "review_status": "Under Review"
                }).eq("transaction_id", txn_id).execute()
            except Exception as e:
                logger.error(f"Error updating assignment on Supabase for {txn_id}: {e}")
        
    return {"success": True, "message": f"Assigned {len(txn_ids)} {req.pattern} cases to {analyst_name}"}
