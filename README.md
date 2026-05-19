# Fraud-Pattern-Explainer-for-Junior-Analysts
<img width="811" height="636" alt="image" src="https://github.com/user-attachments/assets/be672a26-21dd-4eea-ab2d-73c02cf670ac" />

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
