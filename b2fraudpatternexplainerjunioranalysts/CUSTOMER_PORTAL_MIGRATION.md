# Customer Portal Migration Package & Compatibility Report

This document outlines the Customer Portal system implemented within the FraudReasoner application. It identifies all new and modified files, lists their purpose, specifies their dependencies, details the schemas and APIs, and provides a clear compatibility report for integrating this work.

---

## 1. Migration Package Overview

The Customer Portal enables bank customers to:
1. **Authenticate securely** via a simplified email-based login system.
2. **View profile information** including current balances, account numbers, and contact details.
3. **Browse transaction history** in a user-friendly layout showing directions (Incoming/Outgoing) and status (Processing, Under Review, Held, Completed).
4. **Transfer money** to other customer accounts, dynamically triggering balance updates, logging the transaction, running it through the machine learning risk-scoring pipeline, and syncing changes with Supabase and local databases.

---

## 2. File List & Groupings

### Group 1: New Files Created
The following files were created to support the core customer portal logic and schemas:
1. **Models / Schemas**:
   - [app/customer_models.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/customer_models.py): Contains Pydantic models for authentication, profile response, session representation, and transaction lists.
   - [app/customer_transfer_models.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/customer_transfer_models.py): Contains Pydantic models for initiating transfers and handling their responses.
2. **APIs**:
   - [app/customer_api.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/customer_api.py): Endpoint routing for login, profiles, and transactions.
   - [app/customer_transfer_api.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/customer_transfer_api.py): Endpoint routing for money transfers.
3. **Services**:
   - [app/customer_service.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/customer_service.py): Backend actions for syncing customers from historical data, authenticating, and fetching history.
   - [app/customer_transfer_service.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/customer_transfer_service.py): Business logic for balance adjustment, ML risk inference, and storing transfer data.
   - [app/transaction_service.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/transaction_service.py): Generalized interface for transaction ingestion, Supabase querying, local json caching, and ML model inference.
4. **Assets**:
   - [app/static/customer.html](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/static/customer.html): Webpage markup for customer dashboard and credentials selector.
   - [app/static/customer.css](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/static/customer.css): Custom CSS styles matching the primary visual design.
   - [app/static/customer.js](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/static/customer.js): JavaScript controller managing forms, navigation panes, and API requests.

### Group 2: Existing Files Modified
1. [app/main.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/main.py):
   - Integrated `customer_router` and `customer_transfer_router`.
   - Exposed paths to serve `customer.html`, `customer.css`, and `customer.js`.
   - Added startup initialization event mapping to `sync_customers`.
   - Refactored `get_transactions` and `save_transactions` to route through `app/transaction_service.py`.
   - Mapped new database/workflow keys in transaction response parsing.
2. [app/models.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/models.py):
   - Extended `TransactionResponse` with workflow/case-management fields.
3. [app/tests/test_main.py](file:///c:/Users/Bhanuteja/b2fraudpatternexplainerjunioranalysts-1/app/tests/test_main.py):
   - Created comprehensive integration test suite `test_customer_portal` to validate synchronization, authentication, profile lookup, transactions retrieval, transfer executing, balance deductions, and invalid parameters.

---

## 3. Dependency Structure

The flow chart below illustrates the import and logical dependencies among the Customer Portal modules:

```mermaid
graph TD
    %% Main Entrypoint
    main["app/main.py"] --> |includes| api_cust["app/customer_api.py"]
    main --> |includes| api_trans["app/customer_transfer_api.py"]
    main --> |startup hook| serv_cust["app/customer_service.py"]
    main --> |delegates storage & model to| serv_trans["app/transaction_service.py"]

    %% Models Dependency
    api_cust --> |imports schemas| mod_cust["app/customer_models.py"]
    api_trans --> |imports schemas| mod_trans["app/customer_transfer_models.py"]

    %% Service & Logic Dependency
    api_cust --> |calls business logic| serv_cust
    api_trans --> |calls transfer logic| serv_transfer["app/customer_transfer_service.py"]
    serv_transfer --> |imports schemas| mod_trans
    
    %% Internal Interactions
    serv_transfer --> |reads/writes| serv_cust
    serv_transfer --> |adds & checks risk| serv_trans

    %% Circular Dependency Resolution (Dynamic/Inline imports)
    serv_cust -.-> |dynamically imports from| main
    serv_trans -.-> |dynamically imports from| main
```

> [!NOTE]
> To prevent circular import cycles at startup (since `app/main.py` imports routers which import service layers), `app/customer_service.py` and `app/transaction_service.py` load `supabase_client` and fallback `get_transactions` dynamically/inline inside execution functions rather than as module-level imports.

---

## 4. File-by-File Analysis

### 1. `app/customer_models.py`
- **Purpose**: Defines data structures for the customer portal requests and responses.
- **Imports**:
  - `pydantic` (`BaseModel`)
  - `typing` (`List`, `Optional`)
- **Key Schemas**:
  - `CustomerLoginRequest`: Captures `email` and `password` for validation.
  - `CustomerResponse`: Holds customer metadata returned to front-end profiles:
    - `customer_id` (str)
    - `customer_name` (str)
    - `email` (str)
    - `account_number` (str)
    - `phone_number` (str)
    - `balance` (float)
  - `CustomerSessionResponse`: Wraps `CustomerResponse` in a dictionary with key `"customer"`.
  - `CustomerTransactionResponse`: Represents user-facing transactions:
    - `transaction_id` (str)
    - `from_account_number` (str)
    - `to_account_number` (str)
    - `transaction_amount` (float)
    - `transaction_time` (str)
    - `payment_type` (str)
    - `status` (str) - dynamic customer status mapping (PROCESSING, UNDER_REVIEW, HELD, COMPLETED)
    - `direction` (str) - direction indicator relative to user (OUTGOING or INCOMING)
    - `partner_account_number` (str) - the target/sender account number
    - `review_status` (str) - raw backend analyst review state

### 2. `app/customer_transfer_models.py`
- **Purpose**: Declares request and response models specifically for fund transfer transactions.
- **Imports**:
  - `pydantic` (`BaseModel`)
- **Key Schemas**:
  - `TransferRequest`:
    - `sender_account_number` (str)
    - `beneficiary_account_number` (str)
    - `transaction_amount` (float)
    - `payment_type` (str) (e.g. UPI, Net Banking, Credit Card, Debit Card)
    - `remarks` (str)
  - `TransferResponse`:
    - `status` (str)
    - `transaction_id` (str)
    - `message` (str)

### 3. `app/customer_api.py`
- **Purpose**: Exposes endpoints for managing customer sessions, profiles, and past transactions.
- **Imports**:
  - `fastapi` (`APIRouter`, `HTTPException`, `Header`, `Query`)
  - `app.customer_models` (all models)
  - `app.customer_service` (`authenticate_customer`, `get_customers`, `fetch_transactions_for_customer`, `parse_txn_time`)
- **APIs Exposed**:
  - `POST /api/customer/login`
    - Validates email and credentials.
    - Returns `CustomerSessionResponse`.
  - `GET /api/customer/profile`
    - Returns `CustomerResponse` matching current email (provided via `email` query param or `x-customer-email` header).
  - `GET /api/customer/transactions`
    - Compiles transaction history matching current account.
    - Dynamically evaluates status logic:
      - If `status` attribute is not explicitly set, maps raw backend `review_status`:
        - `PENDING_TRIAGE`, `PENDING` -> `PROCESSING`
        - Contains `"REVIEW"` or is `ESCALATED` -> `UNDER_REVIEW`
        - `HELD`, `REJECTED`, `FRAUD` -> `HELD`
        - Others -> `COMPLETED`
    - Sorts records by transaction date descending.

### 4. `app/customer_transfer_api.py`
- **Purpose**: Exposes the funds transfer entrypoint.
- **Imports**:
  - `fastapi` (`APIRouter`, `HTTPException`)
  - `app.customer_transfer_models` (`TransferRequest`, `TransferResponse`)
  - `app.customer_transfer_service` (`process_transfer`)
- **APIs Exposed**:
  - `POST /api/customer/transfer`
    - Accepts `TransferRequest`.
    - Triggers processing via service layer and returns `TransferResponse`.

### 5. `app/customer_service.py`
- **Purpose**: Handles JSON database read/write access for customer accounts, filters transactions, and synchronizes customers at startup.
- **Key Functions**:
  - `get_customers()` / `save_customers(customers)`: Accesses `app/DataBaseSubstitute/customers.json`.
  - `authenticate_customer(email, password)`: Credentials verification.
  - `fetch_transactions_for_customer(account_number)`: Queries transactions from Supabase (or local cache as fallback) involving the target account.
  - `sync_customers()`:
    - Queries transactions from Supabase (DataSet table) or local transaction history.
    - Groups unique records by `(customer_name, from_account_number)`.
    - Ensures demo account **Bhanu Teja** exists with customer ID `CUST-1000`, email `bhanu@fraudreasoner.com`, password `welcome123`, a real account number, and balance extracted from transaction history.
    - Generates up to 24 additional unique customer profiles (emails derived from simplified first-names, balance derived from their latest transaction's `balance_after_txn` or defaulted to `52000.0`).
    - Saves compiled list to database substitute.

### 6. `app/customer_transfer_service.py`
- **Purpose**: Controls the workflow execution of a funds transfer.
- **Key Functions**:
  - `process_transfer(req: TransferRequest)`:
    - Locates sender in `customers.json`.
    - Checks for sufficient balance.
    - Locates beneficiary (in local customers list or in historical dataset records).
    - Performs balance operations (deducts from sender, adds to beneficiary if local).
    - Clones demographic features (age, income, device age, payment behavior) from sender's last known historical transactions to maintain consistency.
    - Predicts machine learning risk using `app/transaction_service.py`.
    - Logs new transaction as `PENDING_TRIAGE` and `OPEN` case status.
    - Adds record to transaction storage.

### 7. `app/transaction_service.py`
- **Purpose**: Serves as the persistence layer for all transactions (Supabase insertion and local JSON cache) and houses the prediction logic.
- **Key Functions**:
  - `get_transactions()` / `save_transactions(txns)`: Manages local memory cache `_MEM_TRANSACTIONS` and disk caching in `app/DataBaseSubstitute/transactions.json`.
  - `add_transaction(txn)`: Inserts a new record, updates local cache, and posts to Supabase if configured.
  - `predict_transaction_risk(txn_dict)`:
    - Loads pre-trained XGBoost classifier from `app/b2fraud_model.pkl` and encoders from `app/label_encoders.pkl`.
    - Fits input data to model format.
    - On model load failure or file omission, delegates to a heuristic rules engine checking amount thresholds, payment card limits, failed logins, and geographical mismatches.
    - Returns calculated risk score, fraud probability, risk level, primary flag, and feature importances.

---

## 5. CSS/JS/HTML Static Assets

### 1. CSS styling: `app/static/customer.css`
- Uses CSS variables (`--bg-main`, `--card-bg`, `--primary-accent`, `--text-main`, `--text-muted`, `--border-color`) to support cohesive styling matching the parent application's light/dark mode design.
- Defines style attributes for:
  - Responsive layouts (support for mobile bottom nav and sidebar desktop navigation).
  - Transaction item status indicators (`completed`, `processing`, `under_review`, `held`).
  - Account balance cards and login inputs.

### 2. Layout structure: `app/static/customer.html`
- Serves as a Single Page Application (SPA) dashboard containing:
  - Login card overlay with a "Demo Accounts" quick-fill pane (includes Bhanu Teja, Usha Srinivasan, and Sneha Menon accounts).
  - Main app wrapper split into a sidebar navigation pane for desktops and bottom navigation bar for mobile devices.
  - Tab panes for `Home`, `Transfer Money`, `Previous Transactions`, `Help & Support`, and `Profile`.
  - Confirmation popup modal for transactions.

### 3. Frontend controller: `app/static/customer.js`
- Performs session validation checks via `sessionStorage`.
- Handles customer credentials submission.
- Calls `/api/customer/profile` and `/api/customer/transactions` to fetch and render customer metrics.
- Formats currency and dates.
- Triggers modal confirmation, runs checks, and executes money transfers.

---

## 6. Compatibility & Integration Report

### Required Modifications to `app/models.py`
To support the enhanced transactions dashboard and transfer status reporting, `TransactionResponse` must contain properties tracking case assignments:

```python
class TransactionResponse(BaseModel):
    # Existing properties...
    assigned_to: Optional[str] = ""
    assigned_by: Optional[str] = ""
    review_notes: Optional[str] = ""
    decision: Optional[str] = ""
    analyst_id: Optional[str] = ""
    escalation_level: Optional[str] = ""
    case_status: Optional[str] = "OPEN"
```

### Required Modifications to `app/main.py`

#### 1. Router & Initialization Integration
At the end of `app/main.py`, the routers must be included:

```python
# Customer Portal Router & Startup Synchronization
from app.customer_api import router as customer_router
app.include_router(customer_router)
if context and context != '/':
    app.include_router(customer_router, prefix=context)

from app.customer_transfer_api import router as customer_transfer_router
app.include_router(customer_transfer_router)
if context and context != '/':
    app.include_router(customer_transfer_router, prefix=context)

from app.customer_service import sync_customers
@app.on_event("startup")
def startup_populate():
    try:
        sync_customers()
    except Exception as e:
        logger.error(f"Startup customer synchronization failed: {e}")
```

#### 2. Static Asset Routes
Routes must be registered in the main APIRouter to serve the frontend customer client:

```python
@router.get("/customer")
async def read_customer_portal():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'customer.html'))

@router.get("/customer.css")
async def read_customer_css():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'customer.css'))

@router.get("/customer.js")
async def read_customer_js():
    return FileResponse(os.path.join(parent_dir_path, 'static', 'customer.js'))
```

#### 3. Storage Delegation
Refactor the primary `get_transactions` and `save_transactions` functions in `app/main.py` to route requests to the transaction service:

```python
def get_transactions() -> List[Dict[str, Any]]:
    from app.transaction_service import get_transactions as ts_get_transactions
    return ts_get_transactions()

def save_transactions(txns: List[Dict[str, Any]]):
    from app.transaction_service import save_transactions as ts_save_transactions
    ts_save_transactions(txns)
```

#### 4. Transaction API Mappings
Ensure properties added to `TransactionResponse` are mapped inside endpoints `/api/transactions` and `/api/transactions/{id}`:

```python
# Mapped in get_txns() and get_txn_by_id()
assigned_to=t.get("assigned_to", ""),
assigned_by=t.get("assigned_by", ""),
review_notes=t.get("review_notes", ""),
decision=t.get("decision", ""),
analyst_id=t.get("analyst_id", ""),
escalation_level=t.get("escalation_level", ""),
case_status=t.get("case_status", "OPEN" if 'pending' in str(t.get('review_status', '')).lower() else "")
```
