import os
import csv
import uuid
import pandas as pd
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '..', '..', '.env'))

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
client = MongoClient(MONGO_URI)
db = client["Team6_FraudDataSet"]
collection = db["transactions"]

def migrate():
    base_csv_path = os.path.join(os.path.dirname(__file__), '..', 'db', 'Base_csv.txt')
    
    if not os.path.exists(base_csv_path):
        print("Base_csv.txt not found.")
        return

    print("Reading CSV...")
    # Read chunk by chunk to avoid loading 1,000,000 rows into memory if memory is low
    chunk_size = 50000
    total_inserted = 0

    for chunk in pd.read_csv(base_csv_path, chunksize=chunk_size):
        records = chunk.to_dict('records')
        
        for record in records:
            if 'transaction_id' not in record:
                record['transaction_id'] = str(uuid.uuid4())
            record['review_status'] = "Transaction Successful(Default)"
            record['reviewed_by'] = "Not Reviewed (default)"
            record['date_of_review'] = "NULL"
            
        collection.insert_many(records)
        total_inserted += len(records)
        print(f"Inserted {total_inserted} rows...")

    print("Migration completed.")

if __name__ == "__main__":
    migrate()
