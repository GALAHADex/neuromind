import { useEffect, useState, useRef } from 'react';

const GRID_BASE_SIZE = 3;

function getTodayKey() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function safeGetLocalStorage(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = window.localStorage.getItem(key);
    if (val === null || val === undefined) return fallback;
    return val;
  } catch (e) {
    return fallback;
  }
}

function safeSetLocalStorage(key, value) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch (e) {
    // ignore
  }
}

export default function Home() {
  const [gridSize, setGridSize] = useState(GRID_BASE_SIZE);
  const [sequence, setSequence] = useState([]);
  const [showIndex, setShowIndex] = useState(-1);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'showing' | 'input' | 'gameover'
  const [userClicks, setUserClicks] = useState([]);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [message, setMessage] = useState('Tap START to begin.');
  const showTimerRef = useRef(null);

  // Load best score and streak on client
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const savedBest = parseInt(safeGetLocalStorage('farcmind_best_score', '0'), 10) || 0;
    setBestScore(savedBest);

    const savedStreak = parseInt(safeGetLocalStorage('farcmind_streak', '0'), 10) || 0;
    const savedDate = safeGetLocalStorage('farcmind_last_play', '');
    const today = getTodayKey();

    if (!savedDate) {
      setStreak(0);
      return;
    }

    if (savedDate === today) {
      setStreak(savedStreak);
      return;
    }

    const d1 = new Date(savedDate + 'T00:00:00Z');
    const d2 = new Date(today + 'T00:00:00Z');
    const diffDays = (d2 - d1) / (1000 * 60 * 60 * 24);

    if (diffDays === 1) {
      // streak continues, but we will only increment after first completed game today
      setStreak(savedStreak);
    } else {
      setStreak(0);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (showTimerRef.current) {
        clearInterval(showTimerRef.current);
      }
    };
  }, []);

  function updateStreakOnGameEnd() {
    const today = getTodayKey();
    const savedDate = safeGetLocalStorage('farcmind_last_play', '');
    const savedStreak = parseInt(safeGetLocalStorage('farcmind_streak', '0'), 10) || 0;

    if (!savedDate) {
      safeSetLocalStorage('farcmind_last_play', today);
      safeSetLocalStorage('farcmind_streak', '1');
      setStreak(1);
      return;
    }

    if (savedDate === today) {
      // already counted for today
      setStreak(savedStreak || 1);
      return;
    }

    const d1 = new Date(savedDate + 'T00:00:00Z');
    const d2 = new Date(today + 'T00:00:00Z');
    const diffDays = (d2 - d1) / (1000 * 60 * 60 * 24);

    if (diffDays === 1) {
      const newStreak = savedStreak + 1;
      safeSetLocalStorage('farcmind_last_play', today);
      safeSetLocalStorage('farcmind_streak', String(newStreak));
      setStreak(newStreak);
    } else {
      safeSetLocalStorage('farcmind_last_play', today);
      safeSetLocalStorage('farcmind_streak', '1');
      setStreak(1);
    }
  }

  function nextGridSize(currentScore) {
    if (currentScore < 40) return GRID_BASE_SIZE;
    if (currentScore < 120) return GRID_BASE_SIZE + 1;
    if (currentScore < 220) return GRID_BASE_SIZE + 2;
    return GRID_BASE_SIZE + 3;
  }

  function generateSequence(size) {
    const total = size * size;
    const minLen = 3;
    const maxLen = Math.min(7, size + 3);
    const length = Math.floor(minLen + Math.random() * (maxLen - minLen + 1));
    const arr = [];
    while (arr.length < length) {
      const r = Math.floor(Math.random() * total);
      if (!arr.includes(r)) arr.push(r);
    }
    return arr;
  }

  function clearShowTimer() {
    if (showTimerRef.current) {
      clearInterval(showTimerRef.current);
      showTimerRef.current = null;
    }
  }

  function startShowingPattern(seq) {
    clearShowTimer();
    if (!seq || seq.length === 0) return;

    setPhase('showing');
    setMessage('Watch the pattern...');
    let i = 0;
    setShowIndex(seq[0]);
    showTimerRef.current = setInterval(() => {
      i += 1;
      if (i >= seq.length) {
        clearShowTimer();
        setShowIndex(-1);
        setPhase('input');
        setMessage('Now tap tiles in the same order.');
      } else {
        setShowIndex(seq[i]);
      }
    }, 650);
  }

  function startGame() {
    clearShowTimer();
    const initialSize = GRID_BASE_SIZE;
    const seq = generateSequence(initialSize);
    setGridSize(initialSize);
    setSequence(seq);
    setUserClicks([]);
    setScore(0);
    setPhase('showing');
    setShowIndex(-1);
    setMessage('Watch the pattern...');
    startShowingPattern(seq);
  }

  function handleTileClick(index) {
    if (phase !== 'input') return;

    const newClicks = [...userClicks, index];
    setUserClicks(newClicks);

    const expected = sequence[newClicks.length - 1];
    if (index !== expected) {
      // wrong tile
      setPhase('gameover');
      setShowIndex(-1);
      setMessage('Wrong tile! Tap RESTART to try again.');
      updateStreakOnGameEnd();

      if (score > bestScore) {
        setBestScore(score);
        safeSetLocalStorage('farcmind_best_score', String(score));
      }
      return;
    }

    // so far correct
    if (newClicks.length === sequence.length) {
      const gained = 10 * sequence.length;
      const newScore = score + gained;
      setScore(newScore);
      setMessage('Nice! Watch the next pattern.');

      const newSize = nextGridSize(newScore);
      const newSeq = generateSequence(newSize);
      setGridSize(newSize);
      setSequence(newSeq);
      setUserClicks([]);
      startShowingPattern(newSeq);
    }
  }

  const totalTiles = gridSize * gridSize;
  const tiles = [];
  for (let i = 0; i < totalTiles; i += 1) {
    const isLit = showIndex === i;
    tiles.push(
      <button
        key={i}
        onClick={() => handleTileClick(i)}
        className={isLit ? 'tile tile-active' : 'tile'}
        aria-label="memory-tile"
      />
    );
  }

  return (
    <div className="root-bg">
      <div className="app-frame">
        <header className="app-header">
          <div className="title-row">
            <div className="brain-icon">
              <span role="img" aria-label="brain">
                🧠
              </span>
            </div>
            <div className="title-text">
              <div className="app-name">Farc !!! Mind</div>
              <div className="app-sub">Farcaster-style memory rush</div>
            </div>
          </div>
          <div className="metrics-row">
            <div className="metric-pill">
              <div className="metric-label">Score</div>
              <div className="metric-value">{score}</div>
            </div>
            <div className="metric-pill">
              <div className="metric-label">Best</div>
              <div className="metric-value">{bestScore}</div>
            </div>
            <div className="metric-pill">
              <div className="metric-label">Streak</div>
              <div className="metric-value">
                {streak}
                <span className="metric-unit">d</span>
              </div>
            </div>
          </div>
        </header>

        <main className="app-main">
          <p className="status-text">{message}</p>

          <div
            className="grid-wrapper"
            style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
          >
            {tiles}
          </div>

          <div className="bottom-panel">
            <button
              className="start-btn"
              onClick={startGame}
            >
              {phase === 'idle' ? 'START' : 'RESTART'}
            </button>
            <div className="info-line">
              Grid {gridSize} × {gridSize} • Pattern {sequence.length || 0} tiles
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
