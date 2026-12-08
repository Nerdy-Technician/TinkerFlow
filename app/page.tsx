import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { hasAnyUser } from "@/lib/auth/first-run-db";

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/workflows");
  redirect((await hasAnyUser()) ? "/login" : "/first-run");
}
