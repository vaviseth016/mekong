from django.core.management.base import BaseCommand

from apps.promotions.services import BoostService


class Command(BaseCommand):
    help = "Expire ended Featured boost orders and clear stale listing featured flags."

    def handle(self, *args, **options):
        count = BoostService.expire_boosts()
        self.stdout.write(self.style.SUCCESS(f"Expired {count} boost order(s)."))
