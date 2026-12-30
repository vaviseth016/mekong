"""Pluggable realtime transport seam for In-App Chat (Polling MVP -> Pub/Sub / WebSocket later)."""

from __future__ import annotations

from typing import Protocol


class ChatRealtimeAdapter(Protocol):
    """Port for pushing new chat message events to connected clients."""

    def publish_message(self, conversation_id: str, message_payload: dict) -> None: ...


class NoopChatRealtimeAdapter:
    """Default Phase 2B MVP adapter paired with client adaptive delta polling ($0/month)."""

    def publish_message(self, conversation_id: str, message_payload: dict) -> None:
        return None


def get_chat_realtime_adapter() -> ChatRealtimeAdapter:
    return NoopChatRealtimeAdapter()
