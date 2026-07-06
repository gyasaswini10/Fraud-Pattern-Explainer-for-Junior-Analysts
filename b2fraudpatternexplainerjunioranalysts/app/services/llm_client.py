import os
import httpx
from dotenv import load_dotenv

load_dotenv("app/secrets/.env")

HF_TOKEN = os.getenv("HF_TOKEN")
MODEL_ID = os.getenv("MODEL_ID", "meta-llama/Meta-Llama-3-8B-Instruct")
HF_API_URL = f"https://api-inference.huggingface.co/models/{MODEL_ID}"

SYSTEM_PROMPT = """You are an expert fraud analyst explainer.
Your job is to translate complex machine learning SHAP values into a plain-English, non-technical paragraph.
The explanation is for a human fraud investigator who needs to quickly understand why a transaction was flagged.

Rules:
1. Speak in a confident, direct, professional tone.
2. Only mention the features provided. Do not invent reasons.
3. Keep it to a single, concise paragraph (2-3 sentences max).
4. Do not mention "SHAP", "machine learning", or "XGBoost". Just explain the behavioral anomaly.
"""

CHAT_RESTRICTION_PROMPT = """You are a highly restricted AI assistant embedded in a banking fraud investigation portal.
You have been provided with the strict context of a SINGLE transaction.
Your ONLY job is to answer the analyst's questions about this specific transaction based on the provided context.

CRITICAL RULES:
1. You MUST refuse to answer any questions that are not related to this transaction or fraud investigation in general. If asked about the weather, sports, coding, or anything else, reply: "I am restricted to answering questions about this specific transaction."
2. Do not invent data. If the context doesn't contain the answer, say so.
3. Keep your answers brief and highly professional.

CONTEXT FOR THIS TRANSACTION:
"""

def build_prompt(amount: float, type: str, shap_features: dict) -> str:
    prompt = f"Explain why this ${amount} {type} transaction was flagged based on these top driving factors:\n\n"
    for feature, impact in shap_features.items():
        direction = "increased risk" if impact > 0 else "decreased risk"
        prompt += f"- {feature}: {direction} (weight: {abs(impact):.2f})\n"
    return prompt

async def generate_explanation(amount: float, type: str, shap_features: dict) -> str:
    if not HF_TOKEN:
        return "Warning: HuggingFace Token not configured. Could not generate explanation."
        
    user_prompt = build_prompt(amount, type, shap_features)
    formatted_prompt = f"<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n{SYSTEM_PROMPT}<|eot_id|><|start_header_id|>user<|end_header_id|>\n\n{user_prompt}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n"

    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                HF_API_URL,
                headers={"Authorization": f"Bearer {HF_TOKEN}"},
                json={
                    "inputs": formatted_prompt,
                    "parameters": {"max_new_tokens": 150, "temperature": 0.1, "return_full_text": False}
                },
                timeout=30.0
            )
        if response.status_code == 200:
            result = response.json()
            if isinstance(result, list) and len(result) > 0:
                return result[0].get("generated_text", "").strip()
        return f"Explanation service unavailable. API returned {response.status_code}"
    except Exception as e:
        return f"Error contacting explanation service: {e}"

async def chat_with_context(message: str, txn_context: dict) -> str:
    if not HF_TOKEN:
        return "Warning: HuggingFace Token not configured."
        
    context_str = f"Transaction Amount: ${txn_context.get('amount', 'Unknown')}\n"
    context_str += f"Method: {txn_context.get('type', 'Unknown')}\n"
    context_str += f"Risk Score: {txn_context.get('risk_score', 'Unknown')}/100\n"
    context_str += f"Key Risk Factors (SHAP):\n"
    
    shap_feats = txn_context.get("shap_top_features", {})
    if shap_feats:
        for f, v in shap_feats.items():
            context_str += f"- {f}: {v}\n"
    else:
        context_str += "None available.\n"
        
    system_text = CHAT_RESTRICTION_PROMPT + context_str
    
    formatted_prompt = f"<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n{system_text}<|eot_id|><|start_header_id|>user<|end_header_id|>\n\n{message}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n"

    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                HF_API_URL,
                headers={"Authorization": f"Bearer {HF_TOKEN}"},
                json={
                    "inputs": formatted_prompt,
                    "parameters": {"max_new_tokens": 200, "temperature": 0.1, "return_full_text": False}
                },
                timeout=30.0
            )
        if response.status_code == 200:
            result = response.json()
            if isinstance(result, list) and len(result) > 0:
                return result[0].get("generated_text", "").strip()
        return f"API returned {response.status_code}"
    except Exception as e:
        return f"Error: {e}"
