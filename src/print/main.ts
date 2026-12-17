import "katex/dist/katex.min.css";
import { getPrintJob, removePrintJob } from "../services/printJobService";
import { buildPrintStyles } from "../renderer/printStyles";
import { renderConversation, safePdfTitle } from "../renderer/conversationRenderer";

function waitForImages(document: Document, timeoutMs = 3500): Promise<void> {
  const pending = Array.from(document.images).filter((image) => !image.complete);
  if (!pending.length) return Promise.resolve();
  return new Promise((resolve) => {
    let remaining = pending.length;
    const done = () => { if (--remaining <= 0) resolve(); };
    pending.forEach((image) => {
      image.addEventListener("load", done, { once: true });
      image.addEventListener("error", done, { once: true });
    });
    setTimeout(resolve, timeoutMs);
  });
}

async function waitForFonts(document: Document, timeoutMs = 4000): Promise<void> {
  const fonts = document.fonts;
  if (!fonts) return;
  await Promise.race([
    fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))
  ]);
}

async function waitForPrintAssets(document: Document): Promise<void> {
  await Promise.all([waitForImages(document), waitForFonts(document)]);
  // Give KaTeX one extra layout frame after its local fonts become available.
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

async function boot(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#print-root");
  const status = document.querySelector<HTMLElement>("#print-status");
  const printButton = document.querySelector<HTMLButtonElement>("#print-button");
  const closeButton = document.querySelector<HTMLButtonElement>("#close-button");
  if (!root || !status || !printButton || !closeButton) return;

  const jobId = new URL(location.href).searchParams.get("job");
  if (!jobId) {
    status.textContent = "This print job is missing or expired.";
    printButton.disabled = true;
    return;
  }

  const job = await getPrintJob(jobId);
  if (!job) {
    status.textContent = "This print job is missing or expired. Export the conversation again.";
    printButton.disabled = true;
    return;
  }

  const style = document.createElement("style");
  style.textContent = buildPrintStyles(job.preferences);
  document.head.appendChild(style);
  document.title = safePdfTitle(job.conversation.title);
  root.replaceChildren(renderConversation(document, job.conversation, job.preferences));
  await removePrintJob(jobId);

  // Explicit, offline handoff. Keep the document and settings together,
  // without including the session storage key or any extension internals.
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save for website";
  save.title = "Download a private JSON copy of this conversation and its print settings";
  save.addEventListener("click", () => {
    const data = { schemaVersion: 1, conversation: job.conversation, preferences: job.preferences };
    const file = new Blob([JSON.stringify(data)], { type: "application/json" });
    if (file.size > 35_000_000) {
      status.textContent = "This conversation exceeds the website’s 35 MB limit. Print it here instead.";
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "conversation.chatpdf.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    status.textContent = "Private conversation saved locally. Choose this file in the website’s Import section.";
  });
  printButton.before(save);

  const doPrint = async () => {
    status.textContent = "Preparing print preview…";
    await waitForPrintAssets(document);
    status.textContent = "Print preview opened. Choose “Save as PDF” to finish.";
    window.print();
  };

  printButton.addEventListener("click", () => { void doPrint(); });
  closeButton.addEventListener("click", () => window.close());
  status.textContent = "Ready. Choose Print / Save as PDF.";
  setTimeout(() => { void doPrint(); }, 450);
}

void boot();
