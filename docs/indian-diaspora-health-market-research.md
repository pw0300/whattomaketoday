# Indian Diaspora Health Market Research

Last updated: March 16, 2026

## Summary

For TadkaSync's meal-planning wedge, the strongest health conditions to support first are:

1. Diabetes / prediabetes / insulin-resistance style planning
2. Hypertension / lower-sodium planning
3. PCOS for the women's-health segment

Diabetes and hypertension are the clearest mass-prevalence conditions in adult Indian and broader South Asian diaspora populations. PCOS is not as prevalent across the full adult population, but it is a strong category for reproductive-age South Asian women because the burden and metabolic overlap are high.

## Why These Three

### 1. Diabetes

- In the MASALA and MESA comparison paper, diabetes prevalence in South Asians living in the United States was reported at roughly `25%`, with another `33%` in prediabetes, materially higher than several comparison groups. Source: [Diabetes prevalence, incidence and risk factors among South Asians in the United States](https://pmc.ncbi.nlm.nih.gov/articles/PMC4602455/).
- A later MASALA follow-up still found very high glycemic burden and progression over time. Source: [Diabetes and Prediabetes among South Asians in India and the United States](https://pmc.ncbi.nlm.nih.gov/articles/PMC7338801/).
- A 2026 lifespan cardiometabolic analysis found South Asian adults had the highest diabetes prevalence around age 55 among major U.S. racial and ethnic groups. Source: [Prevalence and burden of cardiometabolic risk factors among major racial and ethnic groups in the United States lifespan](https://www.ahajournals.org/doi/10.1161/JAHA.125.040925).

### 2. Hypertension

- In MASALA-based heart-failure risk work, hypertension prevalence among South Asian American participants was reported at roughly `44%`. Source: [Hypertension and heart failure in South Asian Americans: the MASALA Study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7942928/).
- A 2022 subgroup paper reported even higher hypertension burden in some Indian-origin subgroups, with North Indian participants at roughly `54%`. Source: [Aggregation of metabolic syndrome components among South Asian American adults](https://pubmed.ncbi.nlm.nih.gov/35857175/).
- The product implication is straightforward: lower-sodium planning and cook-brief modifications are highly relevant in this audience.

### 3. PCOS

- In a Northern California cohort of young Asian women, South Asian women had the highest observed PCOS prevalence at `3.2%`, versus `1.0%` in Chinese women and `1.5%` in women of average Asian risk in that analysis. Source: [Risks of polycystic ovary syndrome in young Asian women by ethnicity](https://pmc.ncbi.nlm.nih.gov/articles/PMC8080286/).
- UK clinic data also showed worse metabolic spillover in South Asian women with PCOS, including higher type 2 diabetes burden. Source: [Ethnic differences in women with polycystic ovary syndrome](https://pubmed.ncbi.nlm.nih.gov/26082413/).
- Product implication: PCOS is a strong wedge for higher-protein, more filling, lower-sugar weekly planning, especially for diaspora women already searching for condition-aware Indian meal guidance.

## Product Decision

TadkaSync should treat these as the first explicit condition plans:

- `Diabetes plan`
- `Hypertension plan`
- `PCOS plan`

Each plan should include:

- recommended default ranking settings
- a short weekly-planning summary
- cook/maid handoff guidance
- condition-specific follow-up nudges only when the user opts in or selects that condition

## What Not To Overclaim

- Do not infer a medical diagnosis from behavior.
- Do not claim medical treatment or clinical-grade dietary management.
- Use these plans as meal-planning guidance, not medical advice.

## Implementation Consequence

These three conditions are now the minimum viable health-plan set for both web and Flutter:

- Diabetes: glycemic mode + sweet-breakfast preference
- PCOS: glycemic mode + protein priority + satiety priority + sweet-breakfast preference
- Hypertension: sodium sensitivity
