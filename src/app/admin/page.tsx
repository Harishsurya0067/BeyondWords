import { redirect } from "next/navigation";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  let auth = null;
  try {
    auth = await getAuthenticatedAdmin();
  } catch {
    // If database isn't reachable yet, send to login which displays honest DB error on submit
    redirect("/admin/login");
  }

  if (!auth) {
    redirect("/admin/login");
  }

  return <AdminDashboardClient admin={auth.admin} />;
}
