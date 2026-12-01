import type { CPGroup, CPShape } from "./types";

// Kept stable across the rename to "Supramolyze" so existing saved groups are
// not lost. Change the version suffix (not the prefix) if the format changes.
const STORAGE_KEY = "supramolyze.groups.v1";

/** Palette cycled through when creating new groups. */
const GROUP_PALETTE = [
  "#ff5e5e", "#5e9bff", "#5eff9b", "#ff5eff",
  "#ffd15e", "#5effff", "#b05eff", "#ff8c42",
];

const GROUP_SHAPES: CPShape[] = ["sphere", "cube", "octahedron", "diamond"];

export class GroupStore {
  private groups: CPGroup[] = [];
  private activeId: string | null = null;

  constructor() {
    this.load();
  }

  list(): CPGroup[] {
    return this.groups;
  }

  getActiveId(): string | null {
    return this.activeId;
  }

  setActive(id: string | null): void {
    this.activeId = id && this.groups.some((g) => g.id === id) ? id : null;
  }

  getActive(): CPGroup | null {
    return this.groups.find((g) => g.id === this.activeId) ?? null;
  }

  get(id: string): CPGroup | undefined {
    return this.groups.find((g) => g.id === id);
  }

  create(name: string): CPGroup {
    const n = this.groups.length;
    const group: CPGroup = {
      id: `g${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`,
      name: name.trim() || `Group ${n + 1}`,
      style: {
        color: GROUP_PALETTE[n % GROUP_PALETTE.length],
        scale: 1.2,
        shape: GROUP_SHAPES[n % GROUP_SHAPES.length],
      },
      members: [],
    };
    this.groups.push(group);
    this.activeId = group.id;
    this.save();
    return group;
  }

  remove(id: string): void {
    this.groups = this.groups.filter((g) => g.id !== id);
    if (this.activeId === id) this.activeId = null;
    this.save();
  }

  /** Replace the entire group set (used when loading a saved session). */
  replaceAll(groups: CPGroup[], activeId: string | null = null): void {
    this.groups = groups.map((g) => ({ ...g, members: [...g.members] }));
    this.activeId = activeId && this.groups.some((g) => g.id === activeId) ? activeId : null;
    this.save();
  }

  rename(id: string, name: string): void {
    const g = this.get(id);
    if (g) {
      g.name = name;
      this.save();
    }
  }

  updateStyle(id: string, patch: Partial<CPGroup["style"]>): void {
    const g = this.get(id);
    if (g) {
      g.style = { ...g.style, ...patch };
      this.save();
    }
  }

  /** Toggle a CP number's membership in a group. Returns true if now a member. */
  toggleMember(groupId: string, cpNumber: number): boolean {
    const g = this.get(groupId);
    if (!g) return false;
    const i = g.members.indexOf(cpNumber);
    if (i >= 0) {
      g.members.splice(i, 1);
      this.save();
      return false;
    }
    g.members.push(cpNumber);
    g.members.sort((a, b) => a - b);
    this.save();
    return true;
  }

  isMember(groupId: string, cpNumber: number): boolean {
    return this.get(groupId)?.members.includes(cpNumber) ?? false;
  }

  /**
   * Map every grouped CP number to the style of the group it belongs to.
   * If a CP is in several groups, the last group in the list wins.
   */
  styleByCpNumber(): Map<number, { color: string; scale: number; shape: CPShape; groupName: string }> {
    const m = new Map<number, { color: string; scale: number; shape: CPShape; groupName: string }>();
    for (const g of this.groups) {
      for (const n of g.members) {
        m.set(n, { ...g.style, groupName: g.name });
      }
    }
    return m;
  }

  /** Return the name(s) of the group(s) a CP belongs to, joined by "; ". */
  groupNamesOf(cpNumber: number): string {
    return this.groups
      .filter((g) => g.members.includes(cpNumber))
      .map((g) => g.name)
      .join("; ");
  }

  save(): void {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ groups: this.groups, activeId: this.activeId }),
      );
    } catch {
      /* storage unavailable (private mode etc.) — stay in-memory */
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { groups?: CPGroup[]; activeId?: string | null };
      if (Array.isArray(parsed.groups)) this.groups = parsed.groups;
      this.activeId = parsed.activeId ?? null;
    } catch {
      /* ignore corrupt storage */
    }
  }
}
