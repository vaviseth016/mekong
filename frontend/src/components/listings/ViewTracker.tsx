"use client";

import { useEffect } from "react";

export function ViewTracker({ listingId }: { listingId: string }) {
  useEffect(() => {
    fetch(`/api/bff/listings/${listingId}/view`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => {
      // Pure analytics beacon; ignore network failures
    });
  }, [listingId]);

  return null;
}
