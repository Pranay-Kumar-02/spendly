// Opens a PDF on the device and gives the pieces of text of each page. The reader is loaded only when somebody
// opens a PDF. A password is used once, to open the file, and is not kept.

export const MOST_PAGES = 200;

/** Throws an error whose `kind` is "locked", "wrong" (password), "broken", or "missing" when the reader itself did not load. */
export async function readPdf(data, password) {
  const missing = (cause) => Object.assign(new Error("missing"), { kind: "missing", cause });
  const [pdf, { default: Reader }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.min.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker")]).catch((error) => { throw missing(error); });
  const port = new Reader();
  const lost = new Promise((_, fail) => port.addEventListener("error", (event) => fail(missing(event))));
  const worker = pdf.PDFWorker.create({ port });
  try { return await Promise.race([piecesOf(pdf, { data, password, worker }), lost]); } finally { worker.destroy(); port.terminate(); }
}

export async function piecesOf(pdf, source) {
  const task = pdf.getDocument({ ...source, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false, verbosity: 0 });
  try {
    const file = await task.promise;
    const pages = [];
    for (let n = 1; n <= Math.min(file.numPages, MOST_PAGES); n++) {
      const page = await file.getPage(n);
      const { transform } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      pages.push(items.filter((x) => x.str?.trim()).map((x) => {
        const [a, b, c, d, e, f] = pdf.Util.transform(transform, x.transform);
        const h = Math.hypot(c, d) || x.height || 10;
        return { text: x.str, x: e, y: f, w: x.width, h, level: Math.abs(b) < Math.abs(a) * 0.1 };
      }).filter((x) => x.level)); // a mark across the page is not a part of the table
      page.cleanup();
    }
    return pages;
  } catch (error) {
    const kind = error?.name === "PasswordException" ? (error.code === 2 ? "wrong" : "locked") : "broken";
    throw Object.assign(new Error(kind), { kind, cause: error });
  } finally { task.destroy(); }
}
