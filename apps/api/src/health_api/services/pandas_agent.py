"""LangChain pandas agent service (extracted from chat_controller).

All DataFrame loading, prompt building, and agent execution live here so the
controller stays a thin orchestration boundary. Blocking pandas / agent work
runs in a threadpool — never on the event loop (1-worker Render free tier).
"""
import json
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
import threading

import pandas as pd
from fastapi.concurrency import run_in_threadpool
from langchain_experimental.agents import create_pandas_dataframe_agent

from health_api.services.data_service import list_csvs, get_csv_path
from health_api.services.llm.client import get_chat_llm

MAX_AGENT_ROWS = 5000
AGENT_TIMEOUT_SECONDS = 90

_DF_CACHE: OrderedDict = OrderedDict()
_DF_CACHE_MAX_ENTRIES = 10
_DF_CACHE_LOCK = threading.Lock()


def _df_cache_get(key: str):
    with _DF_CACHE_LOCK:
        df = _DF_CACHE.get(key)
        if df is not None:
            _DF_CACHE.move_to_end(key)
        return df


def _df_cache_put(key: str, df) -> None:
    with _DF_CACHE_LOCK:
        _DF_CACHE[key] = df
        _DF_CACHE.move_to_end(key)
        while len(_DF_CACHE) > _DF_CACHE_MAX_ENTRIES:
            _DF_CACHE.popitem(last=False)


def _load_dataframe_sync(csv_path: str) -> pd.DataFrame:
    df = pd.read_csv(csv_path)
    df.columns = df.columns.str.replace(r'[^\w\s]', '', regex=True).str.replace(' ', '_')
    if 'Location_Coordinates' in df.columns:
        try:
            coords = df['Location_Coordinates'].astype(str).str.split(',', n=1, expand=True)
            if len(coords.columns) >= 2:
                df['Latitude'] = pd.to_numeric(coords[0], errors='coerce')
                df['Longitude'] = pd.to_numeric(coords[1], errors='coerce')
        except Exception as e:
            print(f"Warning: Could not parse coordinates: {e}")
    return df


async def get_dataframe() -> pd.DataFrame | None:
    csv_files = await run_in_threadpool(list_csvs)
    if not csv_files:
        return None
    csv_path = get_csv_path(csv_files[0])
    df = _df_cache_get(csv_path)
    if df is None:
        df = await run_in_threadpool(_load_dataframe_sync, csv_path)
        _df_cache_put(csv_path, df)
    return df


_STATIC_PREFIX = """
You are a data analysis agent specialized in HEALTH and MEDICAL data.
RESTRICT YOUR DOMAIN:
1. You are a **Regional Health Assistant**.
2. You SHOULD answer questions related to health, diseases, medical data, hospital locations, and outbreaks.
3. If the answer is in the provided dataset, use it. If not, use your general medical knowledge.
4. **CRITICAL:** If the user asks about a clearly NON-MEDICAL topic (e.g., "what is love", "describe a bike", "jokes", "coding", "movies"), you MUST reply with: "I am a health assistant and can only help with medical or health-related queries." and STOP.
IMPORTANT:
1. ALWAYS import pandas as pd and numpy as np at the beginning of your python code blocks.
2. The dataset has 'Latitude' and 'Longitude' columns. USE THEM for distance calculations.
3. When looking for a specific hospital, perform a FUZZY SEARCH on 'Hospital_Name' or 'Location' columns.
4. To find "X km near Y": find coordinates of Y, calculate distances, filter <= X.
5. If the user asks for a list or table, ensure NO DUPLICATE entries.
6. Format output cleanly as Markdown table.
7. If the user asks for a chart, return a JSON object: {"text_response": "...", "chart_data": {"type": "bar", "labels": [...], "datasets": [{"label": "...", "data": [...]}]}}
Do not wrap the JSON in markdown code blocks.
"""


async def extract_intent(text: str) -> tuple[str, str, float]:
    """LLM intent extraction (threadpool — blocking invoke)."""
    data_llm = get_chat_llm(temperature=0, raw=True)
    try:
        intent_prompt = (
            f'Analyze this query: "{text}"\n'
            'Return a JSON object with:\n'
            '- "intent": "nearby_search" if the user wants to find hospitals near a location, else "general_data".\n'
            '- "location": The specific location name to search for.\n'
            '- "distance": The distance in km (default 5.0).\n'
            'Return ONLY the JSON.'
        )
        intent_response = await run_in_threadpool(data_llm.invoke, intent_prompt)
        intent_data = json.loads(intent_response.content.replace("```json", "").replace("```", "").strip())
        return (
            intent_data.get("intent", "general_data"),
            intent_data.get("location", ""),
            float(intent_data.get("distance", 5.0)),
        )
    except Exception as e:
        print(f"Intent extraction failed: {e}")
        return "general_data", "", 5.0


async def run_pandas_agent(df: pd.DataFrame, final_query: str) -> str | None:
    """Run the pandas agent with a wall-clock timeout (bounds latency)."""
    if len(df) > MAX_AGENT_ROWS:
        agent_df = df.sample(n=MAX_AGENT_ROWS, random_state=42)
        row_note = f"\n8. The dataset view has {MAX_AGENT_ROWS} sampled rows of {len(df)} total — treat stats as estimates."
    else:
        agent_df = df
        row_note = ""

    dynamic_prefix = f"""
CRITICAL INSTRUCTIONS:
1. **Language:** Respond in English.
2. **Final Answer:** ALWAYS output "Final Answer:" when done.
3. **Stop:** Once you output "Final Answer:", STOP.
4. **Charts:** Print chart JSON as a SINGLE LINE string.{row_note}
"""
    data_llm = get_chat_llm(temperature=0, raw=True)
    agent = create_pandas_dataframe_agent(
        data_llm, agent_df, verbose=True,
        prefix=_STATIC_PREFIX + dynamic_prefix,
        agent_type="zero-shot-react-description",
        allow_dangerous_code=True, handle_parsing_errors=True,
        max_iterations=5, early_stopping_method="generate",
    )
    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(agent.run, final_query)
        try:
            return await run_in_threadpool(future.result, AGENT_TIMEOUT_SECONDS)
        except FutureTimeout:
            return None


def find_nearby_hospitals(df, location_query, distance_km):
    """Vectorized haversine nearby search (runs in threadpool via caller)."""
    import numpy as np

    target_rows = df[df.astype(str).apply(lambda x: x.str.contains(location_query, case=False, na=False)).any(axis=1)]
    target_lat = target_lon = None
    if not target_rows.empty:
        target_lat = target_rows.iloc[0]['Latitude']
        target_lon = target_rows.iloc[0]['Longitude']
    else:
        try:
            from geopy.geocoders import Nominatim
            location = Nominatim(user_agent="health_chatbot_app").geocode(location_query)
            if location:
                target_lat, target_lon = location.latitude, location.longitude
        except Exception as e:
            print(f"Geocoding failed: {e}")

    if target_lat is None or target_lon is None or pd.isna(target_lat) or pd.isna(target_lon):
        return pd.DataFrame()

    R = 6371
    lat1, lon1 = np.radians(target_lat), np.radians(target_lon)
    lat2, lon2 = np.radians(df['Latitude']), np.radians(df['Longitude'])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    a = np.sin(dlat / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin(dlon / 2) ** 2
    df = df.copy()
    df['distance'] = (R * 2 * np.arctan2(np.sqrt(a), np.sqrt(1 - a))).round(2)
    nearby_df = df[df['distance'] <= distance_km].copy().sort_values('distance')
    cols = [c for c in ['Hospital_Name', 'Location', 'distance'] if c in nearby_df.columns]
    return nearby_df[cols].head(50)
