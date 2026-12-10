import { redirect } from "next/navigation";
import { LoginView } from "@/components/LoginView";
import { getSessionUser } from "@/lib/request-auth";
import { countUsers } from "@/lib/server-auth-store";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const sessionUser = await getSessionUser();
  if (sessionUser) {
    redirect("/");
  }

  let needsSetup = false;
  let initialError: string | null = null;

  try {
    const total = await countUsers();
    needsSetup = total === 0;
  } catch (err) {
    initialError =
      err instanceof Error
        ? err.message
        : "No se pudo consultar la tabla de usuarios.";
  }

  return (
    <LoginView initialNeedsSetup={needsSetup} initialError={initialError} />
  );
}
