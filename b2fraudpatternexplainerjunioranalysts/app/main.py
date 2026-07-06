import logging
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.api.router import api_router
from app.customer_service import sync_customers
from app.core.config import supabase_client
from app.transaction_service import get_transactions, save_transactions

# Setup Logger
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("FraudReasoner")

app = FastAPI(title="FraudReasoner API", description="Production-ready refactor")

# Enable CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Startup event for customer database initialization and synchronization
@app.on_event("startup")
def startup_populate():
    try:
        sync_customers()
    except Exception as e:
        logger.error(f"Startup customer synchronization failed: {e}")

# Include the main API router (handles all modular endpoints and customer portal endpoints)
app.include_router(api_router)

# Mount static files (MUST BE AFTER ROUTES)
app.mount("/", StaticFiles(directory="app/static", html=True), name="static")
