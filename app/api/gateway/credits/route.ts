import { z } from "zod";
import { touchSession } from "@/lib/auth/session";

export const runtime = "nodejs";

const amountSchema = z.union([z.string(), z.number()]).transform(String);

const creditsSchema = z.object({
  balance: amountSchema,
  total_used: amountSchema.optional(),
});

export async function GET(): Promise<Response> {
  const user = await touchSession();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  const token = process.env.VERCEL_OIDC_TOKEN ?? process.env.AI_GATEWAY_API_KEY;
  if (!token) {
    return Response.json({ error: "Kein Gateway-Zugang konfiguriert." }, { status: 503 });
  }

  try {
    const response = await fetch("https://ai-gateway.vercel.sh/v1/credits", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });

    if (!response.ok) {
      console.error("AI Gateway credits request failed", response.status);
      return Response.json({ error: "Guthaben nicht verfügbar." }, { status: 502 });
    }

    const parsed = creditsSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.error("AI Gateway credits response was not parseable");
      return Response.json({ error: "Guthaben nicht verfügbar." }, { status: 502 });
    }

    return Response.json(
      {
        balance: Number.parseFloat(parsed.data.balance),
        totalUsed: Number.parseFloat(parsed.data.total_used ?? "0"),
      },
      {
        headers: {
          "Cache-Control": "private, max-age=300",
        },
      },
    );
  } catch {
    return Response.json({ error: "Guthaben nicht verfügbar." }, { status: 502 });
  }
}
