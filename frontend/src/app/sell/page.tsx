import { PostListingWizard } from "@/components/listings/PostListingWizard";
import {
  fetchCategoriesSSR,
  fetchCurrentUserSSR,
  fetchLocationsSSR,
} from "@/lib/api/server";

export const dynamic = "force-dynamic";

export default async function SellPage() {
  const [categories, locations, user] = await Promise.all([
    fetchCategoriesSSR(),
    fetchLocationsSSR(),
    fetchCurrentUserSSR(),
  ]);

  return (
    <PostListingWizard
      mode="create"
      categories={categories}
      locations={locations}
      user={user}
    />
  );
}
