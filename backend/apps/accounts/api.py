"""Accounts & Auth API router (/api/v1/auth/*, /api/v1/users/me, /api/v1/sellers/{id})."""

from __future__ import annotations

from uuid import UUID

from django.conf import settings
from django.http import JsonResponse
from ninja import File, Router, Schema
from ninja.files import UploadedFile

from apps.common.adapters import get_admin_alert_adapter, get_email_adapter
from apps.common.exceptions import MekongError, ValidationDomainError
from apps.common.security import get_trusted_client_ip, hash_ip
from apps.media.services import MediaService
from apps.moderation.services import AuditLogService

from .auth import (
    AuthBearer,
    get_optional_user,
    invalidate_cached_me,
    require_admin,
    require_moderator,
    resolve_cached_me_payload,
    set_cached_me,
)
from .models import User
from .passkeys import PasskeyService
from .services import AuthService
from .telegram_bot import TelegramBotNotifier, TelegramBotService
from .trust import SellerTrustService

router = Router()


def _serialize_private_user(user: User) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "telegram_id": user.telegram_id,
        "role": user.role,
        "display_name": user.display_name,
        "username": user.username,
        "avatar_url": user.avatar_url,
        "phone_e164": user.phone_e164,
        "telegram_username": user.telegram_username,
        "default_province_id": str(user.default_province_id) if user.default_province_id else None,
        "is_identity_verified": user.is_identity_verified,
        "is_verified_contact": user.is_verified_contact,
        "is_phone_verified": user.is_phone_verified,
        "phone_verified_at": user.phone_verified_at.isoformat() if user.phone_verified_at else None,
        "email_verified_at": user.email_verified_at.isoformat() if user.email_verified_at else None,
        "status": user.status,
        "created_at": user.created_at.isoformat(),
    }


def _session_response(session: dict, status: int = 200) -> JsonResponse:
    body = {
        "access_token": session["access_token"],
        "refresh_token": session["refresh_token"],
        "token_type": session["token_type"],
        "expires_in": session["expires_in"],
        "user": _serialize_private_user(session["user"]),
    }
    resp = JsonResponse(body, status=status)
    resp.set_cookie(
        settings.AUTH_ACCESS_COOKIE_NAME,
        session["access_token"],
        max_age=session["expires_in"],
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path="/",
    )
    resp.set_cookie(
        settings.AUTH_REFRESH_COOKIE_NAME,
        session["refresh_token"],
        max_age=int(settings.JWT_REFRESH_TTL_DAYS) * 86400,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path="/",
    )
    return resp


class RegisterIn(Schema):
    email: str
    password: str
    display_name: str
    accept_tos: bool
    phone: str | None = None
    telegram: str | None = None
    captcha_token: str | None = None


class VerifyEmailIn(Schema):
    token: str


class EmailIn(Schema):
    email: str


class ResetPasswordIn(Schema):
    token: str
    new_password: str


class LoginIn(Schema):
    email: str
    password: str


class TelegramLoginIn(Schema):
    id: int
    first_name: str = ""
    last_name: str = ""
    username: str = ""
    photo_url: str = ""
    auth_date: int
    hash: str
    accept_tos: bool = True


class RefreshIn(Schema):
    refresh_token: str | None = None


class UpdateProfileIn(Schema):
    display_name: str | None = None
    username: str | None = None
    phone: str | None = None
    telegram: str | None = None
    default_province_id: UUID | None = None


class DeleteAccountIn(Schema):
    confirmation: str


@router.post("/auth/register")
def register(request, payload: RegisterIn):
    client_ip = get_trusted_client_ip(request)
    user, _raw_token = AuthService.register(
        email=payload.email,
        password=payload.password,
        display_name=payload.display_name,
        accept_tos=payload.accept_tos,
        phone=payload.phone,
        telegram=payload.telegram,
        captcha_token=payload.captcha_token,
        client_ip=client_ip,
        ip_hash=hash_ip(client_ip),
    )
    return JsonResponse(
        {
            "user": _serialize_private_user(user),
            "verification_required": True,
            "message": "Account created. Please verify your email before publishing listings.",
        },
        status=201,
    )


@router.post("/auth/verify-email")
def verify_email(request, payload: VerifyEmailIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = AuthService.verify_email(payload.token, ip_hash=ip_hash)
    invalidate_cached_me(user.id)
    return {"verified": True, "user": _serialize_private_user(user)}


@router.post("/auth/resend-verification")
def resend_verification(request, payload: EmailIn):
    AuthService.resend_verification(payload.email, client_ip=get_trusted_client_ip(request))
    return {"sent": True}


@router.post("/auth/forgot-password")
def forgot_password(request, payload: EmailIn):
    AuthService.forgot_password(payload.email, client_ip=get_trusted_client_ip(request))
    return {"message": "If an account exists for that email, a reset link has been sent."}


@router.post("/auth/reset-password")
def reset_password(request, payload: ResetPasswordIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    AuthService.reset_password(payload.token, payload.new_password, ip_hash=ip_hash)
    return {"reset": True}


@router.post("/auth/login")
def login(request, payload: LoginIn):
    client_ip = get_trusted_client_ip(request)
    session = AuthService.login(
        email=payload.email,
        password=payload.password,
        client_ip=client_ip,
        ip_hash=hash_ip(client_ip),
    )
    return _session_response(session)


@router.post("/auth/telegram")
def telegram_login(request, payload: TelegramLoginIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    data = payload.model_dump(exclude={"accept_tos"})
    session = AuthService.telegram_login(payload=data, accept_tos=payload.accept_tos, ip_hash=ip_hash)
    return _session_response(session)


@router.post("/auth/refresh")
def refresh(request):
    import json

    body_token = None
    if request.body:
        try:
            data = json.loads(request.body.decode("utf-8"))
            if isinstance(data, dict):
                body_token = data.get("refresh_token")
        except (ValueError, UnicodeDecodeError):
            pass
    raw_token = body_token or request.COOKIES.get(settings.AUTH_REFRESH_COOKIE_NAME)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    session = AuthService.refresh(raw_token or "", ip_hash=ip_hash)
    return _session_response(session)


@router.post("/auth/logout", auth=AuthBearer())
def logout(request):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    raw_refresh = request.COOKIES.get(settings.AUTH_REFRESH_COOKIE_NAME)
    AuthService.logout(request.auth, raw_refresh, ip_hash=ip_hash)
    resp = JsonResponse({"logged_out": True})
    resp.delete_cookie(settings.AUTH_ACCESS_COOKIE_NAME, path="/")
    resp.delete_cookie(settings.AUTH_REFRESH_COOKIE_NAME, path="/")
    return resp


@router.get("/users/me")
def get_me(request):
    cached_data, user = resolve_cached_me_payload(request)
    if cached_data is not None:
        return cached_data
    assert user is not None
    data = _serialize_private_user(user)
    set_cached_me(user, data)
    return data


@router.get("/users/me/summary", auth=AuthBearer())
def get_me_summary(request):
    return AuthService.get_account_summary(request.auth)


@router.post("/users/me/avatar", auth=AuthBearer())
def upload_my_avatar(request, file: UploadedFile = File(...)):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    MediaService.upload_avatar(user=request.auth, raw_bytes=file.read(), ip_hash=ip_hash)
    request.auth.refresh_from_db()
    data = _serialize_private_user(request.auth)
    set_cached_me(request.auth, data)
    return data


@router.delete("/users/me/avatar", auth=AuthBearer())
def delete_my_avatar(request):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    MediaService.delete_avatar(user=request.auth, ip_hash=ip_hash)
    request.auth.refresh_from_db()
    data = _serialize_private_user(request.auth)
    set_cached_me(request.auth, data)
    return data


class ChangePasswordIn(Schema):
    current_password: str
    new_password: str


@router.post("/users/me/change-password", auth=AuthBearer())
def change_password(request, payload: ChangePasswordIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = AuthService.change_password(
        user=request.auth,
        current_password=payload.current_password,
        new_password=payload.new_password,
        ip_hash=ip_hash,
    )
    session = AuthService.issue_session(user)
    return _session_response(session)


class AdminUserStatusIn(Schema):
    action: str
    reason: str = ""


class AdminUserRoleIn(Schema):
    role: str


@router.get("/admin/users", auth=AuthBearer())
def admin_list_users(request, q: str = "", role: str = "all", status: str = "all", limit: int = 50):
    require_moderator(request.auth)
    return {"items": AuthService.admin_list_users(q=q, role=role, status=status, limit=limit)}


@router.post("/admin/users/{user_id}/verify-email", auth=AuthBearer())
def admin_verify_user_email(request, user_id: UUID):
    require_admin(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = AuthService.admin_verify_user_email(actor=request.auth, target_user_id=user_id, ip_hash=ip_hash)
    invalidate_cached_me(user.id)
    return _serialize_private_user(user)


@router.post("/admin/users/{user_id}/status", auth=AuthBearer())
def admin_set_user_status(request, user_id: UUID, payload: AdminUserStatusIn):
    require_moderator(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = AuthService.admin_set_user_status(
        actor=request.auth,
        target_user_id=user_id,
        action=payload.action,
        reason=payload.reason,
        ip_hash=ip_hash,
    )
    invalidate_cached_me(user.id)
    return _serialize_private_user(user)


@router.post("/admin/users/{user_id}/role", auth=AuthBearer())
def admin_set_user_role(request, user_id: UUID, payload: AdminUserRoleIn):
    require_admin(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = AuthService.admin_set_user_role(
        actor=request.auth,
        target_user_id=user_id,
        role=payload.role,
        ip_hash=ip_hash,
    )
    invalidate_cached_me(user.id)
    return _serialize_private_user(user)


@router.patch("/users/me", auth=AuthBearer())
def update_me(request, payload: UpdateProfileIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = AuthService.update_profile(
        user=request.auth,
        display_name=payload.display_name,
        username=payload.username,
        phone=payload.phone,
        telegram=payload.telegram,
        default_province_id=payload.default_province_id,
        ip_hash=ip_hash,
    )
    data = _serialize_private_user(user)
    set_cached_me(user, data)
    return data


@router.delete("/users/me", auth=AuthBearer())
def delete_me(request, payload: DeleteAccountIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user_id = request.auth.id
    AuthService.delete_own_account(user=request.auth, confirmation=payload.confirmation, ip_hash=ip_hash)
    invalidate_cached_me(user_id)
    resp = JsonResponse({"deleted": True})
    resp.delete_cookie(settings.AUTH_ACCESS_COOKIE_NAME, path="/")
    resp.delete_cookie(settings.AUTH_REFRESH_COOKIE_NAME, path="/")
    return resp


class AdminOfficialShopIn(Schema):
    is_official_shop: bool


class CreateReviewIn(Schema):
    conversation_id: UUID
    rating: int
    tags: list[str] = []
    comment: str = ""


@router.get("/sellers/{seller_id}")
def get_seller_profile(request, seller_id: str):
    return AuthService.get_public_seller_profile(seller_id, viewer=get_optional_user(request))


@router.post("/sellers/{seller_id}/follow", auth=AuthBearer())
def follow_seller(request, seller_id: str):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    return SellerTrustService.set_follow(
        follower=request.auth,
        seller_ref=seller_id,
        follow=True,
        ip_hash=ip_hash,
    )


@router.delete("/sellers/{seller_id}/follow", auth=AuthBearer())
def unfollow_seller(request, seller_id: str):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    return SellerTrustService.set_follow(
        follower=request.auth,
        seller_ref=seller_id,
        follow=False,
        ip_hash=ip_hash,
    )


@router.get("/sellers/{seller_id}/reviews")
def list_seller_reviews(request, seller_id: str, limit: int = 20):
    return SellerTrustService.list_reviews(seller_ref=seller_id, limit=limit)


@router.post("/sellers/{seller_id}/reviews", auth=AuthBearer())
def submit_seller_review(request, seller_id: str, payload: CreateReviewIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    result = SellerTrustService.submit_review(
        reviewer=request.auth,
        seller_ref=seller_id,
        conversation_id=payload.conversation_id,
        rating=payload.rating,
        tags=payload.tags,
        comment=payload.comment,
        ip_hash=ip_hash,
    )
    return JsonResponse(result, status=201)


@router.get("/me/following", auth=AuthBearer())
def list_my_following(request, limit: int = 30):
    return {"items": SellerTrustService.list_following(user=request.auth, limit=limit)}


@router.post("/admin/users/{user_id}/official-shop", auth=AuthBearer())
def admin_set_official_shop(request, user_id: UUID, payload: AdminOfficialShopIn):
    require_admin(request.auth)
    ip_hash = hash_ip(get_trusted_client_ip(request))
    user = SellerTrustService.admin_set_official_shop(
        actor=request.auth,
        target_user_id=user_id,
        is_official_shop=payload.is_official_shop,
        ip_hash=ip_hash,
    )
    invalidate_cached_me(user.id)
    return {"id": str(user.id), "is_official_shop": bool(user.is_official_shop)}


@router.post("/users/me/telegram-link", auth=AuthBearer())
def create_telegram_link(request):
    return TelegramBotService.create_link_token(request.auth)


@router.post("/telegram/webhook")
def telegram_webhook(request):
    import json

    ip_hash = hash_ip(get_trusted_client_ip(request))
    secret_header = request.headers.get("X-Telegram-Bot-Api-Secret-Token")
    try:
        update = json.loads(request.body.decode("utf-8")) if request.body else {}
    except (ValueError, UnicodeDecodeError):
        update = {}
    try:
        return TelegramBotService.handle_webhook(update, secret_header=secret_header, ip_hash=ip_hash)
    except MekongError as exc:
        if exc.code == "INVALID_WEBHOOK_SECRET":
            raise
        if exc.code != "INVALID_TELEGRAM_LINK":
            msg = update.get("message") if isinstance(update, dict) else None
            if isinstance(msg, dict):
                chat = msg.get("chat") or {}
                from_user = msg.get("from") or {}
                chat_id = chat.get("id") or from_user.get("id")
                if chat_id:
                    TelegramBotNotifier.send_message(
                        chat_id,
                        f"មិនអាចដំណើរការបានទេ៖ {exc.message}",
                    )
        return {"ok": True, "handled": "error", "code": exc.code}


@router.get("/admin/integrations/status", auth=AuthBearer())
def admin_integrations_status(request):
    require_admin(request.auth)
    scheme = "https" if not settings.DEBUG else request.scheme
    base_url = f"{scheme}://{request.get_host()}"
    return TelegramBotService.get_integration_status(base_url)


@router.post("/admin/telegram/setup-webhook", auth=AuthBearer())
def admin_setup_telegram_webhook(request):
    require_admin(request.auth)
    scheme = "https" if not settings.DEBUG else request.scheme
    webhook_url = f"{scheme}://{request.get_host()}/api/v1/telegram/webhook"
    result = TelegramBotService.register_webhook(webhook_url)
    AuditLogService.record(
        actor=request.auth,
        action="admin.telegram_webhook_registered",
        target_type="integration",
        target_id="telegram_bot",
        metadata={"webhook_url": webhook_url},
        ip_hash=hash_ip(get_trusted_client_ip(request)),
    )
    return {"ok": True, "webhook_url": webhook_url, "telegram": result}


@router.post("/admin/telegram/test-alert", auth=AuthBearer())
def admin_test_telegram_alert(request):
    require_admin(request.auth)
    actor_label = request.auth.email or request.auth.display_name
    get_admin_alert_adapter().notify(
        "Test Alert from Mekong Admin",
        f"Triggered by {actor_label}",
    )
    AuditLogService.record(
        actor=request.auth,
        action="admin.telegram_test_alert",
        target_type="integration",
        target_id="admin_alert",
        ip_hash=hash_ip(get_trusted_client_ip(request)),
    )
    return {"sent": True, "backend": settings.ADMIN_ALERT_BACKEND}


@router.post("/admin/email/test", auth=AuthBearer())
def admin_test_email(request):
    require_admin(request.auth)
    if not request.auth.email:
        raise ValidationDomainError(
            "Admin account does not have an email address.",
            code="EMAIL_REQUIRED",
        )
    get_email_adapter().send(
        request.auth.email,
        "Mekong (មេគង្គ) Test Email",
        "Email delivery is configured and working.",
    )
    AuditLogService.record(
        actor=request.auth,
        action="admin.email_test_sent",
        target_type="integration",
        target_id="email",
        metadata={"backend": settings.EMAIL_ADAPTER_BACKEND},
        ip_hash=hash_ip(get_trusted_client_ip(request)),
    )
    return {"sent": True, "to": request.auth.email, "backend": settings.EMAIL_ADAPTER_BACKEND}


class PasskeyRegisterVerifyIn(Schema):
    challenge_id: str
    credential: dict
    device_name: str = ""


class PasskeyLoginOptionsIn(Schema):
    email: str | None = None


class PasskeyLoginVerifyIn(Schema):
    challenge_id: str
    credential: dict


@router.get("/users/me/passkeys", auth=AuthBearer())
def list_my_passkeys(request):
    return {"items": PasskeyService.list_passkeys(request.auth)}


@router.post("/users/me/passkeys/register/options", auth=AuthBearer())
def passkey_register_options(request):
    return PasskeyService.begin_registration(request.auth)


@router.post("/users/me/passkeys/register/verify", auth=AuthBearer())
def passkey_register_verify(request, payload: PasskeyRegisterVerifyIn):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    cred = PasskeyService.complete_registration(
        user=request.auth,
        challenge_id=payload.challenge_id,
        credential=payload.credential,
        device_name=payload.device_name,
        ip_hash=ip_hash,
    )
    return JsonResponse(PasskeyService.serialize(cred), status=201)


@router.delete("/users/me/passkeys/{passkey_id}", auth=AuthBearer())
def delete_my_passkey(request, passkey_id: UUID):
    ip_hash = hash_ip(get_trusted_client_ip(request))
    PasskeyService.delete_passkey(user=request.auth, passkey_id=passkey_id, ip_hash=ip_hash)
    return {"deleted": True}


@router.post("/auth/passkey/login/options")
def passkey_login_options(request, payload: PasskeyLoginOptionsIn):
    client_ip = get_trusted_client_ip(request)
    return PasskeyService.begin_authentication(email=payload.email, client_ip=client_ip)


@router.post("/auth/passkey/login/verify")
def passkey_login_verify(request, payload: PasskeyLoginVerifyIn):
    client_ip = get_trusted_client_ip(request)
    ip_hash = hash_ip(client_ip)
    session = PasskeyService.complete_authentication(
        challenge_id=payload.challenge_id,
        credential=payload.credential,
        client_ip=client_ip,
        ip_hash=ip_hash,
    )
    return _session_response(session)
