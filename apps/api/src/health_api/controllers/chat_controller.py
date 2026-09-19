from fastapi import Request
from fastapi.responses import StreamingResponse
from health_api.schemas.chat import (
    ChatRequest,
    ChatResponse,
    FeedbackRequest,
    FollowUpsRequest,
)
from health_api.services import pandas_agent
from health_api.services.rag import query_flow
from health_api.services.rag import query_cache
from health_api.services.rag.followups import suggest_follow_ups
from health_api.services.rag.observability import log_rag_event
from health_api.services import translation
import json
import time

# Re-exported for route response_model + backward compat.
__all__ = [
    "ChatRequest",
    "ChatResponse",
    "FeedbackRequest",
    "FollowUpsRequest",
    "chat_endpoint",
    "submit_feedback",
    "feedback_summary",
    "follow_ups_endpoint",
    "find_nearby_hospitals",
]

# Backward-compat shims: DF LRU + limits now live in services/pandas_agent
# and schemas/chat, but tests / external imports reference controller names.
from health_api.schemas.chat import (
    CHAT_MAX_CHARS as CHAT_MAX_CHARS,
    HISTORY_MAX_CONTENT as HISTORY_MAX_CONTENT,
    HISTORY_MAX_MESSAGES as HISTORY_MAX_MESSAGES,
)
from health_api.services.pandas_agent import (
    AGENT_TIMEOUT_SECONDS as AGENT_TIMEOUT_SECONDS,
    MAX_AGENT_ROWS as MAX_AGENT_ROWS,
)

_DF_CACHE_MAX_ENTRIES = pandas_agent._DF_CACHE_MAX_ENTRIES
DF_CACHE = pandas_agent._DF_CACHE
_df_cache_get = pandas_agent._df_cache_get
_df_cache_put = pandas_agent._df_cache_put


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

# DataFrame LRU + pandas agent live in services/pandas_agent (threadpool-only;
# the controller never touches pandas/CSV on the event loop).

async def chat_endpoint(request: ChatRequest, http_request: Request | None = None):
    from fastapi.concurrency import run_in_threadpool

    async def _disconnected() -> bool:
        try:
            return bool(http_request is not None and await http_request.is_disconnected())
        except Exception:
            return False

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
            
    # Simple router: data queries go to the pandas service (threadpool-only).
    is_data_query = any(keyword in query for keyword in ["chart", "plot", "graph", "trend", "analysis", "csv", "data", "hospital", "find", "location", "search", "list", "near"])

    if is_data_query:
        intent, location_query, distance_km = await pandas_agent.extract_intent(request.text)

    df = await pandas_agent.get_dataframe() if is_data_query else None

    if is_data_query and df is not None:
        # FAST PATH: direct geospatial execution (threadpool — blocking haversine).
        if intent == "nearby_search" and location_query and 'Latitude' in df.columns and 'Longitude' in df.columns:
            try:
                print(f"Executing Fast Path: {location_query} ({distance_km} km)")
                result_df = await run_in_threadpool(
                    pandas_agent.find_nearby_hospitals, df, location_query, distance_km
                )
                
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

        # Agent path lives in services/pandas_agent (threadpool + timeout inside).
        context_str = ""
        if request.history:
            context_str = "Previous Conversation:\n"
            for msg in request.history[-5:]:
                context_str += f"{msg['role'].capitalize()}: {msg['content']}\n"
            context_str += "\nCurrent Query: "

        final_query = context_str + request.text

        try:
            if await _disconnected():
                return ChatResponse(message="Request cancelled.")
            response_text = await pandas_agent.run_pandas_agent(df, final_query)
            if response_text is None:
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

            # Abort immediately if the tab closed before streaming started.
            if await _disconnected():
                return

            # --- Cache hit: replay the stored answer through the same SSE
            # shape so the UX is uniform, skipping embed+retrieve+generate.
            # (Cache stores the ENGLISH answer; translation happens on replay.)
            if cached is not None:
                answer, cached_sources = cached
                try:
                    display = await translation.translate_to_async(answer, request.language) if needs_translation else answer
                    for slice_ in _replay_slices(display):
                        if await _disconnected():
                            return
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
                if await _disconnected():
                    return
                # 1. Condense — skipped entirely when history is empty
                standalone = await query_flow.condense_question(request.text, chat_history)
                t1 = time.perf_counter()
                if await _disconnected():
                    return

                # 2. Retrieve — returns docs + structured citation sources
                docs, sources = await query_flow.retrieve(standalone)
                client_sources = _client_sources(sources)
                t2 = time.perf_counter()

                if needs_translation:
                    # Generate fully in English, translate once, replay slices.
                    full_answer = await query_flow.answer_once(standalone, docs, detailed=is_detailed)
                    t3 = time.perf_counter()
                    if await _disconnected():
                        return
                    display = await translation.translate_to_async(full_answer, request.language)
                    for slice_ in _replay_slices(display):
                        if await _disconnected():
                            return
                        yield f"data: {_json.dumps({'token': slice_})}\n\n"
                else:
                    # 3. Stream answer tokens (guardrails/disclaimer applied inside)
                    full_answer_parts: list[str] = []
                    async for token in query_flow.stream_answer(standalone, docs, detailed=is_detailed):
                        if await _disconnected():
                            return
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
    """Backward-compat shim — implementation lives in services/pandas_agent."""
    return pandas_agent.find_nearby_hospitals(df, location_query, distance_km)