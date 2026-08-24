"""Hospital repository — in-memory CSV dataset access (pandas)."""
import os
from pathlib import Path

import numpy as np
import pandas as pd

# apps/api/data/hospital_data.csv
CSV_PATH = os.path.join(str(Path(__file__).resolve().parents[3]), "data", "hospital_data.csv")

_COLUMN_MAP = {
    'Hospital_Name': 'name',
    'Hospital Name': 'name',
    'Name': 'name',
    'City': 'city',
    'State': 'state',
    'Address': 'address',
    'Pincode': 'pincode',
    'Telephone': 'phone',
    'Spl_Category': 'category',
    'Hospital_Type': 'type',
}


class HospitalRepository:
    def __init__(self, csv_path: str = CSV_PATH):
        try:
            if os.path.exists(csv_path):
                self._df = pd.read_csv(csv_path)
            else:
                print(f"Warning: Hospital data file not found at {csv_path}")
                self._df = pd.DataFrame()
        except Exception as e:
            print(f"Error loading hospital data: {e}")
            self._df = pd.DataFrame()

    @property
    def is_empty(self) -> bool:
        return self._df.empty

    def cities(self) -> list[str]:
        if self._df.empty:
            return []
        city_col = 'City' if 'City' in self._df.columns else ('city' if 'city' in self._df.columns else None)
        if not city_col:
            return []
        return sorted(str(c) for c in self._df[city_col].dropna().unique() if str(c).strip())

    def search(
        self,
        query: str | None = None,
        city: str | None = None,
        lat: float | None = None,
        lng: float | None = None,
        limit: int = 10,
    ) -> list[dict]:
        if self._df.empty:
            return []

        results = self._df.rename(columns={k: v for k, v in _COLUMN_MAP.items() if k in self._df.columns})

        for col in ('name', 'city', 'address', 'category'):
            if col not in results.columns:
                results[col] = ''

        if city:
            results = results[results['city'].astype(str).str.contains(city, case=False, na=False)]

        if query:
            q = query.lower()
            results = results[
                results['name'].astype(str).str.lower().str.contains(q, na=False)
                | results['category'].astype(str).str.lower().str.contains(q, na=False)
                | results['address'].astype(str).str.lower().str.contains(q, na=False)
            ]

        if lat is not None and lng is not None:
            results = self._filter_by_distance(results, lat, lng)

        return results.head(limit).fillna("").to_dict(orient="records")

    @staticmethod
    def _filter_by_distance(results: pd.DataFrame, lat: float, lng: float) -> pd.DataFrame:
        """Vectorized Haversine over 'lat, lng' coordinate strings."""
        try:
            coords = results['Location_Coordinates'].astype(str).str.split(',', expand=True)
            h_lat = pd.to_numeric(coords[0], errors='coerce') if coords.shape[1] > 0 else pd.Series(np.nan, index=results.index)
            h_lng = pd.to_numeric(coords[1], errors='coerce') if coords.shape[1] > 1 else pd.Series(np.nan, index=results.index)

            r = 6371  # Earth radius in km
            dlat = np.radians(h_lat - lat)
            dlon = np.radians(h_lng - lng)
            a = np.sin(dlat / 2) ** 2 + np.cos(np.radians(lat)) * np.cos(np.radians(h_lat)) * np.sin(dlon / 2) ** 2

            results = results.copy()
            results['distance'] = (2 * r * np.arcsin(np.sqrt(a))).fillna(99999)
            results = results[results['distance'] < 50]
            results = results.sort_values('distance')
            results['distance_text'] = results['distance'].apply(lambda x: f"{x:.1f} km")
        except Exception as e:
            print(f"Error in geo-search: {e}")
        return results


# Module-level singleton (dataset loaded once per process)
hospital_repository = HospitalRepository()
