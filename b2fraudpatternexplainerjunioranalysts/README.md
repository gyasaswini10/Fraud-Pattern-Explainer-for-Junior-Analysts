# Fast API 0.110.1
The files in this sample template are provided for guidance purposes only. They should be customized and adapted to meet the specific requirements of your application.


# Fraud-Pattern-Explainer-for-Junior-Analysts

Website Name: FraudReasoner
Team Members: 1)Ega Lakshmi Pravalika	2)Goriparthi Bhanu Teja	3)Gurivi Reddy Yasaswini

![architecture ](image.png)

## BFSI
A payments company's fraud model flags thousands of transactions daily. Junior analysts must review each flag but lack the intuition to interpret model outputs confidently.
## Features
- Takes a flagged transaction and model output (feature importances, risk score)
- Generates a plain-language explanation: why this transaction was flagged
- Provides comparable case context: "similar patterns led to fraud 68% of the time"
- Analyst sees the reasoning, makes the call — AI does not block automatically
## Explainable AI
Introduces explainable AI — one of the most employer-requested capabilities in BFSI.
## Discussion
> Does giving analysts full explanations create anchoring bias?
## Purpose
Demonstrates AI training humans, not replacing them.
## Datasets
- Bank Account Fraud Dataset Suite NeurIPS 2022 — Kaggle
- PaySim Synthetic Financial Dataset — Kaggle (mobile money transactions with fraud labels)
## Important Note
The explainability layer is what the LLM generates on top of the data.
- Data = Input
- Explanation = Output
