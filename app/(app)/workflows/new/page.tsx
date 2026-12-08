import { WorkflowEditor } from "@/components/workflow-editor";
import { redirect } from "next/navigation";
import { hasRole } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { variables } from "@/lib/db/schema";
import { listOperations } from "@/lib/workflows/queries";

export default async function NewWorkflowPage() {
  const user = await currentUser();
  if (!hasRole(user.role, "editor")) redirect("/workflows");
  const operations = await listOperations();
  const variableRows = await getDb().select({ name: variables.name }).from(variables);

  return (
    <div className="h-full min-h-0">
      <WorkflowEditor operations={operations} variableNames={variableRows.map((row) => row.name)} workflow={{ name: "", triggerType: "manual", cron: "", formFields: [], steps: [], edges: [] }} />
    </div>
  );
}
