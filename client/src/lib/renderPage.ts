import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  pageDimensions,
  type Page,
  type Point,
  type Stroke,
} from "./notebook";

export const escapeSvg = (value: string) =>
  value.replace(
    /[&<>"']/g,
    character =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[character]!
  );
const number = (value: number) =>
  Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
const xy = (point: Point) => `${number(point.x)} ${number(point.y)}`;
export function strokeSvg(stroke: Stroke): string {
  if (!stroke.points.length) return "";
  const color = escapeSvg(stroke.color);
  const width = Math.max(0.5, stroke.width);
  const first = stroke.points[0];
  const last = stroke.points[stroke.points.length - 1];
  const common = `fill="none" stroke="${color}" stroke-width="${number(width)}" stroke-linecap="round" stroke-linejoin="round"`;
  if (stroke.tool === "text") {
    return `<text fill="${color}" font-family="Noto Sans KR, sans-serif" font-size="${number(width)}">${(
      stroke.text || ""
    )
      .split("\n")
      .map(
        (line, index) =>
          `<tspan x="${number(first.x)}" y="${number(first.y + index * width * 1.5)}">${escapeSvg(line)}</tspan>`
      )
      .join("")}</text>`;
  }
  if (stroke.tool === "rect")
    return `<rect x="${number(Math.min(first.x, last.x))}" y="${number(Math.min(first.y, last.y))}" width="${number(Math.abs(last.x - first.x))}" height="${number(Math.abs(last.y - first.y))}" ${common}/>`;
  if (stroke.tool === "ellipse")
    return `<ellipse cx="${number((first.x + last.x) / 2)}" cy="${number((first.y + last.y) / 2)}" rx="${number(Math.abs(last.x - first.x) / 2)}" ry="${number(Math.abs(last.y - first.y) / 2)}" ${common}/>`;
  if (stroke.tool === "line" || stroke.tool === "arrow") {
    let path = `M ${xy(first)} L ${xy(last)}`;
    if (stroke.tool === "arrow") {
      const angle = Math.atan2(last.y - first.y, last.x - first.x);
      const length = Math.max(14, width * 4);
      path += ` M ${number(last.x - length * Math.cos(angle - 0.45))} ${number(last.y - length * Math.sin(angle - 0.45))} L ${xy(last)} L ${number(last.x - length * Math.cos(angle + 0.45))} ${number(last.y - length * Math.sin(angle + 0.45))}`;
    }
    return `<path d="${path}" ${common}/>`;
  }
  if (stroke.tool === "highlighter")
    return `<path d="M ${xy(first)} ${
      stroke.points.length === 1
        ? `L ${number(first.x + 0.01)} ${number(first.y)}`
        : stroke.points
            .slice(1)
            .map(point => `L ${xy(point)}`)
            .join(" ")
    }" ${common} opacity=".32"/>`;
  const pressureWidth = (point: Point) =>
    width *
    (stroke.tool === "fountain"
      ? 0.25 + (point.pressure ?? 0.5) * 1.5
      : stroke.tool === "pencil"
        ? 0.55 + (point.pressure ?? 0.5) * 0.7
        : 0.7 + (point.pressure ?? 0.5) * 0.6);
  if (stroke.points.length === 1)
    return `<circle cx="${number(first.x)}" cy="${number(first.y)}" r="${number(pressureWidth(first) / 2)}" fill="${color}" opacity="${stroke.tool === "pencil" ? ".65" : "1"}"/>`;
  return `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round"${stroke.tool === "pencil" ? ' opacity=".68"' : ""}>${stroke.points
    .slice(1)
    .map(
      (point, index) =>
        `<path d="M ${xy(stroke.points[index])} L ${xy(point)}" stroke-width="${number((pressureWidth(point) + pressureWidth(stroke.points[index])) / 2)}"/>`
    )
    .join("")}</g>`;
}

export function pageArtworkSvg(page: Page, patternId = "paper"): string {
  const { width, height } = pageDimensions(page);
  let pattern = "";
  if (page.paper === "lined")
    pattern = '<path d="M 0 31.5 H 32" stroke="#e2e8e2" stroke-width="1"/>';
  if (page.paper === "grid")
    pattern =
      '<path d="M 24 0 H 0 V 24" fill="none" stroke="#e3e9e4" stroke-width="1"/>';
  if (page.paper === "dots")
    pattern = '<circle cx="12" cy="12" r="1" fill="#d2ddd4"/>';
  const spacing = page.paper === "lined" ? 32 : 24;
  return `<rect width="${width}" height="${height}" fill="white"/>${pattern ? `<defs><pattern id="${escapeSvg(patternId)}" width="${spacing}" height="${spacing}" patternUnits="userSpaceOnUse">${pattern}</pattern></defs><rect width="${width}" height="${height}" fill="url(#${escapeSvg(patternId)})"/>` : ""}${page.background ? `<image href="${escapeSvg(page.background)}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet"/>` : ""}${page.strokes.map(strokeSvg).join("")}`;
}

function maskArtworkSvg(page: Page, revealed: ReadonlySet<string>): string {
  return page.masks
    .map(
      mask =>
        `<rect x="${number(mask.x)}" y="${number(mask.y)}" width="${number(mask.width)}" height="${number(mask.height)}" rx="5" fill="#d8e2d3" fill-opacity="${revealed.has(mask.id) ? ".18" : "1"}" stroke="#a5b99b" stroke-width="1"/>`
    )
    .join("");
}

export function renderPageSvg(
  page: Page,
  revealed: ReadonlySet<string> = new Set()
): string {
  const { width, height } = pageDimensions(page);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${pageArtworkSvg(page)}${maskArtworkSvg(page, revealed)}</svg>`;
}

export async function renderPageCanvas(
  page: Page,
  revealed: ReadonlySet<string> = new Set(),
  scale = 2
): Promise<HTMLCanvasElement> {
  const { width, height } = pageDimensions(page);
  if (document.fonts) {
    await document.fonts.load('24px "Noto Sans KR"', "한글");
    await document.fonts.ready;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("이미지 렌더링을 시작하지 못했어요.");
  context.scale(scale, scale);
  async function drawSvg(content: string) {
    if (!content) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
    const url = URL.createObjectURL(
      new Blob([svg], { type: "image/svg+xml;charset=utf-8" })
    );
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () =>
          reject(new Error("페이지 이미지를 만들지 못했어요."));
        image.src = url;
      });
        context!.drawImage(image, 0, 0, width, height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  // SVG-as-image does not inherit the page's webfonts. Flush drawing layers
  // around native canvas text so Korean webfonts and stroke ordering both survive.
  let pending = pageArtworkSvg({ ...page, strokes: [], masks: [] });
  for (const stroke of page.strokes) {
    if (stroke.tool !== "text" || !stroke.points.length) {
      pending += strokeSvg(stroke);
      continue;
    }
    await drawSvg(pending);
    pending = "";
    context.fillStyle = stroke.color;
    const size = Math.max(0.5, stroke.width);
    context.font = `${size}px "Noto Sans KR", sans-serif`;
    context.textBaseline = "alphabetic";
    const point = stroke.points[0];
    (stroke.text || "")
      .split("\n")
      .forEach((line, index) =>
        context.fillText(line, point.x, point.y + index * size * 1.5)
      );
  }
  await drawSvg(pending + maskArtworkSvg(page, revealed));
  return canvas;
}

function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t =
    dx || dy
      ? Math.max(
          0,
          Math.min(
            1,
            ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)
          )
        )
      : 0;
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}
/** Object eraser: remove a whole stroke when its visible line is touched. */
export function strokeHit(
  stroke: Stroke,
  point: Point,
  radius: number
): boolean {
  const points = stroke.points;
  if (!points.length) return false;
  const a = points[0],
    b = points[points.length - 1];
  const tolerance = radius + stroke.width / 2;
  if (stroke.tool === "arrow") {
    const angle = Math.atan2(b.y - a.y, b.x - a.x),
      length = Math.max(14, stroke.width * 4);
    return (
      segmentDistance(point, a, b) <= tolerance ||
      [-0.45, 0.45].some(
        offset =>
          segmentDistance(point, b, {
            x: b.x - length * Math.cos(angle + offset),
            y: b.y - length * Math.sin(angle + offset),
          }) <= tolerance
      )
    );
  }
  if (stroke.tool === "text") {
    const lines = (stroke.text || "").split("\n");
    return (
      point.x >= a.x - radius &&
      point.x <=
        a.x +
          Math.max(...lines.map(line => line.length)) * stroke.width +
          radius &&
      point.y >= a.y - stroke.width - radius &&
      point.y <= a.y + (lines.length - 1) * stroke.width * 1.5 + radius
    );
  }
  if (stroke.tool === "rect") {
    const corners = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a];
    return corners
      .slice(1)
      .some(
        (corner, index) =>
          segmentDistance(point, corners[index], corner) <= tolerance
      );
  }
  if (stroke.tool === "ellipse") {
    const rx = Math.abs(b.x - a.x) / 2,
      ry = Math.abs(b.y - a.y) / 2;
    if (!rx || !ry) return segmentDistance(point, a, b) <= tolerance;
    const angle = Math.atan2(
      (point.y - (a.y + b.y) / 2) / ry,
      (point.x - (a.x + b.x) / 2) / rx
    );
    return (
      Math.hypot(
        point.x - ((a.x + b.x) / 2 + rx * Math.cos(angle)),
        point.y - ((a.y + b.y) / 2 + ry * Math.sin(angle))
      ) <= tolerance
    );
  }
  return points.length === 1
    ? Math.hypot(point.x - a.x, point.y - a.y) <= tolerance
    : points
        .slice(1)
        .some(
          (p, index) => segmentDistance(point, points[index], p) <= tolerance
        );
}
