import "server-only";

import { redirect } from "next/navigation";
import { getCachedUser, type SessionUser } from "./session";

export async function requirePageUser(): Promise<SessionUser> {
  const user = await getCachedUser();
  if (!user) {
    redirect("/");
  }
  return user;
}
