from app.llm.base import LLMError, LLMReply


class FakeLLM:
    """Scripted LLM: each chat() call pops the next reply (or raises it if it is an exception)."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.calls: list[dict] = []

    def chat(self, messages, tools=None, temperature=0.2, timeout=25.0):
        self.calls.append({"messages": messages, "tools": tools})
        if not self.replies:
            raise LLMError("fake llm exhausted")
        nxt = self.replies.pop(0)
        if isinstance(nxt, Exception):
            raise nxt
        if isinstance(nxt, str):
            return LLMReply(nxt, [], "fake")
        return nxt
