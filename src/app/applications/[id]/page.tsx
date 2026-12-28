import { ApplicationWorkspace } from "@/features/applications/workspace";

export default async function ApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <ApplicationWorkspace id={(await params).id} />;
}
