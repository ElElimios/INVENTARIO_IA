import { redirect } from "next/navigation";
import { DashboardApp } from "@/components/DashboardApp";
import { getSessionUser } from "@/lib/request-auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    redirect("/login");
  }

  return <DashboardApp currentUser={sessionUser} />;
}
