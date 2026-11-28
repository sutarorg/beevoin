/**
 * QA-ONLY session bypass for visual testing against the standalone contract server in ~/qa.
 * It is impossible to enable in a production build: NODE_ENV is "production" for `next build`/`next start`,
 * and the check is inlined at build time. It also requires BEEVO_QA_AUTH=1 explicitly.
 */
export const QA_COOKIE = "beevo_qa_scenario";

export function qaAuthEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.BEEVO_QA_AUTH === "1";
}

export function qaScenario(value: string | undefined): string | null {
  if (!qaAuthEnabled() || !value) return null;
  return /^[a-z0-9_-]{1,32}$/.test(value) ? value : null;
}
