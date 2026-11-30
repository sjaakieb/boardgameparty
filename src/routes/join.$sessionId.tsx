import { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import {
  MAX_PLAYERS,
  getSession,
  registerPlayer,
  type Player,
} from '../lib/session';

export const Route = createFileRoute('/join/$sessionId')({ component: Join });

const ERROR_TEXT: Record<string, string> = {
  'not-found': 'Session not found – it may have expired or the server restarted. Ask the host for a fresh QR code.',
  full: `This table is full (max ${MAX_PLAYERS} players).`,
  taken: 'That name is already taken – pick another.',
  invalid: 'Enter a name of 1–20 characters.',
};

function Join() {
  const { sessionId } = Route.useParams();
  const [episode, setEpisode] = useState<number | null>(null);
  const [roster, setRoster] = useState<Player[]>([]);
  const [name, setName] = useState('');
  const [me, setMe] = useState<Player | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      const res = await getSession({ data: { sessionId } });
      if (!alive) return;
      if ('error' in res) {
        setMissing(true);
      } else {
        setEpisode(res.session.episode);
        setRoster(res.session.players);
      }
    };
    poll();
    const t = setInterval(poll, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [sessionId]);

  const join = async () => {
    setError(null);
    const res = await registerPlayer({ data: { sessionId, name } });
    if ('error' in res) {
      setError(ERROR_TEXT[res.error] ?? 'Could not join.');
    } else {
      setMe(res.player);
      setRoster((r) =>
        r.some((p) => p.id === res.player.id) ? r : [...r, res.player],
      );
    }
  };

  if (missing) {
    return (
      <main>
        <header>
          <h1>
            🏙️ My City <span>Roll &amp; Write</span>
          </h1>
        </header>
        <section className="card">
          <h2>Session not found</h2>
          <p className="small">{ERROR_TEXT['not-found']}</p>
        </section>
      </main>
    );
  }

  return (
    <main>
      <header>
        <h1>
          🏙️ My City <span>Roll &amp; Write</span>
        </h1>
        <p className="subtitle">
          {episode ? `Joining Game ${episode}` : 'Joining table session…'}
        </p>
      </header>

      <section className="card">
        {!me ? (
          <>
            <h2>Register to play</h2>
            <div className="row">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={20}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') join();
                }}
              />
              <button className="roll" onClick={join}>
                Join
              </button>
            </div>
            {error && <p className="small">{error}</p>}
          </>
        ) : (
          <>
            <h2>You're in, {me.name}! 🎉</h2>
            <p className="small">Watch the host's screen for the dice – no need to keep this open.</p>
          </>
        )}
        <h3>
          Registered ({roster.length}/{MAX_PLAYERS})
        </h3>
        {roster.length === 0 ? (
          <p className="small">Nobody yet.</p>
        ) : (
          <ol className="history">
            {roster.map((p) => (
              <li key={p.id}>{p.name}</li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
