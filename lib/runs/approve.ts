export function canDecide(input: { needSignIn: boolean; approver: string | null; startedBy: string; inScope: boolean }): string | null {
  if (!input.needSignIn) return null;
  if (!input.approver) return "Sign in to decide this approval.";
  if (!input.inScope) return "This approval belongs to another customer.";
  if (input.startedBy && input.startedBy.toLowerCase() === input.approver.toLowerCase()) return "Someone other than the person who started this run has to approve it.";
  return null;
}
