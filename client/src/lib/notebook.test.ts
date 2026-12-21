import { describe, expect, it } from "vitest";
import {
  canCreateMask,
  duplicatePage,
  makeNote,
  makePage,
  movePage,
  normalizedRect,
  validateWorkspace,
  type Page,
} from "./notebook";

describe("notebook model helpers", () => {
  it.each([
    [
      { x: 10, y: 20 },
      { x: 40, y: 60 },
      { x: 10, y: 20, width: 30, height: 40 },
    ],
    [
      { x: 40, y: 60 },
      { x: 10, y: 20 },
      { x: 10, y: 20, width: 30, height: 40 },
    ],
    [
      { x: 40, y: 20 },
      { x: 10, y: 60 },
      { x: 10, y: 20, width: 30, height: 40 },
    ],
    [
      { x: 10, y: 60 },
      { x: 40, y: 20 },
      { x: 10, y: 20, width: 30, height: 40 },
    ],
  ])("normalizes every drag direction", (a, b, expected) => {
    expect(normalizedRect(a, b)).toEqual(expected);
  });

  it("allows masks only when both dimensions meet the minimum", () => {
    expect(canCreateMask({ x: 0, y: 0, width: 12, height: 12 })).toBe(true);
    expect(canCreateMask({ x: 0, y: 0, width: 11.99, height: 12 })).toBe(false);
    expect(canCreateMask({ x: 0, y: 0, width: 12, height: 11.99 })).toBe(false);
  });

  it("duplicates page and nested model IDs without sharing mutable arrays", () => {
    const page: Page = makePage("lined");
    page.strokes.push({
      id: "stroke-1",
      tool: "pen",
      color: "#000",
      width: 2,
      points: [{ x: 1, y: 2 }],
    });
    page.masks.push({ id: "mask-1", x: 1, y: 2, width: 20, height: 20 });
    const copy = duplicatePage(page);

    expect(copy.id).not.toBe(page.id);
    expect(copy.strokes[0].id).not.toBe(page.strokes[0].id);
    expect(copy.masks[0].id).not.toBe(page.masks[0].id);
    expect(copy.strokes).not.toBe(page.strokes);
    expect(copy.strokes[0].points).not.toBe(page.strokes[0].points);
    copy.strokes[0].points[0].x = 99;
    copy.masks.push({ id: "new-mask", x: 0, y: 0, width: 12, height: 12 });
    expect(page.strokes[0].points[0].x).toBe(1);
    expect(page.masks).toHaveLength(1);
  });

  it("moves pages and leaves the array unchanged at both boundaries", () => {
    const pages = [makePage("blank"), makePage("lined"), makePage("grid")];
    const originalIds = pages.map(page => page.id);
    expect(movePage(pages, 1, -1).map(page => page.id)).toEqual([
      originalIds[1],
      originalIds[0],
      originalIds[2],
    ]);
    expect(movePage(pages, 1, 1).map(page => page.id)).toEqual([
      originalIds[0],
      originalIds[2],
      originalIds[1],
    ]);
    expect(movePage(pages, 0, -1)).toBe(pages);
    expect(movePage(pages, 2, 1)).toBe(pages);
  });

  it("validates supported workspaces and rejects malformed values", () => {
    const note = makeNote("Test", "blue", "", "blank");
    const workspace = {
      notes: [note],
      folders: [{ id: "folder", name: "Folder", color: "#fff" }],
    };
    expect(validateWorkspace(workspace)).toBe(true);
    expect(
      validateWorkspace({
        ...workspace,
        folders: [{ id: "folder", name: "Folder" }],
      })
    ).toBe(false);
    expect(
      validateWorkspace({ ...workspace, notes: [{ ...note, pages: [] }] })
    ).toBe(false);
    expect(
      validateWorkspace({
        ...workspace,
        notes: [{ ...note, pages: [{ ...note.pages[0], paper: "unknown" }] }],
      })
    ).toBe(false);
    expect(validateWorkspace(null)).toBe(false);
  });

  it("safely rejects null entries, unsupported tools and external backgrounds", () => {
    const note = makeNote("Backup");
    expect(validateWorkspace({ notes: [null], folders: [] })).toBe(false);
    expect(validateWorkspace({ notes: [note], folders: [null] })).toBe(false);
    expect(
      validateWorkspace({ notes: [{ ...note, pages: [null] }], folders: [] })
    ).toBe(false);
    const withBackground = {
      ...note,
      pages: [
        { ...note.pages[0], background: "https://example.com/image.png" },
      ],
    };
    expect(validateWorkspace({ notes: [withBackground], folders: [] })).toBe(
      false
    );
    const withStroke = {
      ...note,
      pages: [
        {
          ...note.pages[0],
          strokes: [
            { id: "s", tool: "unknown", color: "#000", width: 2, points: [] },
          ],
        },
      ],
    };
    expect(validateWorkspace({ notes: [withStroke], folders: [] })).toBe(false);
    expect(
      validateWorkspace({ notes: [{ ...note, updatedAt: NaN }], folders: [] })
    ).toBe(false);
  });
});
