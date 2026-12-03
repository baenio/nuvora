import { AppShell } from "@/components/shell/app-shell";
import { requirePageUser } from "@/lib/auth/guards";
import { listNotebooks } from "@/lib/notebooks";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const notebooks = await listNotebooks(user);

  return (
    <AppShell
      user={{ displayName: user.displayName, kind: user.kind }}
      notebooks={notebooks.map((notebook) => ({
        id: notebook.id,
        title: notebook.title,
        emoji: notebook.emoji,
        sourceCount: notebook._count.sources,
      }))}
    >
      {children}
    </AppShell>
  );
}
