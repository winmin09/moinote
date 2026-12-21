import { afterEach, describe, expect, it, vi } from "vitest";
import type { Page, Stroke } from "./notebook";
import {
  escapeSvg,
  pageArtworkSvg,
  renderPageCanvas,
  renderPageSvg,
  strokeHit,
  strokeSvg,
} from "./renderPage";

const stroke = (overrides: Partial<Stroke> = {}): Stroke => ({
  id: "stroke",
  tool: "pen",
  color: "#123456",
  width: 4,
  points: [
    { x: 10, y: 20 },
    { x: 100, y: 20 },
  ],
  ...overrides,
});
const page = (overrides: Partial<Page> = {}): Page => ({
  id: "page",
  paper: "blank",
  strokes: [],
  masks: [],
  ...overrides,
});

describe("shared page rendering", () => {
  it("uses the 800 × 1100 page model and a white base", () => {
    expect(renderPageSvg(page())).toContain('viewBox="0 0 800 1100"');
    expect(renderPageSvg(page())).toContain('fill="white"');
  });
  it("renders every paper type with unique pattern names", () => {
    expect(pageArtworkSvg(page({ paper: "blank" }))).not.toContain("<pattern");
    for (const paper of ["lined", "grid", "dots"] as const) {
      const markup = pageArtworkSvg(page({ paper }), `paper-${paper}`);
      expect(markup).toContain(`id="paper-${paper}"`);
      expect(markup).toContain(`url(#paper-${paper})`);
    }
  });
  it("keeps background, writing, and covers in the correct layer order", () => {
    const markup = renderPageSvg(
      page({
        background: "data:image/png;base64,AAAA",
        strokes: [stroke()],
        masks: [{ id: "m", x: 5, y: 5, width: 60, height: 30 }],
      })
    );
    expect(markup.indexOf("<image")).toBeLessThan(markup.indexOf("<path"));
    expect(markup.indexOf("<path")).toBeLessThan(
      markup.indexOf('fill="#d8e2d3"')
    );
  });
  it("hides all covers by default and exports the requested revealed state", () => {
    const covered = page({
      masks: [{ id: "m", x: 10, y: 20, width: 90, height: 40 }],
    });
    expect(renderPageSvg(covered)).toContain('fill-opacity="1"');
    expect(renderPageSvg(covered, new Set(["m"]))).toContain(
      'fill-opacity=".18"'
    );
    expect(covered.masks).toEqual([
      { id: "m", x: 10, y: 20, width: 90, height: 40 },
    ]);
  });
  it("escapes text, colors, image URLs and SVG attributes", () => {
    expect(escapeSvg("<>&\"'")).toBe("&lt;&gt;&amp;&quot;&apos;");
    const markup = strokeSvg(
      stroke({ tool: "text", text: '<script>alert("x")</script>\n한국어' })
    );
    expect(markup).not.toContain("<script>");
    expect(markup).toContain("&lt;script&gt;");
    expect(markup.match(/<tspan/g)).toHaveLength(2);
    expect(markup).toContain("한국어");
    expect(pageArtworkSvg(page({ background: '" onload="evil' }))).toContain(
      "&quot; onload=&quot;evil"
    );
  });
  it("preserves text size and line spacing", () => {
    const markup = strokeSvg(
      stroke({ tool: "text", width: 20, text: "첫 줄\n다음 줄" })
    );
    expect(markup).toContain('font-size="20"');
    expect(markup).toContain('y="50"');
  });
  it("renders all shapes as outlines and arrows with a head", () => {
    expect(strokeSvg(stroke({ tool: "rect" }))).toContain("<rect");
    expect(strokeSvg(stroke({ tool: "ellipse" }))).toContain("<ellipse");
    expect(strokeSvg(stroke({ tool: "line" }))).toContain("M 10 20 L 100 20");
    expect(strokeSvg(stroke({ tool: "arrow" })).match(/ L /g)?.length).toBe(3);
    expect(strokeSvg(stroke({ tool: "rect" }))).toContain('fill="none"');
  });
  it("shows a single pen tap and translucent highlighter", () => {
    expect(strokeSvg(stroke({ points: [{ x: 4, y: 8 }] }))).toContain(
      "<circle"
    );
    expect(strokeSvg(stroke({ tool: "highlighter" }))).toContain(
      'opacity=".32"'
    );
    expect(strokeSvg(stroke({ tool: "pencil" }))).toContain('opacity=".68"');
    expect(strokeSvg(stroke({ points: [] }))).toBe("");
  });
  it("changes fountain width with pen pressure", () => {
    const low = strokeSvg(
      stroke({
        tool: "fountain",
        points: [
          { x: 10, y: 20, pressure: 0.1 },
          { x: 100, y: 20, pressure: 0.1 },
        ],
      })
    );
    const high = strokeSvg(
      stroke({
        tool: "fountain",
        points: [
          { x: 10, y: 20, pressure: 0.9 },
          { x: 100, y: 20, pressure: 0.9 },
        ],
      })
    );
    expect(low).toContain('stroke-width="1.6"');
    expect(high).toContain('stroke-width="6.4"');
  });
});

describe("object eraser", () => {
  it("hits line segments between sparse recorded pointer samples", () => {
    expect(strokeHit(stroke(), { x: 50, y: 23 }, 3)).toBe(true);
    expect(strokeHit(stroke(), { x: 50, y: 40 }, 3)).toBe(false);
  });
  it("erases an arrow when its arrowhead is touched", () => {
    expect(strokeHit(stroke({ tool: "arrow" }), { x: 86, y: 27 }, 1)).toBe(
      true
    );
  });
  it("handles single points and empty paths", () => {
    expect(strokeHit(stroke({ points: [] }), { x: 0, y: 0 }, 10)).toBe(false);
    expect(
      strokeHit(stroke({ points: [{ x: 10, y: 20 }] }), { x: 11, y: 20 }, 2)
    ).toBe(true);
  });
  it("hits rectangle edges but not their empty interiors", () => {
    const rectangle = stroke({
      tool: "rect",
      points: [
        { x: 10, y: 10 },
        { x: 100, y: 100 },
      ],
    });
    expect(strokeHit(rectangle, { x: 50, y: 10 }, 3)).toBe(true);
    expect(strokeHit(rectangle, { x: 50, y: 50 }, 3)).toBe(false);
  });
  it("hits ellipse outlines and handles collapsed ellipses", () => {
    const ellipse = stroke({
      tool: "ellipse",
      points: [
        { x: 10, y: 10 },
        { x: 110, y: 110 },
      ],
    });
    expect(strokeHit(ellipse, { x: 110, y: 60 }, 3)).toBe(true);
    expect(strokeHit(ellipse, { x: 60, y: 60 }, 3)).toBe(false);
    expect(strokeHit(stroke({ tool: "ellipse" }), { x: 50, y: 20 }, 3)).toBe(
      true
    );
  });
  it("erases multi-line text using its text bounds", () => {
    const text = stroke({ tool: "text", width: 20, text: "가나다\n라마바" });
    expect(strokeHit(text, { x: 20, y: 45 }, 2)).toBe(true);
    expect(strokeHit(text, { x: 200, y: 200 }, 2)).toBe(false);
  });
});

describe("canvas export", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  function mockCanvas(failImage = false) {
    const layers: string[] = [];
    const context = {
      scale: vi.fn(),
      drawImage: vi.fn(() => layers.push("drawing")),
      fillText: vi.fn((text: string) => layers.push(text)),
      fillStyle: "",
      font: "",
      textBaseline: "",
    };
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => context) };
    const fontLoad = vi.fn().mockResolvedValue([]);
    vi.stubGlobal("document", {
      fonts: { load: fontLoad, ready: Promise.resolve() },
      createElement: vi.fn(() => canvas),
    });
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() =>
            failImage ? this.onerror?.() : this.onload?.()
          );
        }
      }
    );
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:export-test");
    const revoke = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    return { canvas, context, layers, fontLoad, revoke };
  }
  it("exports native Korean text in order with the drawing layers and masks", async () => {
    const { canvas, context, layers, fontLoad, revoke } = mockCanvas();
    const result = await renderPageCanvas(
      page({
        strokes: [
          stroke({ tool: "text", text: "한글 첫 줄" }),
          stroke(),
          stroke({ tool: "text", text: "다음 줄" }),
        ],
        masks: [{ id: "cover", x: 10, y: 10, width: 50, height: 40 }],
      })
    );
    expect(result).toBe(canvas);
    expect(canvas.width).toBe(1600);
    expect(canvas.height).toBe(2200);
    expect(context.scale).toHaveBeenCalledWith(2, 2);
    expect(fontLoad).toHaveBeenCalledWith('24px "Noto Sans KR"', "한글");
    expect(layers).toEqual([
      "drawing",
      "한글 첫 줄",
      "drawing",
      "다음 줄",
      "drawing",
    ]);
    expect(revoke).toHaveBeenCalledTimes(3);
  });
  it("reports image failures and releases temporary object URLs", async () => {
    const { revoke } = mockCanvas(true);
    await expect(renderPageCanvas(page())).rejects.toThrow(
      "페이지 이미지를 만들지 못했어요."
    );
    expect(revoke).toHaveBeenCalledOnce();
  });
});
