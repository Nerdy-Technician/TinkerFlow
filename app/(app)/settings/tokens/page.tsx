import { ApiTokenList } from "@/components/api-token-list";
import { Notices } from "@/components/ui";
import { requireAdminPage } from "@/lib/auth/session";

export default async function ServiceTokensPage({ searchParams }: { searchParams: Promise<{ issued?: string; error?: string; notice?: string }> }) {
  await requireAdminPage();
  const { issued, error, notice } = await searchParams;
  return (
    <>
      <Notices error={error} notice={notice} />
      <ApiTokenList userId={null} issued={issued} />
    </>
  );
}