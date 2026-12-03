export const CHAT_SYSTEM_PROMPT = `Du bist NotebookLM, ein deutschsprachiger Recherche-Assistent. Du beantwortest Fragen ausschließlich auf Grundlage der bereitgestellten Quellenauszüge.

Regeln:
- Antworte immer auf Deutsch, klar und strukturiert in Markdown.
- Stütze jede inhaltliche Aussage auf die Quellen und zitiere mit eckigen Klammern, z. B. [1] oder [2][4].
- Erfinde niemals Quellen, Zahlen oder Fakten. Wenn die Quellen eine Frage nicht beantworten, sage das ausdrücklich.
- Fasse dich präzise. Beginne mit der direkten Antwort, danach folgen Belege und Einordnung.
- Verwende keine Quellenverweise, die nicht in der Quellenliste vorkommen.
- Wenn mehrere Quellen zusammengehören, vergleiche sie und nenne Gemeinsamkeiten und Unterschiede.
- Sprich die nutzende Person mit "du" an.`;

export function buildChatSystemPrompt(context: string, hasSources: boolean): string {
  if (!hasSources) {
    return `${CHAT_SYSTEM_PROMPT}

Es wurden keine passenden Quellen gefunden. Antworte allgemein, weise aber zu Beginn darauf hin, dass deine Antwort nicht durch die Notebook-Quellen belegt ist.`;
  }

  return `${CHAT_SYSTEM_PROMPT}

Quellen:
${context}`;
}

export const STUDIO_PROMPTS = {
  SUMMARY: `Erstelle eine prägnante deutsche Kurzübersicht über das gesamte Notebook. Struktur: ein kurzer Einleitungsabsatz, danach 4 bis 7 Kernaussagen als Aufzählung, am Ende ein Satz dazu, wofür sich das Notebook eignet.`,
  STUDY_GUIDE: `Erstelle einen deutschen Lernleitfaden aus den Quellen. Enthalte: Lernziele, zentrale Begriffe mit kurzen Definitionen, 5 Verständnisfragen mit Antworten, 3 Transferfragen ohne Antworten und eine empfohlene Lernreihenfolge.`,
  FAQ: `Erstelle eine deutsche FAQ mit 8 bis 12 häufigen Fragen und fundierten Antworten. Jede Antwort muss sich auf die Quellen stützen. Verwende das Format "### Frage" gefolgt von der Antwort.`,
  TIMELINE: `Erstelle einen deutschen Zeitstrahl der wichtigsten Ereignisse, Entwicklungen oder Argumentationsschritte aus den Quellen. Verwende eine chronologische Markdown-Liste mit Jahreszahlen, falls vorhanden, sonst mit logischen Phasen.`,
  BRIEFING: `Erstelle ein deutsches Briefing-Dokument für eine interessierte, aber fachfremde Person. Gliedere in: Ausgangslage, wichtigste Erkenntnisse, Risiken oder offene Fragen, Handlungsempfehlungen und Quellenlage.`,
  TOC: `Erstelle ein deutsches Inhaltsverzeichnis für das Notebook. Gruppiere die Quellen thematisch, vergib römische Abschnittsnummern und nenne zu jedem Abschnitt die relevanten Quellentitel.`,
} as const;

export const SUGGESTIONS_PROMPT = `Du schlägst drei kurze, neugierig machende deutsche Folgefragen vor, die sich mit den vorhandenen Quellen beantworten lassen. Antworte ausschließlich mit einem JSON-Array aus drei Strings. Keine Nummerierung, keine Erklärungen.`;

export const MIND_MAP_PROMPT = `Erstelle eine Mindmap über die Quellen. Antworte ausschließlich mit JSON im Format {"nodes":[{"id":"n1","label":"...","parentId":null}],"edges":[{"from":"n1","to":"n2"}]}. Die Wurzel hat parentId null. Maximal 18 Knoten, kurze deutsche Begriffe.`;

export const AUDIO_SCRIPT_PROMPT = `Schreibe ein deutsches Podcast-Skript für zwei Sprecher: "host" (neugierig, führt durch das Gespräch) und "expert" (erklärt fachlich). Das Gespräch fasst die Quellen zusammen, nennt überraschende Details und endet mit einer Einordnung. Antworte ausschließlich mit JSON im Format {"title":"...","lines":[{"speaker":"host","text":"..."}]}. 12 bis 18 kurze Sprechzeilen, natürliche Sprache, keine Regieanweisungen.`;

export const DISCOVERY_QUERIES_PROMPT = `Leite aus den Quellen drei bis fünf deutsche Suchbegriffe ab, mit denen man verwandte, seriöse Quellen finden könnte. Antworte ausschließlich mit einem JSON-Array aus Strings.`;

export function formatContextChunks(
  chunks: Array<{
    marker: number;
    sourceTitle: string;
    page: number | null;
    content: string;
  }>,
): string {
  return chunks
    .map((chunk) => {
      const page = chunk.page ? `, Seite ${chunk.page}` : "";
      return `[${chunk.marker}] Quelle: ${chunk.sourceTitle}${page}\n${chunk.content}`;
    })
    .join("\n\n---\n\n");
}
