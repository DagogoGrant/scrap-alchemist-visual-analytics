import json
from pathlib import Path

import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler


DATA_PATH = Path(__file__).with_name("data.csv")
METADATA_PATH = Path(__file__).with_name("cluster_metadata.json")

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

KMEANS_PARAMS = {
    "n_clusters": 6,
    "random_state": 42,
    "n_init": 20,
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
    kmeans = KMeans(**KMEANS_PARAMS)
    labels = kmeans.fit_predict(scaled)

    data["Cluster"] = [f"C{label + 1}" for label in labels]
    data.to_csv(DATA_PATH, index=False)

    cluster_sizes = data["Cluster"].value_counts().sort_index().to_dict()
    metadata = {
        "method": "k-means",
        "rows": int(len(data)),
        "features_used": numeric_columns,
        "feature_count": len(numeric_columns),
        "standardization": "StandardScaler: zero mean and unit variance",
        "missing_value_handling": "numeric median imputation before scaling",
        "parameters": KMEANS_PARAMS,
        "inertia": float(kmeans.inertia_),
        "cluster_sizes": {key: int(value) for key, value in cluster_sizes.items()},
        "note": (
            "Clusters are exploratory similarity groups computed from standardized numeric source features. "
            "They are not ground-truth material classes, and k=6 is chosen for interpretability in the dashboard."
        ),
    }
    METADATA_PATH.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print(
        "Computed k-means clusters for "
        f"{len(data):,} rows using {len(numeric_columns)} standardized numeric source features."
    )
    print("Cluster sizes: " + ", ".join(f"{key}={value}" for key, value in cluster_sizes.items()))


if __name__ == "__main__":
    main()
