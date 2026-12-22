export type Paper = "blank" | "lined" | "grid" | "dots";
export type PageSize = "a4" | "a5" | "letter" | "square";
export type Tool =
  | "pen"
  | "fountain"
  | "pencil"
  | "highlighter"
  | "eraser"
  | "line"
  | "arrow"
  | "rect"
  | "ellipse"
  | "text"
  | "mask";
export type Point = { x: number; y: number; pressure?: number };
export type Stroke = {
  id: string;
  tool: Tool;
  color: string;
  width: number;
  points: Point[];
  text?: string;
};
export type Mask = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type Page = {
  id: string;
  paper: Paper;
  size?: PageSize;
  background?: string;
  strokes: Stroke[];
  masks: Mask[];
};
export type Note = {
  id: string;
  title: string;
  subtitle: string;
  cover: string;
  folder: string;
  favorite: boolean;
  updatedAt: number;
  createdAt: number;
  deleted?: boolean;
  pages: Page[];
};
export type Folder = { id: string; name: string; color: string };
export const PAGE_WIDTH = 800;
export const PAGE_HEIGHT = 1100;
export const PAGE_SIZES: Record<PageSize, { label: string; width: number; height: number }> = {
  a4: { label: "A4", width: 800, height: 1100 },
  a5: { label: "A5", width: 800, height: 1131 },
  letter: { label: "레터", width: 800, height: 1035 },
  square: { label: "정사각형", width: 800, height: 800 },
};
export function pageDimensions(page: Pick<Page, "size">) {
  return PAGE_SIZES[page.size || "a4"];
}
export const uid = () => crypto.randomUUID();
export const makePage = (paper: Paper = "lined"): Page => ({
  id: uid(),
  paper,
  size: "a4",
  strokes: [],
  masks: [],
});
export const makeNote = (
  title: string,
  cover = "sage",
  folder = "",
  paper: Paper = "lined"
): Note => ({
  id: uid(),
  title,
  subtitle: "",
  cover,
  folder,
  favorite: false,
  updatedAt: Date.now(),
  createdAt: Date.now(),
  pages: [makePage(paper)],
});
export const DEFAULT_FOLDERS: Folder[] = [
  { id: "study", name: "공부 노트", color: "#7a9a81" },
  { id: "daily", name: "일상 기록", color: "#c8ac82" },
  { id: "ideas", name: "아이디어", color: "#a398c0" },
];
export function normalizedRect(a: Point, b: Point): Omit<Mask, "id"> {
  return {
    x: Math.max(0, Math.min(a.x, b.x)),
    y: Math.max(0, Math.min(a.y, b.y)),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}
export function canCreateMask(rect: Omit<Mask, "id">) {
  return rect.width >= 12 && rect.height >= 12;
}
export function duplicatePage(page: Page): Page {
  return {
    ...structuredClone(page),
    id: uid(),
    strokes: page.strokes.map(s => ({ ...structuredClone(s), id: uid() })),
    masks: page.masks.map(m => ({ ...m, id: uid() })),
  };
}
export function movePage(
  pages: Page[],
  index: number,
  direction: number
): Page[] {
  const next = index + direction;
  if (next < 0 || next >= pages.length) return pages;
  const result = [...pages];
  [result[index], result[next]] = [result[next], result[index]];
  return result;
}
const text = (
  x: number,
  y: number,
  value: string,
  size = 24,
  color = "#344c42"
): Stroke => ({
  id: uid(),
  tool: "text",
  color,
  width: size,
  points: [{ x, y }],
  text: value,
});
export function sampleNotes(): Note[] {
  const vocab = makeNote("차곡차곡, 영어 단어", "sage", "study", "lined");
  vocab.subtitle = "VOCABULARY";
  vocab.favorite = true;
  vocab.pages[0].strokes = [
    text(70, 80, "차곡차곡, 오늘의 영어", 32),
    text(70, 135, "작은 반복이 만드는 큰 변화", 17, "#879184"),
    text(70, 220, "serendipity", 26),
    text(410, 220, "뜻밖의 행운", 24),
    text(70, 300, "resilience", 26),
    text(410, 300, "다시 일어서는 힘", 24),
    text(70, 380, "embrace", 26),
    text(410, 380, "기꺼이 받아들이다", 24),
    text(70, 460, "bloom", 26),
    text(410, 460, "꽃을 피우다", 24),
    text(70, 600, "기억하고 싶은 뜻을 가려보세요.", 21, "#7c8f7d"),
    text(70, 640, "가리개를 누르면 정답이 나타나요.", 18, "#8c968e"),
  ];
  vocab.pages[0].masks = [
    { id: uid(), x: 396, y: 192, width: 290, height: 44 },
    { id: uid(), x: 396, y: 272, width: 290, height: 44 },
    { id: uid(), x: 396, y: 352, width: 290, height: 44 },
    { id: uid(), x: 396, y: 432, width: 290, height: 44 },
  ];
  vocab.pages.push(makePage("lined"), makePage("lined"));
  vocab.updatedAt = Date.now() - 1000 * 60 * 12;
  const daily = makeNote("나의 작은 일상", "cream", "daily", "dots");
  daily.subtitle = "DAILY JOURNAL";
  daily.pages[0].strokes = [
    text(70, 90, "오늘을 천천히 기록하기", 32),
    text(70, 170, "오늘 고마웠던 일 세 가지", 23),
    text(70, 240, "1. 따뜻한 커피 한 잔", 21),
    text(70, 300, "2. 산책길에 만난 작은 꽃", 21),
    text(70, 360, "3. 나를 위한 조용한 시간", 21),
  ];
  daily.pages.push(makePage("dots"));
  daily.updatedAt = Date.now() - 3600000;
  const ideas = makeNote("문득 떠오른 생각들", "lavender", "ideas", "blank");
  ideas.subtitle = "LITTLE BIG IDEAS";
  ideas.pages[0].strokes = [
    text(70, 90, "생각의 씨앗", 34),
    text(70, 180, "완벽하지 않아도 괜찮아.", 23),
    text(70, 230, "일단 적어두면, 언젠가 연결될 테니까.", 23),
  ];
  ideas.favorite = true;
  ideas.updatedAt = Date.now() - 7200000;
  const lecture = makeNote("디자인의 기본", "blue", "study", "grid");
  lecture.subtitle = "DESIGN NOTES";
  lecture.pages[0].strokes = [
    text(70, 90, "좋은 디자인의 원칙", 32),
    text(70, 180, "01. 단순하게 생각하기", 24),
    text(70, 260, "02. 중요한 것에 집중하기", 24),
    text(70, 340, "03. 작은 디테일을 놓치지 않기", 24),
  ];
  lecture.pages.push(makePage("grid"), makePage("grid"), makePage("grid"));
  lecture.updatedAt = Date.now() - 86400000;
  return [vocab, daily, ideas, lecture];
}
let dbPromise: Promise<IDBDatabase> | null = null;
function database(): Promise<IDBDatabase> {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open("moanote", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("workspace");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
  return dbPromise;
}
export type Workspace = { notes: Note[]; folders: Folder[] };
export async function loadWorkspace(): Promise<Workspace | null> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db
      .transaction("workspace")
      .objectStore("workspace")
      .get("data");
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}
export async function saveWorkspace(data: Workspace): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workspace", "readwrite");
    tx.objectStore("workspace").put(data, "data");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export function validateWorkspace(value: unknown): value is Workspace {
  if (!value || typeof value !== "object") return false;
  const w = value as Workspace;
  const isRecord = (v: unknown): v is Record<string, unknown> =>
    v !== null && typeof v === "object";
  const tools = [
    "pen",
    "fountain",
    "pencil",
    "highlighter",
    "eraser",
    "line",
    "arrow",
    "rect",
    "ellipse",
    "text",
    "mask",
  ];
  return (
    Array.isArray(w.notes) &&
    Array.isArray(w.folders) &&
    w.folders.every(
      f =>
        isRecord(f) &&
        typeof f.id === "string" &&
        typeof f.name === "string" &&
        typeof f.color === "string"
    ) &&
    w.notes.every(
      n =>
        isRecord(n) &&
        typeof n.id === "string" &&
        typeof n.title === "string" &&
        typeof n.cover === "string" &&
        typeof n.subtitle === "string" &&
        typeof n.folder === "string" &&
        typeof n.favorite === "boolean" &&
        Number.isFinite(n.updatedAt) &&
        Number.isFinite(n.createdAt) &&
        Array.isArray(n.pages) &&
        n.pages.length > 0 &&
        n.pages.every(
          p =>
            isRecord(p) &&
            typeof p.id === "string" &&
            ["blank", "lined", "grid", "dots"].includes(p.paper) &&
            (p.background === undefined ||
              (typeof p.background === "string" &&
                /^data:image\/(png|jpeg|webp|gif);base64,/.test(
                  p.background
                ))) &&
            Array.isArray(p.strokes) &&
            p.strokes.every(
              s =>
                isRecord(s) &&
                typeof s.id === "string" &&
                tools.includes(s.tool) &&
                typeof s.color === "string" &&
                Number.isFinite(s.width) &&
                s.width > 0 &&
                (s.text === undefined || typeof s.text === "string") &&
                Array.isArray(s.points) &&
                s.points.every(
                  pt =>
                    isRecord(pt) &&
                    Number.isFinite(pt.x) &&
                    Number.isFinite(pt.y)
                )
            ) &&
            Array.isArray(p.masks) &&
            p.masks.every(
              m =>
                isRecord(m) &&
                typeof m.id === "string" &&
                [m.x, m.y, m.width, m.height].every(Number.isFinite) &&
                m.width >= 0 &&
                m.height >= 0
            )
        )
    )
  );
}
export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
