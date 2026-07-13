import json
from pathlib import Path

import pandas as pd
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE
from sklearn.preprocessing import StandardScaler


DATA_PATH = Path(__file__).with_name("data.csv")
METADATA_PATH = Path(__file__).with_name("projection_metadata.json")

EXCLUDED_COLUMNS = {
    "candidate_id",
    "BlendFamily",
    "Feasibility",
    "Cluster",
    "NormStrength",
    "NormLowDensity",
    "NormLowCSC",
    "NormElectrical",
    "NormThermal",
    "NormHardness",
    "CompositeScore",
    "StrengthConductivityScore",
    "LandscapeX",
    "LandscapeY",
}

TSNE_PARAMS = {
    "perplexity": 40,
    "learning_rate": "auto",
    "max_iter": 1000,
    "init": "pca",
    "random_state": 42,
    "method": "barnes_hut",
    "angle": 0.5,
}


def main():
    data = pd.read_csv(DATA_PATH)
    numeric_columns = [
        column
        for column in data.columns
        if column not in EXCLUDED_COLUMNS and pd.api.types.is_numeric_dtype(data[column])
    ]

    matrix = data[numeric_columns].replace([float("inf"), float("-inf")], pd.NA)
    matrix = matrix.fillna(matrix.median(numeric_only=True))

    scaled = StandardScaler().fit_transform(matrix)
    pca = PCA(n_components=2, random_state=42)
    pca.fit(scaled)

    tsne = TSNE(n_components=2, **TSNE_PARAMS)
    coordinates = tsne.fit_transform(scaled)

    data["LandscapeX"] = coordinates[:, 0]
    data["LandscapeY"] = coordinates[:, 1]
    data.to_csv(DATA_PATH, index=False)

    metadata = {
        "method": "t-SNE",
        "rows": int(len(data)),
        "features_used": numeric_columns,
        "feature_count": len(numeric_columns),
        "standardization": "StandardScaler: zero mean and unit variance",
        "missing_value_handling": "numeric median imputation before scaling",
        "parameters": TSNE_PARAMS,
        "note": (
            "t-SNE is a nonlinear neighbourhood-preserving projection used for visual overview. "
            "Axes do not have direct physical units and global distances should be interpreted cautiously."
        ),
        "pca_reference_explained_variance_ratio": [float(v) for v in pca.explained_variance_ratio_],
    }
    METADATA_PATH.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print(
        "Computed t-SNE projection for "
        f"{len(data):,} rows using {len(numeric_columns)} standardized numeric source features."
    )
    print(
        "Parameters: "
        + ", ".join(f"{key}={value}" for key, value in TSNE_PARAMS.items())
    )


if __name__ == "__main__":
    main()
