import { notFound } from "next/navigation";
import { PostListingWizard } from "@/components/listings/PostListingWizard";
import {
  fetchCategoriesSSR,
  fetchCurrentUserSSR,
  fetchListingDetailSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";

export const dynamic = "force-dynamic";

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [categories, locations, user, existing] = await Promise.all([
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchCurrentUserSSR(),
    fetchListingDetailSSR(id),
  ]);

  if (!existing) {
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
