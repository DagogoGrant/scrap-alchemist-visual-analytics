# Two-Minute Demo Script

## 0:00-0:20 - Goal and Data

This dashboard is called SCRAP-ALCHEMIST. The goal is to help identify promising recycled aluminium alloy candidates. A promising candidate should balance high yield strength, low density, low hot-crack susceptibility, and good electrical and thermal conductivity.

The original source is a 213 MB alloy simulation dataset with 324,632 candidates. For the browser dashboard, we use a representative preprocessed sample of 9,018 valid candidates so brushing, filtering, and linked views stay responsive.

## 0:20-0:45 - Overview and t-SNE Landscape

The global material landscape is a t-SNE projection. We standardize 49 numeric source features and use t-SNE to reveal nonlinear neighbourhood structure among alloy candidates.

This view gives an overview first: nearby points indicate candidates with similar multivariate profiles, and brushing a region updates the rest of the dashboard. The t-SNE axes are abstract, so we use the view for cluster exploration rather than direct physical measurement.

## 0:45-1:15 - Candidate Discovery

In Candidate Discovery, the trade-off view compares competing material goals. The orange line marks Pareto-efficient candidates, meaning improving one selected objective would worsen another.

The shaded promising region shows the target quartile for the selected axes. This supports decision-making rather than only showing points.

The candidate cards shortlist high-scoring alloys. The score is not treated as absolute truth; it is an exploratory ranking aid to help decide which candidates to inspect.

## 1:15-1:40 - Explain One Candidate

Select one top candidate. The profile view shows why it scores well across normalized goals such as low density, low CSC, electrical conductivity, and thermal conductivity.

The scrap composition chart explains the input mixture behind that candidate. This connects the result back to the main question: which recycled scrap mixtures lead to promising alloys?

## 1:40-2:00 - Relationship Analysis

Relationship Analysis explains the selected candidates. Parallel coordinates trace candidates from scrap ratios through chemistry to properties. The heatmap shows positive and negative relationships in the filtered subset. The histogram shows whether the selected candidate is typical or extreme compared with the visible population.

The main takeaway is that the dashboard supports the visual analytics loop: overview first, filter, compare trade-offs, inspect candidates, and explain the relationships behind the selection.
