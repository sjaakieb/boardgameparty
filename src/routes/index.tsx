import { useCallback, useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import QRCode from 'qrcode';
import {
  BLUE1,
  BLUE2,
  WHITE,
  SHAPE_NAMES,
  TYPE_INFO,
  EPISODE_RULES,
  CHURCH_EPS,
  FORT_EPS,
  ROT180,
  ODDS_ROWS,
  joinCells,
  classifyShape,
  type BlueFace,
  type BuildingType,
} from '../lib/dice';
import {
  MAX_PLAYERS,
  createSession,
  getSession,
  removePlayer,
  type Player,
} from '../lib/session';

export const Route = createFileRoute('/')({ component: Home });

type RollState = {
  i1: number;
  i2: number;
  iw: number;
  f1: BlueFace;
  f2: { cells: number[] };
  type: BuildingType;
  cells: [number, number][];
  shapeId: string;
  special: null | { kind: 'church' | 'fortress'; n: number };
};

function isCompass(f: BlueFace): f is { compass: true } {
  return (f as { compass: true }).compass === true;
}
function cellsOf(f: BlueFace): number[] {
  return isCompass(f) ? [] : f.cells;
}

function BlueDie({
  face,
  semiRight,
  shake,
}: {
  face: BlueFace;
  semiRight: boolean;
  shake: number;
}) {
  if (isCompass(face)) {
    return (
      <div key={shake} className="die blue compass shake">
        <div className="face-grid" style={{ display: 'none' }} />
        <div className="compass-mark">
          <svg viewBox="0 0 40 40">
            <g stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round">
              <circle cx="20" cy="8" r="2.6" />
              <line x1="20" y1="10" x2="12" y2="33" />
              <line x1="20" y1="10" x2="28" y2="33" />
            </g>
          </svg>
        </div>
      </div>
    );
  }
  const shown = semiRight ? face.cells : face.cells.map((c) => ROT180[c]);
  const set = new Set(shown);
  return (
    <div key={shake} className={`die blue${shake ? ' shake' : ''}`}>
      <div
        className="face-grid"
        style={{ gridTemplateColumns: 'repeat(2, 26px)', gridTemplateRows: 'repeat(2, 26px)' }}
      >
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className={'cell ' + (set.has(n) ? 'on' : 'off')} />
        ))}
      </div>
      <div className={'semi' + (semiRight ? '' : ' left')} />
    </div>
  );
}

function House({ type }: { type: BuildingType }) {
  if (type === 'solid')
    return (
      <svg viewBox="0 0 60 60">
        <path d="M30 6 L54 24 V54 H6 V24 Z" fill="#0f3d7a" />
      </svg>
    );
  if (type === 'hatched')
    return (
      <svg viewBox="0 0 60 60">
        <defs>
          <pattern id="h" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="white" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#0f3d7a" strokeWidth="3" />
          </pattern>
        </defs>
        <path d="M30 6 L54 24 V54 H6 V24 Z" fill="url(#h)" stroke="#0f3d7a" strokeWidth="2" />
      </svg>
    );
  return (
    <svg viewBox="0 0 60 60">
      <path d="M30 6 L54 24 V54 H6 V24 Z" fill="white" stroke="#0f3d7a" strokeWidth="2" />
      <line x1="18" y1="30" x2="42" y2="48" stroke="#0f3d7a" strokeWidth="5" />
      <line x1="42" y1="30" x2="18" y2="48" stroke="#0f3d7a" strokeWidth="5" />
    </svg>
  );
}

function ResultGrid({ cells, typeId }: { cells: [number, number][]; typeId: string }) {
  if (cells.length === 0) return <div className="result-grid" />;
  const w = Math.max(...cells.map((c) => c[0])) + 1;
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  const set = new Set(cells.map((c) => c.join(',')));
  const cls = typeId === 'church' ? 'fill-church' : 'fill-' + typeId;
  const out = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const on = set.has(x + ',' + y);
      out.push(
        <div
          key={x + ',' + y}
          className={'rcell' + (on ? ' ' + cls : '')}
          style={on ? undefined : { visibility: 'hidden' }}
        />,
      );
    }
  return (
    <div className="result-grid" style={{ gridTemplateColumns: `repeat(${w}, 30px)` }}>
      {out}
    </div>
  );
}

function Home() {
  const [episode, setEpisode] = useState(1);
  const [animate, setAnimate] = useState(true);
  const [round, setRound] = useState(0);
  const [churchNo, setChurchNo] = useState(0);
  const [fortNo, setFortNo] = useState(0);
  const [last, setLast] = useState<RollState | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [shake, setShake] = useState(0);

  // ---- hosted table session (in-memory on the server) ----
  const [hostedId, setHostedId] = useState<string | null>(null);
  const [hostedEpisode, setHostedEpisode] = useState(1);
  const [roster, setRoster] = useState<Player[]>([]);
  const [origin, setOrigin] = useState('');
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const startHosting = useCallback(async () => {
    setHostError(null);
    try {
      const { sessionId } = await createSession({ data: { episode } });
      setHostedId(sessionId);
      setHostedEpisode(episode);
      setRoster([]);
    } catch {
      setHostError('Could not create session.');
    }
  }, [episode]);

  const stopHosting = useCallback(() => {
    setHostedId(null);
    setRoster([]);
    setQrUrl(null);
    setHostError(null);
  }, []);

  const kickPlayer = useCallback(
    async (playerId: string) => {
      if (!hostedId) return;
      await removePlayer({ data: { sessionId: hostedId, playerId } });
      setRoster((r) => r.filter((p) => p.id !== playerId));
    },
    [hostedId],
  );

  useEffect(() => {
    if (!hostedId) return;
    let alive = true;
    const poll = async () => {
      const res = await getSession({ data: { sessionId: hostedId } });
      if (!alive) return;
      if ('error' in res) {
        setHostError('Session lost (server restarted?). Start a new one.');
        setRoster([]);
      } else {
        setRoster(res.session.players);
      }
    };
    poll();
    const t = setInterval(poll, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [hostedId]);

  const joinUrl = hostedId && origin ? `${origin}/join/${hostedId}` : null;

  useEffect(() => {
    if (!joinUrl) {
      setQrUrl(null);
      return;
    }
    let alive = true;
    QRCode.toDataURL(joinUrl, { width: 220, margin: 1 })
      .then((url) => {
        if (alive) setQrUrl(url);
      })
      .catch(() => {
        if (alive) setQrUrl(null);
      });
    return () => {
      alive = false;
    };
  }, [joinUrl]);

  const copyLink = useCallback(async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [joinUrl]);

  const roll = useCallback(() => {
    const i1 = Math.floor(Math.random() * 6);
    const i2 = Math.floor(Math.random() * 6);
    const iw = Math.floor(Math.random() * 6);
    const f1 = BLUE1[i1];
    const f2 = BLUE2[i2];
    const type = WHITE[iw];

    if (isCompass(f1) && (CHURCH_EPS.has(episode) || FORT_EPS.has(episode))) {
      const isChurch = CHURCH_EPS.has(episode);
      const n = (isChurch ? churchNo : fortNo) + 1;
      if (isChurch) setChurchNo(n);
      else setFortNo(n);
      const label = isChurch ? `⛪ BUILD CHURCH #${n}` : `🏰 BUILD FORTRESS #${n} (anywhere)`;
      setLast({
        i1, i2, iw, f1, f2, type,
        cells: [[0, 0]],
        shapeId: 'one',
        special: { kind: isChurch ? 'church' : 'fortress', n },
      });
      setRound((r) => r + 1);
      setHistory((h) => [`${label}`, ...h].slice(0, 60));
      setShake((s) => s + 1);
      return;
    }

    const f2rot = f2.cells.map((c) => ROT180[c]);
    const cells = joinCells(cellsOf(f1), f2rot);
    const shapeId = classifyShape(cells);
    setLast({ i1, i2, iw, f1, f2, type, cells, shapeId, special: null });
    setRound((r) => r + 1);
    setHistory((h) =>
      [`${SHAPE_NAMES[shapeId].name} + ${TYPE_INFO[type].name}`, ...h].slice(0, 60),
    );
    setShake((s) => s + 1);
  }, [episode, churchNo, fortNo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code === 'Space' && !/INPUT|SELECT|TEXTAREA/.test(t.tagName)) {
        e.preventDefault();
        roll();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [roll]);

  const changeEpisode = (ep: number) => {
    setEpisode(ep);
    setChurchNo(0);
    setFortNo(0);
  };

  const reset = () => {
    setRound(0);
    setChurchNo(0);
    setFortNo(0);
    setHistory([]);
    setLast(null);
  };

  const counts = history.reduce<Record<string, number>>((acc, h) => {
    acc[h] = (acc[h] || 0) + 1;
    return acc;
  }, {});
  const stats = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ×${v}`)
    .join(' · ');

  return (
    <main>
      <header>
        <h1>
          🏙️ My City <span>Roll &amp; Write</span>
        </h1>
        <p className="subtitle">Dice simulator – 2 blue shape dice + 1 white type die</p>
      </header>

      <section className="controls card">
        <div className="row">
          <label htmlFor="episode">Episode / Game:</label>
          <select id="episode" value={episode} onChange={(e) => changeEpisode(+e.target.value)}>
            <option value="1">Game 1 – The New Land (basic)</option>
            <option value="2">Game 2 – Districts</option>
            <option value="3">Game 3 – Fountain</option>
            <option value="4">Game 4 – Churches begin ⛪</option>
            <option value="5">Game 5 – Church points ⛪</option>
            <option value="6">Game 6 – Start at church ⛪</option>
            <option value="7">Game 7 – Flood / Sawmill</option>
            <option value="8">Game 8 – Forest</option>
            <option value="9">Game 9 – Gold (compass = small building)</option>
            <option value="10">Game 10 – Bandits</option>
            <option value="11">Game 11 – Fortresses 🏰</option>
            <option value="12">Game 12 – Finale 🏰</option>
          </select>
        </div>
        <p className="rule">{EPISODE_RULES[episode]}</p>
        <div className="row buttons">
          <button className="roll" onClick={roll}>
            🎲 ROLL (Space)
          </button>
          <button className="ghost" onClick={reset}>
            Reset history
          </button>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={animate} onChange={(e) => setAnimate(e.target.checked)} /> Dice
          animation
        </label>
      </section>

      <section className="card">
        <h2>Players – table session</h2>
        {!hostedId ? (
          <>
            <p className="small">
              Host a session so players can register by scanning a QR code with their phones. Max{' '}
              {MAX_PLAYERS} players.
            </p>
            <button className="roll" onClick={startHosting}>
              📋 Host session (Game {episode})
            </button>
            {hostError && <p className="small">{hostError}</p>}
          </>
        ) : (
          <div className="session-grid">
            <div className="session-qr">
              {qrUrl ? (
                <img src={qrUrl} alt="QR code to join this session" width={220} height={220} />
              ) : (
                <div className="result-grid" style={{ width: 220, height: 220 }} />
              )}
              <div className="cap">Session code: {hostedId}</div>
            </div>
            <div className="session-info">
              <p className="small">
                Scan to join Game {hostedEpisode}. Or share:{' '}
                {joinUrl && <span style={{ wordBreak: 'break-all' }}>{joinUrl}</span>}{' '}
                <button className="ghost" onClick={copyLink}>
                  {copied ? 'Copied!' : 'Copy link'}
                </button>
              </p>
              <h3>
                Registered ({roster.length}/{MAX_PLAYERS})
              </h3>
              {roster.length === 0 ? (
                <p className="small">Nobody yet – show the QR around the table.</p>
              ) : (
                <ol className="history">
                  {roster.map((p) => (
                    <li key={p.id}>
                      {p.name}{' '}
                      <button className="ghost" onClick={() => kickPlayer(p.id)}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              {hostError && <p className="small">{hostError}</p>}
              <button className="ghost" onClick={stopHosting}>
                Stop hosting
              </button>
              <p className="small">
                Sessions live in server memory and vanish on restart. Guests must reach this page
                over the network – open it via your machine's LAN address, not localhost.
              </p>
            </div>
          </div>
        )}
      </section>

      {last?.special && (
        <section className="card special">
          {last.special.kind === 'church' ? (
            <>
              ⛪ BUILD CHURCH #{last.special.n}
              <br />
              <span style={{ fontSize: '.9rem', fontWeight: 400 }}>
                Ignore other dice. Next free church circle, draw its shape. Pass = 2 skip circles.
              </span>
            </>
          ) : (
            <>
              🏰 BUILD FORTRESS #{last.special.n} (anywhere)
              <br />
              <span style={{ fontSize: '.9rem', fontWeight: 400 }}>
                Ignore other dice. Draw on any free space. Must build.
              </span>
            </>
          )}
        </section>
      )}

      <section className="dice-area card">
        <div className="dice-row">
          <div className="die-wrap">
            <div className="die-label">Blue die 1 (left)</div>
            {last ? (
              <BlueDie face={last.f1} semiRight={true} shake={animate ? shake : 0} />
            ) : (
              <div className="die blue">
                <div className="face-grid" />
                <div className="semi" />
              </div>
            )}
            <div className="cap">
              {last &&
                (isCompass(last.f1)
                  ? `compass (side ${last.i1 + 1})`
                  : last.f1.cells.length === 0
                    ? `blank (side ${last.i1 + 1})`
                    : `${last.f1.cells.join(',')} (side ${last.i1 + 1})`)}
            </div>
          </div>
          <div className="plus">+</div>
          <div className="die-wrap">
            <div className="die-label">Blue die 2 (rot. 180° to join)</div>
            {last ? (
              <BlueDie face={last.f2} semiRight={false} shake={animate ? shake : 0} />
            ) : (
              <div className="die blue">
                <div className="face-grid" />
                <div className="semi left" />
              </div>
            )}
            <div className="cap">
              {last &&
                (() => {
                  const rot = last.f2.cells.map((c) => ROT180[c]);
                  return `${last.f2.cells.join(',')} (side ${last.i2 + 1}, shown ${rot.join(',') || 'blank'})`;
                })()}
            </div>
          </div>
          <div className="plus">+</div>
          <div className="die-wrap">
            <div className="die-label">White die (type)</div>
            <div key={shake} className={`die white${animate && shake ? ' shake' : ''}`}>
              <div className="house">{last ? <House type={last.type} /> : null}</div>
            </div>
            <div className="cap">
              {last &&
                (last.special
                  ? `ignored (rolled ${last.type})`
                  : `${TYPE_INFO[last.type].name} (side ${last.iw + 1})`)}
            </div>
          </div>
        </div>

        <div className="result">
          <div>
            <div className="die-label">Building to draw (rotate / mirror allowed)</div>
            {last ? (
              <ResultGrid cells={last.cells} typeId={last.special ? 'church' : last.type} />
            ) : (
              <div className="result-grid" />
            )}
          </div>
          <div className="announce">
            <div className="announce-shape">
              {!last
                ? 'Press ROLL'
                : last.special
                  ? last.special.kind === 'church'
                    ? `⛪ BUILD CHURCH #${last.special.n}`
                    : `🏰 BUILD FORTRESS #${last.special.n}`
                  : `${SHAPE_NAMES[last.shapeId].name} (${SHAPE_NAMES[last.shapeId].de})`}
            </div>
            <div className="announce-type">
              {last &&
                !last.special &&
                `${TYPE_INFO[last.type].symbol} — die1 [${cellsOf(last.f1).length ? cellsOf(last.f1) : 'blank'}] + die2 [${last.f2.cells}] (rot.180°)`}
              {last?.special && `Blue: compass + ${last.f2.cells.join(',')} → special`}
            </div>
            <div className="round">
              {round > 0 &&
                `Round ${round}` + (churchNo || fortNo ? ` • ⛪${churchNo} 🏰${fortNo}` : '')}
            </div>
          </div>
        </div>
      </section>

      <section className="grid2">
        <section className="card">
          <h2>History</h2>
          <ol className="history">
            {history.map((h, i) => (
              <li key={round - i}>
                #{round - i}: {h}
              </li>
            ))}
          </ol>
          <div className="stats">{stats && 'This session: ' + stats}</div>
        </section>
        <section className="card">
          <h2>Shapes &amp; odds</h2>
          <p className="small">
            Exact dice: 2×2 grids (1=top-left, 2=top-right, 3=bottom-left, 4=bottom-right),
            half-circle right. Die 2 rotates 180° so the semicircles meet. White die assumed 2×
            solid / 2× hatched / 2× crossed.
          </p>
          <table className="odds">
            <thead>
              <tr>
                <th>Shape</th>
                <th>Cells</th>
                <th>Odds</th>
              </tr>
            </thead>
            <tbody>
              {ODDS_ROWS.map(([n, c, w]) => (
                <tr key={n}>
                  <td>{n}</td>
                  <td>{c}</td>
                  <td>
                    {w}/36 ({((w / 36) * 100).toFixed(1)}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>Rules reminder</h2>
          <ul className="small">
            <li>Join the 2 blue dice at the grey semicircles → building shape. Rotate / mirror allowed.</li>
            <li>Blank side (or compass in games 1–3, 7–10): build only what the other die shows.</li>
            <li>
              Games 4–6: compass = build next <b>church</b> (ignore other dice). Passing costs 2 skip
              circles.
            </li>
            <li>Game 9: compass has no effect – small building as usual.</li>
            <li>
              Games 11–12: compass = build a <b>fortress</b> anywhere (must build).
            </li>
            <li>
              1st building must touch the river (or sawmill / printed church where applicable), rest
              must touch an existing building.
            </li>
          </ul>
          <p className="small">
            <a href="/My_City_RR.pdf" target="_blank" rel="noreferrer">
              Rules PDF
            </a>
          </p>
        </section>
      </section>

      <footer>
        <p className="small">
          Exact-dice simulator. Blue 1: [–], [2], compass, [1,2], [2,4], [2,4]. Blue 2: [2,4], [4],
          [2,4], [4], [1,3,4], [3,4]. Odds: One 4, Two 8, R3 3, R4 1, 2-L 8, 3-L 5, 4-L 1, Square 4,
          U 2 (of 36; compass=blank). Church/fortress episodes: compass 6/36 → special.
        </p>
      </footer>
    </main>
  );
}
