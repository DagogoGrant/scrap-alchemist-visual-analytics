# SCRAP-ALCHEMIST Part 2 Dashboard

This folder contains the standalone Task 2 visual analytics dashboard for recycled aluminium alloy discovery.

## Main Files

- `dashboard.html` - main dashboard page.
- `dashboard.js` - D3 visualisation, filtering, linked selection, Pareto logic, candidate cards, and relationship views.
- `style.css` - shared visual design and presentation styling.
- `data.csv` - representative preprocessed dashboard dataset with 9,018 valid alloy candidates.
- `compute_tsne_projection.py` - reproducible t-SNE projection script for `LandscapeX` and `LandscapeY`.
- `compute_pca_projection.py` - optional PCA fallback/reference projection script.
- `projection_metadata.json` - active projection method notes, features used, and parameters.
- `index.html` - small redirect page that opens `dashboard.html`.
- `dataset_source.txt` - raw dataset name, Zenodo source link, and reason the 213 MB raw file is omitted from the ZIP.

## Data Note

The original 213 MB raw TSV file remains unchanged in the Task 2 data folder. The dashboard uses a representative preprocessed CSV sample for responsive browser interaction. The sample keeps the core scrap, chemistry, phase, solidification, and performance variables needed for the visual analytics workflow.

## t-SNE Note

`LandscapeX` and `LandscapeY` are real t-SNE coordinates. They were computed from 49 numeric source features after standardization. t-SNE is a nonlinear neighbourhood-preserving projection, so it is useful for revealing clusters and local similarity in the alloy design space.

Parameters: perplexity 40, learning rate `auto`, 1000 iterations, PCA initialization, random state 42, Barnes-Hut method.

Interpretation caution: t-SNE axes do not have physical units, and global distances should be interpreted carefully. The landscape is used for overview, selection, and cluster exploration, not direct physical measurement.

## Running

From this folder:

```bash
python3 -m http.server 8059
```

Then open:

```text
http://127.0.0.1:8059/dashboard.html
```
