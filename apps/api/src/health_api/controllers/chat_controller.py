from fastapi import HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from health_api.services.data_service import list_csvs, get_csv_path
from health_api.services.rag import query_flow
from health_api.services.rag import query_cache
from health_api.services.rag.followups import suggest_follow_ups
from health_api.services.rag.observability import log_rag_event
from health_api.services import translation
from langchain_experimental.agents import create_pandas_dataframe_agent
from health_api.services.llm.client import get_chat_llm
import pandas as pd
import json
import os
import re
import time


# --- Hardening limits -------------------------------------------------------

CHAT_MAX_CHARS = 1000          # prompt-size cap: blunts blob pasting + injection payloads
HISTORY_MAX_MESSAGES = 20      # context window protection
HISTORY_MAX_CONTENT = 2000     # per-message cap inside history
MAX_AGENT_ROWS = 5000          # rows fed to the pandas agent (full DF kept for fast paths)
AGENT_TIMEOUT_SECONDS = 90     # wall-clock budget for agent.run


class ChatRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=CHAT_MAX_CHARS)
    mode: str = "rag"
    history: list[dict] = Field(default_factory=list, max_length=HISTORY_MAX_MESSAGES)
    language: str = "en-in"
    stream: bool = True

    @field_validator("text")
    @classmethod
    def _strip_control_chars(cls, v: str) -> str:
        # Remove control characters (keeps \n \r \t) so binary junk / terminal
        # escape sequences can't ride into prompts or stored chat logs.
        cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", v).strip()
        if not cleaned:
            raise ValueError("Message must contain visible characters")
        return cleaned

    @field_validator("history")
    @classmethod
    def _cap_history(cls, v: list[dict]) -> list[dict]:
        capped = []
        for msg in v[-HISTORY_MAX_MESSAGES:]:
            if not isinstance(msg, dict):
                continue
            capped.append({
                "role": str(msg.get("role", ""))[:16],
                "content": str(msg.get("content", ""))[:HISTORY_MAX_CONTENT],
            })
        return capped

    @field_validator("language")
    @classmethod
    def _norm_language(cls, v: str) -> str:
        return (v or "en-in").strip().lower()[:10]

class ChatResponse(BaseModel):
    message: str
    chart_data: dict = None
    sources: list[dict] = []


class FeedbackRequest(BaseModel):
    question: str = Field(..., max_length=2000)
    answer: str = Field(..., max_length=8000)
    rating: int  # +1 (thumbs up) or -1 (thumbs down)
    sources: list[dict] = Field(default_factory=list, max_length=20)
    language: str = "en-in"


class FollowUpsRequest(BaseModel):
    question: str = Field(..., max_length=500)
    answer: str = Field(..., max_length=4000)


def _client_sources(sources: list[dict]) -> list[dict]:
    """Strip internal fields (score) before sending citations to clients."""
    return [
        {"label": s.get("label"), "file": s.get("file"), "page": s.get("page")}
        for s in sources or []
    ]


def _replay_slices(text: str, step: int = 80):
    """Split a cached answer into token-sized slices so a cache hit replays
    through the same SSE shape as a live generation."""
    for i in range(0, len(text), step):
        yield text[i:i + step]

# LLMs are created lazily per flow via get_chat_llm() — no module-level
# instance. The data-analysis agent path uses raw=True (LangChain agents
# compose the LLM with LCEL internals a failover wrapper can't proxy);
# the RAG paths use the full NIM→Lightning failover wrapper.

# Global Cache for DataFrames — bounded LRU (unbounded dict = memory leak:
# every distinct CSV path pins a full DataFrame forever).
from collections import OrderedDict as _OrderedDict
import threading as _threading
DF_CACHE: _OrderedDict = _OrderedDict()
_DF_CACHE_MAX_ENTRIES = 8
_DF_CACHE_LOCK = _threading.Lock()


def _df_cache_get(key: str):
    with _DF_CACHE_LOCK:
        df = DF_CACHE.get(key)
        if df is not None:
            DF_CACHE.move_to_end(key)  # mark recently used
        return df


def _df_cache_put(key: str, df) -> None:
    with _DF_CACHE_LOCK:
        DF_CACHE[key] = df
        DF_CACHE.move_to_end(key)
        while len(DF_CACHE) > _DF_CACHE_MAX_ENTRIES:
            DF_CACHE.popitem(last=False)  # evict least-recently-used

async def chat_endpoint(request: ChatRequest):
    from fastapi.concurrency import run_in_threadpool

    # NOTE: no spell-check LLM roundtrip — the answer prompt handles typos
    # silently (see query_flow._ANSWER_PREAMBLE). This saves a full LLM call
    # (0.5-2s) on every message.
    query = request.text.lower()

    # Safety guardrail BEFORE any LLM/retrieval spend: explicit personal-dosage
    # asks get a canned refusal (see query_flow.check_input_guardrails).
    refusal = query_flow.check_input_guardrails(request.text)
    if refusal:
        return ChatResponse(message=refusal)

    # Format history for agents
    # Convert list of dicts to list of (human, ai) tuples for RAG
    chat_history = []
    for msg in request.history:
        if msg.get("role") == "user":
            chat_history.append((msg.get("content"), ""))
        elif msg.get("role") == "assistant" and chat_history:
            # Update the last tuple with the AI response
            last_human = chat_history[-1][0]
            chat_history[-1] = (last_human, msg.get("content"))
            
    # Intent Extraction
    intent = "general"
    location_query = ""
    distance_km = 5.0
    
    # Simple Router Logic
    is_data_query = any(keyword in query for keyword in ["chart", "plot", "graph", "trend", "analysis", "csv", "data", "hospital", "find", "location", "search", "list", "near"])

    if is_data_query:
        # Raw ChatOpenAI, temperature 0 for deterministic tool use — shared by
        # intent extraction + the pandas agent below.
        data_llm = get_chat_llm(temperature=0, raw=True)
        try:
            intent_prompt = f"""
            Analyze this query: "{request.text}"
            Return a JSON object with:
            - "intent": "nearby_search" if the user wants to find hospitals near a location, else "general_data".
            - "location": The specific location name to search for (e.g., "Nanavati Chowk").
            - "distance": The distance in km (default to 5.0 if not specified).
            
            Return ONLY the JSON.
            """
            intent_response = await run_in_threadpool(data_llm.invoke, intent_prompt)
            intent_data = json.loads(intent_response.content.replace("```json", "").replace("```", "").strip())
            intent = intent_data.get("intent", "general_data")
            location_query = intent_data.get("location", "")
            distance_km = float(intent_data.get("distance", 5.0))
        except Exception as e:
            print(f"Intent extraction failed: {e}")

    csv_files = list_csvs()
    
    if is_data_query and csv_files:
        # Use Pandas Agent
        csv_path = get_csv_path(csv_files[0])
        
        # Check Cache
        if csv_path in DF_CACHE:
            df = DF_CACHE[csv_path]
        else:
            df = pd.read_csv(csv_path)
            # Sanitize column names
            df.columns = df.columns.str.replace(r'[^\w\s]', '', regex=True).str.replace(' ', '_')
            
            # Pre-process coordinates for faster geospatial queries
            if 'Location_Coordinates' in df.columns:
                try:
                    # Split coordinates into Latitude and Longitude
                    # Handle cases where the split might not result in 2 columns by using n=1
                    coords = df['Location_Coordinates'].astype(str).str.split(',', n=1, expand=True)
                    if len(coords.columns) >= 2:
                        df['Latitude'] = pd.to_numeric(coords[0], errors='coerce')
                        df['Longitude'] = pd.to_numeric(coords[1], errors='coerce')
                except Exception as e:
                    print(f"Warning: Could not parse coordinates: {e}")

            DF_CACHE[csv_path] = df
            
        # FAST PATH: Direct Execution for Nearby Search
        if intent == "nearby_search" and location_query and 'Latitude' in df.columns and 'Longitude' in df.columns:
            try:
                print(f"Executing Fast Path: {location_query} ({distance_km} km)")
                result_df = find_nearby_hospitals(df, location_query, distance_km)
                
                if result_df.empty:
                    empty_msg = f"No hospitals found within {distance_km} km of '{location_query}'."
                    return ChatResponse(message=await translation.translate_to_async(empty_msg, request.language))
                
                # Generate Summary
                response_msg = f"Here are the hospitals within {distance_km} km of **{location_query}**:\n\n"
                
                # Generate Table
                table_md = result_df.to_markdown(index=False)
                response_msg += table_md + "\n\n"
                
                # Generate Highlights
                response_msg += "### ðŸ¥ Key Highlights:\n"
                
                # 1. Nearest Hospital
                nearest = result_df.iloc[0]
                response_msg += f"- **Nearest Hospital:** {nearest['Hospital_Name']} ({nearest['distance']} km)\n"
                
                # 2. Specialty Hospitals
                specialties = []
                keywords = {
                    "Heart": ["Heart", "Cardiac"],
                    "Eye": ["Eye", "Ophthal"],
                    "Maternity": ["Maternity", "Women", "Prasuti"],
                    "Ortho": ["Ortho", "Bone"],
                    "Neuro": ["Neuro", "Brain"],
                    "Kidney": ["Kidney", "Renal", "Uro"],
                    "Cancer": ["Cancer", "Onco"],
                    "Children": ["Child", "Pediatric"]
                }
                
                found_specialties = set()
                for index, row in result_df.iterrows():
                    name = row['Hospital_Name']
                    for spec, keys in keywords.items():
                        if any(k.lower() in name.lower() for k in keys):
                            if spec not in found_specialties:
                                specialties.append(f"{spec} ({name})")
                                found_specialties.add(spec)
                
                if specialties:
                    response_msg += f"- **Specialty Hospitals:** {', '.join(specialties[:3])}" # Limit to 3
                    if len(specialties) > 3:
                        response_msg += "..."
                    response_msg += "\n"

                # 3. Clusters (Most common location)
                if 'Location' in result_df.columns:
                    common_loc = result_df['Location'].mode()
                    if not common_loc.empty:
                         response_msg += f"- **Major Cluster:** Many hospitals are located in *{common_loc[0]}*.\n"

                translated_msg = await translation.translate_to_async(response_msg, request.language)
                return ChatResponse(message=translated_msg)
            except Exception as e:
                print(f"Fast Path failed: {e}. Falling back to Agent.")

        # System Prompt
        # System Prompt
        # Use single f-string for clarity and proper escaping
        # We use triple curly braces {{{ or }}}} where we want LITERAL { or } in the final prompt (which LangChain will parse)
        # LangChain needs { to be escaped as {{ in its template.
        # So we need output string to have {{ param }}.
        # In f-string: {{ -> {. So {{{{ -> {{.
        # Thus: {{{{ "key": "value" }}}} -> {{ "key": "value" }} (Python string) -> { "key": "value" } (LangChain template)
        
        # System Prompt
        # SPLIT PROMPT to avoid f-string escaping hell.
        # Part 1: Static instructions (Standard Python String)
        # We need to escape { as {{ for LangChain.
        
        static_prefix = """
        You are a data analysis agent specialized in HEALTH and MEDICAL data. 
        
        RESTRICT YOUR DOMAIN:
        1. You are a **Regional Health Assistant**.
        2. You SHOULD answer questions related to health, diseases, medical data, hospital locations, and outbreaks.
        3. If the answer is in the provided dataset, use it. If not, use your general medical knowledge.
        4. **CRITICAL:** If the user asks about a clearly NON-MEDICAL topic (e.g., "what is love", "describe a bike", "jokes", "coding", "movies"), you MUST reply with: "I am a health assistant and can only help with medical or health-related queries." and STOP.
        
        IMPORTANT:
        1. ALWAYS import pandas as pd and numpy as np at the beginning of your python code blocks. The environment does not have them pre-loaded.
        2. The dataset has 'Latitude' and 'Longitude' columns. USE THEM for distance calculations.
        3. When looking for a specific hospital (e.g., "Nanavati Chowk Hospital"), perform a FUZZY SEARCH on 'Hospital_Name' or 'Location' columns. It might be listed as "Nanavati Hospital".
        4. To find "X km near Y":
            a. First, find the coordinates of Y.
            b. Then, calculate the distance of all other rows from Y's coordinates.
            c. Filter for rows where distance <= X.
        5. If the user asks for a list or table, ensure there are NO DUPLICATE entries.
        6. Format the output cleanly as a Markdown table.
        7. If the user asks for a chart, graph, or plot, you MUST return a JSON object in the following format:
        {{
            "text_response": "Here is the chart...",
            "chart_data": {{
                "type": "bar", 
                "labels": ["Label1", "Label2"],
                "datasets": [
                    {{
                        "label": "Dataset Label",
                        "data": [10, 20]
                    }}
                ]
            }}
        }}
        Do not wrap the JSON in markdown code blocks. Just return the raw JSON string.
        If the user just asks a question about the data without a chart, just answer normally.
        """

        # Part 2: Dynamic instructions (F-String)
        # We need {{ for LangChain, which means {{{{ in f-string.
        # NOTE: answers are always ENGLISH — the controller translates the
        # final answer once via the shared translation service (consistent
        # quality; per-prompt language instructions were unreliable).

        # Hardening: never hand the agent more than MAX_AGENT_ROWS of raw data
        # (limits prompt size and what generated code can iterate over).
        # A seeded sample keeps distributions representative on huge CSVs.
        if len(df) > MAX_AGENT_ROWS:
            agent_df = df.sample(n=MAX_AGENT_ROWS, random_state=42)
            row_note = f"\n        8. The dataset view you have contains {MAX_AGENT_ROWS} randomly sampled rows of {len(df)} total — treat statistics as estimates."
        else:
            agent_df = df
            row_note = ""

        dynamic_prefix = f"""
        CRITICAL INSTRUCTIONS:
        1. **Language:** Respond in English. Translate nothing yourself.
        2. **Final Answer:** ALWAYS output "Final Answer:" when you have the result.
        3. **Stop:** Once you output "Final Answer:", STOP generating text.
        4. **Charts:** If generating a chart JSON:
            - Calculate the data first.
            - **IMPORTANT:** Print the JSON object as a **SINGLE LINE** string to avoid Python syntax errors in the tool.
            - Example: `print({{{{"text_response": "...", "chart_data": ...}}}})`{row_note}
        """

        prefix = static_prefix + dynamic_prefix

        agent = create_pandas_dataframe_agent(
            data_llm,
            agent_df,
            verbose=True,
            prefix=prefix,
            agent_type="zero-shot-react-description",
            allow_dangerous_code=True,
            handle_parsing_errors=True,
            max_iterations=5,
            early_stopping_method="generate"
        )

        # Add context to query for Pandas Agent
        context_str = ""
        if request.history:
            context_str = "Previous Conversation:\n"
            for msg in request.history[-5:]: # Last 5 messages
                context_str += f"{msg['role'].capitalize()}: {msg['content']}\n"
            context_str += "\nCurrent Query: "

        final_query = context_str + request.text

        try:
            # Run with a wall-clock timeout so a runaway agent loop cannot pin
            # a threadpool worker indefinitely. (The underlying thread may
            # still finish in the background after we time out — real isolation
            # needs a subprocess/container; this bounds user-facing latency.)
            from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout

            with ThreadPoolExecutor(max_workers=1) as executor:
                future = executor.submit(agent.run, final_query)
                try:
                    response_text = await run_in_threadpool(future.result, AGENT_TIMEOUT_SECONDS)
                except FutureTimeout:
                    return ChatResponse(
                        message="The analysis took too long and was stopped. Try narrowing your question "
                                "(for example, filter by one location or disease)."
                    )

            try:
                cleaned_response = response_text.replace("```json", "").replace("```", "").strip()
                # Try to parse as JSON
                response_json = json.loads(cleaned_response)

                if "chart_data" in response_json:
                    message = response_json.get("text_response") or response_json.get("message") or "Here is the chart."
                    translated_message = await translation.translate_to_async(message, request.language)
                    return ChatResponse(
                        message=translated_message,
                        chart_data=response_json["chart_data"]
                    )
            except json.JSONDecodeError:
                pass

            translated = await translation.translate_to_async(response_text, request.language)
            return ChatResponse(message=translated)

        except Exception as e:
             return ChatResponse(message=f"Error analyzing data: {str(e)}")

    else:
        # Manual RAG flow: cache check → condense (only if history) → retrieve → stream answer
        is_detailed = any(keyword in request.text.lower() for keyword in ["detail", "explain", "comprehensive", "elaborate", "long"])

        cached = query_cache.get(request.text, request.language)

        # Translation flow: answers are ALWAYS generated in English, then
        # translated once via the shared service. Non-English requests therefore
        # run the non-streaming path internally and replay the translated answer
        # through the same SSE shape (token slices), so clients see one protocol.
        needs_translation = not translation.is_english(request.language)

        async def _emit_follow_ups(full_answer_en: str, standalone_q: str):
            """One cheap small-model call for 3 suggested follow-ups; emitted as
            its own SSE frame after `done` (old clients ignore unknown frames)."""
            try:
                suggestions = await suggest_follow_ups(standalone_q or request.text, full_answer_en)
                if suggestions and needs_translation:
                    from fastapi.concurrency import run_in_threadpool as _ri

                    def _translate_all() -> list[str]:
                        return [translation.translate_to(s, request.language) for s in suggestions]

                    suggestions = await _ri(_translate_all)
                if suggestions:
                    import json as _json
                    yield f"data: {_json.dumps({'follow_ups': suggestions})}\n\n"
            except Exception as e:
                print(f"Follow-up frame skipped: {e}")

        async def _sse_generator():
            import json as _json

            # --- Cache hit: replay the stored answer through the same SSE
            # shape so the UX is uniform, skipping embed+retrieve+generate.
            # (Cache stores the ENGLISH answer; translation happens on replay.)
            if cached is not None:
                answer, cached_sources = cached
                try:
                    display = await translation.translate_to_async(answer, request.language) if needs_translation else answer
                    for slice_ in _replay_slices(display):
                        yield f"data: {_json.dumps({'token': slice_})}\n\n"
                    yield f"data: {_json.dumps({'done': True, 'cached': True, 'sources': cached_sources})}\n\n"
                except Exception as e:
                    print(f"RAG cache replay error: {e}")
                    yield f"data: {_json.dumps({'done': True, 'cached': True, 'sources': []})}\n\n"
                log_rag_event(
                    q=request.text, standalone_q="", chunks=[],
                    t_condense_ms=0, t_retrieve_ms=0, t_answer_ms=0, cached=True,
                )
                yield "data: [DONE]\n\n"
                return

            try:
                t0 = time.perf_counter()
                # 1. Condense — skipped entirely when history is empty
                standalone = await query_flow.condense_question(request.text, chat_history)
                t1 = time.perf_counter()

                # 2. Retrieve — returns docs + structured citation sources
                docs, sources = await query_flow.retrieve(standalone)
                client_sources = _client_sources(sources)
                t2 = time.perf_counter()

                if needs_translation:
                    # Generate fully in English, translate once, replay slices.
                    full_answer = await query_flow.answer_once(standalone, docs, detailed=is_detailed)
                    t3 = time.perf_counter()
                    display = await translation.translate_to_async(full_answer, request.language)
                    for slice_ in _replay_slices(display):
                        yield f"data: {_json.dumps({'token': slice_})}\n\n"
                else:
                    # 3. Stream answer tokens (guardrails/disclaimer applied inside)
                    full_answer_parts: list[str] = []
                    async for token in query_flow.stream_answer(standalone, docs, detailed=is_detailed):
                        full_answer_parts.append(token)
                        yield f"data: {_json.dumps({'token': token})}\n\n"
                    full_answer = "".join(full_answer_parts)
                    t3 = time.perf_counter()

                # 4. Final frame: sources for the answer
                yield f"data: {_json.dumps({'done': True, 'sources': client_sources})}\n\n"

                query_cache.put(request.text, request.language, full_answer, client_sources)

                # 5. Follow-up suggestions (cheap background call, own frame)
                async for frame in _emit_follow_ups(full_answer, standalone):
                    yield frame

                log_rag_event(
                    q=request.text,
                    standalone_q=standalone,
                    chunks=[
                        {"file": s.get("file"), "page": s.get("page"), "score": s.get("score")}
                        for s in sources
                    ],
                    t_condense_ms=(t1 - t0) * 1000,
                    t_retrieve_ms=(t2 - t1) * 1000,
                    t_answer_ms=(t3 - t2) * 1000,
                )
            except Exception as e:
                print(f"RAG stream error: {e}")
                yield f"data: {_json.dumps({'token': 'Sorry, something went wrong while generating the answer.'})}\n\n"
                yield f"data: {_json.dumps({'done': True, 'sources': []})}\n\n"
            yield "data: [DONE]\n\n"

        if request.stream:
            return StreamingResponse(
                _sse_generator(),
                media_type="text/event-stream",
                headers={
                    "Cache-Control": "no-cache",
                    "X-Accel-Buffering": "no",
                },
            )

        # Non-streaming variant (tests / curl)
        try:
            if cached is not None:
                answer, cached_sources = cached
                if needs_translation:
                    answer = await translation.translate_to_async(answer, request.language)
                log_rag_event(
                    q=request.text, standalone_q="", chunks=[],
                    t_condense_ms=0, t_retrieve_ms=0, t_answer_ms=0, cached=True,
                )
                return ChatResponse(message=answer, sources=cached_sources)

            t0 = time.perf_counter()
            standalone = await query_flow.condense_question(request.text, chat_history)
            t1 = time.perf_counter()
            docs, sources = await query_flow.retrieve(standalone)
            t2 = time.perf_counter()
            answer = await query_flow.answer_once(standalone, docs, detailed=is_detailed)
            t3 = time.perf_counter()

            if needs_translation:
                answer = await translation.translate_to_async(answer, request.language)

            client_sources = _client_sources(sources)
            query_cache.put(request.text, request.language, answer, client_sources)
            log_rag_event(
                q=request.text,
                standalone_q=standalone,
                chunks=[
                    {"file": s.get("file"), "page": s.get("page"), "score": s.get("score")}
                    for s in sources
                ],
                t_condense_ms=(t1 - t0) * 1000,
                t_retrieve_ms=(t2 - t1) * 1000,
                t_answer_ms=(t3 - t2) * 1000,
            )
            return ChatResponse(message=answer, sources=client_sources)
        except Exception as e:
            return ChatResponse(message=f"Error retrieving information: {str(e)}")


async def submit_feedback(payload: FeedbackRequest, http_request: Request):
    """Capture thumbs up/down on an answer together with question + sources.

    This record is the raw material for prompt regression tests, rerank tuning
    and Langfuse eval datasets — cheap to store now, invaluable later.
    """
    from health_api.core.rate_limit import resolve_identity
    from health_api.services.rag import feedback_store

    identity = await resolve_identity(http_request)
    record = feedback_store.record_feedback(
        user_id=identity,
        question=payload.question,
        answer=payload.answer,
        rating=payload.rating,
        sources=payload.sources,
        language=payload.language,
    )
    return {"status": "recorded", "rating": record["rating"]}


async def feedback_summary():
    """Aggregate counts for admin dashboards."""
    from health_api.services.rag import feedback_store

    return feedback_store.summary()


async def follow_ups_endpoint(payload: FollowUpsRequest):
    """Explicit endpoint for follow-up suggestions (the SSE stream already
    emits them; this lets clients fetch more/regenerate on demand)."""
    suggestions = await suggest_follow_ups(payload.question, payload.answer)
    return {"follow_ups": suggestions}

def find_nearby_hospitals(df, location_query, distance_km):
    import numpy as np
    
    # 1. Find Target Location (Fuzzy Match)
    # Simple case-insensitive contains search for speed
    target_rows = df[df.astype(str).apply(lambda x: x.str.contains(location_query, case=False, na=False)).any(axis=1)]
    
    target_lat = None
    target_lon = None
    
    if not target_rows.empty:
        # Take the first match from CSV
        target_lat = target_rows.iloc[0]['Latitude']
        target_lon = target_rows.iloc[0]['Longitude']
    else:
        # Fallback: Try Geocoding with Nominatim (Free)
        try:
            from geopy.geocoders import Nominatim
            geolocator = Nominatim(user_agent="health_chatbot_app")
            location = geolocator.geocode(location_query)
            if location:
                target_lat = location.latitude
                target_lon = location.longitude
                print(f"Geocoded '{location_query}': {target_lat}, {target_lon}")
        except Exception as e:
            print(f"Geocoding failed: {e}")

    if target_lat is None or target_lon is None or pd.isna(target_lat) or pd.isna(target_lon):
        return pd.DataFrame()

    # 2. Vectorized Haversine Distance
    R = 6371  # Earth radius in km
    
    lat1 = np.radians(target_lat)
    lon1 = np.radians(target_lon)
    lat2 = np.radians(df['Latitude'])
    lon2 = np.radians(df['Longitude'])
    
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    
    a = np.sin(dlat/2)**2 + np.cos(lat1) * np.cos(lat2) * np.sin(dlon/2)**2
    c = 2 * np.arctan2(np.sqrt(a), np.sqrt(1-a))
    
    df['distance'] = R * c
    
    # 3. Filter and Sort
    nearby_df = df[df['distance'] <= distance_km].copy()
    nearby_df = nearby_df.sort_values('distance')
    
    # Round distance to 2 decimal places
    nearby_df['distance'] = nearby_df['distance'].round(2)
    
    # Select relevant columns for display
    cols_to_show = ['Hospital_Name', 'Location', 'distance']
    # Filter columns that actually exist
    cols_to_show = [c for c in cols_to_show if c in nearby_df.columns]
    
    return nearby_df[cols_to_show].head(50) # Limit to top 50 for cleaner output