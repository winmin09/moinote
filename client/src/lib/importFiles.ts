import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  makeNote,
  makePage,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  type Note,
} from "./notebook";

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_PDF_PAGES = 60;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

GlobalWorkerOptions.workerSrc = workerUrl;

type ProgressCallback = (message: string) => void;

function fail(message: string): never {
  throw new Error(message);
}

function fileTitle(name: string): string {
  const withoutExtension = name.replace(/\.[^./\\]+$/, "");
  return withoutExtension || name;
}

function extensionOf(name: string): string {
  const match = name.toLowerCase().match(/\.([^.]+)$/);
  return match?.[1] ?? "";
}

function imageType(file: File): boolean {
  return (
    SUPPORTED_IMAGE_TYPES.has(file.type.toLowerCase()) ||
    ["png", "jpg", "jpeg", "webp", "gif"].includes(extensionOf(file.name))
  );
}

function canvasPage(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number
): string {
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) fail("페이지 이미지를 처리할 수 없습니다.");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
  const scale = Math.min(PAGE_WIDTH / sourceWidth, PAGE_HEIGHT / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  context.drawImage(
    source,
    (PAGE_WIDTH - width) / 2,
    (PAGE_HEIGHT - height) / 2,
    width,
    height
  );
  return canvas.toDataURL("image/png");
}

async function imageToPage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight)
      fail("이미지 크기를 확인할 수 없습니다.");
    return canvasPage(image, image.naturalWidth, image.naturalHeight);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "이미지 크기를 확인할 수 없습니다."
    )
      throw error;
    fail("이미지 파일을 읽을 수 없습니다.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function pdfToPages(
  file: File,
  onProgress?: ProgressCallback
): Promise<string[]> {
  let pdf: PDFDocumentProxy | undefined;
  let loadingTask: ReturnType<typeof getDocument> | undefined;
  try {
    loadingTask = getDocument({
      data: await file.arrayBuffer(),
      cMapUrl: "/pdfjs/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/pdfjs/standard_fonts/",
      wasmUrl: "/pdfjs/wasm/",
    });
    pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PDF_PAGES)
      fail(
        `PDF 페이지 수가 너무 많습니다. 최대 ${MAX_PDF_PAGES}페이지까지 가져올 수 있습니다.`
      );

    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress?.(`PDF ${pageNumber}/${pdf.numPages}페이지를 가져오는 중...`);
      const page = await pdf.getPage(pageNumber);
      const unscaledViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(
        PAGE_WIDTH / unscaledViewport.width,
        PAGE_HEIGHT / unscaledViewport.height
      );
      const viewport = page.getViewport({ scale });
      const renderedCanvas = document.createElement("canvas");
      renderedCanvas.width = Math.max(1, Math.ceil(viewport.width));
      renderedCanvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = renderedCanvas.getContext("2d");
      if (!context) fail("PDF 페이지를 처리할 수 없습니다.");
      await page.render({
        canvas: renderedCanvas,
        canvasContext: context,
        viewport,
      }).promise;
      pages.push(
        canvasPage(renderedCanvas, renderedCanvas.width, renderedCanvas.height)
      );
      page.cleanup();
    }
    return pages;
  } catch (error) {
    if (error instanceof Error && error.message.includes("PDF 페이지"))
      throw error;
    throw new Error("PDF 파일을 읽을 수 없습니다.");
  } finally {
    await loadingTask?.destroy();
  }
}

export async function importFile(
  file: File,
  onProgress?: ProgressCallback
): Promise<Note> {
  if (!(file instanceof File)) fail("가져올 파일을 선택해 주세요.");
  if (file.size > MAX_FILE_BYTES)
    fail("파일 크기가 너무 큽니다. 최대 30MB까지 가져올 수 있습니다.");

  const isPdf =
    file.type.toLowerCase() === "application/pdf" ||
    extensionOf(file.name) === "pdf";
  if (!isPdf && !imageType(file)) {
    fail(
      "지원하지 않는 파일 형식입니다. PNG, JPEG, WebP, GIF 또는 PDF 파일만 가져올 수 있습니다."
    );
  }

  onProgress?.("파일을 읽는 중...");
  const backgrounds = isPdf
    ? await pdfToPages(file, onProgress)
    : [await imageToPage(file)];
  const note = makeNote(fileTitle(file.name), "blue", "", "blank");
  note.subtitle = isPdf ? "PDF" : "IMAGE";
  note.pages = backgrounds.map(background => ({
    ...makePage("blank"),
    background,
  }));
  onProgress?.("가져오기가 완료되었습니다.");
  return note;
}
