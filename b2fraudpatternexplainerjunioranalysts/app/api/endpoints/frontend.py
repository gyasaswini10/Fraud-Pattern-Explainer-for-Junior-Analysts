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
router = APIRouter()

# Get the path to the app directory
parent_dir_path = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))

@router.get("/", response_class=FileResponse)
async def read_index():
    logger.info("Serving index.html")
    return FileResponse(os.path.join(parent_dir_path, 'static', 'index.html'))


@router.get("/customer", response_class=FileResponse)
async def read_customer_portal():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'customer.html'))



@router.get("/style.css")
async def read_style():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'style.css'))


@router.get("/app.js")
async def read_js():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'app.js'))


@router.get("/dashboard")
async def read_dashboard():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'fraud_signal_dashboard.html'))


@router.get("/banking-operations")
async def read_banking_operations():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'banking_operations_portal.html'))


@router.get("/images/{image_path:path}")
async def read_image(image_path: str):
    return FileResponse(os.path.join(parent_dir_path, 'static', 'images', image_path))


