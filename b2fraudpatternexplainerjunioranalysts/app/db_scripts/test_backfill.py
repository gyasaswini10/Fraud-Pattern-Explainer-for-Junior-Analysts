import os
import json
from dotenv import load_dotenv
from supabase import create_client

# Load environment variables
load_dotenv(dotenv_path="app/secrets/.env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("Error: Supabase URL or Key not found in app/secrets/.env")
    exit(1)

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

print("Testing feature_importances in Supabase DataSet...")
print("=" * 60)

# Fetch a sample of rows
try:
    response = supabase.table("DataSet").select("*").limit(10).execute()
    rows = response.data
except Exception as e:
    print(f"Error fetching data: {e}")
    exit(1)

if not rows:
    print("No rows found in DataSet.")
    exit(1)

print(f"Sampled {len(rows)} rows from DataSet.\n")

# Check feature_importances status
valid_count = 0
empty_count = 0
malformed_count = 0

for i, row in enumerate(rows):
    txn_id = row.get('transaction_id', 'unknown')
    fi_raw = row.get('feature_importances', '{}')
    
    print(f"Row {i+1}: {txn_id}")
    print(f"  feature_importances type: {type(fi_raw)}")
    
    if not fi_raw or fi_raw == '{}' or fi_raw == '':
        print(f"  Status: EMPTY")
        empty_count += 1
    elif isinstance(fi_raw, str):
        try:
            parsed = json.loads(fi_raw)
            if not parsed or len(parsed) == 0:
                print(f"  Status: EMPTY (parsed)")
                empty_count += 1
            else:
                print(f"  Status: VALID")
                print(f"  Features: {list(parsed.keys())}")
                valid_count += 1
        except Exception as e:
            print(f"  Status: MALFORMED JSON - {e}")
            malformed_count += 1
    else:
        print(f"  Status: VALID (dict)")
        print(f"  Features: {list(fi_raw.keys())}")
        valid_count += 1
    print()

print("=" * 60)
print(f"Summary:")
print(f"  Valid feature_importances: {valid_count}")
print(f"  Empty feature_importances: {empty_count}")
print(f"  Malformed feature_importances: {malformed_count}")
print()

if empty_count + malformed_count > 0:
    print("⚠️  Some rows need backfill. Run: python app/db_scripts/backfill_feature_importances.py")
else:
    print("✅ All sampled rows have valid feature_importances!")
