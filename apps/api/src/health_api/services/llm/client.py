"""Shared LLM client factory (Lightning AI, OpenAI-compatible)."""
import os

from langchain_openai import ChatOpenAI

LLM_BASE_URL = "https://lightning.ai/api/v1"
LLM_MODEL = "lightning-ai/llama-3.3-70b"


def get_chat_llm(temperature: float = 0.3) -> ChatOpenAI:
    """Chat model used across chat / analytics / insights endpoints."""
    api_key = os.getenv("LIGHTNING_API_KEY")
    if not api_key:
        raise RuntimeError("LIGHTNING_API_KEY is not configured")
    return ChatOpenAI(
        openai_api_base=LLM_BASE_URL,
        api_key=api_key,
        model_name=LLM_MODEL,
        temperature=temperature,
    )
