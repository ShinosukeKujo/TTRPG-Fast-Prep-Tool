// Kiểu dữ liệu lõi, trung lập hệ luật. Không chứa chỉ số quái: chỉ số nằm trong adapter (src/core/systems).

export type RoomRole = 'entrance' | 'puzzle' | 'setback' | 'climax' | 'reward';
export const ROOM_ROLES: RoomRole[] = ['entrance', 'puzzle', 'setback', 'climax', 'reward'];

export type Difficulty = 'easy' | 'medium' | 'hard' | 'deadly';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'deadly'];

/** Loại khe chứa thẻ. Mỗi bảng random gắn với đúng một loại khe. */
export type SlotKind =
  // chung của dungeon
  | 'hook' | 'villain' | 'villainGoal' | 'look' | 'npc'
  // phòng
  | 'guardian' | 'obstacle' | 'challenge' | 'trick' | 'cost'
  | 'confrontation' | 'terrain' | 'reward' | 'twist' | 'scene'
  // campaign
  | 'lieutenant' | 'clue' | 'faction' | 'worldEvent' | 'agenda';

export interface Card {
  /** id ổn định: nguồn + băm nội dung. */
  id: string;
  text: string;
  /** Nhãn phụ (ví dụ loại thử thách: "Câu đố"). */
  label?: string;
  /** Loại khe mà thẻ thuộc về khi roll. Thẻ kéo tay thì thả vào khe nào cũng được. */
  slot?: SlotKind;
  /** Phòng (1–5) mà thẻ hợp nhất; không có nghĩa là dùng chung. */
  room?: number;
  tags: string[];
  /** Chủ đề (theme pack) chứa thẻ, nếu có. */
  theme?: string;
  /** Nơi thẻ đến: tên bảng, chủ đề, "my" (thẻ của tôi), "gen" (sinh từ mẫu câu), "manual". */
  source: string;
  weight?: number;
  lang?: string;
}

export interface TableEntry {
  text: string;
  label?: string;
  tags?: string[];
  weight?: number;
}

export interface RandomTable {
  id: string;
  name: string;
  slot: SlotKind;
  /** 1–5, 'common' (chung của dungeon) hoặc 'campaign'. */
  room: number | 'common' | 'campaign';
  die: string;
  lang: string;
  entries: TableEntry[];
}

export interface ThemeCard {
  text: string;
  room: number;
  slot?: SlotKind;
  tags?: string[];
}

export interface ThemePack {
  id: string;
  name: string;
  color: string;
  icon: string;
  lang: string;
  cards: ThemeCard[];
  /** Danh sách từ cho mẫu câu "Gen thêm thẻ": {sinh_vat}, {dia_diem}, ... */
  words: Record<string, string[]>;
}

export interface Templates {
  /** Mẫu câu sinh thẻ theo phòng ("1".."5"). */
  cardPatterns: Record<string, string[]>;
  /** Đoạn văn mẫu mô tả phòng theo vai trò; biến là loại khe: {guardian}, {look}... */
  roomDescriptions: Record<RoomRole, string[]>;
  /** Tên dungeon: nơi chốn theo môi trường + phần đuôi. */
  names: { places: Record<string, string[]>; epithets: string[] };
  /** Tóm tắt arc cho long campaign theo vai trò (fractal). */
  arcSummaries: Record<RoomRole, string[]>;
  /** Câu nối hook từ twist của dungeon trước. */
  chainHooks: string[];
}

export interface Prefs {
  favorites: string[];
  hidden: string[];
  weights: Record<string, number>;
  /** Tỉ lệ thẻ lấy từ chủ đề chính (0–1). Mặc định 0.7. */
  themeMix: number;
}

export interface DataError {
  file: string;
  line?: number;
  message: string;
}

export interface DataBundle {
  tables: RandomTable[];
  themes: ThemePack[];
  myCards: Card[];
  templates: Templates;
  systems: Record<string, unknown>;
  prefs: Prefs;
  errors: DataError[];
}

export interface Params {
  system: string;
  level: number;
  players: number;
  tone: string;
  environment: string;
  mainTheme: string;
  subThemes: string[];
  freeTheme: string;
  seed: string;
}

export interface Slot {
  id: string;
  kind: SlotKind;
  card: Card | null;
  locked: boolean;
}

export interface Room {
  id: string;
  role: RoomRole;
  slots: Slot[];
  difficulty: Difficulty | null;
  /** Đổi số này để roll lại đội hình quái mà không đổi thẻ. */
  encounterRoll: number;
  notes: string;
  done: boolean;
  outcome: 'success' | 'fail' | null;
}

export interface Dungeon {
  kind: 'dungeon';
  version: 1;
  id: string;
  name: string;
  seed: string;
  params: Params;
  common: Slot[];
  rooms: Room[];
  /** Bàn tạm: thẻ chưa dùng, roll thừa, ý tưởng để dành. */
  bench: Card[];
  /** Bộ đếm roll để mỗi lần re-roll ra kết quả mới nhưng vẫn tái tạo được. */
  rolls: number;
  createdAt: string;
}

export interface Clue {
  id: string;
  card: Card;
  found: boolean;
  /** Phòng nơi nhóm sẽ tìm thấy manh mối. */
  roomRef: { dungeonId: string; roomId: string } | null;
}

export interface Arc {
  id: string;
  role: RoomRole;
  title: string;
  summary: string;
  /** Số dungeon dự kiến cho arc (3–5). */
  plannedDungeons: number;
  dungeons: Dungeon[];
}

export interface NpcTrack {
  id: string;
  name: string;
  status: string;
  notes: string;
}

export interface LogEntry {
  at: string;
  text: string;
}

export type CampaignMode = 'short' | 'long';

export interface Campaign {
  kind: 'campaign';
  version: 1;
  id: string;
  name: string;
  mode: CampaignMode;
  seed: string;
  params: Params;
  /** Phản diện chính, mục tiêu, tay sai… (khe khóa/roll như dungeon). */
  core: Slot[];
  factions: Slot[];
  /** Lịch trình của BBEG: mỗi arc một bước (long campaign). */
  agenda: Slot[];
  clues: Clue[];
  threatClock: { size: number; value: number };
  arcs: Arc[];
  currentArc: number;
  npcs: NpcTrack[];
  log: LogEntry[];
  rolls: number;
  createdAt: string;
}

export type PrepDoc = Dungeon | Campaign;

export interface EncounterGroup {
  count: number;
  name: string;
  /** Giá mỗi con (XP với 5e, Battle Points với Daggerheart). */
  cost: number;
  detail?: string;
}

/** Ghi chú dạng khóa ngôn ngữ để giao diện dịch (locales/*.json). */
export interface I18nNote {
  key: string;
  vars?: Record<string, string | number>;
}

export interface EncounterResult {
  unit: string;
  budget: number;
  used: number;
  /** Ví dụ "tier 2" của Daggerheart. */
  tier?: string;
  groups: EncounterGroup[];
  notes: I18nNote[];
}

export interface SystemAdapter {
  id: string;
  name: string;
  levelMax: number;
  encounter(input: {
    params: Params;
    difficulty: Difficulty;
    role: RoomRole;
    seed: string;
    data: unknown;
  }): EncounterResult;
}
