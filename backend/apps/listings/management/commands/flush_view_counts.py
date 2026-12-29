"""Flush buffered view counts from cache/Redis into Listing.view_count in batches (A-06)."""

from django.core.management.base import BaseCommand

from apps.listings.services import ViewCountService


class Command(BaseCommand):
    help = "Flush buffered view counts from cache into the database."

    def handle(self, *args, **options):
        total = ViewCountService.flush_buffered_views()
        self.stdout.write(self.style.SUCCESS(f"Flushed {total} buffered view(s)."))
