"""Expire active listings past their 30-day expires_at timestamp."""

from django.core.management.base import BaseCommand

from apps.listings.services import ListingLifecycleService


class Command(BaseCommand):
    help = "Transition overdue active listings to expired status."

    def handle(self, *args, **options):
        count = ListingLifecycleService.expire_overdue_listings()
        self.stdout.write(self.style.SUCCESS(f"Expired {count} overdue listing(s)."))
