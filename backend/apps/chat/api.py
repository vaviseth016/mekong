"""In-app Chat REST API router (/api/v1/chat/*)."""

from __future__ import annotations

from uuid import UUID

from django.http import JsonResponse
from ninja import File, Router, Schema
from ninja.files import UploadedFile

from apps.accounts.auth import AuthBearer
from apps.common.security import get_trusted_client_ip, hash_ip

from .services import ChatService, serialize_conversation, serialize_message

router = Router()


class StartConversationIn(Schema):
    listing_id: UUID
    initial_message: str | None = None


class SendMessageIn(Schema):
    body: str


class ReactMessageIn(Schema):
    emoji: str


class ReportConversationIn(Schema):
    reason: str
    details: str = ""


@router.get("/unread-count", auth=AuthBearer())
def chat_unread_count(request):
    return {"unread_count": ChatService.get_unread_count(user=request.auth)}


@router.get("/conversations", auth=AuthBearer())
def list_conversations(request, limit: int = 30):
    convs = ChatService.list_conversations(user=request.auth, limit=limit)
    return {"items": [serialize_conversation(c, request.auth) for c in convs]}


@router.post("/conversations", auth=AuthBearer())
def start_conversation(request, payload: StartConversationIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    conv, created = ChatService.get_or_create_conversation(
        buyer=request.auth,
        listing_id=payload.listing_id,
        initial_message=payload.initial_message,
        ip_hash=ip_hash,
    )
    return JsonResponse(
        serialize_conversation(conv, request.auth),
        status=201 if created else 200,
    )


@router.get("/conversations/{conversation_id}/messages", auth=AuthBearer())
def list_messages(
    request,
    conversation_id: UUID,
    after_id: UUID | None = None,
    before_id: UUID | None = None,
    reactions_since: str | None = None,
    limit: int = 40,
):
    return ChatService.list_messages(
        user=request.auth,
        conversation_id=conversation_id,
        after_id=after_id,
        before_id=before_id,
        reactions_since=reactions_since,
        limit=limit,
    )


@router.post("/conversations/{conversation_id}/messages", auth=AuthBearer())
def send_message(request, conversation_id: UUID, payload: SendMessageIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    msg = ChatService.send_message(
        user=request.auth,
        conversation_id=conversation_id,
        body=payload.body,
        ip_hash=ip_hash,
    )
    return JsonResponse(
        serialize_message(msg, viewer=request.auth, reactions_override=[]),
        status=201,
    )


@router.post("/messages/{message_id}/react", auth=AuthBearer())
def react_to_message(request, message_id: UUID, payload: ReactMessageIn):
    return ChatService.toggle_reaction(
        user=request.auth,
        message_id=message_id,
        emoji=payload.emoji,
    )


@router.post("/conversations/{conversation_id}/audio", auth=AuthBearer())
def send_voice_message(
    request,
    conversation_id: UUID,
    file: UploadedFile = File(...),
    duration_sec: int = 0,
):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    raw_bytes = file.read()
    msg = ChatService.send_voice_message(
        user=request.auth,
        conversation_id=conversation_id,
        raw_bytes=raw_bytes,
        duration_sec=duration_sec,
        ip_hash=ip_hash,
    )
    return JsonResponse(
        serialize_message(msg, viewer=request.auth, reactions_override=[]),
        status=201,
    )


@router.post("/conversations/{conversation_id}/read", auth=AuthBearer())
def mark_read(request, conversation_id: UUID):
    ChatService.mark_read(user=request.auth, conversation_id=conversation_id)
    return {"ok": True, "unread_count": ChatService.get_unread_count(user=request.auth)}


@router.post("/conversations/{conversation_id}/block", auth=AuthBearer())
def block_conversation(request, conversation_id: UUID):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    conv = ChatService.set_block(
        user=request.auth,
        conversation_id=conversation_id,
        block=True,
        ip_hash=ip_hash,
    )
    return serialize_conversation(conv, request.auth)


@router.post("/conversations/{conversation_id}/unblock", auth=AuthBearer())
def unblock_conversation(request, conversation_id: UUID):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    conv = ChatService.set_block(
        user=request.auth,
        conversation_id=conversation_id,
        block=False,
        ip_hash=ip_hash,
    )
    return serialize_conversation(conv, request.auth)


@router.post("/conversations/{conversation_id}/report", auth=AuthBearer())
def report_conversation(request, conversation_id: UUID, payload: ReportConversationIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    return ChatService.report_conversation(
        user=request.auth,
        conversation_id=conversation_id,
        reason=payload.reason,
        details=payload.details,
        ip_hash=ip_hash,
    )
