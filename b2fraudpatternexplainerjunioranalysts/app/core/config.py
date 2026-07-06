import os
from dotenv import load_dotenv
from supabase import create_client, Client
import logging

logger = logging.getLogger(__name__)

class Settings:
    def __init__(self):
        load_dotenv("app/secrets/.env")
        self.SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
        self.SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")
        self.SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
        self.HF_TOKEN: str = os.getenv("HF_TOKEN", "")
        self.HF_TOKENS: str = os.getenv("HF_TOKENS", "")
        self.MODEL_ID: str = os.getenv("MODEL_ID", "meta-llama/Meta-Llama-3-8B-Instruct")
        self.MAX_TOKENS: int = int(os.getenv("MAX_TOKENS", "512"))
        self.TEMPERATURE: float = float(os.getenv("TEMPERATURE", "0.1"))
        self.LARGE_TRANSFER_THRESHOLD: int = 20000
        self.MEDIUM_RISK_THRESHOLD: int = 40
        self.HIGH_RISK_THRESHOLD: int = 70

settings = Settings()

def get_supabase_client() -> Client:
    if settings.SUPABASE_URL and settings.SUPABASE_KEY:
        try:
            return create_client(settings.SUPABASE_URL, settings.SUPABASE_KEY)
        except Exception as e:
            logger.error(f"Error initializing Supabase: {e}")
    return None

supabase_client = get_supabase_client()
