import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ApiResult } from "@/lib/api/types";
import { loginUrl } from "@/lib/auth/redirect";

/** If the API says the session is no longer valid, send the customer to log in and come back here. */
export async function redirectIfUnauthorized<T>(res: ApiResult<T>): Promise<void> {
  if (!res.ok && res.code === "unauthorized") {
    const h = await headers();
    redirect(loginUrl(h.get("x-beevo-path") ?? "/dashboard", "expired"));
  }
}
