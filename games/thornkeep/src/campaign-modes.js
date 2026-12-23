// Mode IDs persist across saves and updates. Only this registry maps them to Garden rules.
import { maps, difficulties, lives, normal, towers } from './campaign.js';
import * as garden from './garden.js';

const basic = { id: 'basic', name: 'Basic' };
const modes = [
  basic,
  { id: 'mutation', name: 'Mutation', rule: 'mutations' },
  { id: 'living-map', name: 'Living Map', rule: 'ecosystem' },
];
const byId = (id) => modes.find((mode) => mode.id === id);

function rulesFor(id, mapId, forms) {
  const mode = byId(id);
  if (!mode) throw new Error('Unavailable campaign mode: ' + id);
  // Keep draws repeatable on retries. Never attach run settings to the shared map.
  const rules = Object.assign({}, garden.defaults, {
    seed: mapId + 1,
    resistances: 'On',
    gold: 50,
    health: 100,
    selling: 100,
    towers: towers.slice(1, forms + 1).map((tower) => tower.id),
  });
  if (mode.rule) rules[mode.rule] = 'On';
  return rules;
}

// Reads and writes one row of scores for each mode and difficulty.
class Progress {
  constructor(read, write) {
    this.read = read;
    this.write = write;
    this.rows = new Map();
  }
  scores(modeId, difficulty) {
    const key = modeId + '/' + difficulty.name;
    if (!this.rows.has(key)) {
      const row = this.read(modeId, difficulty);
      const scores = maps.map((_, i) => {
        const hp = Array.isArray(row) && row[i];
        return Number.isInteger(hp) && hp > 0 && hp <= 100 ? hp : 0;
      });
      this.rows.set(key, scores);
    }
    return this.rows.get(key);
  }
  unlocked(modeId, i) {
    return !!byId(modeId) && Number.isInteger(i) && !!maps[i];
  }
  cleared(modeId, i) {
    return difficulties.some((d) => this.scores(modeId, d)[i] > 0);
  }
  completed(modeId) {
    return maps.filter((_, i) => this.cleared(modeId, i)).length;
  }
  record(run) {
    const { modeId, mapId, difficulty, hp } = run;
    if (!modeId || run.phase !== 'won') return;
    const row = this.scores(modeId, difficulty);
    if (hp <= row[mapId]) return;
    row[mapId] = hp;
    this.write(modeId, difficulty, row, mapId);
  }
}

const pageSize = 6;
const pad = (n) => String(n).padStart(2, '0');
const pages = [];
for (let start = 0; start < maps.length; start += pageSize) {
  const end = Math.min(start + pageSize, maps.length);
  pages.push({ start, end, label: pad(start + 1) + '–' + pad(end) });
}

// A selection is a draft. Browsing maps or another mode never
// changes an ongoing run, including where Restart and Next map will go.
class Selection {
  constructor(progress, run) {
    this.progress = progress;
    this.difficulty = run?.difficulty || normal;
    this.selectMode(run?.modeId || basic.id);
    if (run?.modeId) this.mapId = run.mapId;
  }
  selectMode(id) {
    if (this.modeId === id || !byId(id)) return;
    this.modeId = id;
    this.mapId = maps.findIndex((_, i) => !this.progress.cleared(id, i));
    if (this.mapId < 0) this.mapId = maps.length - 1;
  }
  get description() {
    const mode = byId(this.modeId);
    return mode.rule ? garden.descriptions[mode.rule] : 'Choose any map and survive 20 waves to clear it.';
  }
  get page() {
    return pages[Math.floor(this.mapId / pageSize)];
  }
  get canStart() {
    return this.progress.unlocked(this.modeId, this.mapId);
  }
  get startLabel() {
    return this.canStart ? 'Start map' : 'Select a map';
  }
  get completed() {
    return this.progress.completed(this.modeId);
  }
  status(i) {
    const best = this.progress.scores(this.modeId, this.difficulty)[i];
    if (best) return 'Best ' + lives(best);
    return i === this.mapId ? 'Selected' : 'Open';
  }
  changeDifficulty(delta) {
    this.difficulty = difficulties[difficulties.indexOf(this.difficulty) + delta] || this.difficulty;
  }
  move(delta) {
    const next = this.mapId + delta;
    if (maps[next]) this.mapId = next;
  }
}

export { basic, modes, byId, rulesFor, Progress, pages, Selection };
