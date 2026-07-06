import os
import random
from datetime import datetime
from supabase import create_client
from dotenv import load_dotenv

# Load env variables to get Supabase credentials
load_dotenv(dotenv_path="app/secrets/.env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
# We MUST use the service role key to bypass RLS and do a mass update, 
# but if the user only has the standard key, it might work if RLS isn't enabled on "DataSet".
# We will use the standard SUPABASE_KEY if SERVICE_ROLE_KEY is missing.
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", os.getenv("SUPABASE_KEY"))

if not SUPABASE_URL or not SUPABASE_KEY:
    print("Error: Supabase URL or Key not found in app/secrets/.env")
    exit(1)

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

def backfill():
    print("Fetching rows from public.\"DataSet\"...")
    try:
        response = supabase.table("DataSet").select("transaction_id, transaction_time").execute()
        rows = response.data
    except Exception as e:
        print(f"Error fetching data: {e}")
        return

    if not rows:
        print("No rows found or DataSet table does not exist.")
        return

    print(f"Found {len(rows)} rows. Backfilling 13 missing columns...")
    success_count = 0

    for row in rows:
        # derive month logically
        try:
            if row.get("transaction_time"):
                # handles standard ISO format or similar if possible
                txn_month = datetime.fromisoformat(row["transaction_time"].replace('Z', '')).month
            else:
                txn_month = random.randint(1, 12)
        except:
            txn_month = random.randint(1, 12)

        update_payload = {
            "prev_address_months_count":        random.randint(0, 60),
            "current_address_months_count":     random.randint(0, 60),
            "days_since_request":               round(random.uniform(0, 5), 2),
            "intended_balcon_amount":           round(random.uniform(0, 2000), 2),
            "bank_branch_count_8w":             random.randint(0, 5),
            "date_of_birth_distinct_emails_4w": random.randint(0, 10),
            "email_is_free":                    random.choice([0, 1]),
            "phone_home_valid":                 random.choice([0, 1]),
            "phone_mobile_valid":               1,
            "source":                           random.choice(["INTERNET", "TELEAPP"]),
            "keep_alive_session":               random.choice([0, 1]),
            "device_distinct_emails_8w":        random.randint(0, 5),
            "month":                            txn_month,
        }
        
        try:
            supabase.table("DataSet").update(update_payload).eq("transaction_id", row["transaction_id"]).execute()
            success_count += 1
            if success_count % 50 == 0:
                print(f"Updated {success_count}/{len(rows)} rows...")
        except Exception as e:
            print(f"Failed to update row {row['transaction_id']}: {e}")

    print(f"Backfill complete! Successfully updated {success_count} rows.")

if __name__ == "__main__":
    backfill()
