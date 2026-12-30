import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PostListingWizard } from "@/components/listings/PostListingWizard";
import {
  fetchCategoriesSSR,
  fetchCurrentUserSSR,
  fetchListingDetailSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await fetchCurrentUserSSR();
  if (!user) {
    redirect("/login");
  }

  const [categories, locations, existing] = await Promise.all([
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchListingDetailSSR(id),
  ]);

  if (!existing || existing.seller.id !== user.id) {
    notFound();
  }

  return (
    <PostListingWizard
      mode="edit"
      categories={categories}
      locations={locations}
      user={user}
      existing={existing}
    />
  );
}
