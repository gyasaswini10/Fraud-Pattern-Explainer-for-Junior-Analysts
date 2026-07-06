from fastapi import APIRouter, HTTPException, Header, Query
from typing import List, Optional, Dict
from app.customer_models import (
    CustomerLoginRequest,
    CustomerResponse,
    CustomerSessionResponse,
    CustomerTransactionResponse
)
from app.customer_service import (
    authenticate_customer,
    get_customers,
    fetch_transactions_for_customer
)

router = APIRouter(prefix="/api/customer", tags=["Customer Portal"])

@router.get("/name_mapping", response_model=Dict[str, str])
async def get_name_mapping():
    customers = get_customers()
    return {c["account_number"]: c["customer_name"] for c in customers}

@router.post("/login", response_model=CustomerSessionResponse)
async def login(req: CustomerLoginRequest):
    cust = authenticate_customer(req.email, req.password)
    if not cust:
        raise HTTPException(status_code=400, detail="Invalid customer email or password.")
    
    return CustomerSessionResponse(
        customer=CustomerResponse(
            customer_id=cust["customer_id"],
            customer_name=cust["customer_name"],
            email=cust["email"],
            account_number=cust["account_number"],
            phone_number=cust["phone_number"],
            balance=cust["balance"]
        )
    )

@router.get("/profile", response_model=CustomerResponse)
async def get_profile(
    email: Optional[str] = Query(None),
    x_customer_email: Optional[str] = Header(None)
):
    target_email = email or x_customer_email
    if not target_email:
        raise HTTPException(status_code=400, detail="Missing customer identification email.")
    
    customers = get_customers()
    target_email_clean = target_email.strip().lower()
    
    for c in customers:
        if c["email"].lower() == target_email_clean:
            return CustomerResponse(
                customer_id=c["customer_id"],
                customer_name=c["customer_name"],
                email=c["email"],
                account_number=c["account_number"],
                phone_number=c["phone_number"],
                balance=c["balance"]
            )
            
    raise HTTPException(status_code=404, detail="Customer profile not found.")

@router.get("/transactions", response_model=List[CustomerTransactionResponse])
async def get_transactions(
    email: Optional[str] = Query(None),
    x_customer_email: Optional[str] = Header(None)
):
    target_email = email or x_customer_email
    if not target_email:
        raise HTTPException(status_code=400, detail="Missing customer identification email.")
        
    customers = get_customers()
    target_email_clean = target_email.strip().lower()
    
    customer = None
    for c in customers:
        if c["email"].lower() == target_email_clean:
            customer = c
            break
            
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found.")
        
    account_number = customer["account_number"]
    raw_txns = fetch_transactions_for_customer(account_number)
    
    parsed = []
    for t in raw_txns:
        from_acc = str(t.get("from_account_number", "")).strip()
        to_acc = str(t.get("to_account_number", "")).strip()
        
        # Calculate PhonePe-style parameters
        if from_acc == account_number:
            direction = "OUTGOING"
            partner = to_acc
            txn_direction = "DEBIT"
        else:
            direction = "INCOMING"
            partner = from_acc
            txn_direction = "CREDIT"
            
        # Determine customer-facing status dynamically
        raw_status = t.get("status")
        if raw_status:
            raw_status_upper = str(raw_status).upper().replace(" ", "_")
            if raw_status_upper in ("APPROVED_FOR_BANK_OPS", "ESCALATED_TO_BANK_OPS"):
                raw_status = "Under Review"
            elif raw_status_upper == "ACCOUNT_FROZEN":
                raw_status = "Account Frozen"
            elif raw_status_upper == "SAR_FILED":
                raw_status = "Regulatory Review"
            elif raw_status_upper == "KYC_REVIEW":
                raw_status = "KYC Verification Required"
            elif raw_status_upper == "RESOLVED":
                raw_status = "Transaction Approved"
            else:
                raw_status = str(raw_status)
        else:
            rev_status = str(t.get("review_status", "")).strip().upper().replace(" ", "_")
            if rev_status in ("APPROVED_FOR_BANK_OPS", "ESCALATED_TO_BANK_OPS"):
                raw_status = "Under Review"
            elif rev_status == "ACCOUNT_FROZEN":
                raw_status = "Account Frozen"
            elif rev_status == "SAR_FILED":
                raw_status = "Regulatory Review"
            elif rev_status == "KYC_REVIEW":
                raw_status = "KYC Verification Required"
            elif rev_status == "RESOLVED":
                raw_status = "Transaction Approved"
            elif rev_status in ("PENDING_TRIAGE", "PENDING"):
                raw_status = "PROCESSING"
            elif "REVIEW" in rev_status or rev_status == "ESCALATED":
                raw_status = "UNDER_REVIEW"
            elif rev_status in ("HELD", "REJECTED", "FRAUD"):
                raw_status = "HELD"
            else:
                raw_status = "COMPLETED"
                
        # Resolve beneficiary name
        b_name = t.get("beneficiary_name", "")
        if not b_name:
            if direction == "OUTGOING":
                # Find customer name by to_acc
                benef_cust = next((c for c in customers if c["account_number"] == to_acc), None)
                if benef_cust:
                    b_name = benef_cust["customer_name"]
                else:
                    # Scan historical transaction history
                    for old_t in raw_txns:
                        if str(old_t.get("to_account_number", "")).strip() == to_acc and old_t.get("beneficiary_name"):
                            b_name = old_t["beneficiary_name"]
                            break
                    if not b_name:
                        b_name = "Unknown Beneficiary"
            else:
                # We are receiving money, so we are the beneficiary
                b_name = customer["customer_name"]

        transaction_id = str(t.get("transaction_id", t.get("id", "")))
        status = t.get("status")
        review_status = t.get("review_status")
        import logging
        logging.getLogger(__name__).debug(
            f"CUSTOMER STATUS: {transaction_id} {status} {review_status}"
        )

        parsed.append(CustomerTransactionResponse(
            transaction_id=transaction_id,
            from_account_number=from_acc,
            to_account_number=to_acc,
            transaction_amount=float(t.get("transaction_amount", t.get("amount", 0.0))),
            transaction_time=str(t.get("transaction_time", "")),
            payment_type=str(t.get("payment_type", t.get("type", "Transfer"))),
            status=raw_status,
            direction=direction,
            partner_account_number=partner,
            transaction_direction=txn_direction,
            beneficiary_name=b_name
        ))
        
    # Sort transactions by transaction_time descending
    from app.customer_service import parse_txn_time
    parsed.sort(key=lambda x: parse_txn_time(x.transaction_time), reverse=True)
    
    return parsed
