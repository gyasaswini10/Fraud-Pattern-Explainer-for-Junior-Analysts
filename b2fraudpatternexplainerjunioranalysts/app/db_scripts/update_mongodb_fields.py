import os
from pymongo import MongoClient
from dotenv import load_dotenv

env_path = r"C:\Users\gyasu\Desktop\Case Study 6\Repository bit bucket\b2fraudpatternexplainerjunioranalysts\app\secrets\.env"
load_dotenv(env_path)

mongo_url = os.getenv("MONGOURL")
if not mongo_url:
    print("MONGOURL not found in .env")
    exit(1)

client = MongoClient(mongo_url)
db = client["Team6_FraudDataSet"]
collection = db["Team6_FraudDataSet"]

print("Updating documents...")
result = collection.update_many(
    {},
    {"$set": {
        "review_status": "Transaction Successful ",
        "reviewed_by": "Not Reviewed ",
        "date_of_review": "NULL"
    }}
)

print(f"Matched {result.matched_count} documents and modified {result.modified_count} documents.")
