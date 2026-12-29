import { notFound } from "next/navigation";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { fetchCurrentUserSSR } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await fetchCurrentUserSSR();
  if (!user || (user.role !== "admin" && user.role !== "moderator")) {
    notFound();
  }
  return <AdminDashboardClient adminUser={user} />;
}
