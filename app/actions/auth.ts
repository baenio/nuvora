"use server";

import { redirect } from "next/navigation";
import { createSession, revokeCurrentSession } from "@/lib/auth/session";
import { DEMO_USER_ID } from "@/lib/constants";
import { getRawDb } from "@/lib/db";
import type { ActionResult } from "@/lib/types";

export async function loginAction(
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const intent = formData.get("intent");

  if (intent !== "demo" && intent !== "anonymous") {
    return { ok: false, error: "Unbekannte Anmeldeoption." };
  }

  try {
    const db = getRawDb();

    if (intent === "demo") {
      const demo = await db.user.upsert({
        where: { id: DEMO_USER_ID },
        create: {
          id: DEMO_USER_ID,
          kind: "DEMO",
          displayName: "Demo-Konto",
        },
        update: {
          kind: "DEMO",
          displayName: "Demo-Konto",
        },
      });
      await createSession(demo.id);
    } else {
      const anonymous = await db.user.create({
        data: {
          kind: "ANONYMOUS",
          displayName: "Anonymes Konto",
        },
      });
      await createSession(anonymous.id);
    }
  } catch {
    return {
      ok: false,
      error: `Die Anmeldung ist fehlgeschlagen.`,
    };
  }

  redirect("/notebooks");
}

export async function signOutAction(): Promise<void> {
  await revokeCurrentSession();
  redirect("/");
}
