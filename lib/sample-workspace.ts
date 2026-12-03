import "server-only";

import { chunkText, countWords } from "@/lib/chunking";
import { LOCAL_EMBEDDING_MODEL } from "@/lib/constants";
import type { getRawDb } from "@/lib/db";
import { localEmbed } from "@/lib/embeddings";

type SampleDb = ReturnType<typeof getRawDb>;

type SampleSource = {
  title: string;
  kind: "TEXT" | "MARKDOWN" | "URL";
  content: string;
  originalUrl?: string;
};

const SAMPLE_SOURCES: SampleSource[] = [
  {
    title: "Tee: Geschichte, Sorten und Zubereitung",
    kind: "TEXT",
    content: `Tee ist eines der ältesten Getränke der Welt. Der Legende nach entdeckte ein chinesischer Kaiser vor Jahrtausenden zufällig, dass getrocknete Teeblätter in heißem Wasser ein aromatisches Getränk ergeben. Heute wird Tee vor allem in China, Indien, Kenia und Sri Lanka angebaut.

Die wichtigsten Teesorten stammen von der Teepflanze Camellia sinensis. Grüner Tee wird kaum fermentiert und schmeckt frisch und grasig. Schwarzer Tee wird vollständig fermentiert und erhält dadurch kräftige, malzige Aromen. Oolong liegt dazwischen, während weißer Tee aus jungen Knospen hergestellt wird.

Entscheidend für den Geschmack sind Wassertemperatur und Ziehzeit. Grüner Tee wird oft bei 70 bis 80 Grad aufgegossen, schwarzer Tee bei etwa 90 bis 95 Grad. Zu langes Ziehen macht den Tee bitter. Kräuter- und Früchtetees enthalten dagegen meist kein Koffein, weil sie nicht aus der Teepflanze stammen.`,
  },
  {
    title: "Bananen: Nährstoffe, Reifung und Nachhaltigkeit",
    kind: "MARKDOWN",
    content: `## Warum Bananen so beliebt sind

Bananen sind reich an Kohlenhydraten, Kalium und Vitamin B6. Sie liefern schnell verfügbare Energie und eignen sich deshalb gut als Snack vor oder nach dem Sport. Eine mittelgroße Banane enthält etwa 90 Kalorien.

## Reifung

Bananen werden meist unreif geerntet und reifen auf dem Transportweg nach. Dabei wandelt sich Stärke in Zucker um. Grüne Bananen enthalten mehr resistente Stärke, gelbe Bananen sind süßer. Braune Flecken zeigen, dass der Zuckeranteil hoch ist; die Frucht ist dann besonders aromatisch.

## Anbau und Transport

Die meisten exportierten Bananen stammen aus Plantagen in Lateinamerika, Ecuador und Kolumbien. Der Anbau ist arbeitsintensiv und ökologisch umstritten, weil Monokulturen anfällig für Krankheiten sind. Fairtrade-Siegel und Bio-Anbau sollen bessere Arbeitsbedingungen und weniger Pestizide fördern.`,
  },
  {
    title: "Cola: Geschichte und Inhaltsstoffe",
    kind: "TEXT",
    content: `Cola entstand im 19. Jahrhundert in den USA als Arzneimittel. Der Apotheker John Pemberton entwickelte 1886 ein sirupartiges Getränk, das später mit Kohlensäure zu einem Erfrischungsgetränk wurde. Der Name verweist auf die ursprünglichen Zutaten Koka und Kolanuss.

Moderne Cola besteht im Wesentlichen aus Wasser, Zucker oder Süßstoffen, Kohlensäure, Phosphorsäure, Farbstoff und Aromen. Das genaue Rezept ist ein Betriebsgeheimnis. Eine Dose klassische Cola enthält oft etwa 35 Gramm Zucker. Das entspricht ungefähr einem Drittel der von der WHO empfohlenen Tagesmenge für Erwachsene.

Koffein sorgt für den belebenden Effekt. Phosphorsäure gibt Cola ihre typische Säure, kann aber in großen Mengen den Zahnschmelz angreifen. Alternativen sind Cola ohne Zucker, Mineralwasser oder selbst gemischte Getränke mit Fruchtsaft und Sprudelwasser.`,
  },
  {
    title: "Spaghetti: Pasta, Saucen und Timing",
    kind: "TEXT",
    content: `Spaghetti gehören zu den bekanntesten Formen italienischer Pasta. Sie werden traditionell aus Hartweizengrieß und Wasser hergestellt. Die Oberfläche der Nudeln ist leicht rau, damit Sauce besser haftet.

Beim Kochen kommt es auf drei Dinge an: ausreichend Salzwasser, die richtige Zeit und das Aufbewahren von Nudelwasser. Spaghetti sollten bissfest, also al dente, gegessen werden. Ein Schuss stärkehaltiges Kochwasser hilft, die Sauce cremig zu binden.

Klassische Saucen sind Tomate-Basilikum, Aglio e Olio, Carbonara und Bolognese. Carbonara wird mit Ei, Käse, Pecorino und Guanciale zubereitet; Sahne gehört nicht in das traditionelle Rezept. Bolognese braucht Zeit, weil Fleisch und Gemüse langsam garen. Frische Kräuter und guter Käse runden das Gericht ab.`,
  },
  {
    title: "Flammkuchen: Herkunft und Varianten",
    kind: "URL",
    originalUrl: "https://de.wikipedia.org/wiki/Flammkuchen",
    content: `Flammkuchen stammt aus dem Elsass und der angrenzenden Pfalz. Der französische Name lautet tarte flambée. Ursprünglich wurde der dünne Teig im Holzofen gebacken, um die Hitze vor dem Brotbacken zu prüfen. Der Teig besteht aus Mehl, Wasser, Öl und Salz und wird sehr dünn ausgerollt.

Die klassische Variante wird mit Crème fraîche, Zwiebeln und Speck belegt. Daneben gibt es vegetarische Versionen mit Käse, Pilzen oder Lauch. Regionale Varianten nutzen auch Äpfel, Birnen oder Munsterkäse.

Wichtig ist ein sehr heißer Ofen und ein kurzes Backen, damit der Teig knusprig bleibt. Flammkuchen wird meist direkt nach dem Backen serviert und in Stücke geschnitten. Inzwischen ist er auch außerhalb des Elsass ein beliebtes Gericht in Restaurants und auf Märkten.`,
  },
];

export async function createSampleWorkspace(db: SampleDb, userId: string): Promise<string> {
  const notebook = await db.notebook.create({
    data: {
      ownerId: userId,
      title: "Essen & Trinken",
      description:
        "Ein kleines Beispiel-Notebook über Tee, Bananen, Cola, Spaghetti und Flammkuchen. Stelle Fragen, öffne Zitate oder erstelle Studio-Ausgaben.",
    },
  });

  for (const source of SAMPLE_SOURCES) {
    const chunks = chunkText(source.content);
    const created = await db.source.create({
      data: {
        notebookId: notebook.id,
        kind: source.kind,
        status: "READY",
        title: source.title,
        content: source.content,
        originalUrl: source.originalUrl ?? null,
        wordCount: countWords(source.content),
      },
    });

    await db.chunk.createMany({
      data: chunks.map((chunk, index) => ({
        sourceId: created.id,
        notebookId: notebook.id,
        index,
        content: chunk.content,
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        page: chunk.page,
        tokenCount: chunk.tokenCount,
        embedding: localEmbed(chunk.content),
        embeddingModel: LOCAL_EMBEDDING_MODEL,
      })),
    });
  }

  await db.studioOutput.create({
    data: {
      notebookId: notebook.id,
      kind: "SUMMARY",
      title: "Kurzübersicht",
      content: `## Essen & Trinken auf einen Blick

Dieses Notebook versammelt fünf kurze Quellen zu alltäglichen Lebensmitteln und Getränken:

- **Tee** erklärt Herkunft, Sorten und die Bedeutung von Wassertemperatur und Ziehzeit.
- **Bananen** beschreibt Nährstoffe, Reifung sowie ökologische Fragen im Anbau.
- **Cola** beleuchtet Geschichte, Zutaten und den Zuckergehalt.
- **Spaghetti** behandelt Pasta, klassische Saucen und das richtige Kochen.
- **Flammkuchen** stellt Herkunft, Teig und traditionelle Varianten vor.

Nutze den Chat, um Zitate zu prüfen, oder erstelle im Studio einen Lernleitfaden, eine FAQ oder eine Audio-Übersicht.`,
    },
  });

  await db.note.create({
    data: {
      notebookId: notebook.id,
      title: "Einkaufsliste",
      content: "Tee, Bananen, Spaghetti, Crème fraîche, Zwiebeln und Speck.",
      pinned: true,
    },
  });

  return notebook.id;
}
