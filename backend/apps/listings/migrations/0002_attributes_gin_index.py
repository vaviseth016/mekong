"""Conditional PostgreSQL GIN index on listings.attributes (no-op on SQLite local dev, A-09)."""

from django.db import migrations


def add_gin_index(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(
        "CREATE INDEX IF NOT EXISTS idx_listings_attributes_gin ON listings USING GIN (attributes);"
    )


def remove_gin_index(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute("DROP INDEX IF EXISTS idx_listings_attributes_gin;")


class Migration(migrations.Migration):
    dependencies = [
        ("listings", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(add_gin_index, remove_gin_index),
    ]
