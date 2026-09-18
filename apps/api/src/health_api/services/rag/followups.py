"""Follow-up question suggestions.

After an answer completes, one cheap small-model call proposes 3 natural
follow-up questions. Failure is non-fatal — the UI simply shows none.
"""
from health_api.services.llm.client import get_chat_llm

# Versioned with query_flow.PROMPT_VERSION (single prompt-version pin for the
# whole answer path). WHY: eval reports stamp one version covering condense,
# answer, and follow-up prompts together.
FOLLOWUP_PROMPT_VERSION = "v1"

_PROMPT = """Based on this health-assistant exchange, propose exactly 3 short follow-up \
questions the user might naturally ask next.

Rules:
- Each question must be answerable from health documents or health data.
- Max 12 words each, same language as the user's question.
- Output ONLY a JSON array of 3 strings, nothing else.

User question: {question}

Assistant answer (truncated): {answer}
"""

# Cheap model, tiny budget: ~200ms, negligible cost.
_MAX_ANSWER_CHARS = 600


async def suggest_follow_ups(question: str, answer: str) -> list[str]:
    """Return up to 3 follow-up questions, or [] on any failure."""
    try:
        llm = get_chat_llm(temperature=0.3, purpose="condense", max_tokens=150)
        prompt = _PROMPT.format(
            question=(question or "")[:500],
            answer=(answer or "")[:_MAX_ANSWER_CHARS],
        )
        response = await llm.ainvoke(prompt)
        raw = (response.content or "").strip()
        raw = raw.replace("```json", "").replace("```", "").strip()

        import json

        parsed = json.loads(raw)
        if not isinstance(parsed, list):
            return []

        cleaned = []
        for item in parsed[:3]:
            if isinstance(item, str) and item.strip():
                cleaned.append(item.strip()[:120])
        return cleaned
    except Exception as e:
        print(f"Follow-up suggestion failed (non-fatal): {e}")
        return []
