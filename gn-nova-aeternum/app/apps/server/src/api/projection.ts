import type {
  ClueView,
  ContactRef,
  ContactView,
  FeedEntry,
  KnowledgeLevel,
  MeView,
  MissionView,
  StatusKind,
  VoteView,
  CampView,
  WalletEntry,
  DenunciationView,
} from "@nova/shared";
import { gaugeStep, settingsSchema } from "@nova/shared";
import { maybe, one, q, type Queryable } from "../db/db";
import { isInElectorate } from "../engine/votes";
import { leader } from "../engine/conditions";
import type { PlayerFacts } from "../engine/conditions";

/** Fabrique d'URL signées pour les médias (photos de joueurs, images). */
export type MediaUrl = (mediaId: string | null) => string | null;

interface CharRow {
  id: string;
  key: string;
  public_name: string;
  public_role: string;
  public_description: string | null;
  citizen_number: string;
  photo_media: string | null;
  player_id: string | null;
}

interface Knowledge {
  level: KnowledgeLevel;
  known_fields: string[];
  known_factions: string[];
}

/**
 * Construit la vue complète d'un joueur. Toute donnée non débloquée en est absente :
 * c'est la seule source de vérité envoyée au client (principe 04 § 1.2).
 */
export async function buildMeView(db: Queryable, playerId: string, mediaUrl: MediaUrl): Promise<MeView> {
  const me = await one<any>(
    db,
    `SELECT p.*, c.key AS char_key, c.tier, c.public_name, c.public_role, c.public_description, c.citizen_number,
            c.private_brief, c.objectives, c.secrets, c.capabilities, ph.media_id AS photo_media,
            (SELECT count(*) FROM photos x WHERE x.player_id = p.id AND x.state = 'pending')::int AS pending_photos
     FROM players p JOIN characters c ON c.id = p.character_id
     LEFT JOIN photos ph ON ph.id = p.active_photo_id AND ph.state = 'approved'
     WHERE p.id = $1`,
    [playerId],
  );
  const gameId: string = me.game_id;
  const game = await one<any>(
    db,
    `SELECT g.id, g.name, g.status, g.state_version, g.settings, e.title AS ending_title, e.body AS ending_body,
            c.key AS ch_key, c.title AS ch_title, c.ordinal AS ch_ordinal
     FROM games g LEFT JOIN chapters c ON c.id = g.current_chapter_id LEFT JOIN endings e ON e.id = g.ending_id
     WHERE g.id = $1`,
    [gameId],
  );
  const chapterOrdinal: number = game.ch_ordinal ?? -1;

  // --- Personnages et connaissance ------------------------------------------------
  const chars = await q<CharRow>(
    db,
    `SELECT c.id, c.key, c.public_name, c.public_role, c.public_description, c.citizen_number,
            ph.media_id AS photo_media, p.id AS player_id
     FROM characters c LEFT JOIN players p ON p.character_id = c.id
     LEFT JOIN photos ph ON ph.id = p.active_photo_id AND ph.state = 'approved'
     WHERE c.game_id = $1`,
    [gameId],
  );
  const charById = new Map(chars.map((c) => [c.id, c]));
  const knowledgeRows = await q<Knowledge & { character_id: string }>(
    db,
    "SELECT character_id, level, known_fields, known_factions FROM player_knowledge WHERE player_id = $1",
    [playerId],
  );
  const knowledge = new Map<string, Knowledge>(knowledgeRows.map((k) => [k.character_id, k]));
  knowledge.set(me.character_id, { level: "dossier", known_fields: [], known_factions: [] });

  const ref = (characterId: string): ContactRef => {
    const c = charById.get(characterId);
    const k = knowledge.get(characterId);
    const level = k?.level ?? "unknown";
    if (!c || level === "unknown") return { id: "", level: "unknown", name: null, photoUrl: null };
    return {
      id: c.id,
      level,
      name: level === "identified" || level === "dossier" ? c.public_name : null,
      photoUrl: mediaUrl(c.photo_media),
    };
  };

  // --- Statuts publics (arrêté) visibles des contacts identifiés --------------------
  const statusRows = await q<{ player_id: string; kind: StatusKind; expires_at: Date | null }>(
    db,
    `SELECT s.player_id, s.kind, s.expires_at FROM player_statuses s JOIN players p ON p.id = s.player_id
     WHERE p.game_id = $1 AND s.ended_at IS NULL`,
    [gameId],
  );
  const myStatuses = statusRows
    .filter((s) => s.player_id === playerId && s.kind !== "surveilled") // la surveillance est secrète
    .map((s) => ({ kind: s.kind, expiresAt: s.expires_at?.toISOString() ?? null }));

  // --- Factions ----------------------------------------------------------------------
  const factions = await q<any>(
    db,
    `SELECT f.id, f.key, f.name, f.motto, f.color, f.is_hidden, f.is_camp, f.objective, s.influence_official, s.influence_real
     FROM factions f JOIN faction_state s ON s.faction_id = f.id WHERE f.game_id = $1 ORDER BY f.name`,
    [gameId],
  );
  const factionById = new Map(factions.map((f) => [f.id, f]));
  const memberships = await q<{ player_id: string; faction_id: string; visibility: "public" | "secret" }>(
    db,
    `SELECT pf.player_id, pf.faction_id, pf.visibility FROM player_factions pf JOIN players p ON p.id = pf.player_id
     WHERE p.game_id = $1 AND pf.left_at IS NULL`,
    [gameId],
  );
  const myFactions = memberships
    .filter((m) => m.player_id === playerId)
    .map((m) => {
      const f = factionById.get(m.faction_id);
      return { id: f.id, key: f.key, name: f.name, visibility: m.visibility };
    });
  const myFactionIds = new Set(myFactions.map((f) => f.id));

  // --- Contacts ----------------------------------------------------------------------
  const fields = await q<{ character_id: string; key: string; label: string; value: string }>(
    db,
    `SELECT d.character_id, d.key, d.label, d.value FROM character_dossier_fields d
     JOIN characters c ON c.id = d.character_id WHERE c.game_id = $1 ORDER BY d.ordinal`,
    [gameId],
  );
  const tags = new Map(
    (await q<{ character_id: string; tag: string }>(db, "SELECT character_id, tag FROM player_contact_tags WHERE player_id = $1", [playerId])).map(
      (t) => [t.character_id, t.tag],
    ),
  );
  const contacts: ContactView[] = [];
  for (const [characterId, k] of knowledge) {
    if (k.level === "unknown") continue;
    const c = charById.get(characterId);
    if (!c) continue;
    const isMe = characterId === me.character_id;
    const base = ref(characterId);
    const dossier = k.level === "dossier";
    const factionNames: string[] = [];
    if (c.player_id && (dossier || k.level === "identified")) {
      for (const m of memberships.filter((m) => m.player_id === c.player_id)) {
        const f = factionById.get(m.faction_id);
        const visible = isMe || (m.visibility === "public" && !f.is_hidden && dossier) || k.known_factions.includes(m.faction_id);
        if (visible) factionNames.push(m.visibility === "secret" ? `${f.name} (secret)` : f.name);
      }
    }
    contacts.push({
      ...base,
      isMe,
      citizenNumber: base.name ? c.citizen_number : null,
      role: dossier ? c.public_role : null,
      description: dossier ? c.public_description : null,
      factions: factionNames,
      fields: isMe ? [] : fields.filter((f) => f.character_id === characterId && k.known_fields.includes(f.key)).map((f) => ({ label: f.label, value: f.value })),
      statuses:
        base.name && c.player_id
          ? statusRows.filter((s) => s.player_id === c.player_id && s.kind === "arrested").map((s) => s.kind)
          : [],
      tag: tags.get(characterId) ?? null,
    });
  }
  contacts.sort((a, b) => Number(b.isMe) - Number(a.isMe) || (a.name ?? "~").localeCompare(b.name ?? "~"));

  // --- Relations découvertes -----------------------------------------------------------
  const relations = (
    await q<{ id: string; from_char: string; to_char: string; label: string }>(
      db,
      `SELECT r.id, r.from_char, r.to_char, r.label FROM player_relationship_discoveries d
       JOIN relationships r ON r.id = d.relationship_id WHERE d.player_id = $1 ORDER BY d.discovered_at`,
      [playerId],
    )
  ).map((r) => ({ id: r.id, from: ref(r.from_char), to: ref(r.to_char), label: r.label }));

  // --- Journal --------------------------------------------------------------------------
  const clueRows = await q<any>(
    db,
    `SELECT c.id, c.key, c.kind, c.title, c.body, c.reliability, c.fragment_index, c.transferable, c.image_media,
            c.related_chars, pc.obtained_at, pc.source_kind, pc.source_ref, pc.note, pc.reliability_override
     FROM player_clues pc JOIN clues c ON c.id = pc.clue_id WHERE pc.player_id = $1 ORDER BY pc.obtained_at DESC`,
    [playerId],
  );
  const playerChar = new Map(chars.filter((c) => c.player_id).map((c) => [c.player_id!, c.id]));
  const sourceLabel = (row: any): string => {
    switch (row.source_kind) {
      case "initial":
        return "Vos souvenirs";
      case "deduction":
        return "Déduction";
      case "transfer": {
        const from = ref(playerChar.get(row.source_ref) ?? "");
        return `Transmis par ${from.name ?? "un citoyen inconnu"}`;
      }
      case "gm":
        return "Transmission du Ministère";
      default:
        return "Trouvé";
    }
  };
  const journal: ClueView[] = clueRows.map((c) => ({
    id: c.id,
    key: c.key,
    kind: c.kind,
    title: c.title,
    body: c.body,
    reliability: c.reliability_override ?? c.reliability,
    fragmentIndex: c.fragment_index,
    transferable: c.transferable,
    imageUrl: mediaUrl(c.image_media),
    obtainedAt: c.obtained_at.toISOString(),
    source: sourceLabel(c),
    note: c.note,
    related: (c.related_chars as string[]).map(ref),
  }));
  const fragmentsTotal = (
    await one<{ n: number }>(db, "SELECT count(*)::int AS n FROM clues WHERE game_id = $1 AND kind = 'fragment'", [gameId])
  ).n;

  // --- Inventaire --------------------------------------------------------------------------
  const inventory = (
    await q<any>(
      db,
      `SELECT i.id, i.key, i.label, t.name, t.category, t.description, t.image_media, t.is_physical
       FROM item_instances i JOIN item_templates t ON t.id = i.template_id
       WHERE i.holder_player = $1 AND i.consumed_at IS NULL ORDER BY t.category, t.name`,
      [playerId],
    )
  ).map((i) => ({
    id: i.id,
    key: i.key,
    name: i.name,
    label: i.label,
    category: i.category,
    description: i.description,
    imageUrl: mediaUrl(i.image_media),
    physical: i.is_physical,
  }));

  // --- Missions ------------------------------------------------------------------------------
  const progress = await q<any>(
    db,
    `SELECT qp.id, qp.status, q.key, q.kind, q.title, q.summary, f.name AS faction_name
     FROM quest_progress qp JOIN quests q ON q.id = qp.quest_id LEFT JOIN factions f ON f.id = qp.faction_id
     WHERE qp.player_id = $1 OR qp.faction_id = ANY($2::uuid[])
     ORDER BY array_position(ARRAY['main','faction','event','side','opening'], q.kind::text), q.title`,
    [playerId, [...myFactionIds]],
  );
  const steps = progress.length
    ? await q<any>(
        db,
        `SELECT sp.quest_progress_id, sp.status, sp.counter, s.id, s.title, s.hint, s.validation, s.validation_params,
                s.hidden_until_previous, s.ordinal
         FROM step_progress sp JOIN quest_steps s ON s.id = sp.step_id
         WHERE sp.quest_progress_id = ANY($1::uuid[]) ORDER BY s.ordinal`,
        [progress.map((p) => p.id)],
      )
    : [];
  const missions: MissionView[] = progress.map((p) => ({
    id: p.id,
    key: p.key,
    kind: p.kind,
    title: p.title,
    summary: p.summary,
    status: p.status,
    factionName: p.faction_name,
    steps: steps
      .filter((s) => s.quest_progress_id === p.id)
      .map((s) => {
        const hidden = s.status === "locked" && s.hidden_until_previous;
        return {
          id: s.id,
          title: hidden ? "???" : s.title,
          hint: s.status === "active" ? s.hint : null,
          status: s.status,
          validation: hidden ? "hidden" : s.validation,
          hidden,
          counter: s.counter,
          target: s.validation === "auto_counter" ? (s.validation_params?.n ?? 1) : null,
        };
      }),
  }));

  // --- Votes ---------------------------------------------------------------------------------
  const facts: PlayerFacts = {
    playerId,
    characterId: me.character_id,
    characterKey: me.char_key,
    tier: me.tier,
    icc: me.icc,
    factions: new Set(myFactions.map((f) => f.key)),
    secretFactions: new Set(myFactions.filter((f) => f.visibility === "secret").map((f) => f.key)),
    clues: new Set(),
    items: new Set(),
    statuses: new Set(myStatuses.map((s) => s.kind)),
    reputation: me.reputation,
    money: me.money,
    camp: null,
  };
  const voteRows = await q<any>(
    db,
    `SELECT v.*, b.option_id AS my_option FROM votes v LEFT JOIN ballots b ON b.vote_id = v.id AND b.player_id = $2
     WHERE v.game_id = $1 AND v.state <> 'draft' ORDER BY v.opened_at DESC`,
    [gameId, playerId],
  );
  const options = voteRows.length
    ? await q<any>(db, "SELECT * FROM vote_options WHERE vote_id = ANY($1::uuid[]) ORDER BY ordinal", [voteRows.map((v) => v.id)])
    : [];
  const votes: VoteView[] = voteRows.map((v) => {
    const closed = v.state === "closed";
    return {
      id: v.id,
      kind: v.kind,
      question: v.question,
      description: v.description,
      state: v.state,
      closesAt: v.closes_at?.toISOString() ?? null,
      eligible: isInElectorate(v.electorate, facts),
      suspended: facts.statuses.has("vote_suspended"),
      myOptionId: v.my_option,
      options: options
        .filter((o) => o.vote_id === v.id)
        .map((o) => ({ id: o.id, label: o.label, character: o.character_id ? designationRef(charById.get(o.character_id), ref, mediaUrl) : null })),
      results: closed
        ? Object.entries(v.results_official ?? {}).map(([optionId, count]) => ({ optionId, count: Number(count) }))
        : null,
      winningOptionId: closed ? v.winning_option_official : null,
    };
  });

  // --- Fil -------------------------------------------------------------------------------------
  const feed: FeedEntry[] = (
    await q<any>(
      db,
      "SELECT id, kind, ref_id, title, body, level, created_at FROM notifications WHERE player_id = $1 ORDER BY id DESC LIMIT 40",
      [playerId],
    )
  ).map((n) => {
    let meta: any = {};
    try {
      meta = JSON.parse(n.ref_id ?? "{}");
    } catch {}
    return {
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      level: n.level,
      sender: meta.sender ?? null,
      theme: meta.theme ?? null,
      createdAt: n.created_at.toISOString(),
    };
  });

  // --- Fiche privée : secrets débloqués par chapitre -------------------------------------
  const chapters = await q<{ key: string; title: string; ordinal: number }>(
    db,
    "SELECT key, title, ordinal FROM chapters WHERE game_id = $1 ORDER BY ordinal",
    [gameId],
  );
  const chapterOrd = new Map(chapters.map((c) => [c.key, c.ordinal]));
  const chapterTitle = new Map(chapters.map((c) => [c.key, c.title]));
  const secrets = (me.secrets as { chapitre: string; texte: string }[]) ?? [];
  const unlocked = secrets.filter((s) => (chapterOrd.get(s.chapitre) ?? 99) <= chapterOrdinal);
  const locked = [...new Set(secrets.filter((s) => !unlocked.includes(s)).map((s) => chapterTitle.get(s.chapitre) ?? s.chapitre))];

  const pol = await buildPolitics(db, {
    playerId,
    gameId,
    theme: me.theme,
    capabilities: me.capabilities ?? [],
    chapterOrdinal: Math.max(0, chapterOrdinal),
    chapters,
    factions,
    myFactionIds,
    settings: game.settings,
    ref,
    playerChar,
  });

  const epilogue = me.epilogue_id
    ? (await maybe<{ body: string }>(db, "SELECT body FROM epilogues WHERE id = $1", [me.epilogue_id]))?.body ?? null
    : null;

  return {
    version: Number(game.state_version),
    game: { id: game.id, name: game.name, status: game.status, endingTitle: game.ending_title, endingBody: game.ending_body },
    chapter: game.ch_key ? { key: game.ch_key, title: game.ch_title, ordinal: game.ch_ordinal } : null,
    me: {
      playerId,
      characterId: me.character_id,
      name: me.public_name,
      role: me.public_role,
      description: me.public_description,
      citizenNumber: me.citizen_number,
      tier: me.tier,
      icc: me.icc,
      theme: me.theme,
      photoUrl: mediaUrl(me.photo_media),
      photoPending: me.pending_photos > 0,
      badgeCode: me.badge_code,
      consentPhoto: me.consent_photo,
      factions: myFactions,
      statuses: myStatuses,
      reputation: me.reputation,
      money: me.money,
      camp: pol.camp,
      capabilities: me.capabilities ?? [],
      attemptsLeft: pol.attemptsLeft,
      brief: me.private_brief,
      objectives: me.objectives ?? [],
      secrets: unlocked.map((s) => ({ chapter: chapterTitle.get(s.chapitre) ?? s.chapitre, text: s.texte })),
      lockedSecretChapters: locked,
      epilogue,
    },
    missions,
    inventory,
    journal,
    fragmentsTotal,
    contacts,
    relations,
    factions: factions
      .filter((f) => !f.is_camp && (!f.is_hidden || myFactionIds.has(f.id)))
      .map((f) => ({ id: f.id, key: f.key, name: f.name, motto: f.motto, color: f.color, influence: f.influence_official })),
    votes,
    feed,
    currency: pol.currency,
    camps: pol.camps,
    campWinner:
      game.status === "ended"
        ? (campRowsWinner(factions) ?? null)
        : null,
    oath: pol.oath,
    proposals: pol.proposals,
    wallet: pol.wallet,
    denunciationsToReview: pol.denunciationsToReview,
    myDenunciations: pol.myDenunciations,
  };
}

/** Camp vainqueur : jauge réelle la plus haute, sans égalité (même règle que la condition camp_gagnant). */
function campRowsWinner(factions: any[]): string | null {
  const key = leader(factions.filter((f) => f.is_camp).map((f) => ({ key: f.name, value: f.influence_real })));
  return key;
}

interface PoliticsInput {
  playerId: string;
  gameId: string;
  theme: string;
  capabilities: string[];
  chapterOrdinal: number;
  chapters: { key: string; title: string; ordinal: number }[];
  factions: any[];
  myFactionIds: Set<string>;
  settings: unknown;
  ref: (characterId: string) => ContactRef;
  playerChar: Map<string, string>;
}

/** Camps, serment, portefeuille, dénonciations (backlog 12). */
async function buildPolitics(db: Queryable, i: PoliticsInput) {
  const settings = settingsSchema.parse(i.settings ?? {});
  const campRows = i.factions.filter((f) => f.is_camp);
  const myCamp = campRows.find((f) => i.myFactionIds.has(f.id)) ?? null;
  const network = i.theme === "network";
  const camps: CampView[] = campRows.map((f) => ({
    id: f.id,
    key: f.key,
    name: f.name,
    motto: f.motto,
    color: f.color,
    objective: f.objective,
    gauge: gaugeStep(f.influence_official),
    realGauge: network ? gaugeStep(f.influence_real) : null,
    mine: myCamp?.id === f.id,
  }));
  const deadline = settings.oath_deadline_chapter;
  const oathTable = settings.oath_gain_by_chapter;
  const oath = {
    open: campRows.length > 0 && (deadline === undefined || i.chapterOrdinal <= deadline),
    gain: oathTable.length ? oathTable[Math.min(i.chapterOrdinal, oathTable.length - 1)] : 0,
    deadline: deadline === undefined ? null : (i.chapters.find((c) => c.ordinal === deadline)?.title ?? null),
  };
  const used = await one<{ n: number }>(
    db,
    "SELECT count(*)::int AS n FROM attempts WHERE actor_id = $1 AND chapter_ordinal = $2",
    [i.playerId, i.chapterOrdinal],
  );
  const proposals = (
    await q<any>(
      db,
      `SELECT r.id, r.created_at, f.name AS camp_name, p.character_id FROM recruitments r
       JOIN factions f ON f.id = r.faction_id JOIN players p ON p.id = r.recruiter_id
       WHERE r.target_id = $1 AND r.state = 'pending' ORDER BY r.created_at`,
      [i.playerId],
    )
  ).map((r) => ({ id: r.id, from: i.ref(r.character_id), campName: r.camp_name, createdAt: r.created_at.toISOString() }));
  const nameOfPlayer = async (pid: string | null) => {
    if (!pid) return null;
    const r = await maybe<{ public_name: string }>(
      db,
      "SELECT c.public_name FROM players p JOIN characters c ON c.id = p.character_id WHERE p.id = $1",
      [pid],
    );
    return r?.public_name ?? null;
  };
  const tx = await q<any>(
    db,
    `SELECT id, at, from_player, to_player, amount, motive, kind FROM transactions
     WHERE from_player = $1 OR to_player = $1 ORDER BY id DESC LIMIT 30`,
    [i.playerId],
  );
  const wallet: WalletEntry[] = [];
  for (const t of tx) {
    const incoming = t.to_player === i.playerId;
    const other = incoming ? t.from_player : t.to_player;
    wallet.push({
      id: Number(t.id),
      at: t.at.toISOString(),
      amount: incoming ? t.amount : -t.amount,
      motive: t.motive,
      // Un vol subi reste anonyme.
      other: t.kind === "theft" && incoming === false ? null : ((await nameOfPlayer(other)) ?? (other ? null : "Banque")),
      kind: t.kind,
    });
  }
  const denunciationRows = async (where: string, params: unknown[]) =>
    (
      await q<any>(
        db,
        `SELECT d.id, d.reason, d.state, d.created_at, f.name AS camp_name,
                ca.public_name AS accuser, cb.public_name AS accused
         FROM denunciations d JOIN factions f ON f.id = d.camp_id
         JOIN players pa ON pa.id = d.accuser_id JOIN characters ca ON ca.id = pa.character_id
         JOIN players pb ON pb.id = d.accused_id JOIN characters cb ON cb.id = pb.character_id
         WHERE ${where} ORDER BY d.created_at DESC LIMIT 30`,
        params,
      )
    ).map(
      (d): DenunciationView => ({
        id: d.id,
        accuser: d.accuser,
        accused: d.accused,
        campName: d.camp_name,
        reason: d.reason,
        state: d.state,
        createdAt: d.created_at.toISOString(),
      }),
    );
  const reviewer = i.capabilities.includes("confirmer_denonciations");
  return {
    currency: { name: settings.currency_name, symbol: settings.currency_symbol },
    camp: myCamp ? { id: myCamp.id, key: myCamp.key, name: myCamp.name } : null,
    camps,
    oath,
    attemptsLeft: Math.max(0, settings.attempts_per_chapter - used.n),
    proposals,
    wallet,
    denunciationsToReview: reviewer
      ? await denunciationRows("d.game_id = $1 AND d.state = 'open' AND d.accused_id <> $2", [i.gameId, i.playerId])
      : [],
    myDenunciations: await denunciationRows("d.accuser_id = $1", [i.playerId]),
  };
}

/** Dans un vote de désignation, la photo du candidat est toujours visible (c'est le principe). */
function designationRef(c: CharRow | undefined, ref: (id: string) => ContactRef, mediaUrl: MediaUrl): ContactRef | null {
  if (!c) return null;
  const r = ref(c.id);
  return r.level === "unknown" ? { id: c.id, level: "glimpsed", name: null, photoUrl: mediaUrl(c.photo_media) } : r;
}

/** Fiche contact seule (résultat du scan d'un badge). */
export async function buildContact(db: Queryable, playerId: string, characterId: string, mediaUrl: MediaUrl) {
  const view = await buildMeView(db, playerId, mediaUrl);
  return view.contacts.find((c) => c.id === characterId) ?? null;
}
