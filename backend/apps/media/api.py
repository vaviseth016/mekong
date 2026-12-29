"""Media API router (/api/v1/media/upload, reorder, delete)."""

from __future__ import annotations

from uuid import UUID

from ninja import File, Router, Schema
from ninja.files import UploadedFile

from apps.accounts.auth import AuthBearer

from .services import MediaService

router = Router()


class ReorderImagesIn(Schema):
    image_ids: list[UUID]


@router.post("/media/upload", auth=AuthBearer())
def upload_media(request, file: UploadedFile = File(...)):
    raw_bytes = file.read()
    image = MediaService.upload_staged_image(uploader=request.auth, raw_bytes=raw_bytes)
    return MediaService.serialize(image)


@router.patch("/listings/{listing_id}/images/reorder", auth=AuthBearer())
def reorder_images(request, listing_id: UUID, payload: ReorderImagesIn):
    images = MediaService.reorder_listing_images(
        owner=request.auth,
        listing_id=listing_id,
        image_ids=payload.image_ids,
    )
    return {"items": [MediaService.serialize(img) for img in images]}


@router.delete("/media/{image_id}", auth=AuthBearer())
def delete_media(request, image_id: UUID):
    MediaService.delete_image(owner=request.auth, image_id=image_id)
    return {"deleted": True}
