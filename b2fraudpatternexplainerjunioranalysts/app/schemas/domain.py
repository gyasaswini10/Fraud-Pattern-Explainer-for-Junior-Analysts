from pydantic import BaseModel
from typing import List, Optional, Dict, Any

class UserSessionResponse(BaseModel):
    status: Optional[str] = "success"
    token: Optional[str] = None
    role: Optional[str] = None
    message: Optional[str] = None
    username: Optional[str] = None
    fullname: Optional[str] = None

class AuditLogResponse(BaseModel):
    id: Optional[str] = None
    transaction_id: Optional[str] = None
    action: str
    actor_id: Optional[str] = None
    username: Optional[str] = None
    role: Optional[str] = None
    timestamp: str
    notes: Optional[str] = None

class TransactionResponse(BaseModel):
    transaction_id: str
    review_status: str
    reviewed_by: str
    date_of_review: Optional[str] = None
    customer_name: str
    amount: float
    type: str
    device_age_days: int
    failed_logins: int
    ip_country_mismatch: str
    risk_score: int
    primary_flag: str
    feature_importances: Dict[str, float]
    similarity_rate: int
    is_fraud: int
    transaction_time: str
    customer_age: Optional[int] = 0
    income: Optional[float] = 0.0
    account_holder_type: Optional[str] = "Standard"
    employment_status: Optional[str] = "Unknown"
    housing_status: Optional[str] = "Unknown"
    credit_risk_score: Optional[int] = 0
    foreign_request: Optional[int] = 0
    device_os: Optional[str] = "Unknown"
    device_fraud_count: Optional[int] = 0
    velocity_6h: Optional[float] = 0.0
    velocity_24h: Optional[float] = 0.0
    velocity_4w: Optional[float] = 0.0
    name_email_similarity: Optional[float] = 0.0
    zip_count_4w: Optional[int] = 0
    bank_months_count: Optional[int] = 0
    has_other_cards: Optional[int] = 0
    proposed_credit_limit: Optional[float] = 0.0
    session_length_in_minutes: Optional[float] = 0.0
    balance_before_txn: Optional[float] = 0.0
    balance_after_txn: Optional[float] = 0.0
    occupation: Optional[str] = "Unknown"
    num_bank_accounts: Optional[int] = 0
    num_credit_cards: Optional[int] = 0
    num_credit_inquiries: Optional[int] = 0
    payment_behaviour: Optional[str] = "Unknown"
    credit_utilization_ratio: Optional[float] = 0.0
    assigned_to: Optional[str] = ""
    assigned_by: Optional[str] = ""
    review_notes: Optional[str] = ""
    decision: Optional[str] = ""
    analyst_id: Optional[str] = ""
    escalation_level: Optional[str] = ""
    case_status: Optional[str] = "OPEN"

class KeyRiskDriver(BaseModel):
    factor: str
    weight: str
    explanation: str

class ExplainResponse(BaseModel):
    executive_summary: str
    similar_case_context: str
    key_risk_drivers: List[KeyRiskDriver]
    analyst_checklist: List[str]

class ChatResponse(BaseModel):
    status: Optional[str] = "success"
    response: str

class ReviewResponse(BaseModel):
    transaction_id: str
    customer_name: str
    amount: float
    decision: str
    notes: str
    analyst_name: str
    analyst_role: str
    status: str
    senior_decision: Optional[str] = None
    senior_notes: Optional[str] = None
    senior_name: Optional[str] = None
    timestamp: str

class SystemRulesResponse(BaseModel):
    min_risk_score_escalation: int
    max_failed_logins_allowed: int
    mismatch_geolocation_flag: str
    amount_threshold: float

class ProductivityItem(BaseModel):
    analyst: str
    count: int

class MetricResponse(BaseModel):
    total_reviews: int
    active_juniors: int
    pending_reviews: int
    escalated_cases: int
    trends: Dict[str, int]
    productivity: List[ProductivityItem]

class DisputeRequest(BaseModel):
    transaction_id: str
    reason: str
    description: str

class TransactionActionRequest(BaseModel):
    transaction_id: str
    action: str
    notes: str = ""
    actor_role: str = "system"

class CreateTransactionRequest(BaseModel):
    amount: float
    customer_name: str = "Alice Johnson"
    type: str = "Wire"

class ChatRequest(BaseModel):
    transaction_id: str
    message: str
    role: Optional[str] = "junior"
    history: Optional[List[Dict[str, Any]]] = []

class UserLoginRequest(BaseModel):
    username: str
    password: str

class UserRegisterRequest(BaseModel):
    username: str
    password: str
    fullname: Optional[str] = ""
    role: str

class UserLogoutRequest(BaseModel):
    username: str
    role: Optional[str] = ""

class ReviewCreateRequest(BaseModel):
    transaction_id: str
    decision: Optional[str] = ""
    notes: str
    reviewer_id: Optional[str] = ""
    analyst_decision: Optional[str] = ""
    analyst_name: Optional[str] = ""
    analyst_role: Optional[str] = ""

class RuleUpdateRequest(BaseModel):
    min_risk_score_escalation: int
    max_failed_logins_allowed: int
    mismatch_geolocation_flag: str
    amount_threshold: float

