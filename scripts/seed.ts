import "dotenv/config";

import { ZenStackClient } from "@zenstackhq/orm";
import { PostgresDialect } from "@zenstackhq/orm/dialects/postgres";
import { Pool } from "pg";
import { chunkText, countWords } from "../lib/chunking";
import { DEMO_NOTEBOOK_ID, DEMO_USER_ID, LOCAL_EMBEDDING_MODEL } from "../lib/constants";
import { localEmbed } from "../lib/embeddings";
import { schema } from "../zenstack/schema";

type SeedSource = {
  title: string;
  kind: "TEXT";
  content: string;
};

const SOURCES: SeedSource[] = [
  {
    title: "Die Geschichte des Kaffees",
    kind: "TEXT",
    content: `Kaffee ist mehr als ein Getränk. Die Geschichte des Kaffees beginnt der Legende nach im Hochland Äthiopiens, wo Hirten beobachteten, dass ihre Ziegen nach dem Verzehr roter Beeren besonders wach wurden. Von dort aus verbreitete sich der Kaffee über die arabische Halbinsel. In Yemen wurde im 15. Jahrhundert erstmals systematisch Kaffee angebaut und in Kaffeehäusern ausgeschenkt.

Europäische Händler brachten den Kaffee im 17. Jahrhundert nach Venedig, Amsterdam und London. Kaffeehäuser wurden zu Orten des Austauschs: Hier trafen sich Kaufleute, Schriftsteller und Wissenschaftler. Die Nachfrage wuchs so stark, dass europäische Mächte Plantagen in Kolonien anlegten. Diese Entwicklung war eng mit Kolonialismus und Sklaverei verbunden.

Heute ist Kaffee ein globales Handelsgut. Brasilien, Vietnam und Kolumbien gehören zu den größten Produzenten. Die Qualität hängt von Sorte, Anbauhöhe, Ernte und Röstung ab. Arabica gilt als aromatischer, Robusta als kräftiger und koffeinreicher. Spezialitätenröstereien setzen auf transparente Lieferketten und direkte Beziehungen zu Produzenten.

Die Zubereitung beeinflusst den Geschmack ebenso stark wie die Bohne. Mahlgrad, Wassertemperatur und Extraktionszeit bestimmen, welche Aromen gelöst werden. Filterkaffee betont Klarheit und Säure, Espresso verdichtet Aromen durch hohen Druck. Kaffee ist damit ein Beispiel dafür, wie Kultur, Handel und Handwerk zusammenwirken.`,
  },
  {
    title: "Klimawandel: Ursachen und Folgen",
    kind: "TEXT",
    content: `Der Klimawandel bezeichnet die langfristige Veränderung von Temperaturen, Niederschlägen und Wetterextremen. Die aktuelle Erwärmung ist überwiegend auf menschliche Treibhausgasemissionen zurückzuführen. Kohlendioxid entsteht vor allem bei der Verbrennung fossiler Energieträger wie Kohle, Öl und Gas. Methan und Lachgas tragen ebenfalls zur Erwärmung bei.

Die Folgen zeigen sich regional unterschiedlich. Hitzewellen werden häufiger und intensiver, während sich Niederschlagsmuster verschieben. Gletscher schmelzen, der Meeresspiegel steigt und Ozeane versauern. Landwirtschaft, Wasserversorgung und Gesundheit sind besonders verwundbar. Küstenregionen und Inselstaaten sind durch Überflutungen und Sturmfluten bedroht.

Die Wissenschaft beschreibt mehrere Kipppunkte. Dazu gehören das Auftauen von Permafrostböden, der Verlust von Korallenriffen und das Abschmelzen großer Eisschilde. Werden solche Schwellen überschritten, können Veränderungen sich selbst verstärken. Deshalb ist schnelles Handeln wichtig.

Mögliche Maßnahmen lassen sich in Minderung und Anpassung unterteilen. Minderung bedeutet, Emissionen zu senken, etwa durch erneuerbare Energien, Energieeffizienz und veränderte Mobilität. Anpassung umfasst Deichbau, Hitzepläne und resilientere Sorten in der Landwirtschaft. Beide Strategien ergänzen sich. Internationale Zusammenarbeit ist zentral, weil Treibhausgase nicht an nationalen Grenzen haltmachen.`,
  },
  {
    title: "Notizen zur Lernmethodik",
    kind: "TEXT",
    content: `Aktives Lernen funktioniert am besten, wenn Lernende Inhalte selbst erklären, anwenden und in eigenen Worten zusammenfassen. Wer nur wiederholt liest, erzeugt oft ein Gefühl von Vertrautheit, ohne den Stoff wirklich zu beherrschen. Dieses Phänomen wird als Illusion des Wissens bezeichnet.

Eine bewährte Methode ist das Abruftraining. Dabei versucht man, Informationen ohne Vorlage aus dem Gedächtnis abzurufen. Kurze Tests, Karteikarten und freies Erklären gehören dazu. Fehler sind dabei hilfreich, weil sie zeigen, welche Lücken noch bestehen. Das Abrufen stärkt die Erinnerung stärker als erneutes Lesen.

Verteiltes Lernen bedeutet, den Stoff über mehrere Tage zu verteilen, statt kurz vor einer Prüfung alles auf einmal zu lernen. Die Pausen zwischen den Lernphasen fördern die Konsolidierung im Gedächtnis. Kombiniert mit Abruftraining entsteht eine besonders effektive Routine.

Interleaving meint, verwandte Themen abwechselnd zu üben. Statt nur eine Aufgabensorte zu wiederholen, mischt man verschiedene Typen. Das fühlt sich schwieriger an, verbessert aber die Fähigkeit, das richtige Verfahren auszuwählen. Gute Lernpläne verbinden diese Prinzipien mit konkreten Zielen, regelmäßiger Reflexion und ausreichend Schlaf.`,
  },
];

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required.");
  }

  const pool = new Pool({ connectionString });
  const db = new ZenStackClient(schema, {
    dialect: new PostgresDialect({ pool }),
  });

  await db.user.upsert({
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

  await db.notebook.deleteMany({ where: { ownerId: DEMO_USER_ID } });

  const notebook = await db.notebook.create({
    data: {
      id: DEMO_NOTEBOOK_ID,
      ownerId: DEMO_USER_ID,
      title: "Willkommen bei NotebookLM",
      description:
        "Ein Beispiel-Notebook mit drei Quellen zu Kaffee, Klima und Lernmethoden. Stelle Fragen, öffne Zitate und probiere die Studio-Ausgaben aus.",
      emoji: "📓",
    },
  });

  for (const source of SOURCES) {
    const chunks = chunkText(source.content);
    const created = await db.source.create({
      data: {
        notebookId: notebook.id,
        kind: source.kind,
        status: "READY",
        title: source.title,
        content: source.content,
        wordCount: countWords(source.content),
        summary: null,
      },
    });

    for (const [index, chunk] of chunks.entries()) {
      await db.chunk.create({
        data: {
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
        },
      });
    }
  }

  await db.studioOutput.create({
    data: {
      notebookId: notebook.id,
      kind: "SUMMARY",
      title: "Kurzübersicht",
      content: `## Worum es in diesem Notebook geht

Dieses Beispiel-Notebook verbindet drei Perspektiven: die **Kulturgeschichte des Kaffees**, die **wissenschaftlichen Grundlagen des Klimawandels** und **evidenzbasierte Lernmethoden**.

- **Kaffee** zeigt, wie Handel, Kolonialgeschichte und Handwerk zusammenwirken.
- **Klimawandel** erläutert Ursachen, Folgen, Kipppunkte sowie Minderung und Anpassung.
- **Lernmethodik** erklärt, warum Abruftraining, verteiltes Lernen und Interleaving wirksamer sind als reines Wiederlesen.

Nutze den Chat, um Quellen zu kombinieren, oder erstelle im Studio einen Lernleitfaden, eine FAQ oder eine Audio-Übersicht.`,
    },
  });

  await db.note.create({
    data: {
      notebookId: notebook.id,
      title: "Eigene Notiz",
      content:
        "Diese Notiz gehört zum Demo-Konto. Du kannst sie bearbeiten, anheften oder in eine Quelle umwandeln.",
      pinned: true,
    },
  });

  await db.discovery.create({
    data: {
      notebookId: notebook.id,
      title: "Kaffee – Wikipedia",
      url: "https://de.wikipedia.org/wiki/Kaffee",
      reason: "Vertiefende Enzyklopädie-Artikel zur Kulturgeschichte des Kaffees.",
      kind: "WIKIPEDIA",
    },
  });

  await pool.end();
  console.log("Demo account, notebook and sources seeded.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
