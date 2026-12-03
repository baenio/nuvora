"use server";

import { ensureAnonymousWorkspace } from "@/lib/auth/anonymous";
import type { ActionResult } from "@/lib/types";

export async function bootstrapWorkspaceAction(): Promise<ActionResult> {
  try {
    await ensureAnonymousWorkspace();
    return { ok: true };
  } catch (error) {
    console.error("Workspace bootstrap failed", error);
    return {
      ok: false,
      error: "Dein Arbeitsbereich konnte nicht vorbereitet werden. Bitte versuche es erneut.",
    };
  }
}
