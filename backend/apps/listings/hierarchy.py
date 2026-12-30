"""Cached adjacency descendant maps for O(1) category and location subtree filtering."""

from __future__ import annotations

from collections import defaultdict
from uuid import UUID

from django.core.cache import cache

from .models import Category, Location

_CAT_MAP_KEY = "hier:categories:descendants"
_LOC_MAP_KEY = "hier:locations:descendants"
_HIER_TTL = 3600


def _build_descendant_map(rows: list[tuple[UUID, UUID | None]]) -> dict[str, list[str]]:
    children: dict[str, list[str]] = defaultdict(list)
    node_ids: list[str] = []
    for node_id, parent_id in rows:
        nid = str(node_id)
        node_ids.append(nid)
        if parent_id is not None:
            children[str(parent_id)].append(nid)

    desc_map: dict[str, list[str]] = {}
    for nid in node_ids:
        collected: set[str] = {nid}
        stack = [nid]
        while stack:
            cur = stack.pop()
            for child_id in children.get(cur, ()):
                if child_id not in collected:
                    collected.add(child_id)
                    stack.append(child_id)
        desc_map[nid] = list(collected)
    return desc_map


def get_category_descendants(category_id: str | UUID) -> set[str]:
    desc_map = cache.get(_CAT_MAP_KEY)
    if desc_map is None:
        rows = list(Category.objects.filter(is_active=True).values_list("id", "parent_id"))
        desc_map = _build_descendant_map(rows)
        cache.set(_CAT_MAP_KEY, desc_map, timeout=_HIER_TTL)
    return set(desc_map.get(str(category_id), [str(category_id)]))


def get_location_descendants(location_id: str | UUID) -> set[str]:
    desc_map = cache.get(_LOC_MAP_KEY)
    if desc_map is None:
        rows = list(Location.objects.all().values_list("id", "parent_id"))
        desc_map = _build_descendant_map(rows)
        cache.set(_LOC_MAP_KEY, desc_map, timeout=_HIER_TTL)
    return set(desc_map.get(str(location_id), [str(location_id)]))


def invalidate_hierarchy_caches() -> None:
    cache.delete_many([_CAT_MAP_KEY, _LOC_MAP_KEY, "ref:categories:v1", "ref:locations:v1"])


def get_top_level_category_id(category: Category) -> str:
    """Walk parent pointers to find the root category ID for PATCH lock enforcement (G-02)."""
    current = category
    visited: set[str] = set()
    while current.parent_id is not None and str(current.id) not in visited:
        visited.add(str(current.id))
        parent = Category.objects.filter(id=current.parent_id).first()
        if not parent:
            break
        current = parent
    return str(current.id)
