"""Purge staged orphan images older than 24 hours from DB and StorageAdapter (A-04)."""

from django.core.management.base import BaseCommand

from apps.media.services import MediaService


class Command(BaseCommand):
    help = "Delete staged orphan images older than ORPHAN_MEDIA_MAX_AGE_HOURS (default 24h)."

    def handle(self, *args, **options):
        removed = MediaService.cleanup_orphan_staged_images()
        self.stdout.write(self.style.SUCCESS(f"Cleaned up {removed} orphan staged image(s)."))
