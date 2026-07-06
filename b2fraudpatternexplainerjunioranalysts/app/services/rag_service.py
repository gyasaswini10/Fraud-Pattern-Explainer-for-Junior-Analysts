import os
import re
import json
import logging
from datetime import datetime
from typing import List, Dict, Any, Optional
from dotenv import load_dotenv

logger = logging.getLogger("FraudReasoner.RAGService")

# Load environment variables
load_dotenv("app/secrets/.env")

HF_TOKEN = os.getenv("HF_TOKEN")
tokens_env = os.getenv("HF_TOKENS")
HF_TOKENS = tokens_env.split(",") if tokens_env else ([HF_TOKEN] if HF_TOKEN else [])
HF_MODEL = os.getenv("MODEL_ID", "Qwen/Qwen2.5-Coder-7B-Instruct")
HF_TOKEN_INDEX = 0

logger.info(f"Selected model:\n{HF_MODEL}")

CREDITS_DEPLETED = False

# RAG & Inference config helpers
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

def call_groq(prompt: str, json_mode: bool = True):
    if not GROQ_API_KEY:
        logger.warning("GROQ_API_KEY not configured.")
        return None

    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": "llama-3.1-8b-instant",
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.1,
        "max_tokens": 2048
    }
    
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
        
    try:
        import httpx
        logger.info("[LLM] Trying Groq")
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code != 200:
                logger.warning(f"Groq API returned status {resp.status_code}: {resp.text}")
                return None
            
            data = resp.json()
            raw = data["choices"][0]["message"]["content"]
            logger.info("[LLM] Groq success")
            
            if json_mode:
                clean_raw = raw.strip()
                if clean_raw.startswith("```json"):
                    clean_raw = clean_raw[7:]
                if clean_raw.startswith("```"):
                    clean_raw = clean_raw[3:]
                if clean_raw.endswith("```"):
                    clean_raw = clean_raw[:-3]
                clean_raw = clean_raw.strip()
                
                try:
                    return json.loads(clean_raw)
                except json.JSONDecodeError:
                    m = re.search(r"\{[\s\S]*\}", clean_raw)
                    if m:
                        return json.loads(m.group())
                    else:
                        raise ValueError("No JSON object found in response")
            return raw.strip()
    except Exception as e:
        logger.warning(f"Groq API call failed: {e}")
        return None

def _call_hf_raw(prompt: str, json_mode: bool = True):
    global HF_TOKEN_INDEX, CREDITS_DEPLETED
    from huggingface_hub import InferenceClient
    
    if not HF_TOKENS:
        logger.warning("HF_TOKENS not configured.")
        return "NO_TOKENS"
        
    if CREDITS_DEPLETED:
        return "DEPLETED"

    candidates = [HF_MODEL]
    for m in [
        "Qwen/Qwen2.5-Coder-7B-Instruct",
        "meta-llama/Llama-3.1-8B-Instruct",
        "Qwen/Qwen2.5-Coder-3B-Instruct",
        "google/gemma-3-4b-it"
    ]:
        if m not in candidates:
            candidates.append(m)

    for model in candidates:
        attempts = 0
        while attempts < len(HF_TOKENS):
            token = HF_TOKENS[HF_TOKEN_INDEX]
            try:
                logger.info(f"Model call started for model: {model}")
                client = InferenceClient(token=token, timeout=4)
                messages = [{"role": "user", "content": prompt}]
                response = client.chat_completion(
                    messages=messages, 
                    model=model,
                    max_tokens=2048, 
                    temperature=0.1
                )
                raw = response.choices[0].message.content
                logger.info("Model response received")
                logger.info(f"Current model:\n{model}\n\nHF response: {raw}")
                
                if json_mode:
                    clean_raw = raw.strip()
                    if clean_raw.startswith("```json"):
                        clean_raw = clean_raw[7:]
                    if clean_raw.startswith("```"):
                        clean_raw = clean_raw[3:]
                    if clean_raw.endswith("```"):
                        clean_raw = clean_raw[:-3]
                    clean_raw = clean_raw.strip()
                    
                    try:
                        return json.loads(clean_raw)
                    except json.JSONDecodeError:
                        m = re.search(r"\{[\s\S]*\}", clean_raw)
                        if m:
                            return json.loads(m.group())
                        else:
                            raise ValueError("No JSON object found in response")
                return raw.strip()
            except Exception as e:
                logger.warning(f"Current model:\n{model}\n\nHF response: {e}")
                
                err_str = str(e).lower()
                if "402" in err_str or "payment required" in err_str or "depleted your monthly included credits" in err_str:
                    CREDITS_DEPLETED = True
                    return "DEPLETED"
                
                if "model_not_supported" in err_str or "not supported" in err_str or "not found" in err_str:
                    logger.warning(f"Model {model} is not supported on HF Router. Falling back to the next model.")
                    break  # Break out of token loop to try next model candidate
                
                HF_TOKEN_INDEX = (HF_TOKEN_INDEX + 1) % len(HF_TOKENS)
                attempts += 1
                if attempts < len(HF_TOKENS):
                    logger.info(f"Rotating to next HF token (attempt {attempts+1}/{len(HF_TOKENS)}).")
    
    return "FAILED"

def call_hf(prompt: str, json_mode: bool = True):
    logger.info("[LLM] Trying Hugging Face")
    res = _call_hf_raw(prompt, json_mode)
    
    if res == "DEPLETED":
        logger.info("[LLM] HF credits exhausted")
        logger.info("[LLM] Switching to Groq")
        groq_res = call_groq(prompt, json_mode)
        if groq_res is not None:
            return groq_res
        logger.info("[LLM] Groq failed")
        logger.info("[LLM] Using rule-based fallback")
        return None
        
    elif res == "NO_TOKENS" or res == "FAILED":
        logger.info("[LLM] Switching to Groq")
        groq_res = call_groq(prompt, json_mode)
        if groq_res is not None:
            return groq_res
        logger.info("[LLM] Groq failed")
        logger.info("[LLM] Using rule-based fallback")
        return None
        
    else:
        return res

_FEATURE_PLAIN_ENGLISH = {
    'velocity_24h':          "made {val:.1f} transactions in the last 24 hours (unusually high — fraudsters move fast)",
    'velocity_6h':           "made {val:.1f} transactions in the last 6 hours (sudden burst suggests automated fraud)",
    'velocity_4w':           "made {val:.1f} transactions in the last 4 weeks (high frequency increases risk)",
    'bank_months_count':     "account is only {val} months old (new accounts are disproportionately used in fraud)",
    'credit_risk_score':     "has a credit risk score of {val} out of 1000 (higher = worse creditworthiness)",
    'transaction_amount':    "transaction amount of \u20b9{val:,.2f} is unusually large for this profile",
    'name_email_similarity': "name-to-email similarity score is only {val:.2f}/1.0 (low score suggests a fake or stolen identity)",
    'zip_count_4w':          "the same ZIP code was used {val} times in 4 weeks (possible card testing pattern)",
    'proposed_credit_limit': "proposed credit limit of \u20b9{val:,.0f} is disproportionate to declared income",
    'credit_utilization_ratio': "credit utilization is {pct:.0%} (very high utilization signals financial stress)",
    'session_length_in_minutes': "session lasted only {val:.1f} minutes (very short sessions suggest bots or attackers)",
    'device_fraud_count':    "this device has been involved in {val} prior fraud cases",
    'num_credit_inquiries':  "there were {val} credit inquiries recently (multiple inquiries signal desperation for credit)",
    'foreign_request':       "the request originated from a foreign IP address (geolocation mismatch)",
    'ip_country_mismatch':   "the IP country does not match the registered customer profile",
    'failed_logins':         "there were {val} failed login attempts before this transaction",
    'num_bank_accounts':     "has {val} bank accounts associated",
    'num_credit_cards':      "has {val} credit cards active",
    'device_age':            "device is only {val} days old (new devices are statistically higher risk)",
    'device_age_days':       "device is only {val} days old (new devices are statistically higher risk)",
    'name_email_sim':        "name-to-email similarity score is only {val:.2f}/1.0 (low score suggests a fake or stolen identity)",
    'risk_score':            "overall algorithmic risk score is {val:.0f}/100",
    'similarity_rate':       "transaction pattern is {val:.0f}% similar to known fraud cases",
    'customer_age':          "customer is {val:.0f} years old",
    'income':                "declared income is \u20b9{val:,.0f}",
    'has_other_cards':       "has {val:.0f} other cards linked",
    'balance_before_txn':    "balance before transaction was \u20b9{val:,.2f}",
    'balance_after_txn':     "balance after transaction is \u20b9{val:,.2f}",
}

def _plain_english_feature(feat_name: str, feat_weight: float, txn: dict) -> str:
    """Return a junior-analyst-friendly explanation of a single SHAP feature."""
    weight_pct = int(feat_weight * 100)
    
    norm_feat = feat_name.lower().replace(" ", "_")
    if norm_feat == "ip_mismatch":
        norm_feat = "ip_country_mismatch"
    if norm_feat == "name_email_sim":
        norm_feat = "name_email_similarity"
    if norm_feat == "device_age":
        norm_feat = "device_age_days"
        
    val = txn.get(norm_feat, txn.get(feat_name, 0))
    try:
        val = float(val)
    except (TypeError, ValueError):
        if isinstance(val, str) and val.lower() in ("yes", "true", "1"):
            val = 1.0
        else:
            val = 0.0

    template = _FEATURE_PLAIN_ENGLISH.get(norm_feat, _FEATURE_PLAIN_ENGLISH.get(feat_name))
    if template:
        try:
            explanation = template.format(val=val, pct=val)
        except (KeyError, ValueError):
            explanation = template.split('(')[0].strip()
    else:
        explanation = f"{feat_name.replace('_', ' ')} is a significant risk signal (value: {val})"

    clean_title = feat_name.replace('_', ' ').title()
    if explanation:
        explanation = explanation[0].upper() + explanation[1:]
        
    return f"\u2022 <strong>{clean_title} ({weight_pct}% impact):</strong> {explanation}."

_SUSPICIOUS_PATTERN_KNOWLEDGE = """
KNOWN FRAUD PATTERNS IN PAYMENTS:
1. VELOCITY SPIKE: A sudden burst of transactions (e.g. 5+ in 6 hours vs 2 per week) suggests
   automated fraud bots or account takeover — fraudsters move fast before detection.
2. GEOLOCATION MISMATCH: Request IP originates from a country different from the registered
   customer profile. Combined with a foreign_request flag, this is a top fraud indicator.
3. NEW DEVICE + SHORT SESSION: Device age under 30 days with a session under 2 minutes suggests
   a bot or attacker who gained credentials and quickly initiated a transfer.
4. EMAIL IDENTITY MISMATCH: Free email (gmail/yahoo) combined with low name-email similarity
   score (<0.3) means the account email likely doesn't match the customer's real identity.
5. NO VALID PHONE: Both home and mobile phone invalid means the customer cannot be contacted
   for verification — a tactic used to block OTP/callback verification.
6. ADDRESS INSTABILITY: Current address under 3 months, combined with frequent previous
   address changes, indicates identity farming — using temporary addresses to bypass checks.
7. LARGE VALUE TRANSFER: Amounts over $5,000–$10,000 with a new or unverified device are
   strongly correlated with fraud — attackers maximise the stolen amount in a single transfer.
8. DOB EMAIL FARMING: Multiple distinct emails tied to the same date of birth in 4 weeks
   indicates one person is creating many fake accounts with the same DOB.
9. MULTI-DEVICE EMAILS: More than 2 distinct emails originating from the same device in 8 weeks
   suggests the device is being used to operate multiple synthetic identities.
10. CREDIT LIMIT vs INCOME MISMATCH: A very high proposed credit limit relative to declared
    income suggests inflated application fraud — applicant intends to default or cash out.
"""

class TransactionRAGEngine:
    def __init__(self):
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
        from app.transaction_service import get_transactions
        from app.core.json_db import get_reviews
        
        self.cosine_similarity = cosine_similarity
        logger.info("Building RAG corpus for transactions...")
        self.docs = []
        try:
            self.docs = self._build_docs(get_transactions(), get_reviews())
        except Exception as e:
            logger.error(f"Failed to build RAG docs: {e}")
            
        if not self.docs:
            self.vectorizer = None
            return
            
        self.vectorizer = TfidfVectorizer(max_features=512, stop_words='english')
        self.doc_vectors = self.vectorizer.fit_transform(self.docs)
        logger.info(f"TF-IDF vectors built: {self.doc_vectors.shape}")

    def _build_docs(self, txns, reviews):
        docs = []
        for r in txns:
            amount = float(r.get('amount', 0))
            income = float(r.get('income', 0))
            bal_before = float(r.get('balance_before_txn', 0))
            bal_after = float(r.get('balance_after_txn', 0))
            balance_drained = bal_before - bal_after
            credit_util = float(r.get('credit_utilization_ratio', 0))
            doc = (
                f"TXN_{r.get('id')}: {r.get('customer_name')}, age {r.get('customer_age')}, "
                f"{r.get('occupation')}, income \u20b9{income:,.0f}, {r.get('account_holder_type')} account. "
                f"Payment: {r.get('type')}, Amount: \u20b9{amount:,.2f}. "
                f"Balance: \u20b9{bal_before:,.0f} \u2192 \u20b9{bal_after:,.0f} (drained \u20b9{balance_drained:,.0f}). "
                f"Risk: {r.get('risk_score')}/100. Credit risk score: {r.get('credit_risk_score')}. "
                f"Flag: {r.get('primary_flag')}. "
                f"Device: {r.get('device_os')}, {r.get('device_age_days')} days old, "
                f"device fraud count: {r.get('device_fraud_count')}. "
                f"Foreign request: {'Yes' if r.get('foreign_request') else 'No'}. "
                f"IP mismatch: {r.get('ip_country_mismatch')}. "
                f"Failed logins: {r.get('failed_logins')}. "
                f"Velocity: {r.get('velocity_6h')} txns/6h, {r.get('velocity_24h')} txns/24h, {r.get('velocity_4w')} txns/4w. "
                f"Name-email similarity: {r.get('name_email_similarity')}. "
                f"Bank account age: {r.get('bank_months_count')} months. "
                f"Proposed credit limit: \u20b9{float(r.get('proposed_credit_limit', 0)):,.0f}. "
                f"Credit utilization: {credit_util:.0%}. "
                f"Session: {r.get('session_length_in_minutes')} min. "
                f"Payment behaviour: {r.get('payment_behaviour')}. "
                f"Bank Accounts: {r.get('num_bank_accounts')}. "
                f"Credit Cards: {r.get('num_credit_cards')}. "
                f"Credit Inquiries: {r.get('num_credit_inquiries')}. "
                f"Similarity rate: {r.get('similarity_rate')}%. "
                f"IS_FRAUD: {r.get('is_fraud')}. Review: {r.get('review_status')}."
            )
            docs.append(doc)

        for rev in reviews:
            docs.append(
                f"ANALYST_DECISION for TXN_{rev.get('transaction_id')} ({rev.get('customer_name')}, "
                f"\u20b9{float(rev.get('amount', 0)):,.2f}): "
                f"Junior analyst '{rev.get('analyst_name')}' recommended {rev.get('decision')} "
                f"with justification: '{rev.get('notes')}'. "
                f"Senior analyst '{rev.get('senior_name')}' final decision: {rev.get('senior_decision', 'Pending')}. "
                f"Notes: '{rev.get('senior_notes', 'N/A')}'. Status: {rev.get('status')}."
            )
        return docs

    def retrieve(self, query: str, k: int = 8) -> str:
        if not self.vectorizer or not self.docs:
            return "No historical transaction data available for RAG."
        
        query_vec = self.vectorizer.transform([query])
        similarities = self.cosine_similarity(query_vec, self.doc_vectors).flatten()
        import numpy as np
        indices = np.argsort(similarities)[::-1][:k]
        
        retrieved = []
        for i in indices:
            if similarities[i] > 0.01:
                match_pct = int(similarities[i] * 100)
                retrieved.append(f"[{match_pct}% Match] {self.docs[i]}")
                
        if not retrieved:
            return "No closely similar historical transactions found in the database."
            
        return "\n\n".join(retrieved)

rag_engine = TransactionRAGEngine()
