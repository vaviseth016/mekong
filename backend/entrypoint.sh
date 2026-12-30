#!/bin/sh
set -e

echo "[Mekong] Checking database migrations..."
if python manage.py migrate --check >/dev/null 2>&1; then
  echo "[Mekong] Migrations already up to date."
else
  echo "[Mekong] Applying pending database migrations..."
  python manage.py migrate --noinput
fi

if [ "${FORCE_SEED_REFERENCE:-0}" = "1" ]; then
  echo "[Mekong] FORCE_SEED_REFERENCE=1 — seeding reference data..."
  python manage.py seed_reference
else
  NEEDS_SEED=$(python -c "import os, django; os.environ.setdefault('DJANGO_SETTINGS_MODULE', os.environ.get('DJANGO_SETTINGS_MODULE', 'config.settings.prod')); django.setup(); from apps.listings.models import Category; print('1' if Category.objects.count() < 48 else '0')" 2>/dev/null || echo "1")
  if [ "$NEEDS_SEED" = "1" ]; then
    echo "[Mekong] Seeding reference data (idempotent, prod-safe)..."
    python manage.py seed_reference
  else
    echo "[Mekong] Reference data already seeded (skipping)."
  fi
fi

echo "[Mekong] Starting Gunicorn on 0.0.0.0:${PORT:-8000}..."
exec gunicorn config.wsgi:application \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers "${WEB_CONCURRENCY:-2}" \
  --threads 4 \
  --timeout 60 \
  --access-logfile - \
  --error-logfile -
