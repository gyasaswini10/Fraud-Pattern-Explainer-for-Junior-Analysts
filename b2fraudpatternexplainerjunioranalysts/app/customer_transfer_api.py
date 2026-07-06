from fastapi import APIRouter, HTTPException
from app.customer_transfer_models import TransferRequest, TransferResponse
from app.customer_transfer_service import process_transfer

router = APIRouter(prefix="/api/customer", tags=["Customer Portal - Transfer"])

@router.post("/transfer", response_model=TransferResponse)
async def transfer_money(req: TransferRequest):
    try:
        res = process_transfer(req)
        return TransferResponse(**res)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transfer processing failed: {str(e)}")
