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
from app.core.json_db import get_users, save_user, save_audit_log, get_audit_logs

logger = logging.getLogger(__name__)

def mask_username(username: str) -> str:
    if not username:
        return username
    usr_str = str(username).strip()
    if "@" in usr_str:
        try:
            local, domain = usr_str.split("@", 1)
            if len(local) <= 2:
                return f"{'*' * len(local)}@{domain}"
            return f"{local[0]}{'*' * (len(local) - 2)}{local[-1]}@{domain}"
        except Exception:
            return usr_str
    else:
        if len(usr_str) <= 2:
            return "*" * len(usr_str)
        return f"{usr_str[0]}{'*' * (len(usr_str) - 2)}{usr_str[-1]}"

router = APIRouter()

@router.post("/api/auth/login", response_model=UserSessionResponse)
async def login(req: UserLoginRequest):
    users = get_users()
    for u in users:
        if u["username"] == req.username and u["password"] == req.password:
            save_audit_log(u["username"], u["role"], "LOGIN")
            logger.info(f"User login successful: {mask_username(req.username)}")
            return UserSessionResponse(
                username=u["username"],
                fullname=u["fullname"],
                role=u["role"],
                token=f"token-{u['username']}-{datetime.now().microsecond}"
            )
    logger.warning(f"Failed login attempt for username: {mask_username(req.username)}")
    raise HTTPException(status_code=400, detail="Invalid username or password.")


@router.post("/api/auth/register")
async def register(req: UserRegisterRequest):
    users = get_users()
    for u in users:
        if u["username"] == req.username:
            logger.warning(f"Registration failed: username {mask_username(req.username)} already exists")
            raise HTTPException(status_code=400, detail="Username already exists.")
    
    new_user = {
        "username": req.username,
        "password": req.password,
        "role": req.role,
        "fullname": req.fullname,
        "created_at": datetime.now().isoformat()
    }
    save_user(new_user)
    logger.info(f"New user registered: {mask_username(req.username)} ({req.role})")
    return {"status": "success", "message": "Analyst profile registered."}


@router.post("/api/auth/logout")
async def logout(req: UserLogoutRequest):
    save_audit_log(req.username, req.role, "LOGOUT")
    logger.info(f"User logout successful: {mask_username(req.username)}")
    return {"status": "success"}


@router.get("/api/auth/audit-logs", response_model=List[AuditLogResponse])
async def get_audits():
    logs = get_audit_logs()
    # Sort by timestamp descending
    logs.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    return [AuditLogResponse(**l) for l in logs]


