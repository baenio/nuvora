import { AudioLines, BookOpenCheck, Library, Quote, Sparkles } from "lucide-react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { getCurrentUser } from "@/lib/auth/session";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/notebooks");
  }

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--accent),transparent_55%),radial-gradient(ellipse_at_bottom_left,var(--secondary),transparent_50%)]" />
      <div className="pointer-events-none absolute inset-0 notebook-lines opacity-70" />

      <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <ThemeToggle />
      </header>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 pb-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
        <section className="max-w-xl">
          <div className="mb-5 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Sparkles className="size-3.5 text-amber-500" />
            Quellengestützte KI für deine Recherche
          </div>
          <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            Verstehe deine Quellen.
            <br />
            <span className="text-primary">Stelle bessere Fragen.</span>
          </h1>
          <p className="mt-5 max-w-lg text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            Lade PDFs, Webseiten, Notizen und Audios hoch. NotebookLM fasst zusammen, antwortet mit
            präzisen Zitaten und erstellt Lernmaterialien, Mindmaps und Audio-Übersichten – alles
            auf Deutsch.
          </p>

          <div className="mt-8 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Feature
              icon={<Library className="size-3.5" />}
              title="Quellen bündeln"
              text="PDF, DOCX, TXT, Markdown, Websites, YouTube und Audio."
            />
            <Feature
              icon={<Quote className="size-3.5" />}
              title="Zitate mit Beleg"
              text="Jede Antwort verlinkt auf die konkrete Textstelle."
            />
            <Feature
              icon={<BookOpenCheck className="size-3.5" />}
              title="Studio-Ausgaben"
              text="Übersicht, Lernleitfaden, FAQ, Zeitstrahl und Briefing."
            />
            <Feature
              icon={<AudioLines className="size-3.5" />}
              title="Audio-Übersicht"
              text="Podcast-Skript mit zwei Stimmen aus deinen Quellen."
            />
          </div>
        </section>

        <section className="w-full max-w-md justify-self-end">
          <div className="rounded-2xl border border-border/80 bg-card/90 p-6 shadow-xl backdrop-blur-md sm:p-7">
            <div className="mb-6 flex flex-col gap-1.5">
              <h2 className="text-2xl font-semibold tracking-[-0.02em]">Willkommen zurück</h2>
              <p className="text-sm text-muted-foreground">
                Wähle, wie du starten möchtest. Du kannst die Sitzung später auf diesem Gerät
                fortsetzen.
              </p>
            </div>
            <LoginForm />
          </div>
          <p className="mt-5 text-center text-[11px] leading-relaxed text-muted-foreground">
            Das Demo-Konto ist strikt von anonymen Konten getrennt. Anonyme Konten starten mit einem
            leeren Arbeitsbereich.
          </p>
        </section>
      </div>
    </main>
  );
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
        {icon}
      </span>
      <div>
        <p className="text-[13px] font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}
