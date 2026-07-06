import json
import os
import random
import datetime

DB_SUB_DIR = 'app/DataBaseSubstitute'
os.makedirs(DB_SUB_DIR, exist_ok=True)
TRANSACTIONS_JSON = os.path.join(DB_SUB_DIR, 'transactions.json')

txns = []
types = ['TRANSFER', 'CASH_OUT', 'PAYMENT']
flags = ['Suspicious Transaction Patterns', 'Large Value Transfer', 'Geolocation Mismatch']

for i in range(5):
    is_f = random.choice([0,1])
    txn = {
        'id': f'TXN-{datetime.datetime.now().strftime("%Y%m%d%H%M%S")}-{i}',
        'customer_name': f'Customer_{i}',
        'amount': random.randint(100, 50000),
        'type': random.choice(types),
        'device_age_days': random.randint(1, 100),
        'failed_logins': random.randint(0, 3),
        'ip_country_mismatch': random.choice(['Yes', 'No']),
        'risk_score': random.randint(70, 95) if is_f else random.randint(10, 40),
        'primary_flag': random.choice(flags),
        'feature_importances': '{"amount": 0.4, "type": 0.3}',
        'similarity_rate': random.randint(50, 99),
        'is_fraud': is_f,
        'transaction_time': datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    }
    txns.append(txn)

with open(TRANSACTIONS_JSON, 'w') as f:
    json.dump(txns, f, indent=2)

print("Created seed transactions in", TRANSACTIONS_JSON)
