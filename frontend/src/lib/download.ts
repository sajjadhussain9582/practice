import { saveAs } from "file-saver";

function safeFileName(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed : "document";
}

export async function downloadFromUrl(
  url: string,
  fileName: string,
): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Failed to fetch document for download.");
  }

  const blob = await response.blob();
  saveAs(blob, safeFileName(fileName));
}
