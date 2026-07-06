from fastapi import APIRouter
from app.api.endpoints import auth, transactions, chat, system, reviews, frontend, assignment
from app.customer_api import router as customer_router
from app.customer_transfer_api import router as customer_transfer_router

api_router = APIRouter()

api_router.include_router(auth.router)
api_router.include_router(transactions.router, prefix="/api")
api_router.include_router(chat.router)
api_router.include_router(system.router)
api_router.include_router(reviews.router)
api_router.include_router(frontend.router)
api_router.include_router(assignment.router)
api_router.include_router(customer_router)
api_router.include_router(customer_transfer_router)

