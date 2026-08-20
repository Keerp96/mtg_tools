export type ScryfallRuling = {
  comment: string;
  published_at: string;
};

export type RuleReference = {
  title: string;
  summary: string;
};

export type CardSearchEntry = {
  id: string;
  name: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  set_name?: string;
  rarity?: string;
  scryfall_uri?: string;
  collector_number?: string;
  image_uris?: {
    normal?: string;
    small?: string;
    border_crop?: string;
  } | null;
  rulings?: ScryfallRuling[];
};

const CARD_CACHE_KEY = 'mtg-tools-card-cache-v1';
const MAX_CACHED_CARDS = 60;

const normalizeValue = (value: string) => value.trim().toLowerCase();

const getStorage = (): Storage | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage;
};

const readCache = (): CardSearchEntry[] => {
  const storage = getStorage();
  if (!storage) {
    return [];
  }

  try {
    const raw = storage.getItem(CARD_CACHE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as CardSearchEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeCache = (cards: CardSearchEntry[]) => {
  const storage = getStorage();
  if (!storage) {
    return;
  }

  const merged = [...readCache(), ...cards];
  const byId = new Map<string, CardSearchEntry>();

  for (const card of merged) {
    if (card.id) {
      byId.set(card.id, card);
    }
  }

  storage.setItem(CARD_CACHE_KEY, JSON.stringify(Array.from(byId.values()).slice(-MAX_CACHED_CARDS)));
};

const mapCard = (card: any): CardSearchEntry => ({
  id: card?.id ?? `card-${card?.name ?? 'unknown'}`,
  name: card?.name ?? 'Unknown card',
  mana_cost: card?.mana_cost ?? '',
  type_line: card?.type_line ?? card?.card_faces?.[0]?.type_line ?? '',
  oracle_text: card?.oracle_text ?? card?.card_faces?.[0]?.oracle_text ?? '',
  set_name: card?.set_name ?? '',
  rarity: card?.rarity ?? '',
  scryfall_uri: card?.scryfall_uri ?? '',
  collector_number: card?.collector_number ?? '',
  image_uris: card?.image_uris ?? card?.card_faces?.[0]?.image_uris ?? null
});

export const searchCards = async (query: string): Promise<CardSearchEntry[]> => {
  const normalized = query.trim();
  if (!normalized) {
    return [];
  }

  const cache = readCache();
  const cachedMatches = cache.filter((card) =>
    normalizeValue(card.name).includes(normalizeValue(normalized)) ||
    normalizeValue(card.oracle_text ?? '').includes(normalizeValue(normalized))
  );

  if (cachedMatches.length > 0) {
    return cachedMatches.slice(0, 8);
  }

  try {
    const response = await fetch(`https://api.scryfall.com/cards/search?q=${encodeURIComponent(normalized)}&unique=cards&order=name`);
    if (!response.ok) {
      throw new Error('Failed to query Scryfall');
    }

    const payload = await response.json();
    const cards = (payload.data ?? []).slice(0, 8).map(mapCard);

    if (cards.length > 0) {
      writeCache(cards);
    }

    return cards;
  } catch {
    return cache.filter((card) =>
      normalizeValue(card.name).includes(normalizeValue(normalized)) ||
      normalizeValue(card.oracle_text ?? '').includes(normalizeValue(normalized))
    ).slice(0, 8);
  }
};

const fetchCardRulings = async (cardId: string): Promise<ScryfallRuling[]> => {
  try {
    const response = await fetch(`https://api.scryfall.com/cards/${cardId}/rulings`);
    if (!response.ok) {
      return [];
    }

    const payload = await response.json();
    return Array.isArray(payload.data) ? (payload.data as ScryfallRuling[]).slice(0, 5) : [];
  } catch {
    return [];
  }
};

const keywordRules: Record<string, RuleReference> = {
  absorb: { title: 'CR 702.53', summary: 'If a source with absorb would deal damage to a player or permanent, that player or permanent gains life equal to the amount of damage prevented.' },
  adapt: { title: 'CR 702.54', summary: 'When a creature with adapt is cast or enters, you may pay a cost to put +1/+1 counters on it.' },
  'affinity for artifacts': { title: 'CR 702.57', summary: 'A creature or permanent with affinity for artifacts costs less to cast for each artifact you control.' },
  aftermath: { title: 'CR 702.58', summary: 'If a card with aftermath is cast from your graveyard, you may exile it instead of casting it normally.' },
  amplify: { title: 'CR 702.59', summary: 'When a creature with amplify enters, it gets +1/+1 counters based on the number of permanents you control.' },
  'battle cry': { title: 'CR 702.60', summary: 'When a creature with battle cry attacks, creatures you control get a combat bonus.' },
  bolster: { title: 'CR 702.61', summary: 'When a creature with bolster enters or is declared as a blocker, you may put +1/+1 counters on target creature.' },
  'cant be blocked': { title: 'CR 702.62', summary: 'A creature with this ability can’t be blocked unless a spell or ability says it can.' },
  cascade: { title: 'CR 702.64', summary: 'When a spell with cascade resolves, you may exile cards from the top of your library until you exile one with lesser mana value.' },
  conspire: { title: 'CR 702.65', summary: 'When you cast a spell with conspire, you may tap two untapped creatures you control to copy it.' },
  deathtouch: { title: 'CR 702.2', summary: 'A creature with deathtouch deals damage to creatures as though it were not blocked.' },
  'double strike': { title: 'CR 702.4', summary: 'A creature with double strike deals combat damage both before and after blockers are assigned.' },
  'evoke': { title: 'CR 702.68', summary: 'A creature with evoke lets you pay a cost as it enters to sacrifice it immediately.' },
  'exploit': { title: 'CR 702.69', summary: 'When a creature with exploit enters, you may sacrifice a creature to gain an advantage.' },
  'entwine': { title: 'CR 702.70', summary: 'You can pay both costs to cast a spell with entwine.' },
  escalate: { title: 'CR 702.71', summary: 'You may pay additional costs when a spell with escalate is cast to increase the number of targets.' },
  'first strike': { title: 'CR 702.7', summary: 'A creature with first strike deals combat damage before creatures without first strike.' },
  flying: { title: 'CR 702.9', summary: 'A creature with flying can be blocked only by creatures with flying or reach.' },
  'flashback': { title: 'CR 702.85', summary: 'A spell with flashback can be cast from your graveyard by paying its flashback cost.' },
  'forestwalk': { title: 'CR 702.8', summary: 'A creature with forestwalk can’t be blocked by creatures with certain land types.' },
  'frenzy': { title: 'CR 702.72', summary: 'A creature with frenzy gets a combat bonus while attacking or blocking.' },
  'graft': { title: 'CR 702.73', summary: 'A creature with graft has a number of +1/+1 counters that can be moved to another creature.' },
  haste: { title: 'CR 702.10', summary: 'A creature with haste can attack and tap as soon as it comes under your control.' },
  hexproof: { title: 'CR 702.11', summary: 'A permanent with hexproof can’t be the target of spells or abilities your opponents control.' },
  impart: { title: 'CR 702.74', summary: 'A creature with impart has a special effect when it deals damage to a player or planeswalker.' },
  indestructible: { title: 'CR 702.12', summary: 'A permanent with indestructible can’t be destroyed.' },
  infect: { title: 'CR 702.13', summary: 'Damage dealt by a source with infect is dealt as poison counters instead of life loss.' },
  intimidate: { title: 'CR 702.14', summary: 'A creature with intimidate can’t be blocked except by creatures that share a color with it.' },
  lifelink: { title: 'CR 702.15', summary: 'Damage dealt by a source with lifelink causes its controller to gain that much life.' },
  menace: { title: 'CR 702.17', summary: 'A creature with menace can’t be blocked except by two or more creatures.' },
  'protection from': { title: 'CR 702.16', summary: 'A permanent with protection from a quality can’t be targeted, blocked, damaged, or enchanted by that quality.' },
  reach: { title: 'CR 702.18', summary: 'A creature with reach can block creatures with flying.' },
  skulk: { title: 'CR 702.76', summary: 'A creature with skulk can’t be blocked by creatures with greater power.' },
  'split second': { title: 'CR 702.77', summary: 'Players can’t cast spells or activate abilities in response to a spell with split second.' },
  'storm': { title: 'CR 702.78', summary: 'A spell with storm copies itself for each other spell cast before it resolves.' },
  'totem armor': { title: 'CR 702.79', summary: 'A creature with totem armor can’t be destroyed if it has the matching aura attached.' },
  trample: { title: 'CR 702.19', summary: 'Excess combat damage can be assigned to the defending player or planeswalker.' },
  'tribute': { title: 'CR 702.84', summary: 'A creature with tribute compares a number of creatures controlled by each player.' },
  undying: { title: 'CR 702.20', summary: 'When a creature with undying dies, if it had a +1/+1 counter, it returns to the battlefield.' },
  'vigilance': { title: 'CR 702.39', summary: 'Attacking doesn’t cause a creature with vigilance to tap.' },
  ward: { title: 'CR 702.52', summary: 'A permanent with ward can be protected by paying a cost when it would be targeted.' },
  'wither': { title: 'CR 702.44', summary: 'Damage dealt by a source with wither is marked on permanents and creatures as -1/-1 counters.' },
  prowess: { title: 'CR 702.29', summary: 'Whenever you cast a noncreature spell, creatures you control get +1/+1 until end of turn.' },
  mentor: { title: 'CR 702.26', summary: 'Whenever a creature with mentor attacks or blocks, target creature gets +1/+1 until end of turn.' },
  modular: { title: 'CR 702.27', summary: 'When a creature with modular dies, put its +1/+1 counters on target creature.' },
  rampage: { title: 'CR 702.33', summary: 'Whenever a creature with rampage becomes blocked, it gets +1/+1 for each creature blocking it beyond the first.' },
  shadow: { title: 'CR 702.35', summary: 'A creature with shadow can only block or be blocked by other creatures with shadow.' }
};

export const buildRuleReferences = (card: CardSearchEntry | null): RuleReference[] => {
  if (!card) {
    return [];
  }

  const haystack = `${card.name} ${card.oracle_text ?? ''}`.toLowerCase();
  const refs = Object.entries(keywordRules)
    .filter(([keyword]) => haystack.includes(keyword))
    .map(([, reference]) => reference);

  if (refs.length > 0) {
    return refs.slice(0, 5);
  }

  return [{ title: 'CR 400.1', summary: 'State-based actions and combat rules continue to apply normally to the card in play.' }];
};

export const getCardDetails = async (cardName: string): Promise<CardSearchEntry | null> => {
  const normalized = cardName.trim();
  if (!normalized) {
    return null;
  }

  const cached = readCache().find((card) => normalizeValue(card.name) === normalizeValue(normalized));
  if (cached) {
    return {
      ...cached,
      rulings: cached.rulings ?? (await fetchCardRulings(cached.id))
    };
  }

  try {
    const response = await fetch(`https://api.scryfall.com/cards/named?fuzzy=${encodeURIComponent(normalized)}`);
    if (!response.ok) {
      throw new Error('Card not found');
    }

    const card = mapCard(await response.json());
    const rulings = await fetchCardRulings(card.id);
    const result = {
      ...card,
      rulings
    };

    writeCache([result]);
    return result;
  } catch {
    return cached ?? null;
  }
};
