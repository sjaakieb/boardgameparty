export type Player = { id: string; name: string; joinedAt: number };
export type Session = {
  id: string;
  episode: number;
  createdAt: number;
  players: Player[];
};

export const MAX_PLAYERS = 6;
export const SESSION_TTL = 24 * 3600 * 1000;

export type Store = Map<string, Session>;
export type RegisterError = 'not-found' | 'full' | 'taken' | 'invalid';

export function getLive(store: Store, id: string, now = Date.now()): Session | undefined {
  const s = store.get(id);
  if (!s) return undefined;
  if (now - s.createdAt > SESSION_TTL) {
    store.delete(id);
    return undefined;
  }
  return s;
}

export function createSessionIn(
  store: Store,
  episode: number,
  makeId: () => string,
  now = Date.now(),
): Session {
  const session: Session = {
    id: makeId(),
    episode,
    createdAt: now,
    players: [],
  };
  store.set(session.id, session);
  return session;
}

export function registerPlayerIn(
  store: Store,
  sessionId: string,
  rawName: string,
  makeId: () => string,
  now = Date.now(),
): { player: Player } | { error: RegisterError } {
  const session = getLive(store, sessionId, now);
  if (!session) return { error: 'not-found' };
  const name = rawName.trim();
  if (name.length < 1 || name.length > 20) return { error: 'invalid' };
  if (session.players.length >= MAX_PLAYERS) return { error: 'full' };
  if (session.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    return { error: 'taken' };
  const player: Player = { id: makeId(), name, joinedAt: now };
  session.players.push(player);
  return { player };
}

export function removePlayerIn(
  store: Store,
  sessionId: string,
  playerId: string,
  now = Date.now(),
): { ok: true } | { error: 'not-found' } {
  const session = getLive(store, sessionId, now);
  if (!session) return { error: 'not-found' };
  session.players = session.players.filter((p) => p.id !== playerId);
  return { ok: true };
}
