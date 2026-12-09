/**
 * Contrats d'API partagés entre le serveur et le client.
 * Les vues sont des PROJECTIONS : elles ne contiennent que ce que le joueur a débloqué.
 */
import type { BroadcastKind, KnowledgeLevel, StatusKind, Tier } from "./rules";

export interface ContactRef {
  /** Identifiant du personnage (absent pour un « ??? » non identifiable). */
  id: string;
  level: KnowledgeLevel;
  name: string | null;
  photoUrl: string | null;
}

export interface MeView {
  version: number;
  game: { id: string; name: string; status: string; endingTitle: string | null; endingBody: string | null };
  chapter: { key: string; title: string; ordinal: number } | null;
  me: {
    playerId: string;
    characterId: string;
    name: string;
    role: string;
    description: string | null;
    citizenNumber: string;
    tier: Tier;
    icc: number;
    theme: "official" | "network";
    photoUrl: string | null;
    photoPending: boolean;
    badgeCode: string;
    consentPhoto: boolean;
    factions: { id: string; key: string; name: string; visibility: "public" | "secret" }[];
    statuses: { kind: StatusKind; expiresAt: string | null }[];
    /** REP-01 */
    reputation: number;
    /** ECO-01 */
    money: number;
    /** CAMP-01 : camp juré (secret), null si indécis. */
    camp: { id: string; key: string; name: string } | null;
    capabilities: string[];
    /** ACT-01 : tentatives restantes pour le chapitre en cours. */
    attemptsLeft: number;
    brief: string | null;
    objectives: string[];
    secrets: { chapter: string; text: string }[];
    lockedSecretChapters: string[];
    epilogue: string | null;
  };
  missions: MissionView[];
  inventory: ItemView[];
  journal: ClueView[];
  fragmentsTotal: number;
  contacts: ContactView[];
  relations: RelationView[];
  factions: { id: string; key: string; name: string; motto: string | null; color: string | null; influence: number }[];
  votes: VoteView[];
  feed: FeedEntry[];
  currency: { name: string; symbol: string };
  camps: CampView[];
  /** CAMP-05 : camp vainqueur, une fois la partie terminée. */
  campWinner: string | null;
  /** CAMP-04 : peut-on encore prêter serment, et combien rapporte-t-il maintenant ? */
  oath: { open: boolean; gain: number; deadline: string | null };
  proposals: { id: string; from: ContactRef; campName: string; createdAt: string }[];
  wallet: WalletEntry[];
  denunciationsToReview: DenunciationView[];
  myDenunciations: DenunciationView[];
}

export interface CampView {
  id: string;
  key: string;
  name: string;
  motto: string | null;
  color: string | null;
  objective: string | null;
  /** Jauge officielle, par paliers de 10. */
  gauge: number;
  /** Vraie jauge (paliers), visible avec l'interface du Réseau ; null sinon. */
  realGauge: number | null;
  mine: boolean;
}

export interface WalletEntry {
  id: number;
  at: string;
  /** Positif : reçu ; négatif : versé. */
  amount: number;
  motive: string;
  other: string | null;
  kind: string;
}

export interface DenunciationView {
  id: string;
  accuser: string;
  accused: string;
  campName: string;
  reason: string;
  state: string;
  createdAt: string;
}

export interface AttemptPreview {
  chance: number;
  factors: { label: string; value: number }[];
  attemptsLeft: number;
  target: string;
}

export interface AttemptResult {
  kind: string;
  roll: number;
  chance: number;
  success: boolean;
  outcome: string;
  target: string;
  attemptsLeft: number;
}

export interface MissionView {
  id: string;
  key: string;
  kind: string;
  title: string;
  summary: string | null;
  status: string;
  factionName: string | null;
  steps: {
    id: string;
    title: string;
    hint: string | null;
    status: string;
    validation: string;
    hidden: boolean;
    counter: number;
    target: number | null;
  }[];
}

export interface ItemView {
  id: string;
  key: string;
  name: string;
  label: string | null;
  category: string;
  description: string | null;
  imageUrl: string | null;
  physical: boolean;
}

export interface ClueView {
  id: string;
  key: string;
  kind: string;
  title: string;
  body: string;
  reliability: string;
  fragmentIndex: number | null;
  transferable: boolean;
  imageUrl: string | null;
  obtainedAt: string;
  source: string;
  note: string | null;
  related: ContactRef[];
}

export interface ContactView extends ContactRef {
  citizenNumber: string | null;
  role: string | null;
  description: string | null;
  factions: string[];
  fields: { label: string; value: string }[];
  statuses: StatusKind[];
  tag: string | null;
  isMe: boolean;
}

export interface RelationView {
  id: string;
  from: ContactRef;
  to: ContactRef;
  label: string;
}

export interface VoteView {
  id: string;
  kind: string;
  question: string;
  description: string | null;
  state: string;
  closesAt: string | null;
  eligible: boolean;
  suspended: boolean;
  myOptionId: string | null;
  options: { id: string; label: string; character: ContactRef | null }[];
  results: { optionId: string; count: number }[] | null;
  winningOptionId: string | null;
}

export interface FeedEntry {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  level: "info" | "strong" | "fullscreen";
  sender: string | null;
  theme: BroadcastKind | null;
  createdAt: string;
}

export interface ScanResult {
  kind: "item" | "place" | "system" | "badge" | "transfer";
  outcome: "success" | "failure" | "already" | "exhausted" | "self";
  title: string;
  flavor: string | null;
  granted: { type: "clue" | "item" | "mission"; id: string; title: string }[];
  progress: { mission: string; step: string }[];
  deductions: { id: string; title: string; body: string }[];
  contact: ContactView | null;
  /** Badge scanné : permet d'enchaîner une action (payer, tenter, recruter). */
  badgeCode?: string | null;
}

export interface ApiError {
  error: { code: string; message: string };
}

/** Événements Socket.IO serveur → client. */
export interface ServerToClient {
  "state:invalidate": (p: { version: number }) => void;
  notify: (p: FeedEntry) => void;
  "gm:feed": (p: { at: string; summary: string }) => void;
  "gm:invalidate": (p: { version: number }) => void;
  "tv:scene": (p: unknown) => void;
}
