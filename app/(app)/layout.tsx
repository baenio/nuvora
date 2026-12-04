import { GatewayCreditsChip } from "@/components/gateway-credits-chip";
import { requirePageUser } from "@/lib/auth/guards";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await requirePageUser();
  return (
    <div className="min-h-dvh bg-background">
      {children}
      <GatewayCreditsChip />
    </div>
  );
}
