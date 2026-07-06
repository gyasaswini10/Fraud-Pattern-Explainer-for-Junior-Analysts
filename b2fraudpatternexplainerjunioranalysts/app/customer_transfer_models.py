from pydantic import BaseModel

class TransferRequest(BaseModel):
    sender_account_number: str
    beneficiary_account_number: str
    transaction_amount: float
    payment_type: str
    remarks: str

class TransferResponse(BaseModel):
    status: str
    transaction_id: str
    message: str
