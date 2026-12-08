import { and, eq } from "drizzle-orm";
import { hasRole } from "../auth/roles";
import { sessionUser, type CurrentUser } from "../auth/session";
import { getDb } from "../db/client";
import { tenantMembers } from "../db/schema";
import { decideFormAccess, formAccessMode, type FormAccessDecision } from "./access";
import type { FormOptions } from "../workflows/types";

export async function openForm(workflow: { tenantId: string | null; formOptions: unknown }): Promise<{ decision: FormAccessDecision; user: CurrentUser | null }> {
  const access = formAccessMode((workflow.formOptions as FormOptions | null)?.access);
  const user = await sessionUser();
  let member = false;
  if (user && workflow.tenantId) {
    const [row] = await getDb()
      .select({ userId: tenantMembers.userId })
      .from(tenantMembers)
      .where(and(eq(tenantMembers.userId, user.id), eq(tenantMembers.tenantId, workflow.tenantId)));
    member = Boolean(row);
  }
  return {
    user,
    decision: decideFormAccess(access, {
      signedIn: Boolean(user),
      admin: user ? hasRole(user.role, "admin") : false,
      tenantChosen: Boolean(workflow.tenantId),
      member,
    }),
  };
}
