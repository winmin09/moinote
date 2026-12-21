import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  loadWorkspace,
  makeNote,
  saveWorkspace,
  validateWorkspace,
} from "./notebook";

describe("workspace persistence through IndexedDB", () => {
  it("starts empty and saves complete editable notes including masks and imported backgrounds", async () => {
    expect(await loadWorkspace()).toBeNull();
    const note = makeNote("암기 연습", "sage", "words");
    note.pages[0].strokes.push({
      id: "stroke",
      tool: "fountain",
      color: "#123456",
      width: 3,
      points: [
        { x: 10, y: 20, pressure: 0.6 },
        { x: 40, y: 50, pressure: 0.7 },
      ],
    });
    note.pages[0].masks.push({
      id: "mask",
      x: 20,
      y: 30,
      width: 120,
      height: 40,
    });
    note.pages[0].background = "data:image/png;base64,aGVsbG8=";
    const workspace = {
      notes: [note],
      folders: [{ id: "words", name: "영어 단어", color: "#abcdef" }],
    };
    await saveWorkspace(workspace);
    const restored = await loadWorkspace();
    expect(restored).toEqual(workspace);
    expect(validateWorkspace(restored)).toBe(true);
    // IndexedDB takes its own structured clone, not a reference to live React state.
    note.pages[0].masks[0].width = 250;
    expect((await loadWorkspace())!.notes[0].pages[0].masks[0].width).toBe(120);
  });

  it("replaces the workspace atomically and preserves soft deletion for restoration", async () => {
    const note = makeNote("휴지통에서 되살리기");
    note.deleted = true;
    await saveWorkspace({ notes: [note], folders: [] });
    expect((await loadWorkspace())!.notes).toHaveLength(1);
    expect((await loadWorkspace())!.notes[0].deleted).toBe(true);
    note.deleted = false;
    await saveWorkspace({ notes: [note], folders: [] });
    expect((await loadWorkspace())!.notes[0].deleted).toBe(false);
  });

  it("keeps imported pages and mask metadata inside a backup-safe workspace", async () => {
    const note = makeNote("큰 자료 백업");
    note.pages[0].background = `data:image/png;base64,${"a".repeat(1024)}`;
    note.pages[0].masks = [
      { id: "cover", x: 40, y: 80, width: 240, height: 60 },
    ];
    const workspace = { notes: [note], folders: [] };
    await saveWorkspace(workspace);
    expect(validateWorkspace(await loadWorkspace())).toBe(true);
  });
});
