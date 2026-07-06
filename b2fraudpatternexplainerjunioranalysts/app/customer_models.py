from pydantic import BaseModel
from typing import List, Optional

class CustomerLoginRequest(BaseModel):
    email: str
    password: str

class CustomerResponse(BaseModel):
    customer_id: str
    customer_name: str
    email: str
    account_number: str
    phone_number: str
    balance: float

class CustomerSessionResponse(BaseModel):
    customer: CustomerResponse

class CustomerTransactionResponse(BaseModel):
    transaction_id: str
    from_account_number: str
    to_account_number: str
    transaction_amount: float
    transaction_time: str
    payment_type: str
    status: str
    direction: str  # "OUTGOING" or "INCOMING"
    partner_account_number: str
    transaction_direction: Optional[str] = "DEBIT"
    beneficiary_name: Optional[str] = ""
