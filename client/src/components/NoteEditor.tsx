import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileImage,
  Highlighter,
  Hand,
  Layers,
  Maximize,
  Minus,
  MousePointer2,
  Pen,
  PenLine,
  Pencil,
  Plus,
  Redo2,
  ScanLine,
  Square,
  Circle,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import {
  canCreateMask,
  downloadFile,
  duplicatePage,
  makePage,
  movePage,
  normalizedRect,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  PAGE_SIZES,
  pageDimensions,
  type PageSize,
  uid,
  type Note,
  type Page,
  type Paper,
  type Point,
  type Stroke,
  type Tool,
} from "../lib/notebook";
import {
  pageArtworkSvg,
  renderPageCanvas,
  strokeHit,
  strokeSvg,
} from "../lib/renderPage";
import "./editor.css";

type Props = {
  note: Note;
  onChange: (note: Note) => void;
  onBack: () => void;
  saveState: "saving" | "saved" | "error";
  onImport: () => void;
};
type Gesture = {
  pageId: string;
  pointerId: number;
  tool: Tool;
  stroke: Stroke;
  erased: Set<string>;
};
type TextEntry = { point: Point; value: string; id?: string };
type InteractionMode = "draw" | "hand";
const COLORS = [
  "#263f33",
  "#325d99",
  "#b46061",
  "#8e72aa",
  "#d2a343",
  "#91af7b",
  "#171b19",
];
const TOOLS = [
  { id: "pen", label: "볼펜", icon: PenLine },
  { id: "fountain", label: "만년필", icon: Pen },
  { id: "pencil", label: "연필", icon: Pencil },
  { id: "highlighter", label: "형광펜", icon: Highlighter },
  { id: "eraser", label: "지우개", icon: Eraser },
  { id: "line", label: "직선", icon: Minus },
  { id: "arrow", label: "화살표", icon: ArrowUpRight },
  { id: "rect", label: "사각형", icon: Square },
  { id: "ellipse", label: "원", icon: Circle },
  { id: "text", label: "텍스트", icon: Type },
] as const;
const PAPER_LABELS: Record<Paper, string> = {
  blank: "무지",
  lined: "줄 노트",
  grid: "격자",
  dots: "도트",
};

export default function NoteEditor({
  note,
  onChange,
  onBack,
  saveState,
  onImport,
}: Props) {
  const [activeId, setActiveId] = useState(note.pages[0]?.id || "");
  const [tool, setTool] = useState<Tool>("pen");
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("draw");
  const [pencilOnly, setPencilOnly] = useState(false);
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(3);
  const [textSize, setTextSize] = useState(24);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(800);
  const [pagesOpen, setPagesOpen] = useState(true);
  const [memorizing, setMemorizing] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [selectedMask, setSelectedMask] = useState<string | null>(null);
  const [draft, setDraft] = useState<Gesture | null>(null);
  const [textEntry, setTextEntry] = useState<TextEntry | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  const [message, setMessage] = useState("");
  const [, refreshHistory] = useState(0);
  const noteRef = useRef(note);
  const previousNoteId = useRef(note.id);
  const gestureRef = useRef<Gesture | null>(null);
  const draftFrameRef = useRef<number | null>(null);
  const stylusPointersRef = useRef(new Set<number>());
  const panRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const handPointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; centerX: number; centerY: number } | null>(null);
  const undoRef = useRef<Page[][]>([]);
  const redoRef = useRef<Page[][]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  noteRef.current = note;
  const page = note.pages.find(item => item.id === activeId) || note.pages[0];
  const pageIndex = note.pages.findIndex(item => item.id === page?.id);
  const pageCount = note.pages.length;
  const dimensions = page ? pageDimensions(page) : { width: PAGE_WIDTH, height: PAGE_HEIGHT };

  useEffect(() => {
    if (previousNoteId.current === note.id) return;
    previousNoteId.current = note.id;
    setActiveId(note.pages[0]?.id || "");
    setRevealed(new Set());
    setSelectedMask(null);
    setDraft(null);
    setTextEntry(null);
    gestureRef.current = null;
    undoRef.current = [];
    redoRef.current = [];
    refreshHistory(value => value + 1);
  }, [note.id, note.pages]);
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const resize = () => {
      const styles = getComputedStyle(node);
      setFitWidth(
        Math.min(
          800,
          Math.max(
            180,
            node.clientWidth -
              parseFloat(styles.paddingLeft) -
              parseFloat(styles.paddingRight)
          )
        )
      );
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (textEntry) textInputRef.current?.focus();
  }, [textEntry?.id, !!textEntry]);
  useEffect(() => {
    if (!textEntry && !confirmDelete) return;
    const dialog = editorRef.current?.querySelector<HTMLElement>(
      '[role="dialog"],[role="alertdialog"]'
    );
    if (!dialog) return;
    function modalKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setTextEntry(null);
        setConfirmDelete(false);
        return;
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(
        dialog!.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,textarea,select,[tabindex="0"]'
        )
      );
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", modalKeyboard, true);
    return () => document.removeEventListener("keydown", modalKeyboard, true);
  }, [!!textEntry, confirmDelete]);

  function publish(next: Note) {
    next = { ...next, updatedAt: Date.now() };
    noteRef.current = next;
    onChange(next);
  }
  function commitPages(pages: Page[]) {
    const current = noteRef.current;
    if (pages === current.pages) return;
    undoRef.current = [...undoRef.current.slice(-39), current.pages];
    redoRef.current = [];
    publish({ ...current, pages });
    refreshHistory(value => value + 1);
  }
  function updatePage(update: (current: Page) => Page, id = page?.id) {
    const current = noteRef.current;
    commitPages(
      current.pages.map(item => (item.id === id ? update(item) : item))
    );
  }
  function undo() {
    const previous = undoRef.current.pop();
    if (!previous) return;
    redoRef.current.push(noteRef.current.pages);
    publish({ ...noteRef.current, pages: previous });
    setSelectedMask(null);
    refreshHistory(value => value + 1);
  }
  function redo() {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(noteRef.current.pages);
    publish({ ...noteRef.current, pages: next });
    setSelectedMask(null);
    refreshHistory(value => value + 1);
  }
  function deleteMask() {
    if (!selectedMask || !page?.masks.some(mask => mask.id === selectedMask))
      return;
    updatePage(current => ({
      ...current,
      masks: current.masks.filter(mask => mask.id !== selectedMask),
    }));
    setSelectedMask(null);
  }
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (textEntry || confirmDelete) return;
      if (target.closest('input,textarea,select,[contenteditable="true"]'))
        return;
      if (event.key === "Escape") {
        setTextEntry(null);
        setConfirmDelete(false);
        setSelectedMask(null);
        gestureRef.current = null;
        setDraft(null);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      }
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selectedMask
      ) {
        event.preventDefault();
        deleteMask();
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  function selectTool(next: Tool) {
    setTool(next);
    setInteractionMode("draw");
    setMemorizing(false);
    setSelectedMask(null);
    if (next === "highlighter") setWidth(22);
    else if (tool === "highlighter") setWidth(3);
  }
  function pointAt(event: ReactPointerEvent<SVGSVGElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(
          dimensions.width,
          ((event.clientX - rect.left) / rect.width ) * dimensions.width
        )
      ),
      y: Math.max(
        0,
        Math.min(
          dimensions.height,
          ((event.clientY - rect.top) / rect.height ) * dimensions.height
        )
      ),
      pressure:
        event.pointerType === "pen" && event.pressure > 0
          ? event.pressure
          : 0.5,
    };
  }
  function eraseAt(gesture: Gesture, point: Point) {
    const current = noteRef.current.pages.find(
      item => item.id === gesture.pageId
    );
    current?.strokes.forEach(stroke => {
      if (strokeHit(stroke, point, Math.max(8, width * 2)))
        gesture.erased.add(stroke.id);
    });
  }
  function pointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    const stylusLike =
      event.pointerType === "pen" ||
      (event.pointerType === "touch" &&
        event.width <= 12 &&
        event.height <= 12 &&
        event.pressure > 0.05);
    if (stylusLike && event.pointerType === "touch")
      stylusPointersRef.current.add(event.pointerId);
    const touchNavigation =
      pencilOnly && event.pointerType === "touch" && !stylusLike;
    const handMode = interactionMode === "hand" || touchNavigation;
    if (
      !page ||
      memorizing ||
      busy ||
      gestureRef.current ||
      (panRef.current && !handMode) ||
      (event.pointerType === "mouse" && event.button !== 0)
    )
      return;
    if (handMode) {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      handPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const pointers = [...handPointersRef.current.values()];
      if (pointers.length >= 2) {
        const [first, second] = pointers;
        pinchRef.current = {
          distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          centerX: (first.x + second.x) / 2,
          centerY: (first.y + second.y) / 2,
        };
        panRef.current = null;
      } else {
        panRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      }
      return;
    }
    if (pencilOnly && !stylusLike) return;
    const point = pointAt(event);
    setSelectedMask(null);
    if (tool === "text") {
      const existing = [...page.strokes]
        .reverse()
        .find(stroke => stroke.tool === "text" && strokeHit(stroke, point, 0));
      setTextEntry({
        point: existing?.points[0] || point,
        value: existing?.text || "",
        id: existing?.id,
      });
      if (existing) {
        setTextSize(existing.width);
        setColor(existing.color);
      }
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const gesture: Gesture = {
      pageId: page.id,
      pointerId: event.pointerId,
      tool,
      stroke: { id: uid(), tool, color, width, points: [point] },
      erased: new Set(),
    };
    if (tool === "eraser") eraseAt(gesture, point);
    gestureRef.current = gesture;
    setDraft({ ...gesture });
  }
  function scheduleDraft(gesture: Gesture) {
    if (draftFrameRef.current !== null) return;
    draftFrameRef.current = requestAnimationFrame(() => {
      draftFrameRef.current = null;
      if (gestureRef.current !== gesture) return;
      setDraft({
        ...gesture,
        stroke: { ...gesture.stroke, points: [...gesture.stroke.points] },
        erased: new Set(gesture.erased),
      });
    });
  }
  function pointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const stylusLike =
      event.pointerType === "pen" || stylusPointersRef.current.has(event.pointerId);
    const handMode =
      interactionMode === "hand" ||
      (pencilOnly && event.pointerType === "touch" && !stylusLike);
    if (handMode && handPointersRef.current.has(event.pointerId)) {
      event.preventDefault();
      handPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const pointers = [...handPointersRef.current.values()];
      const stage = stageRef.current;
      if (pointers.length >= 2 && stage) {
        const [first, second] = pointers;
        const centerX = (first.x + second.x) / 2;
        const centerY = (first.y + second.y) / 2;
        const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
        const pinch = pinchRef.current;
        if (pinch) {
          const scale = distance / pinch.distance;
          if (Math.abs(scale - 1) > 0.003) {
            setZoom(value => Math.max(0.5, Math.min(2.5, Math.round(value * scale * 10) / 10)));
          }
          stage.scrollLeft -= centerX - pinch.centerX;
          stage.scrollTop -= centerY - pinch.centerY;
        }
        pinchRef.current = { distance, centerX, centerY };
        return;
      }
      const pan = panRef.current;
      if (pan?.pointerId === event.pointerId && stage) {
        stage.scrollLeft -= event.clientX - pan.x;
        stage.scrollTop -= event.clientY - pan.y;
        pan.x = event.clientX;
        pan.y = event.clientY;
      }
      return;
    }
    const pan = panRef.current;
    if (pan?.pointerId === event.pointerId) {
      event.preventDefault();
      const stage = stageRef.current;
      if (stage) {
        stage.scrollLeft -= event.clientX - pan.x;
        stage.scrollTop -= event.clientY - pan.y;
      }
      pan.x = event.clientX;
      pan.y = event.clientY;
      return;
    }
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    const events = event.nativeEvent.getCoalescedEvents?.() || [];
    const rect = event.currentTarget.getBoundingClientRect();
    const points = [...events, event.nativeEvent].map(item => ({
          x: Math.max(
            0,
            Math.min(
              dimensions.width,
              ((item.clientX - rect.left) / rect.width) * dimensions.width
            )
          ),
          y: Math.max(
            0,
            Math.min(
              dimensions.height,
              ((item.clientY - rect.top) / rect.height) * dimensions.height
            )
          ),
          pressure:
            item.pointerType === "pen" && item.pressure > 0
              ? item.pressure
              : 0.5,
        }));
    for (const point of points) {
      if (gesture.tool === "eraser") {
        const previous =
          gesture.stroke.points[gesture.stroke.points.length - 1];
        const steps = Math.max(
          1,
          Math.ceil(Math.hypot(point.x - previous.x, point.y - previous.y) / 5)
        );
        for (let index = 1; index <= steps; index++)
          eraseAt(gesture, {
            x: previous.x + ((point.x - previous.x) * index) / steps,
            y: previous.y + ((point.y - previous.y) * index) / steps,
          });
      }
      if (["line", "arrow", "rect", "ellipse", "mask"].includes(gesture.tool))
        gesture.stroke.points = [gesture.stroke.points[0], point];
      else gesture.stroke.points.push(point);
    }
    scheduleDraft(gesture);
  }
  function pointerEnd(event: ReactPointerEvent<SVGSVGElement>, cancel = false) {
    const stylusLike =
      event.pointerType === "pen" || stylusPointersRef.current.has(event.pointerId);
    const handMode =
      interactionMode === "hand" ||
      (pencilOnly && event.pointerType === "touch" && !stylusLike);
    stylusPointersRef.current.delete(event.pointerId);
    if (handMode && handPointersRef.current.has(event.pointerId)) {
      handPointersRef.current.delete(event.pointerId);
      const remaining = [...handPointersRef.current.entries()];
      pinchRef.current = null;
      panRef.current = remaining.length
        ? { pointerId: remaining[0][0], x: remaining[0][1].x, y: remaining[0][1].y }
        : null;
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }
    if (panRef.current?.pointerId === event.pointerId) {
      panRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId))
        event.currentTarget.releasePointerCapture(event.pointerId);
      return;
    }
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    if (draftFrameRef.current !== null) {
      cancelAnimationFrame(draftFrameRef.current);
      draftFrameRef.current = null;
    }
    setDraft(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (cancel) return;
    const points = gesture.stroke.points;
    if (gesture.tool === "eraser") {
      if (gesture.erased.size)
        updatePage(
          current => ({
            ...current,
            strokes: current.strokes.filter(
              stroke => !gesture.erased.has(stroke.id)
            ),
          }),
          gesture.pageId
        );
    } else if (gesture.tool === "mask") {
      const rectangle = normalizedRect(points[0], pointAt(event));
      if (canCreateMask(rectangle)) {
        const mask = { id: uid(), ...rectangle };
        updatePage(
          current => ({ ...current, masks: [...current.masks, mask] }),
          gesture.pageId
        );
        setSelectedMask(mask.id);
      } else
        setMessage("가리개는 가로·세로 12px 이상 드래그해서 만들어 주세요.");
    } else {
      const finalPoint = pointAt(event);
      const shape = ["line", "arrow", "rect", "ellipse"].includes(gesture.tool);
      const stroke = {
        ...gesture.stroke,
        points: shape
          ? [points[0], finalPoint]
          : points.length > 1
            ? [
                ...points,
                { ...finalPoint, pressure: points[points.length - 1].pressure },
              ]
            : points,
      };
      if (
        !shape ||
        Math.hypot(finalPoint.x - points[0].x, finalPoint.y - points[0].y) > 2
      )
        updatePage(
          current => ({ ...current, strokes: [...current.strokes, stroke] }),
          gesture.pageId
        );
    }
  }
  function handleStageWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (interactionMode !== "hand") return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      setZoom(value =>
        Math.max(0.5, Math.min(2.5, Math.round((value - event.deltaY * 0.002) * 10) / 10))
      );
    } else {
      event.currentTarget.scrollLeft += event.deltaX;
      event.currentTarget.scrollTop += event.deltaY;
    }
  }
  function toggleMask(id: string) {
    setSelectedMask(id);
    setRevealed(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function saveText() {
    if (!textEntry?.value.trim()) return;
    const stroke: Stroke = {
      id: textEntry.id || uid(),
      tool: "text",
      color,
      width: textSize,
      points: [textEntry.point],
      text: textEntry.value,
    };
    updatePage(current => ({
      ...current,
      strokes: textEntry.id
        ? current.strokes.map(item =>
            item.id === textEntry.id ? stroke : item
          )
        : [...current.strokes, stroke],
    }));
    setTextEntry(null);
  }
  function addPage() {
    const next = makePage(page?.paper || "lined");
    commitPages([...noteRef.current.pages, next]);
    setActiveId(next.id);
    setSelectedMask(null);
  }
  function copyPage() {
    if (!page) return;
    const next = duplicatePage(page);
    const pages = [...noteRef.current.pages];
    pages.splice(pageIndex + 1, 0, next);
    commitPages(pages);
    setActiveId(next.id);
    setSelectedMask(null);
  }
  function removePage() {
    if (noteRef.current.pages.length < 2) return;
    const pages = noteRef.current.pages.filter(item => item.id !== page.id);
    commitPages(pages);
    setActiveId(pages[Math.min(pageIndex, pages.length - 1)].id);
    setConfirmDelete(false);
    setSelectedMask(null);
  }
  async function exportFile(format: "png" | "pdf") {
    if (busy || !page) return;
    setBusy(format);
    setMessage("");
    const snapshot = noteRef.current;
    const safeName = (snapshot.title || "제목 없는 노트").replace(
      /[\\/:*?"<>|]/g,
      "_"
    );
    try {
      if (format === "png") {
        const canvas = await renderPageCanvas(page, revealed);
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            value =>
              value
                ? resolve(value)
                : reject(new Error("이미지를 저장할 수 없어요.")),
            "image/png"
          )
        );
        downloadFile(blob, `${safeName}_${pageIndex + 1}.png`);
      } else {
        const { jsPDF } = await import("jspdf");
        const firstDimensions = pageDimensions(snapshot.pages[0]);
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "pt",
          format: [firstDimensions.width, firstDimensions.height],
          compress: true,
        });
        for (let index = 0; index < snapshot.pages.length; index++) {
          const pageDimensionsForExport = pageDimensions(snapshot.pages[index]);
          if (index)
            pdf.addPage(
              [pageDimensionsForExport.width, pageDimensionsForExport.height],
              "portrait"
            );
          const canvas = await renderPageCanvas(
            snapshot.pages[index],
            revealed,
            1.5
          );
          pdf.addImage(
            canvas.toDataURL("image/png"),
            "PNG",
            0,
            0,
            pageDimensionsForExport.width,
            pageDimensionsForExport.height,
            undefined,
            "FAST"
          );
          canvas.width = 0;
          canvas.height = 0;
        }
        pdf.save(`${safeName}.pdf`);
      }
      setMessage(
        `${format.toUpperCase()} 파일을 다운로드했어요. 현재 가리개 상태도 함께 저장돼요.`
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `내보내기 실패: ${error.message}`
          : "내보내기에 실패했어요. 다시 시도해 주세요."
      );
    } finally {
      setBusy(null);
    }
  }

  const erasedPreview = draft?.tool === "eraser" ? draft.erased : null;
  const artwork = useMemo(
    () =>
      page
        ? pageArtworkSvg(
            erasedPreview
              ? {
                  ...page,
                  strokes: page.strokes.filter(
                    stroke => !erasedPreview.has(stroke.id)
                  ),
                }
              : page,
            "editor-paper"
          )
        : "",
    [page, erasedPreview]
  );
  const maskDraft =
    draft?.tool === "mask"
      ? normalizedRect(
          draft.stroke.points[0],
          draft.stroke.points[draft.stroke.points.length - 1]
        )
      : null;
  const selectedExists = page?.masks.some(mask => mask.id === selectedMask);
  const hint = interactionMode === "hand"
    ? "손 도구 · 드래그해서 노트를 이동하고 휠 또는 트랙패드로 확대·축소하세요."
    : pencilOnly
      ? "펜슬만 입력 · 펜은 필기하고 손가락은 페이지 이동·확대에 사용해요."
      : memorizing
        ? "암기 모드 · 가리개를 누르면 답이 비쳐요. 다시 누르면 가려져요."
    : tool === "mask"
      ? "기억할 부분을 드래그해 가리세요. 가리개를 누르면 정답을 확인할 수 있어요."
      : tool === "eraser"
        ? "지울 필기 위를 드래그하세요. 닿은 필기 한 획이 지워져요."
        : tool === "text"
          ? "종이를 누르면 글을 쓸 수 있어요. 기존 글을 누르면 수정할 수 있어요."
          : "손끝의 생각을 천천히, 자유롭게. 펜·터치·마우스로 필기하세요.";
  if (!page)
    return (
      <div className="note-editor">
        <button onClick={onBack}>노트 목록으로</button>
        <p>페이지가 없는 노트예요.</p>
        <button onClick={addPage}>첫 페이지 만들기</button>
      </div>
    );

  return (
    <div
      ref={editorRef}
      className={`note-editor${memorizing ? " ne-memorizing" : ""}`}
    >
      <header className="ne-header">
        <button
          className="ne-icon ne-back"
          aria-label="노트 목록으로 돌아가기"
          title="노트 목록"
          onClick={onBack}
        >
          <ArrowLeft size={21} />
        </button>
        <div className="ne-heading">
          <span className="ne-eyebrow">MY NOTEBOOK</span>
          <input
            aria-label="노트 제목"
            value={note.title}
            placeholder="제목 없는 노트"
            maxLength={120}
            onChange={event =>
              publish({ ...noteRef.current, title: event.target.value })
            }
          />
        </div>
        <div className={`ne-save ne-save-${saveState}`} role="status">
          {saveState === "saved" && <Check size={13} />}
          <span>
            {saveState === "saving"
              ? "저장 중…"
              : saveState === "error"
                ? "저장 실패 · 백업해 주세요"
                : "이 기기에 저장됨"}
          </span>
        </div>
        <div className="ne-header-actions">
          <button className="ne-button ne-import" onClick={onImport}>
            <Upload size={16} />
            <span>불러오기</span>
          </button>
          <button
            className="ne-button"
            disabled={!!busy}
            onClick={() => void exportFile("png")}
            aria-label="현재 페이지 PNG 내보내기"
          >
            <FileImage size={16} />
            <span>{busy === "png" ? "만드는 중…" : "PNG"}</span>
          </button>
          <button
            className="ne-button ne-primary"
            disabled={!!busy}
            onClick={() => void exportFile("pdf")}
            aria-label="모든 페이지 PDF 내보내기"
          >
            <Download size={16} />
            <span>{busy === "pdf" ? "만드는 중…" : "PDF 전체"}</span>
          </button>
        </div>
      </header>
      <div className="ne-layout">
        <aside
          className={`ne-pages${pagesOpen ? "" : " ne-pages-closed"}`}
          aria-label="페이지 목록"
        >
          <div className="ne-pages-heading">
            <span>
              페이지 <b>{pageCount}</b>
            </span>
            <button
              className="ne-icon"
              onClick={addPage}
              aria-label="페이지 추가"
            >
              <Plus size={18} />
            </button>
          </div>
          <div className="ne-thumbnails">
            {note.pages.map((item, index) => (
              <button
                key={item.id}
                className={`ne-thumbnail${item.id === page.id ? " is-active" : ""}`}
                aria-label={`${index + 1}페이지로 이동`}
                aria-current={item.id === page.id ? "page" : undefined}
                onClick={() => {
                  setActiveId(item.id);
                  setSelectedMask(null);
                  setConfirmDelete(false);
                }}
              >
                <span className="ne-thumb-paper">
                  <svg viewBox="0 0 800 1100" aria-hidden="true">
                    <g
                      dangerouslySetInnerHTML={{
                        __html: pageArtworkSvg(item, `thumb-${index}`),
                      }}
                    />
                    {item.masks.map(mask => (
                      <rect
                        key={mask.id}
                        x={mask.x}
                        y={mask.y}
                        width={mask.width}
                        height={mask.height}
                        fill="#d8e2d3"
                        rx="5"
                      />
                    ))}
                  </svg>
                </span>
                <span className="ne-thumb-label">
                  {String(index + 1).padStart(2, "0")}
                  <span>
                    {item.background
                      ? "가져온 페이지"
                      : PAPER_LABELS[item.paper]}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <button className="ne-add-page" onClick={addPage}>
            <Plus size={16} /> 새 페이지
          </button>
          <p className="ne-local-note">
            나만의 생각을 한 장씩.
            <br />이 브라우저에 자동 저장돼요.
          </p>
        </aside>
        <main className="ne-main">
          <div className="ne-context-bar">
            <div className="ne-context-left">
              <button
                className="ne-icon"
                aria-label={
                  pagesOpen ? "페이지 목록 접기" : "페이지 목록 펼치기"
                }
                aria-expanded={pagesOpen}
                onClick={() => setPagesOpen(value => !value)}
              >
                <Layers size={18} />
              </button>
              <span>
                {pageIndex + 1} / {pageCount} 페이지
              </span>
              <span className="ne-context-dot">·</span>
              <label className="ne-paper-select">
                <span className="ne-sr-only">종이 종류</span>
                <select
                  value={page.paper}
                  onChange={event =>
                    updatePage(current => ({
                      ...current,
                      paper: event.target.value as Paper,
                    }))
                  }
                >
                  {Object.entries(PAPER_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={12} />
              </label>
              <label className="ne-paper-select">
                <span className="ne-sr-only">페이지 크기</span>
                <select
                  value={page.size || "a4"}
                  onChange={event => updatePage(current => ({ ...current, size: event.target.value as PageSize }))}
                  aria-label="페이지 크기"
                >
                  {Object.entries(PAGE_SIZES).map(([value, item]) => (
                    <option key={value} value={value}>{item.label}</option>
                  ))}
                </select>
                <ChevronDown size={12} />
              </label>
            </div>
            <div className="ne-page-actions">
              <button
                className="ne-icon"
                aria-label="현재 페이지 복제"
                title="페이지 복제"
                onClick={copyPage}
              >
                <Copy size={16} />
              </button>
              <button
                className="ne-icon"
                aria-label="현재 페이지 앞으로 이동"
                title="앞으로 이동"
                disabled={pageIndex === 0}
                onClick={() =>
                  commitPages(movePage(noteRef.current.pages, pageIndex, -1))
                }
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="ne-icon"
                aria-label="현재 페이지 뒤로 이동"
                title="뒤로 이동"
                disabled={pageIndex === pageCount - 1}
                onClick={() =>
                  commitPages(movePage(noteRef.current.pages, pageIndex, 1))
                }
              >
                <ArrowDown size={16} />
              </button>
              <button
                className="ne-icon ne-danger"
                aria-label="현재 페이지 삭제"
                title={
                  pageCount === 1
                    ? "마지막 페이지는 삭제할 수 없어요"
                    : "페이지 삭제"
                }
                disabled={pageCount === 1}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
          <div className={`ne-toolbar-area${toolbarOpen ? " is-open" : " is-closed"}`}>
            <button
              className="ne-toolbar-toggle"
              aria-expanded={toolbarOpen}
              aria-label={toolbarOpen ? "필기 도구 접기" : "필기 도구 펼치기"}
              onClick={() => setToolbarOpen(value => !value)}
            >
              {toolbarOpen ? "도구 숨기기" : "필기 도구 열기"}
              {toolbarOpen ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
            </button>
            {toolbarOpen && <div className="ne-toolbar" role="toolbar" aria-label="필기 도구">
              <div className="ne-tool-group">
                <button
                  className="ne-tool"
                  disabled={!undoRef.current.length}
                  aria-label="실행 취소"
                  title="실행 취소 (Ctrl/⌘ Z)"
                  onClick={undo}
                >
                  <Undo2 size={19} />
                </button>
                <button
                  className="ne-tool"
                  disabled={!redoRef.current.length}
                  aria-label="다시 실행"
                  title="다시 실행 (Ctrl/⌘ Shift Z)"
                  onClick={redo}
                >
                  <Redo2 size={19} />
                </button>
              </div>
              <div className="ne-tool-group">
                <button
                  className={`ne-tool${interactionMode === "hand" ? " is-active" : ""}`}
                  aria-label="손 도구"
                  title="손 도구 · 노트 이동/확대"
                  aria-pressed={interactionMode === "hand"}
                  onClick={() => setInteractionMode("hand")}
                >
                  <Hand size={20} />
                </button>
                {TOOLS.map(item => (
                  <button
                    key={item.id}
                    className={`ne-tool${tool === item.id && !memorizing ? " is-active" : ""}`}
                    aria-label={item.label}
                    title={item.label}
                    aria-pressed={tool === item.id && !memorizing}
                    onClick={() => selectTool(item.id)}
                  >
                    <item.icon size={20} />
                  </button>
                ))}
              </div>
              <div className="ne-tool-group ne-colors">
                {COLORS.slice(0, 6).map(value => (
                  <button
                    key={value}
                    className={`ne-color${color === value ? " is-active" : ""}`}
                    style={{ "--swatch": value } as CSSProperties}
                    aria-label={`${value} 색상`}
                    aria-pressed={color === value}
                    onClick={() => setColor(value)}
                  />
                ))}
                <label className="ne-custom-color" title="다른 색상">
                  <input
                    type="color"
                    value={color}
                    onChange={event => setColor(event.target.value)}
                    aria-label="사용자 지정 펜 색상"
                  />
                  <Plus size={12} />
                </label>
              </div>
              <label className="ne-width">
                <span>굵기</span>
                <input
                  type="range"
                  aria-label="펜과 도형 굵기"
                  min="1"
                  max={tool === "highlighter" ? 40 : 16}
                  step="1"
                  value={width}
                  onChange={event => setWidth(Number(event.target.value))}
                />
                <b>{width}</b>
              </label>
              <button
                className={`ne-pencil-toggle${pencilOnly ? " is-active" : ""}`}
                aria-pressed={pencilOnly}
                onClick={() => setPencilOnly(value => !value)}
                title="켜면 펜 입력만 허용"
              >
                펜슬만
              </button>
            </div>}
          </div>
          <div className="ne-memory-bar">
            <div className="ne-memory-tools">
              <button
                className={`ne-mask-tool${tool === "mask" && !memorizing ? " is-active" : ""}`}
                aria-pressed={tool === "mask" && !memorizing}
                onClick={() => selectTool("mask")}
              >
                <ScanLine size={17} /> 암기 가리개
              </button>
              <button
                className={`ne-memory-toggle${memorizing ? " is-active" : ""}`}
                aria-pressed={memorizing}
                onClick={() => {
                  setMemorizing(value => !value);
                  setSelectedMask(null);
                }}
              >
                <BookOpen size={16} />
                <span>암기 모드</span>
                <span className="ne-toggle-track">
                  <i />
                </span>
              </button>
            </div>
            <div className="ne-mask-actions">
              <button
                onClick={() =>
                  setRevealed(
                    new Set(
                      note.pages.flatMap(item =>
                        item.masks.map(mask => mask.id)
                      )
                    )
                  )
                }
                disabled={!note.pages.some(item => item.masks.length)}
              >
                <Eye size={15} />
                전체 보이기
              </button>
              <button
                onClick={() => setRevealed(new Set())}
                disabled={!revealed.size}
              >
                <EyeOff size={15} />
                전체 가리기
              </button>
              <button
                className="ne-danger"
                disabled={!selectedExists}
                onClick={deleteMask}
                aria-label="선택한 가리개 삭제"
              >
                <Trash2 size={15} />
                <span>가리개 삭제</span>
              </button>
            </div>
          </div>
          <div className="ne-hint">
            <span
              className={`ne-hint-dot${tool === "mask" || memorizing ? " is-green" : ""}`}
            />
            <span>{hint}</span>
          </div>
          {message && (
            <div className="ne-message" role="status">
              <span>{message}</span>
              <button
                className="ne-icon"
                aria-label="알림 닫기"
                onClick={() => setMessage("")}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <div className={`ne-stage ne-stage-${interactionMode}`} ref={stageRef} onWheel={handleStageWheel}>
            <div
              className="ne-paper-wrap"
              style={{
                width: fitWidth * zoom,
                height: (fitWidth * zoom * dimensions.height) / dimensions.width,
              }}
            >
              <svg
                ref={svgRef}
                className={`ne-paper ne-cursor-${memorizing ? "memory" : interactionMode === "hand" ? "hand" : tool}`}
                viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}
                aria-label={`${pageIndex + 1}페이지 필기 영역. ${hint}`}
                role="group"
                onPointerDownCapture={pointerDown}
                onPointerMoveCapture={pointerMove}
                onPointerUpCapture={event => pointerEnd(event)}
                onPointerCancelCapture={event => pointerEnd(event, true)}
                onLostPointerCapture={event => pointerEnd(event)}
              >
                <g
                  pointerEvents="none"
                  dangerouslySetInnerHTML={{ __html: artwork }}
                />
                {draft && !["eraser", "mask"].includes(draft.tool) && (
                  <g
                    pointerEvents="none"
                    dangerouslySetInnerHTML={{
                      __html: strokeSvg(draft.stroke),
                    }}
                  />
                )}
                {page.masks.map((mask, index) => (
                  <g
                    key={mask.id}
                    className="ne-mask"
                    role="button"
                    tabIndex={0}
                    aria-label={`가리개 ${index + 1}, ${revealed.has(mask.id) ? "보이는 중, 누르면 가리기" : "가려짐, 누르면 보기"}`}
                    aria-pressed={revealed.has(mask.id)}
                    onPointerDown={event => event.stopPropagation()}
                    onClick={event => {
                      event.stopPropagation();
                      if (interactionMode === "hand") return;
                      toggleMask(mask.id);
                    }}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        toggleMask(mask.id);
                      }
                    }}
                  >
                    <rect
                      x={mask.x}
                      y={mask.y}
                      width={mask.width}
                      height={mask.height}
                      rx="5"
                      fill="#d8e2d3"
                      fillOpacity={revealed.has(mask.id) ? 0.18 : 1}
                      stroke={selectedMask === mask.id ? "#2e5945" : "#a5b99b"}
                      strokeWidth={selectedMask === mask.id ? 2 : 1}
                    />
                    {!revealed.has(mask.id) &&
                      mask.width > 100 &&
                      mask.height > 26 && (
                        <text
                          x={mask.x + mask.width / 2}
                          y={mask.y + mask.height / 2 + 4}
                          textAnchor="middle"
                          fontSize="12"
                          fill="#73866a"
                          pointerEvents="none"
                        >
                          눌러서 확인
                        </text>
                      )}
                  </g>
                ))}
                {maskDraft && (
                  <rect
                    {...maskDraft}
                    rx="5"
                    fill="#d8e2d3"
                    fillOpacity=".8"
                    stroke="#2e5945"
                    strokeWidth="2"
                    strokeDasharray="7 5"
                    pointerEvents="none"
                  />
                )}
              </svg>
            </div>
            <div className="ne-paper-caption">
              {String(pageIndex + 1).padStart(2, "0")} <span>/</span>{" "}
              {String(pageCount).padStart(2, "0")}
              <span>모아노트</span>
            </div>
          </div>
          <footer className="ne-footer">
            <span>
              <MousePointer2 size={13} />
              {interactionMode === "hand"
                ? "손 도구 · 이동/확대"
                : pencilOnly
                  ? "펜슬만 입력"
                  : memorizing
                    ? "지금은 암기하는 시간"
                : `${tool === "mask" ? "암기 가리개" : TOOLS.find(item => item.id === tool)?.label || "볼펜"} 선택됨`}
              <span className="ne-footer-detail">
                {" "}
                · 가리개 {page.masks.length}개
              </span>
            </span>
            <div className="ne-zoom">
              <button
                className="ne-icon"
                aria-label="축소"
                disabled={zoom <= 0.5}
                onClick={() =>
                  setZoom(value =>
                    Math.max(0.5, Math.round((value - 0.1) * 10) / 10)
                  )
                }
              >
                <Minus size={16} />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                className="ne-icon"
                aria-label="확대"
                disabled={zoom >= 2.5}
                onClick={() =>
                  setZoom(value =>
                    Math.min(2.5, Math.round((value + 0.1) * 10) / 10)
                  )
                }
              >
                <Plus size={16} />
              </button>
              <button
                className="ne-icon"
                title="화면에 맞추기"
                aria-label="페이지를 화면 너비에 맞추기"
                onClick={() => setZoom(1)}
              >
                <Maximize size={15} />
              </button>
            </div>
          </footer>
        </main>
      </div>
      {textEntry && (
        <div className="ne-dialog-shade">
          <section
            className="ne-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ne-text-title"
          >
            <div className="ne-dialog-heading">
              <h2 id="ne-text-title">
                {textEntry.id ? "글 수정하기" : "생각을 글로 남기기"}
              </h2>
              <button
                className="ne-icon"
                aria-label="텍스트 입력 닫기"
                onClick={() => setTextEntry(null)}
              >
                <X size={20} />
              </button>
            </div>
            <p>선택한 위치에 글이 놓여요. 줄바꿈도 할 수 있어요.</p>
            <label className="ne-text-label" htmlFor="ne-text-value">
              내용
            </label>
            <textarea
              ref={textInputRef}
              id="ne-text-value"
              value={textEntry.value}
              placeholder="기억하고 싶은 생각을 적어보세요."
              onChange={event =>
                setTextEntry({ ...textEntry, value: event.target.value })
              }
              onKeyDown={event => {
                if (event.key === "Escape") setTextEntry(null);
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter")
                  saveText();
              }}
            />
            <div className="ne-text-settings">
              <label>
                글자 크기{" "}
                <input
                  aria-label="글자 크기"
                  type="number"
                  min="12"
                  max="72"
                  value={textSize}
                  onChange={event =>
                    setTextSize(
                      Math.max(
                        12,
                        Math.min(72, Number(event.target.value) || 12)
                      )
                    )
                  }
                />
              </label>
              <label>
                글자 색{" "}
                <input
                  type="color"
                  value={color}
                  aria-label="글자 색"
                  onChange={event => setColor(event.target.value)}
                />
              </label>
            </div>
            <div className="ne-dialog-actions">
              {textEntry.id && (
                <button
                  className="ne-button ne-danger"
                  onClick={() => {
                    updatePage(current => ({
                      ...current,
                      strokes: current.strokes.filter(
                        item => item.id !== textEntry.id
                      ),
                    }));
                    setTextEntry(null);
                  }}
                >
                  <Trash2 size={15} />글 삭제
                </button>
              )}
              <button className="ne-button" onClick={() => setTextEntry(null)}>
                취소
              </button>
              <button
                className="ne-button ne-primary"
                disabled={!textEntry.value.trim()}
                onClick={saveText}
              >
                글 놓기
              </button>
            </div>
          </section>
        </div>
      )}
      {confirmDelete && (
        <div className="ne-dialog-shade">
          <section
            className="ne-dialog ne-dialog-small"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ne-delete-title"
          >
            <h2 id="ne-delete-title">{pageIndex + 1}페이지를 삭제할까요?</h2>
            <p>
              이 페이지의 필기와 가리개가 함께 삭제돼요. 실행 취소로 되돌릴 수
              있어요.
            </p>
            <div className="ne-dialog-actions">
              <button
                className="ne-button"
                autoFocus
                onClick={() => setConfirmDelete(false)}
              >
                취소
              </button>
              <button
                className="ne-button ne-delete-confirm"
                onClick={removePage}
              >
                페이지 삭제
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
