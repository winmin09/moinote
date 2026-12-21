import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Grid2X2,
  HardDrive,
  LayoutList,
  Leaf,
  Loader2,
  Menu,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
  EyeOff,
  Download,
  RotateCcw,
  PenLine,
  Sprout,
  Command,
  CheckCheck,
} from "lucide-react";
import { toast } from "sonner";
import NoteEditor from "@/components/NoteEditor";
import {
  DEFAULT_FOLDERS,
  downloadFile,
  Folder as FolderType,
  loadWorkspace,
  makeNote,
  Note,
  Paper,
  sampleNotes,
  saveWorkspace,
  uid,
  validateWorkspace,
  Workspace,
} from "@/lib/notebook";

type Section = "all" | "recent" | "favorites" | "trash" | string;
const covers = ["sage", "cream", "lavender", "blue", "rose", "charcoal"];
const paperLabels: Record<Paper, string> = {
  lined: "줄노트",
  blank: "무지",
  grid: "격자",
  dots: "도트",
};
function timeAgo(timestamp: number) {
  const m = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (m < 1) return "방금 수정";
  if (m < 60) return `${m}분 전 수정`;
  if (m < 1440) return `${Math.floor(m / 60)}시간 전 수정`;
  return `${Math.floor(m / 1440)}일 전 수정`;
}
function Brand() {
  return (
    <span className="brand">
      <span className="brand-icon">
        <BookOpen size={23} strokeWidth={1.8} />
      </span>
      <span>
        모아노트<span className="brand-period">.</span>
      </span>
    </span>
  );
}
function Cover({ note, small = false }: { note: Note; small?: boolean }) {
  return (
    <div
      className={`notebook-cover cover-${note.cover} ${small ? "cover-small" : ""}`}
    >
      <span className="cover-spine" />
      <div className="cover-top">
        <span>MOA NOTE</span>
        <span>{note.subtitle === "PDF" ? "DOCUMENT" : "COLLECTION — 01"}</span>
      </div>
      {note.cover === "sage" ? (
        <div className="cover-title serif">
          little
          <br />
          <i>by little.</i>
        </div>
      ) : note.cover === "cream" ? (
        <>
          <Sprout className="cover-botanical" size={75} strokeWidth={1} />
          <div className="cover-title daily-title">
            나의 작은 일상<span>THE ORDINARY MOMENTS</span>
          </div>
        </>
      ) : note.cover === "lavender" ? (
        <>
          <Sparkles className="cover-sparkle" size={30} strokeWidth={1} />
          <div className="cover-title serif">
            a space
            <br />
            for <i>ideas.</i>
          </div>
        </>
      ) : note.cover === "blue" ? (
        <div className="cover-title serif">
          Design
          <br />& <i>notes.</i>
        </div>
      ) : (
        <div className="cover-title serif">
          Collect
          <br />
          your <i>days.</i>
        </div>
      )}
      <div className="cover-bottom">
        <span>{note.subtitle || "MY PERSONAL NOTEBOOK"}</span>
        <span>↗</span>
      </div>
      <span className="book-edge" />
    </div>
  );
}

export default function Home() {
  const [notes, setNotes] = useState<Note[]>([]),
    [folders, setFolders] = useState<FolderType[]>(DEFAULT_FOLDERS);
  const [ready, setReady] = useState(false),
    [saveState, setSaveState] = useState<"saving" | "saved" | "error">("saved");
  const [section, setSection] = useState<Section>("all"),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("recent"),
    [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<string | null>(null),
    [sidebar, setSidebar] = useState(false),
    [modal, setModal] = useState<
      "create" | "settings" | "help" | "folder" | "rename" | null
    >(null);
  const [title, setTitle] = useState(""),
    [cover, setCover] = useState("sage"),
    [paper, setPaper] = useState<Paper>("lined"),
    [folder, setFolder] = useState(""),
    [renameId, setRenameId] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null),
    [busy, setBusy] = useState(""),
    [dragOver, setDragOver] = useState(false),
    [restore, setRestore] = useState<Workspace | null>(null);
  const fileRef = useRef<HTMLInputElement>(null),
    backupRef = useRef<HTMLInputElement>(null),
    searchRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef(notes),
    foldersRef = useRef(folders),
    dirty = useRef(false),
    saveVersion = useRef(0),
    storageBlocked = useRef(false),
    writeQueue = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    loadWorkspace()
      .then(data => {
        if (!live) return;
        if (data && !validateWorkspace(data))
          throw new Error("저장된 노트 형식을 확인할 수 없어요.");
        if (data && validateWorkspace(data)) {
          setNotes(data.notes);
          setFolders(data.folders);
        } else {
          setNotes(sampleNotes());
          setFolders(DEFAULT_FOLDERS);
        }
        setReady(true);
      })
      .catch(() => {
        if (live) {
          storageBlocked.current = true;
          setNotes(sampleNotes());
          setReady(true);
          setSaveState("error");
          toast.error(
            "기기 저장소에 접근할 수 없어요. 백업을 내려받아 주세요."
          );
        }
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    notesRef.current = notes;
    foldersRef.current = folders;
  }, [notes, folders]);
  const persist = useCallback(() => {
    if (!dirty.current) return;
    if (storageBlocked.current) {
      setSaveState("error");
      return;
    }
    dirty.current = false;
    const data = { notes: notesRef.current, folders: foldersRef.current };
    const version = ++saveVersion.current;
    setSaveState("saving");
    writeQueue.current = writeQueue.current
      .catch(() => {})
      .then(() => saveWorkspace(data))
      .then(() => {
        if (version === saveVersion.current) {
          setSaveState(dirty.current ? "saving" : "saved");
        }
      })
      .catch(() => {
        if (version === saveVersion.current) {
          dirty.current = true;
          setSaveState("error");
        }
        toast.error("자동 저장에 실패했어요. 설정에서 백업을 내려받아 주세요.");
      });
  }, []);
  useEffect(() => {
    if (!ready) return;
    dirty.current = true;
    setSaveState(storageBlocked.current ? "error" : "saving");
    const timer = setTimeout(persist, 400);
    return () => clearTimeout(timer);
  }, [notes, folders, ready, persist]);
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [persist]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSelected(null);
        setTimeout(() => searchRef.current?.focus(), 50);
      }
      if (e.key === "Escape") {
        setModal(null);
        setMenuId(null);
        setSidebar(false);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const updateNote = useCallback(
    (note: Note) =>
      setNotes(prev => prev.map(n => (n.id === note.id ? note : n))),
    []
  );
  const openNote = (n: Note) => {
    setSelected(n.id);
    setSidebar(false);
    setMenuId(null);
  };
  const selectSection = (s: Section) => {
    setSection(s);
    setSidebar(false);
    setQuery("");
  };
  const createModal = () => {
    setTitle("");
    setCover("sage");
    setPaper("lined");
    setFolder(folders.some(f => f.id === section) ? section : "");
    setModal("create");
  };
  const create = () => {
    if (!title.trim()) return;
    const n = makeNote(title.trim(), cover, folder, paper);
    setNotes(p => [n, ...p]);
    setModal(null);
    setSelected(n.id);
    toast.success("새로운 생각을 담을 준비가 됐어요.");
  };
  const favorite = (n: Note) => {
    setNotes(p =>
      p.map(x => (x.id === n.id ? { ...x, favorite: !x.favorite } : x))
    );
  };
  const trash = (n: Note) => {
    setNotes(p =>
      p.map(x => (x.id === n.id ? { ...x, deleted: !x.deleted } : x))
    );
    setMenuId(null);
    toast.success(n.deleted ? "노트를 복원했어요." : "휴지통으로 옮겼어요.", {
      action: n.deleted
        ? undefined
        : {
            label: "되돌리기",
            onClick: () =>
              setNotes(p =>
                p.map(x => (x.id === n.id ? { ...x, deleted: false } : x))
              ),
          },
    });
  };
  const handleFiles = async (files: FileList | File[]) => {
    if (!files.length) return;
    let first: string | null = null;
    for (const file of Array.from(files)) {
      try {
        setBusy(`${file.name} 불러오는 중…`);
        const { importFile } = await import("@/lib/importFiles");
        const n = await importFile(file, setBusy);
        setNotes(prev => [n, ...prev]);
        first ??= n.id;
        toast.success(`${n.title} · ${n.pages.length}페이지를 불러왔어요.`);
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "파일을 불러오지 못했어요."
        );
      }
    }
    setBusy("");
    if (first) setSelected(first);
  };
  const backup = () => {
    downloadFile(
      new Blob([JSON.stringify({ version: 1, notes, folders }, null, 2)], {
        type: "application/json",
      }),
      `모아노트_백업_${new Date().toISOString().slice(0, 10)}.json`
    );
    toast.success("모든 노트와 가리개를 백업했어요.");
  };
  const readBackup = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 512 * 1024 * 1024)
        throw new Error("백업 파일은 512MB 이하여야 해요.");
      const data = JSON.parse(await file.text());
      if (!validateWorkspace(data))
        throw new Error("모아노트 백업 형식이 아니거나 파일이 손상됐어요.");
      setRestore(data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "백업을 읽지 못했어요.");
    }
  };
  const studyDemo = () => {
    const existing = notes.find(
      n => !n.deleted && n.pages.some(p => p.masks.length)
    );
    if (existing) openNote(existing);
    else {
      const n = sampleNotes()[0];
      n.id = uid();
      setNotes(p => [n, ...p]);
      openNote(n);
    }
  };
  const active = notes.find(n => n.id === selected && !n.deleted);
  const live = notes.filter(n => !n.deleted),
    trashCount = notes.filter(n => n.deleted).length;
  const filtered = notes
    .filter(
      n =>
        (section === "trash" ? n.deleted : !n.deleted) &&
        (section === "favorites"
          ? n.favorite
          : section === "all" || section === "recent" || section === "trash"
            ? true
            : n.folder === section) &&
        `${n.title} ${n.subtitle}`.toLowerCase().includes(query.toLowerCase())
    )
    .sort((a, b) =>
      sort === "name"
        ? a.title.localeCompare(b.title, "ko")
        : sort === "oldest"
          ? a.createdAt - b.createdAt
          : b.updatedAt - a.updatedAt
    );
  const sectionTitle =
    section === "all"
      ? "모든 노트"
      : section === "recent"
        ? "최근 노트"
        : section === "favorites"
          ? "즐겨찾기"
          : section === "trash"
            ? "휴지통"
            : folders.find(f => f.id === section)?.name || "모든 노트";
  const controls = (
    <>
      <input
        ref={fileRef}
        hidden
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
        multiple
        onChange={e => {
          if (e.target.files) void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={backupRef}
        hidden
        type="file"
        accept=".json,application/json"
        onChange={e => {
          void readBackup(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {busy && (
        <div className="busy-overlay" role="status">
          <div>
            <Loader2 className="spin" size={28} />
            <strong>{busy}</strong>
            <span>페이지를 준비하고 있어요. 잠시만 기다려 주세요.</span>
          </div>
        </div>
      )}
    </>
  );
  if (!ready)
    return (
      <div className="app-loading">
        <Brand />
        <Loader2 className="spin" />
        <p>나의 생각을 펼치는 중…</p>
      </div>
    );
  if (active)
    return (
      <>
        {controls}
        <NoteEditor
          key={active.id}
          note={active}
          onChange={updateNote}
          onBack={() => {
            persist();
            setSelected(null);
          }}
          saveState={saveState}
          onImport={() => fileRef.current?.click()}
        />
      </>
    );
  return (
    <div
      className="workspace"
      onDragOver={e => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node))
          setDragOver(false);
      }}
      onDrop={e => {
        e.preventDefault();
        setDragOver(false);
        void handleFiles(e.dataTransfer.files);
      }}
    >
      {controls}
      {dragOver && (
        <div className="drop-overlay">
          <Upload size={40} />
          <strong>여기에 파일을 놓아주세요</strong>
          <span>PDF와 이미지를 나만의 노트로</span>
        </div>
      )}
      {sidebar && (
        <div className="sidebar-backdrop" onClick={() => setSidebar(false)} />
      )}
      <aside className={`sidebar ${sidebar ? "is-open" : ""}`}>
        <a
          href="/"
          className="brand-link"
          onClick={e => {
            e.preventDefault();
            selectSection("all");
          }}
        >
          <Brand />
        </a>
        <div className="space-switch">
          <span className="space-avatar">나</span>
          <div>
            <strong>나의 워크스페이스</strong>
            <span>PERSONAL SPACE</span>
          </div>
          <ChevronDown size={15} />
        </div>
        <button className="primary-button new-note-side" onClick={createModal}>
          <Plus size={18} />새 노트 만들기
        </button>
        <div className="nav-caption">내 서재</div>
        <nav className="main-nav">
          <button
            className={section === "all" ? "active" : ""}
            onClick={() => selectSection("all")}
          >
            <BookOpen size={18} />
            <span>모든 노트</span>
            <small>{live.length}</small>
          </button>
          <button
            className={section === "recent" ? "active" : ""}
            onClick={() => selectSection("recent")}
          >
            <Clock3 size={18} />
            <span>최근 노트</span>
          </button>
          <button
            className={section === "favorites" ? "active" : ""}
            onClick={() => selectSection("favorites")}
          >
            <Star size={18} />
            <span>즐겨찾기</span>
            <small>{live.filter(n => n.favorite).length}</small>
          </button>
        </nav>
        <div className="nav-caption folder-caption">
          <span>내 폴더</span>
          <button
            aria-label="새 폴더"
            onClick={() => {
              setTitle("");
              setModal("folder");
            }}
          >
            <Plus size={16} />
          </button>
        </div>
        <nav className="main-nav folder-nav">
          {folders.map(f => (
            <button
              key={f.id}
              className={section === f.id ? "active" : ""}
              onClick={() => selectSection(f.id)}
            >
              <Folder size={18} color={f.color} />
              <span>{f.name}</span>
              <small>{live.filter(n => n.folder === f.id).length}</small>
            </button>
          ))}
        </nav>
        <button
          className={`trash-nav ${section === "trash" ? "active" : ""}`}
          onClick={() => selectSection("trash")}
        >
          <Trash2 size={17} />
          <span>휴지통</span>
          {trashCount > 0 && <small>{trashCount}</small>}
        </button>
        <div className="sidebar-bottom">
          <div className="storage-card">
            <div>
              <span className="storage-icon">
                <HardDrive size={17} />
              </span>
              <strong>생각은 안전하게, 기기에</strong>
            </div>
            <p>
              나의 기록은 이 브라우저에
              <br />
              자동으로 저장돼요.
            </p>
            <button onClick={() => setModal("settings")}>
              저장 및 백업 관리
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="sidebar-links">
            <button onClick={() => setModal("settings")}>
              <Settings2 size={17} />
              설정
            </button>
            <button onClick={() => setModal("help")} aria-label="도움말">
              <CircleHelp size={18} />
            </button>
          </div>
          <div className="sidebar-profile">
            <span className="profile-avatar">나</span>
            <div>
              <strong>나만의 기록 공간</strong>
              <span>오늘도, 한 페이지씩</span>
            </div>
            <Leaf size={17} />
          </div>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-button"
              onClick={() => setSidebar(true)}
              aria-label="메뉴 열기"
            >
              <Menu size={22} />
            </button>
            <span>워크스페이스</span>
            <ChevronRight size={13} />
            <strong>나의 서재</strong>
          </div>
          <div className="topbar-right">
            <span
              className={`saved-state ${saveState === "error" ? "has-error" : ""}`}
            >
              {saveState === "saving" ? (
                <Loader2 size={14} className="spin" />
              ) : saveState === "error" ? (
                <CircleHelp size={14} />
              ) : (
                <CheckCheck size={16} />
              )}
              <span>
                {saveState === "saving"
                  ? "저장하는 중"
                  : saveState === "error"
                    ? "저장 실패 · 백업 필요"
                    : "모든 변경사항 저장됨"}
              </span>
            </span>
            {saveState === "error" && (
              <button className="save-retry" onClick={persist}>
                다시 저장
              </button>
            )}
            <span className="header-divider" />
            <button
              className="top-avatar"
              onClick={() => setModal("settings")}
              aria-label="나의 저장 설정"
            >
              나
            </button>
          </div>
        </header>
        <main className="library-content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow">A LITTLE SPACE FOR YOUR THOUGHTS</div>
              <h1>
                나의 서재<span className="heading-dot">.</span>
              </h1>
              <p>흩어진 생각을 모아, 나만의 이야기로.</p>
            </div>
            <div className="today-label">
              <Sun size={21} strokeWidth={1.4} />
              <span>
                오늘도 기록하기 좋은 날
                <strong>
                  {new Date().toLocaleDateString("ko-KR", {
                    month: "long",
                    day: "numeric",
                    weekday: "long",
                  })}
                </strong>
              </span>
            </div>
          </section>
          {section === "all" && !query && (
            <section className="memory-banner">
              <div className="banner-copy">
                <span className="mini-label">
                  <span className="new-dot" />
                  새로운 공부 습관
                </span>
                <h2>
                  한 번 가리고,
                  <br className="mobile-break" /> 오래 기억해요.
                </h2>
                <p>
                  외우고 싶은 부분만 쏙 가려보세요.
                  <br />탭 한 번으로 확인하는 나만의 암기 노트.
                </p>
                <button onClick={studyDemo}>
                  암기 가리개 써보기
                  <ArrowRight size={16} />
                </button>
              </div>
              <button
                className="memory-preview"
                onClick={studyDemo}
                aria-label="영어 단어 암기 가리개 예제 열기"
              >
                <div className="preview-paper">
                  <div className="preview-note-label">
                    TODAY'S LITTLE LEARNING <span>✧</span>
                  </div>
                  <div className="preview-word">
                    <span>serendipity</span>
                    <div className="example-cover">
                      <EyeOff size={12} />
                      탭해서 확인
                    </div>
                  </div>
                  <div className="preview-word">
                    <span>resilience</span>
                    <div className="example-cover second" />
                  </div>
                  <div className="preview-word">
                    <span>embrace</span>
                    <span className="preview-answer">기꺼이 받아들이다</span>
                  </div>
                </div>
                <span className="tap-badge">
                  <Sparkles size={12} />
                  기억에 더 오래 남도록
                </span>
              </button>
            </section>
          )}
          <section className="notebooks-section">
            <div className="section-toolbar">
              <div className="section-title">
                <h2>{sectionTitle}</h2>
                <span>{filtered.length}</span>
                {section === "all" &&
                  notes.some(
                    n => !n.deleted && n.subtitle === "VOCABULARY"
                  ) && (
                    <span className="sample-label">
                      샘플 노트로 먼저 둘러보세요
                    </span>
                  )}
              </div>
              <div className="library-actions">
                <button
                  className="secondary-button import-top"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload size={15} />
                  파일 불러오기
                </button>
                <button className="primary-button" onClick={createModal}>
                  <Plus size={16} />새 노트
                </button>
              </div>
            </div>
            <div className="filters-row">
              <div className="search-field">
                <Search size={16} />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="노트 검색하기"
                  aria-label="노트 검색"
                />
                {query ? (
                  <button aria-label="검색 지우기" onClick={() => setQuery("")}>
                    <X size={14} />
                  </button>
                ) : (
                  <kbd>⌘ K</kbd>
                )}
              </div>
              <div className="filter-options">
                <label className="sort-select">
                  <select
                    value={sort}
                    onChange={e => setSort(e.target.value)}
                    aria-label="노트 정렬"
                  >
                    <option value="recent">최근 수정순</option>
                    <option value="name">이름순</option>
                    <option value="oldest">오래된 순</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <span className="filter-divider" />
                <div className="view-toggle">
                  <button
                    className={view === "grid" ? "active" : ""}
                    onClick={() => setView("grid")}
                    aria-label="그리드 보기"
                  >
                    <Grid2X2 size={16} />
                  </button>
                  <button
                    className={view === "list" ? "active" : ""}
                    onClick={() => setView("list")}
                    aria-label="목록 보기"
                  >
                    <LayoutList size={18} />
                  </button>
                </div>
              </div>
            </div>
            {filtered.length > 0 ? (
              <div
                className={`notes-grid ${view === "list" ? "notes-list" : ""}`}
              >
                {filtered.map(n => (
                  <article key={n.id} className="note-card">
                    <button
                      className="note-open"
                      onClick={() =>
                        n.deleted
                          ? toast.info(
                              "휴지통에서 복원하면 노트를 열 수 있어요."
                            )
                          : openNote(n)
                      }
                      aria-label={`${n.title} 열기`}
                    >
                      <Cover note={n} />
                      <span className="page-badge">
                        <FileText size={11} />
                        {n.pages.length}페이지
                      </span>
                    </button>
                    <button
                      className={`favorite-button ${n.favorite ? "is-favorite" : ""}`}
                      aria-label={
                        n.favorite ? "즐겨찾기 해제" : "즐겨찾기 추가"
                      }
                      onClick={() => favorite(n)}
                    >
                      <Star
                        size={16}
                        fill={n.favorite ? "currentColor" : "none"}
                      />
                    </button>
                    <div className="note-info">
                      <div className="note-title-row">
                        <button onClick={() => !n.deleted && openNote(n)}>
                          <h3>{n.title}</h3>
                        </button>
                        <button
                          className="note-more"
                          aria-label={`${n.title} 메뉴`}
                          onClick={() =>
                            setMenuId(menuId === n.id ? null : n.id)
                          }
                        >
                          <MoreHorizontal size={19} />
                        </button>
                        {menuId === n.id && (
                          <>
                            <div
                              className="menu-dismiss"
                              onClick={() => setMenuId(null)}
                            />
                            <div className="note-menu">
                              {!n.deleted && (
                                <>
                                  <button
                                    onClick={() => {
                                      setRenameId(n.id);
                                      setTitle(n.title);
                                      setModal("rename");
                                      setMenuId(null);
                                    }}
                                  >
                                    <PenLine size={14} />
                                    이름 바꾸기
                                  </button>
                                  <div className="move-folder">
                                    <Folder size={14} />
                                    <select
                                      value={n.folder}
                                      aria-label="폴더 이동"
                                      onChange={e => {
                                        updateNote({
                                          ...n,
                                          folder: e.target.value,
                                        });
                                        setMenuId(null);
                                      }}
                                    >
                                      <option value="">폴더 없음</option>
                                      {folders.map(f => (
                                        <option key={f.id} value={f.id}>
                                          {f.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </>
                              )}
                              <button
                                className={n.deleted ? "" : "danger-text"}
                                onClick={() => trash(n)}
                              >
                                {n.deleted ? (
                                  <RotateCcw size={14} />
                                ) : (
                                  <Trash2 size={14} />
                                )}{" "}
                                {n.deleted ? "노트 복원" : "휴지통으로 이동"}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                      <div className="note-meta">
                        <span>{timeAgo(n.updatedAt)}</span>
                        {n.folder && (
                          <span className="folder-tag">
                            <i
                              style={{
                                background: folders.find(f => f.id === n.folder)
                                  ?.color,
                              }}
                            />
                            {folders.find(f => f.id === n.folder)?.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                {section === "trash" ? (
                  <Trash2 size={34} strokeWidth={1.2} />
                ) : query ? (
                  <Search size={34} strokeWidth={1.2} />
                ) : (
                  <BookOpen size={34} strokeWidth={1.2} />
                )}
                <h3>
                  {query
                    ? "찾는 노트가 없어요"
                    : section === "trash"
                      ? "휴지통이 비어 있어요"
                      : section === "favorites"
                        ? "소중한 노트를 모아보세요"
                        : "새로운 기록을 시작해 보세요"}
                </h3>
                <p>
                  {query
                    ? "다른 이름으로 검색해 보세요."
                    : section === "favorites"
                      ? "노트의 별을 누르면 여기에 모아져요."
                      : section === "trash"
                        ? "삭제한 노트는 여기에서 복원할 수 있어요."
                        : "나만의 생각을 담을 첫 페이지가 기다리고 있어요."}
                </p>
                {!query && section !== "trash" && section !== "favorites" && (
                  <button className="primary-button" onClick={createModal}>
                    <Plus size={15} />첫 노트 만들기
                  </button>
                )}
              </div>
            )}
          </section>
          {section !== "trash" && (
            <button
              className="import-dropzone"
              onClick={() => fileRef.current?.click()}
            >
              <span className="import-icon">
                <FilePlus2 size={23} strokeWidth={1.5} />
              </span>
              <span>
                <strong>가지고 있는 자료도, 나만의 노트로</strong>
                <span>
                  PDF나 이미지를 여기에 끌어놓거나 클릭해서 불러오세요.
                </span>
              </span>
              <span className="file-types">
                PDF · JPG · PNG
                <ArrowRight size={17} />
              </span>
            </button>
          )}
          <footer className="library-footer">
            <span>
              <Leaf size={13} />
              작은 기록이 쌓여, 더 큰 나를 만듭니다.
            </span>
            <span>MADE FOR YOUR THOUGHTS</span>
          </footer>
        </main>
      </div>
      {modal && (
        <div
          className="modal-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <section
            className={`app-modal modal-${modal}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="닫기"
              onClick={() => setModal(null)}
            >
              <X size={20} />
            </button>
            {modal === "create" && (
              <>
                <span className="modal-kicker">A NEW CHAPTER</span>
                <h2 id="modal-title">어떤 생각을 모아볼까요?</h2>
                <p className="modal-description">
                  나만의 노트에 이름을 붙여주세요.
                </p>
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    create();
                  }}
                >
                  <label className="field-label">
                    노트 이름
                    <input
                      autoFocus
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder="예: 매일 조금씩, 영어 공부"
                      maxLength={70}
                      required
                    />
                  </label>
                  <div className="field-label">
                    표지 색상
                    <div className="cover-choices">
                      {covers.map(c => (
                        <button
                          type="button"
                          key={c}
                          className={`color-choice cover-${c} ${cover === c ? "selected" : ""}`}
                          aria-label={`${c} 표지`}
                          onClick={() => setCover(c)}
                        >
                          {cover === c && <Check size={18} />}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="create-fields">
                    <label className="field-label">
                      종이 종류
                      <select
                        value={paper}
                        onChange={e => setPaper(e.target.value as Paper)}
                      >
                        {Object.entries(paperLabels).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field-label">
                      폴더
                      <select
                        value={folder}
                        onChange={e => setFolder(e.target.value)}
                      >
                        <option value="">폴더 없음</option>
                        {folders.map(f => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="primary-button modal-submit"
                    disabled={!title.trim()}
                  >
                    <Plus size={17} />
                    노트 만들기
                  </button>
                </form>
              </>
            )}
            {(modal === "folder" || modal === "rename") && (
              <>
                <h2 id="modal-title">
                  {modal === "folder" ? "새 폴더 만들기" : "노트 이름 바꾸기"}
                </h2>
                <p className="modal-description">
                  생각을 더 쉽게 찾을 수 있도록.
                </p>
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    if (!title.trim()) return;
                    if (modal === "folder") {
                      const f = {
                        id: uid(),
                        name: title.trim(),
                        color: "#8d9d86",
                      };
                      setFolders(p => [...p, f]);
                      setSection(f.id);
                    } else {
                      setNotes(p =>
                        p.map(n =>
                          n.id === renameId ? { ...n, title: title.trim() } : n
                        )
                      );
                    }
                    setModal(null);
                  }}
                >
                  <label className="field-label">
                    이름
                    <input
                      autoFocus
                      required
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      maxLength={70}
                    />
                  </label>
                  <button
                    className="primary-button modal-submit"
                    type="submit"
                    disabled={!title.trim()}
                  >
                    저장하기
                    <Check size={16} />
                  </button>
                </form>
              </>
            )}
            {modal === "settings" && (
              <>
                <span className="modal-kicker">YOUR OWN SPACE</span>
                <h2 id="modal-title">저장 및 백업</h2>
                <p className="modal-description">
                  소중한 기록을 오래 간직하는 방법.
                </p>
                <div className="settings-storage">
                  <HardDrive size={23} />
                  <div>
                    <strong>이 브라우저에 자동 저장</strong>
                    <p>
                      노트 {live.length}개 ·{" "}
                      {live.reduce((s, n) => s + n.pages.length, 0)}페이지
                    </p>
                  </div>
                  <span className="status-dot" />
                </div>
                <p className="settings-notice">
                  노트는 현재 기기의 브라우저에 저장돼요. 다른 기기와 자동
                  동기화되지 않으며, 브라우저 데이터를 삭제하면 사라질 수
                  있어요. 정기적으로 백업해 주세요.
                </p>
                <button className="settings-action" onClick={backup}>
                  <Download size={20} />
                  <span>
                    <strong>전체 노트 백업하기</strong>
                    <small>필기·이미지·암기 가리개를 JSON 파일로 저장</small>
                  </span>
                  <ArrowRight size={17} />
                </button>
                <button
                  className="settings-action"
                  onClick={() => backupRef.current?.click()}
                >
                  <Upload size={20} />
                  <span>
                    <strong>백업 파일 복원하기</strong>
                    <small>
                      이전에 저장한 모아노트 JSON 파일 불러오기 · 최대 512MB
                    </small>
                  </span>
                  <ArrowRight size={17} />
                </button>
                <div className="settings-version">
                  <Brand />
                  <span>개인용 필기 워크스페이스 · v1.0</span>
                </div>
              </>
            )}
            {modal === "help" && (
              <>
                <span className="modal-kicker">A LITTLE GUIDE</span>
                <h2 id="modal-title">모아노트 사용 안내</h2>
                <div className="help-item">
                  <PenLine size={21} />
                  <div>
                    <h3>자유롭게 쓰고, 그려요</h3>
                    <p>
                      노트를 열어 볼펜·만년필·연필·형광펜을 골라보세요. 손가락,
                      마우스, 펜으로 필기할 수 있어요.
                    </p>
                  </div>
                </div>
                <div className="help-item">
                  <EyeOff size={21} />
                  <div>
                    <h3>가리고, 떠올리고, 확인해요</h3>
                    <p>
                      편집기의 '암기 가리개'를 선택하고 외울 부분을
                      드래그하세요. 가리개를 누르면 비쳐 보이고, 다시 누르면
                      가려져요.
                    </p>
                  </div>
                </div>
                <div className="help-item">
                  <FileImage size={21} />
                  <div>
                    <h3>자료 위에도 필기해요</h3>
                    <p>
                      PDF·JPG·PNG·WebP·GIF를 가져올 수 있어요. PDF는 최대
                      60페이지, 파일은 30MB까지 지원해요.
                    </p>
                  </div>
                </div>
                <div className="help-item">
                  <HardDrive size={21} />
                  <div>
                    <h3>내 기기에 차곡차곡</h3>
                    <p>
                      모든 기록은 이 브라우저에 자동 저장돼요. 설정에서 백업을
                      내려받으면 다른 기기에서도 복원할 수 있어요.
                    </p>
                  </div>
                </div>
                <button
                  className="primary-button modal-submit"
                  onClick={() => {
                    setModal(null);
                    studyDemo();
                  }}
                >
                  암기 가리개 체험하기
                  <ArrowRight size={16} />
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {restore && (
        <div className="modal-backdrop">
          <section
            className="app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="restore-title"
          >
            <h2 id="restore-title">백업으로 복원할까요?</h2>
            <p className="modal-description">
              현재 기록을 백업 파일의 노트 {restore.notes.length}개와 폴더{" "}
              {restore.folders.length}개로 교체해요. 현재 기록이 필요하면 먼저
              백업해 주세요.
            </p>
            <button className="settings-action" onClick={backup}>
              <Download size={18} />
              현재 기록 먼저 백업하기
            </button>
            <div className="confirm-actions">
              <button
                className="secondary-button"
                onClick={() => setRestore(null)}
              >
                취소
              </button>
              <button
                className="primary-button"
                onClick={() => {
                  storageBlocked.current = false;
                  setNotes(restore.notes);
                  setFolders(restore.folders);
                  setRestore(null);
                  setModal(null);
                  setSelected(null);
                  setSection("all");
                  toast.success("백업을 복원했어요.");
                }}
              >
                복원하기
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
