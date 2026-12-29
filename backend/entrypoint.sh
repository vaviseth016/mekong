#!/bin/sh
set -e

echo "[Mekong] Running database migrations..."
python manage.py migrate --noinput

echo "[Mekong] Seeding reference data (idempotent, prod-safe)..."
python manage.py seed_reference

echo "[Mekong] Starting Gunicorn on 0.0.0.0:${PORT:-8000}..."
exec gunicorn config.wsgi:application \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers "${WEB_CONCURRENCY:-2}" \
  --threads 4 \
  --timeout 60 \
  --access-logfile - \
  --error-logfile -
