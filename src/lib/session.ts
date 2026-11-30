import { createServerFn } from '@tanstack/react-start';
import {
  MAX_PLAYERS,
  createSessionIn,
  getLive,
  registerPlayerIn,
  removePlayerIn,
  type Player,
  type RegisterError,
  type Session,
  type Store,
} from './tableSession';

export type { Player, RegisterError, Session };
export { MAX_PLAYERS };

// In-memory storage: sessions vanish on server restart by design.
const sessions: Store = new Map<string, Session>();

function newId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
}

export const createSession = createServerFn({ method: 'POST' })
  .validator((d: unknown) => d as { episode: number })
  .handler(async ({ data }): Promise<{ sessionId: string }> => {
    const episode =
      typeof data?.episode === 'number' && data.episode >= 1 && data.episode <= 12
        ? Math.floor(data.episode)
        : 1;
    const session = createSessionIn(sessions, episode, newId);
    return { sessionId: session.id };
  });

export const getSession = createServerFn({ method: 'GET' })
  .validator((d: unknown) => d as { sessionId: string })
  .handler(async ({ data }): Promise<{ session: Session } | { error: 'not-found' }> => {
    const session =
      typeof data?.sessionId === 'string' ? getLive(sessions, data.sessionId) : undefined;
    if (!session) return { error: 'not-found' };
    return { session };
  });

export const registerPlayer = createServerFn({ method: 'POST' })
  .validator((d: unknown) => d as { sessionId: string; name: string })
  .handler(async ({ data }): Promise<{ player: Player } | { error: RegisterError }> => {
    const name = typeof data?.name === 'string' ? data.name : '';
    const sessionId = typeof data?.sessionId === 'string' ? data.sessionId : '';
    return registerPlayerIn(sessions, sessionId, name, newId);
  });

export const removePlayer = createServerFn({ method: 'POST' })
  .validator((d: unknown) => d as { sessionId: string; playerId: string })
  .handler(async ({ data }): Promise<{ ok: true } | { error: 'not-found' }> => {
    const sessionId = typeof data?.sessionId === 'string' ? data.sessionId : '';
    const playerId = typeof data?.playerId === 'string' ? data.playerId : '';
    return removePlayerIn(sessions, sessionId, playerId);
  });
