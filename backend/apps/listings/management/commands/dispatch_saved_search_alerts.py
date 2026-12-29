from django.core.management.base import BaseCommand

from apps.listings.services import SavedSearchService


class Command(BaseCommand):
    help = "Dispatch throttled Telegram alerts for saved searches (max 1/hour per search)."

    def handle(self, *args, **options):
        sent = SavedSearchService.dispatch_alerts()
        self.stdout.write(self.style.SUCCESS(f"Sent {sent} saved search alert(s)."))
