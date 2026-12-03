import { redirect } from "next/navigation";

export default async function ProgramMonitoringRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/programs/${id}?tab=monitoring`);
}
