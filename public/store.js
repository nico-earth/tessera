// Persistent "desk": every workspace keeps a version history so AI changes are legible and undoable.
const KEY = "adaptive-ai.v2.spaces";
const MAX_VERSIONS = 60;

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
let spaces = load();
let memoryOnly = false;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(spaces)); }
  catch { memoryOnly = true; }
}

export const store = {
  get memoryOnly() { return memoryOnly; },
  list() { return [...spaces].sort((a, b) => b.updatedAt - a.updatedAt); },
  get(id) { return spaces.find((s) => s.id === id); },
  current(space) { return space.versions[space.cursor].ws; },
  create(ws, { intent }) {
    const now = Date.now();
    const space = {
      id: `sp_${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      createdAt: now,
      updatedAt: now,
      intent,
      versions: [{ at: now, by: "claude", note: ws.changeNote || "Created", instruction: intent, ws }],
      cursor: 0,
    };
    spaces.push(space);
    save();
    return space;
  },
  // Append a new version (from the user's direct edit or from Claude) and drop any redo branch.
  commit(space, ws, { by, note, instruction = null, coalesce = null, silent = false }) {
    space.versions = space.versions.slice(0, space.cursor + 1);
    space.versions.push({ at: Date.now(), by, note, instruction, coalesce, silent, ws });
    if (space.versions.length > MAX_VERSIONS) space.versions.splice(1, space.versions.length - MAX_VERSIONS);
    space.cursor = space.versions.length - 1;
    space.updatedAt = Date.now();
    save();
  },
  replaceLast(space, ws, note) {
    Object.assign(space.versions[space.cursor], { ws, note, at: Date.now() });
    space.updatedAt = Date.now();
    save();
  },
  move(space, delta) {
    const next = space.cursor + delta;
    if (next < 0 || next >= space.versions.length) return false;
    space.cursor = next;
    space.updatedAt = Date.now();
    save();
    return true;
  },
  jump(space, index) {
    space.cursor = index;
    space.updatedAt = Date.now();
    save();
  },
  remove(id) { spaces = spaces.filter((s) => s.id !== id); save(); },
  clear() { spaces = []; save(); },
};
