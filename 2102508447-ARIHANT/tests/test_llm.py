import json
import logging

import httpx
import pytest
import respx

from app.config import Settings
from app.llm.base import LLMError, LLMReply, ToolCall
from app.llm.openai_compat import OpenAICompatProvider
from app.llm.router import FallbackRouter, build_llm_from_settings

GROQ = "https://groq.test/v1"
GEM = "https://gemini.test/v1beta/openai/"
KEY = "sk-SECRET-123"


def completion(content=None, tool_calls=None):
    msg = {"role": "assistant", "content": content}
    if tool_calls:
        msg["tool_calls"] = tool_calls
    return {"choices": [{"message": msg}]}


def groq():
    return OpenAICompatProvider("groq", GROQ, KEY, "m-groq")


def gemini():
    return OpenAICompatProvider("gemini", GEM, "gem-key", "m-gem")


@respx.mock
def test_parses_content_and_tool_calls_and_sends_auth():
    route = respx.post(f"{GROQ}/chat/completions").mock(return_value=httpx.Response(
        200, json=completion("hi", [{"id": "c1", "type": "function", "function": {
            "name": "get_month_summary", "arguments": json.dumps({"month": "2026-11"})}}])))
    reply = groq().chat([{"role": "user", "content": "yo"}], tools=[{"type": "function"}])
    assert reply == LLMReply("hi", [ToolCall("c1", "get_month_summary", {"month": "2026-11"})], "groq")
    sent = route.calls[0].request
    assert sent.headers["authorization"] == f"Bearer {KEY}"
    body = json.loads(sent.content)
    assert body["model"] == "m-groq" and body["tools"] == [{"type": "function"}]


@respx.mock
def test_base_url_with_trailing_slash_is_joined_correctly():
    respx.post(f"{GEM}chat/completions").mock(return_value=httpx.Response(200, json=completion("ok")))
    assert gemini().chat([{"role": "user", "content": "x"}]).content == "ok"


@respx.mock
def test_invalid_json_arguments_become_error_marker():
    respx.post(f"{GROQ}/chat/completions").mock(return_value=httpx.Response(
        200, json=completion(None, [{"id": "c1", "type": "function",
                                     "function": {"name": "log_expenses", "arguments": "{oops"}}])))
    call = groq().chat([{"role": "user", "content": "x"}]).tool_calls[0]
    assert call.arguments == {"_error": "invalid_json"}


@respx.mock
@pytest.mark.parametrize("response", [
    httpx.Response(429, json={"error": "rate"}),
    httpx.Response(503, text="down"),
    httpx.Response(401, json={"error": "bad key"}),
    httpx.Response(200, json={"choices": []}),
    httpx.Response(200, text="not json"),
])
def test_bad_responses_raise_llmerror(response):
    respx.post(f"{GROQ}/chat/completions").mock(return_value=response)
    with pytest.raises(LLMError):
        groq().chat([{"role": "user", "content": "x"}])


@respx.mock
def test_timeout_raises_llmerror():
    respx.post(f"{GROQ}/chat/completions").mock(side_effect=httpx.ConnectTimeout("slow"))
    with pytest.raises(LLMError):
        groq().chat([{"role": "user", "content": "x"}])


@respx.mock
def test_router_falls_back_after_429():
    respx.post(f"{GROQ}/chat/completions").mock(return_value=httpx.Response(429))
    respx.post(f"{GEM}chat/completions").mock(return_value=httpx.Response(200, json=completion("from gemini")))
    reply = FallbackRouter([groq(), gemini()]).chat([{"role": "user", "content": "x"}])
    assert reply.content == "from gemini" and reply.provider == "gemini"


@respx.mock
def test_router_raises_when_all_fail():
    respx.post(f"{GROQ}/chat/completions").mock(return_value=httpx.Response(500))
    respx.post(f"{GEM}chat/completions").mock(side_effect=httpx.ConnectError("no"))
    with pytest.raises(LLMError):
        FallbackRouter([groq(), gemini()]).chat([{"role": "user", "content": "x"}])


def test_router_with_no_providers_raises():
    with pytest.raises(LLMError):
        FallbackRouter([]).chat([{"role": "user", "content": "x"}])


@respx.mock
def test_api_key_never_appears_in_logs(caplog):
    caplog.set_level(logging.DEBUG)
    respx.post(f"{GROQ}/chat/completions").mock(return_value=httpx.Response(429, text=f"key {KEY}"))
    with pytest.raises(LLMError) as err:
        groq().chat([{"role": "user", "content": "x"}])
    assert KEY not in caplog.text and KEY not in str(err.value)


def settings(**kw):
    base = dict(database_url="sqlite://", secret_key="s", llm_primary="groq",
                llm_fallback="gemini", groq_api_key="g", gemini_api_key="m",
                groq_model="", gemini_model="", production=False)
    base.update(kw)
    return Settings(**base)


def names(router):
    return list(dict.fromkeys(p.name for p in router.providers))   # order of first appearance


def test_build_orders_primary_then_fallback():
    router = build_llm_from_settings(settings())
    assert names(router) == ["groq", "gemini"]


def test_build_skips_providers_without_keys_and_dedupes():
    assert names(build_llm_from_settings(settings(groq_api_key=""))) == ["gemini"]
    same = build_llm_from_settings(settings(llm_fallback="groq"))
    assert names(same) == ["groq"]
    assert build_llm_from_settings(settings(groq_api_key="", gemini_api_key="")).providers == []


def test_each_provider_tries_a_chain_of_models_because_quotas_are_per_model():
    router = build_llm_from_settings(settings())
    groq_models = [p.model for p in router.providers if p.name == "groq"]
    assert groq_models[0] == "openai/gpt-oss-120b" and len(groq_models) >= 3 and len(set(groq_models)) == len(groq_models)
    # primary's models all come before the fallback's
    assert [p.name for p in router.providers] == sorted((p.name for p in router.providers), key=["groq", "gemini"].index)


def test_explicit_model_setting_replaces_the_chain_and_allows_a_list():
    one = build_llm_from_settings(settings(groq_model="my-model"))
    assert [p.model for p in one.providers if p.name == "groq"] == ["my-model"]
    two = build_llm_from_settings(settings(groq_model="a, b"))
    assert [p.model for p in two.providers if p.name == "groq"] == ["a", "b"]


def test_extra_gemini_keys_become_fallback_providers_in_order():
    """Opt-in: GEMINI_API_KEYS (comma separated) adds more Gemini providers after the first."""
    from app.config import Settings
    from app.llm.router import build_llm_from_settings
    s = Settings(database_url="sqlite://", secret_key="x", llm_primary="gemini", llm_fallback="groq",
                 groq_api_key="g", gemini_api_key="k1", groq_model="only", gemini_model="gm", production=False,
                 gemini_api_keys=("k1", "k2", "k3", "k2"))
    got = [(p.name, p.api_key) for p in build_llm_from_settings(s).providers]
    assert got == [("gemini", "k1"), ("gemini", "k2"), ("gemini", "k3"), ("groq", "g")]   # no duplicates


def test_no_extra_keys_means_unchanged_behaviour():
    from app.config import Settings
    from app.llm.router import build_llm_from_settings
    s = Settings(database_url="sqlite://", secret_key="x", llm_primary="groq", llm_fallback="gemini",
                 groq_api_key="g", gemini_api_key="k1", groq_model="a", gemini_model="b", production=False)
    assert [(p.name, p.api_key) for p in build_llm_from_settings(s).providers] == [("groq", "g"), ("gemini", "k1")]


@respx.mock
def test_short_rate_limit_waits_and_retries_once_instead_of_giving_up(monkeypatch):
    """Groq's 8k tokens/minute bucket refills in seconds: wait that long rather than fall through."""
    slept = []
    monkeypatch.setattr("app.llm.openai_compat.time.sleep", lambda s: slept.append(s))
    route = respx.post(f"{GROQ}/chat/completions").mock(side_effect=[
        httpx.Response(429, headers={"retry-after": "3"}, json={"error": "rate"}),
        httpx.Response(200, json=completion("ok after wait"))])
    reply = groq().chat([{"role": "user", "content": "yo"}])
    assert reply.content == "ok after wait" and route.call_count == 2 and slept == [3.0]


@respx.mock
def test_long_rate_limit_is_not_waited_out(monkeypatch):
    """A daily quota (retry-after of hours) must fail over immediately, not hang the request."""
    slept = []
    monkeypatch.setattr("app.llm.openai_compat.time.sleep", lambda s: slept.append(s))
    route = respx.post(f"{GROQ}/chat/completions").mock(
        return_value=httpx.Response(429, headers={"retry-after": "9000"}, json={"error": "daily"}))
    with pytest.raises(LLMError):
        groq().chat([{"role": "user", "content": "yo"}])
    assert slept == [] and route.call_count == 1


@respx.mock
def test_rate_limit_without_header_is_not_retried(monkeypatch):
    monkeypatch.setattr("app.llm.openai_compat.time.sleep", lambda s: pytest.fail("should not sleep"))
    route = respx.post(f"{GROQ}/chat/completions").mock(return_value=httpx.Response(429, json={}))
    with pytest.raises(LLMError):
        groq().chat([{"role": "user", "content": "yo"}])
    assert route.call_count == 1


def test_extra_groq_keys_become_ordered_providers_per_model():
    """Opt-in: GROQ_API_KEYS (comma separated) adds more Groq keys; quotas are per key AND per model."""
    from app.config import Settings
    from app.llm.router import build_llm_from_settings
    s = Settings(database_url="sqlite://", secret_key="x", llm_primary="groq", llm_fallback="gemini",
                 groq_api_key="g1", gemini_api_key="m1", groq_model="m-a,m-b", gemini_model="gm", production=False,
                 groq_api_keys=("g1", "g2", "g3", "g2"))
    got = [(p.name, p.model, p.api_key) for p in build_llm_from_settings(s).providers if p.name == "groq"]
    assert got == [("groq", "m-a", "g1"), ("groq", "m-a", "g2"), ("groq", "m-a", "g3"),
                   ("groq", "m-b", "g1"), ("groq", "m-b", "g2"), ("groq", "m-b", "g3")]


def test_groq_keys_env_is_parsed_and_trimmed(monkeypatch):
    from app.config import get_settings
    monkeypatch.setenv("GROQ_API_KEYS", " k1 , k2,,k3 ")
    get_settings.cache_clear()
    try:
        assert get_settings().groq_api_keys == ("k1", "k2", "k3")
    finally:
        monkeypatch.delenv("GROQ_API_KEYS")
        get_settings.cache_clear()
