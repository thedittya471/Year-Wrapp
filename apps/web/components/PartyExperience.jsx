"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award, Bookmark, Calendar, Check, Code2, Compass, Copy, Crown, Download, Flame,
  Gem, GitFork, MoonStar, Radio, Rocket, Shield, Sparkles, Star, Trophy, Users, Zap,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  createParty, getParty, joinParty, loadPartySession, restartParty,
  savePartySession, startParty, subscribeParty, voteParty,
} from "../lib/party-api.js";
import { renderAwardPoster } from "../lib/party-card.js";
import BlurText from "./reactbits/BlurText.jsx";
import Confetti from "./Confetti.jsx";
import CountUp from "./reactbits/CountUp.jsx";
import styles from "./PartyExperience.module.css";

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
const MONTH_SHORT = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

const SLIDE_PALETTES = [
  { ground: "#171b18", ink: "#ffffff", pop: "#d9f875" },
  { ground: "#18181d", ink: "#ffffff", pop: "#a1a2f7" },
  { ground: "#1b1819", ink: "#ffffff", pop: "#ff928b" },
  { ground: "#171b1c", ink: "#ffffff", pop: "#71e6d8" },
  { ground: "#1a191c", ink: "#ffffff", pop: "#f5ce6b" },
  { ground: "#1c1817", ink: "#ffffff", pop: "#ff785c" },
];

const TROPHY_ICONS = {
  crown: Crown,
  flame: Flame,
  star: Star,
  calendar: Calendar,
  zap: Zap,
  rocket: Rocket,
  bolt: Zap,
  code: Code2,
  shield: Shield,
  spark: Sparkles,
  compass: Compass,
  bookmark: Bookmark,
  radio: Radio,
  moon: MoonStar,
  award: Award,
  gem: Gem,
};

function useReelClock(phaseEndsAt, phaseDurationMs, paused) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!phaseEndsAt || paused) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [phaseEndsAt, paused]);

  if (!phaseEndsAt || !phaseDurationMs || paused) return { remainingSec: null, progressPct: 100 };
  const remainingMs = Math.max(0, Date.parse(phaseEndsAt) - now);
  const elapsedPct = Math.min(100, Math.max(0, ((phaseDurationMs - remainingMs) / phaseDurationMs) * 100));
  return { remainingSec: Math.ceil(remainingMs / 1000), progressPct: elapsedPct };
}

function CopyAction({ label, value, ariaLabel }) {
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const lastMsg = useRef("");
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function onCopy() {
    clearTimeout(timer.current);
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      ok = false;
    }
    let next = ok ? "Copied" : "Copy failed";
    if (next === lastMsg.current) next += "\u00A0";
    lastMsg.current = next;
    setStatus(ok ? "copied" : "failed");
    setMessage(next);
    timer.current = setTimeout(() => {
      setStatus("idle");
      setMessage("");
    }, 2000);
  }

  return (
    <span className={styles.copyWrap} data-state={status}>
      <button type="button" className={styles.secondaryBtn} aria-label={ariaLabel} onClick={onCopy}>
        {status === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        <span>{label}</span>
      </button>
      <span className={styles.copyTip} role="status">{message}</span>
    </span>
  );
}

function PartyIntroSlide({ slide, members }) {
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>Welcome · {slide.subtitle}</p>
      <h2 className={styles.slideHeadline}>
        <BlurText text={`Welcome to ${slide.title}`} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />
      </h2>
      <p className={styles.lead}>Everyone is in. Sit back and watch your year unfold together.</p>
      <ul className={styles.roster} aria-label="Party members">
        {members.map((m) => (
          <li key={m.id} className={styles.memberCard}>
            <img className={styles.avatar} src={m.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
            <div className={styles.memberMeta}>
              <p className={styles.memberName}>{m.name}</p>
              <p className={styles.memberHandle}>@{m.username}</p>
            </div>
            {m.isHost && <span className={styles.tag}>Host</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PartyRankSlide({ slide, reduced }) {
  const maxVal = Math.max(1, ...slide.rows.map((r) => r.value));
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>{slide.subtitle}</p>
      <h2 className={styles.slideHeadline}>
        <BlurText text={slide.title} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />
      </h2>
      <ol className={styles.rankList} aria-label={`${slide.title} ranking`}>
        {slide.rows.map((entry, idx) => {
          const pct = entry.value > 0 ? Math.max(6, Math.round((entry.value / maxVal) * 100)) : 2;
          return (
            <motion.li
              key={entry.username}
              className={styles.rankRow}
              data-winner={idx === 0 && entry.value > 0}
              initial={reduced ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: reduced ? 0 : 0.42, delay: reduced ? 0 : idx * 0.1 }}
            >
              <img className={styles.avatar} src={entry.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
              <div className={styles.rankBarWrap}>
                <div className={styles.memberName}>
                  #{idx + 1} {entry.name} (@{entry.username})
                </div>
                {entry.detail && <div className={styles.memberHandle}>{entry.detail}</div>}
                <span className={styles.rankTrack} aria-hidden="true">
                  <motion.span
                    className={styles.rankFill}
                    initial={reduced ? { width: `${pct}%` } : { width: "0%" }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: reduced ? 0 : 0.75, delay: reduced ? 0 : 0.12 + idx * 0.1 }}
                  />
                </span>
              </div>
              <strong>
                <CountUp from={reduced ? entry.value : 0} to={entry.value} duration={reduced ? 0 : 0.75} separator="," trigger="load" /> {slide.unit}
              </strong>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

function PartyPeakMonthsSlide({ slide, reduced }) {
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>{slide.subtitle}</p>
      <h2 className={styles.slideHeadline}>
        <BlurText text={slide.title} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />
      </h2>
      <ol className={styles.rankList} aria-label="Busiest month per builder">
        {slide.rows.map((entry, idx) => {
          const maxMonth = Math.max(1, ...(entry.months ?? [0]));
          return (
            <motion.li
              key={entry.username}
              className={styles.rankRow}
              data-winner={idx === 0 && entry.peakMonthCount > 0}
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduced ? 0 : 0.38, delay: reduced ? 0 : idx * 0.09 }}
            >
              <img className={styles.avatar} src={entry.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
              <div className={styles.rankBarWrap}>
                <div className={styles.memberName}>
                  {entry.name} (@{entry.username}) · {entry.busiestMonth}
                </div>
                <div className={styles.sparkRow} aria-hidden="true">
                  {(entry.months ?? []).map((val, mIdx) => (
                    <span
                      key={MONTH_SHORT[mIdx]}
                      className={styles.sparkBar}
                      data-peak={val === entry.peakMonthCount && val > 0}
                      style={{ height: `${Math.max(10, Math.round((val / maxMonth) * 100))}%` }}
                    />
                  ))}
                </div>
              </div>
              <strong>{entry.peakMonthCount.toLocaleString("en-US")} in {entry.busiestMonth}</strong>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

function PartyPollSlide({ slide, members, session, busy, remainingSec, onVote }) {
  const myVote = session?.memberId ? slide.votes?.[session.memberId] : undefined;
  const totalVotes = Object.keys(slide.votes ?? {}).length;
  const voteCounts = useMemo(() => {
    const counts = {};
    for (const target of Object.values(slide.votes ?? {})) {
      counts[target] = (counts[target] ?? 0) + 1;
    }
    return counts;
  }, [slide.votes]);

  if (slide.revealed) {
    const maxVal = Math.max(1, ...(slide.ranking ?? []).map((r) => r.value));
    return (
      <div className={styles.slideCard}>
        <p className={styles.kicker}>Results · {slide.title}</p>
        <h2 className={styles.slideHeadline}>
          {slide.winners?.length
            ? `${slide.winners.map((u) => `@${u}`).join(" & ")} took #1!`
            : "Everyone tied at zero!"}
        </h2>
        <ol className={styles.rankList} aria-label={`${slide.title} results`}>
          {(slide.ranking ?? []).map((entry, idx) => {
            const isWinner = slide.winners?.includes(entry.username);
            const pct = maxVal > 0 ? Math.max(4, Math.round((entry.value / maxVal) * 100)) : 0;
            return (
              <li key={entry.username} className={styles.rankRow} data-winner={isWinner}>
                <img className={styles.avatar} src={entry.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
                <div className={styles.rankBarWrap}>
                  <div className={styles.memberName}>
                    #{idx + 1} {entry.name} (@{entry.username})
                  </div>
                  {entry.detail && <div className={styles.memberHandle}>{entry.detail}</div>}
                  <span className={styles.rankTrack} aria-hidden="true">
                    <span className={styles.rankFill} style={{ width: `${pct}%` }} />
                  </span>
                </div>
                <strong>{entry.value.toLocaleString("en-US")} {slide.unit}</strong>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className={styles.slideCard}>
      <div className={styles.inviteRow}>
        <p className={styles.kicker}>Vote Now · {totalVotes} of {members.length} voted</p>
        {remainingSec !== null && (
          <span className={styles.countdownPill} aria-label={`${remainingSec} seconds left to vote`}>
            {remainingSec}s left
          </span>
        )}
      </div>
      <h2 className={styles.slideHeadline}>
        <BlurText text={slide.question} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />
      </h2>
      <fieldset className={styles.pollFieldset}>
        <legend className="sr-only">{slide.question}</legend>
        <div className={styles.choiceGrid}>
          {members.map((m) => {
            const picked = myVote === m.username;
            const count = voteCounts[m.username] ?? 0;
            return (
              <label key={m.id} className={styles.choiceCard}>
                <input
                  type="radio"
                  name={`poll-${slide.id}`}
                  value={m.username}
                  checked={picked}
                  disabled={!session?.memberToken || busy}
                  onChange={() => onVote(slide.id, m.username)}
                />
                <img className={styles.avatar} src={m.avatarUrl} alt="" width="40" height="40" referrerPolicy="no-referrer" />
                <div className={styles.memberMeta}>
                  <p className={styles.memberName}>{m.name}</p>
                  <p className={styles.memberHandle}>@{m.username}</p>
                </div>
                {count > 0 && <span className={styles.voterChips}>{count} {count === 1 ? "vote" : "votes"}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      <span className={styles.lead} role="status">
        {myVote ? `You voted for @${myVote}.` : session?.memberToken ? "Pick a teammate before time runs out." : "Watching as guest."}
      </span>
    </div>
  );
}

function PartyAwardSlide({ slide, partyName, year, reduced }) {
  const Icon = TROPHY_ICONS[slide.award.trophy] ?? Trophy;
  const [downloadUrl, setDownloadUrl] = useState(null);

  useEffect(() => {
    let url = null;
    renderAwardPoster({ partyName, year, slide }, (blob) => {
      if (!blob) return;
      url = URL.createObjectURL(blob);
      setDownloadUrl(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [partyName, year, slide]);

  return (
    <div className={styles.slideCard} style={{ "--award-accent": slide.award.accent }}>
      <p className={styles.kicker}>Individual Trophy · @{slide.username}</p>
      <div className={styles.trophyStage}>
        <div className={styles.trophyHeader}>
          <motion.div
            className={styles.trophyMedal}
            aria-hidden="true"
            initial={reduced ? false : { scale: 0.75, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ duration: reduced ? 0 : 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <Icon size={34} />
          </motion.div>
          <div>
            <h2 className={styles.slideHeadline}>{slide.award.title}</h2>
            <p className={styles.lead}>{slide.name} (@{slide.username}) · {slide.award.badge}</p>
          </div>
          <img className={styles.avatar} src={slide.avatarUrl} alt="" width="56" height="56" referrerPolicy="no-referrer" style={{ width: 56, height: 56, marginLeft: "auto" }} />
        </div>
        <p className={styles.lead}>{slide.award.tagline}</p>
        <div className={styles.totalsGrid}>
          {slide.highlights.map((item) => (
            <div key={item.label} className={styles.statTile}>
              <strong className={styles.statValue}>{item.value}</strong>
              <span className={styles.statLabel}>{item.label}</span>
            </div>
          ))}
        </div>
        {downloadUrl && (
          <div className={styles.inviteRow}>
            <a className={styles.primaryBtn} href={downloadUrl} download={`${slide.username}-party-award-${year}.png`}>
              <Download size={18} aria-hidden="true" />
              <span>Download Award PNG</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

function PartyFinaleSlide({ slide, isHost, busy, onRestart }) {
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>Wrapped Party Complete</p>
      <h2 className={styles.slideHeadline}>Squad Trophy Cabinet</h2>
      {slide.oracleWinners?.length > 0 && (
        <p className={styles.lead}>
          Best Poll Oracle: {slide.oracleWinners.map((u) => `@${u}`).join(" & ")}
        </p>
      )}
      <ul className={styles.roster} aria-label="All party awards">
        {(slide.awards ?? []).map((entry) => (
          <li key={entry.username} className={styles.memberCard}>
            <img className={styles.avatar} src={entry.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
            <div className={styles.memberMeta}>
              <p className={styles.memberName}>{entry.award.title}</p>
              <p className={styles.memberHandle}>@{entry.username} · {entry.award.badge}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className={styles.inviteRow}>
        {isHost && (
          <button type="button" className={styles.primaryBtn} disabled={busy} onClick={onRestart}>
            Back to Lobby
          </button>
        )}
        <a className={styles.secondaryBtn} href="/party">Start Another Party</a>
      </div>
    </div>
  );
}

export default function PartyExperience({ initialCode = "" }) {
  const [party, setParty] = useState(null);
  const [session, setSession] = useState(null);
  const [hostName, setHostName] = useState("");
  const [partyTitle, setPartyTitle] = useState("");
  const [joinCode, setJoinCode] = useState(initialCode);
  const [joinName, setJoinName] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (initialCode) return;
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get("code") || params.get("party");
    if (codeParam) setJoinCode(codeParam.toUpperCase());
  }, [initialCode]);

  const loadExisting = useCallback(async (code) => {
    if (!code) return;
    setBusy(true);
    const out = await getParty({ baseUrl: BASE_URL, code });
    setBusy(false);
    if (!out.ok) {
      setError(out.error.message);
      return;
    }
    setError(null);
    setParty(out.data.party);
    setSession(loadPartySession(out.data.party.code));
  }, []);

  useEffect(() => {
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const target = initialCode || params?.get("code") || params?.get("party");
    if (target) loadExisting(target);
  }, [initialCode, loadExisting]);

  useEffect(() => {
    if (!party?.code) return undefined;
    return subscribeParty({
      baseUrl: BASE_URL,
      code: party.code,
      onParty: (next) => {
        setParty(next);
      },
    });
  }, [party?.code]);

  async function handleCreate(event) {
    event.preventDefault();
    if (!hostName.trim() || busy) return;
    setBusy(true);
    setError(null);
    const out = await createParty({
      baseUrl: BASE_URL,
      username: hostName.trim(),
      partyName: partyTitle.trim() || undefined,
    });
    setBusy(false);
    if (!out.ok) {
      setError(out.error.message);
      return;
    }
    const { party: created, memberId, memberToken, hostToken } = out.data;
    const nextSession = { memberId, memberToken, hostToken };
    savePartySession(created.code, nextSession);
    setSession(nextSession);
    setParty(created);
    window.history.replaceState(null, "", `/party?code=${created.code}`);
  }

  async function handleJoin(event) {
    event.preventDefault();
    const targetCode = (party?.code || joinCode).trim().toUpperCase();
    if (!targetCode || !joinName.trim() || busy) return;
    setBusy(true);
    setError(null);
    const out = await joinParty({ baseUrl: BASE_URL, code: targetCode, username: joinName.trim() });
    setBusy(false);
    if (!out.ok) {
      setError(out.error.message);
      return;
    }
    const { party: joined, memberId, memberToken } = out.data;
    const nextSession = { memberId, memberToken };
    savePartySession(joined.code, nextSession);
    setSession(nextSession);
    setParty(joined);
    setJoinName("");
    window.history.replaceState(null, "", `/party?code=${joined.code}`);
  }

  const isHost = Boolean(session?.hostToken);

  async function runHostAction(action) {
    if (!party || !session?.hostToken || busy) return;
    setBusy(true);
    setError(null);
    const out = await action();
    setBusy(false);
    if (!out.ok) setError(out.error.message);
    else setParty(out.data.party);
  }

  async function handleVote(slideId, targetUsername) {
    if (!party || !session?.memberToken || busy) return;
    setBusy(true);
    const out = await voteParty({ baseUrl: BASE_URL, code: party.code, memberToken: session.memberToken, slideId, targetUsername });
    setBusy(false);
    if (!out.ok) setError(out.error.message);
    else setParty(out.data.party);
  }

  const activeIndex = party?.slideIndex ?? 0;
  const { remainingSec, progressPct } = useReelClock(party?.phaseEndsAt, party?.phaseDurationMs, Boolean(party?.paused));

  if (party?.status === "playing") {
    const slide = party.slides[activeIndex] ?? party.slides[0];
    const palette = SLIDE_PALETTES[activeIndex % SLIDE_PALETTES.length];
    const showConfetti = !reduced && (slide.type === "party-award" || (slide.type === "party-poll" && slide.revealed) || slide.type === "party-finale");

    return (
      <section className={styles.stageShell} style={{ "--ground": palette.ground, "--ink": palette.ink, "--pop": palette.pop }} aria-label="Wrapped Party slideshow">
        <header className={styles.stageHeader}>
          <div>
            <h1 className={styles.stageTitle}>{party.name} · {party.code}</h1>
            <p className={styles.stageSub}>Slide {activeIndex + 1} of {party.slides.length}</p>
          </div>
          <div className={styles.progressRail} role="progressbar" aria-label="Party reel progress" aria-valuemin={1} aria-valuemax={party.slides.length} aria-valuenow={activeIndex + 1}>
            {party.slides.map((s, idx) => {
              const width = idx < activeIndex ? 100 : idx === activeIndex ? progressPct : 0;
              return (
                <span key={s.id} className={styles.progressTrack} aria-hidden="true">
                  <span className={styles.progressFill} style={{ width: `${width}%` }} />
                </span>
              );
            })}
          </div>
          {error && <span className={styles.error} role="alert">{error}</span>}
        </header>

        <main className={styles.stageMain} aria-live="polite">
          {showConfetti && <Confetti key={`${slide.id}-${slide.revealed ?? "1"}`} colors={[palette.pop, "#ffffff", "#a1a2f7", "#ff785c"]} variant="burst" delay={0.1} />}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={slide.id}
              initial={reduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -14 }}
              transition={{ duration: reduced ? 0 : 0.35 }}
              style={{ width: "100%", display: "grid", justifyItems: "center" }}
            >
              {slide.type === "party-intro" && <PartyIntroSlide slide={slide} members={party.members} />}
              {slide.type === "party-rank" && <PartyRankSlide slide={slide} reduced={reduced} />}
              {slide.type === "party-peak-months" && <PartyPeakMonthsSlide slide={slide} reduced={reduced} />}
              {slide.type === "party-poll" && (
                <PartyPollSlide
                  slide={slide}
                  members={party.members}
                  session={session}
                  busy={busy}
                  remainingSec={remainingSec}
                  onVote={handleVote}
                />
              )}
              {slide.type === "party-award" && <PartyAwardSlide slide={slide} partyName={party.name} year={party.year} reduced={reduced} />}
              {slide.type === "party-finale" && (
                <PartyFinaleSlide
                  slide={slide}
                  isHost={isHost}
                  busy={busy}
                  onRestart={() => runHostAction(() => restartParty({ baseUrl: BASE_URL, code: party.code, hostToken: session.hostToken }))}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </section>
    );
  }

  const inviteUrl = typeof window !== "undefined" && party ? `${window.location.origin}/party?code=${party.code}` : "";

  return (
    <div className={styles.partyPage}>
      <div className={styles.container}>
        <header className={styles.nav}>
          <a className={styles.wordmark} href="/">
            <GitFork aria-hidden="true" />
            <span>GitHub Wrap</span>
          </a>
          <a className={styles.navLink} href="/">Solo Wrap</a>
        </header>

        {!party ? (
          <main className={styles.hero}>
            <h1 className={styles.title}>2026 Wrapped Party.</h1>
            <p className={styles.lead}>
              Create a room, share your invite link, vote on 10-second live polls, and unlock a trophy slide for everyone.
            </p>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.entryGrid}>
              <section className={styles.panel} aria-labelledby="host-heading">
                <h2 id="host-heading">Host a Party</h2>
                <form className={styles.form} onSubmit={handleCreate}>
                  <div className={styles.field}>
                    <label htmlFor="host-username">Your GitHub username</label>
                    <input id="host-username" name="hostUsername" value={hostName} onChange={(e) => setHostName(e.target.value)} placeholder="octocat" autoComplete="off" autoCapitalize="none" />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="party-name">Party name (optional)</label>
                    <input id="party-name" name="partyName" value={partyTitle} onChange={(e) => setPartyTitle(e.target.value)} placeholder="Friday Deploys" maxLength={48} />
                  </div>
                  <button type="submit" className={styles.primaryBtn} disabled={!hostName.trim() || busy}>
                    Create Party
                  </button>
                </form>
              </section>

              <section className={styles.panel} aria-labelledby="join-heading">
                <h2 id="join-heading">Join with Code</h2>
                <form className={styles.form} onSubmit={handleJoin}>
                  <div className={styles.field}>
                    <label htmlFor="join-code">Party code</label>
                    <input id="join-code" name="code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="ABC234" autoComplete="off" autoCapitalize="characters" />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="join-username">Your GitHub username</label>
                    <input id="join-username" name="joinUsername" value={joinName} onChange={(e) => setJoinName(e.target.value)} placeholder="meera-builds" autoComplete="off" autoCapitalize="none" />
                  </div>
                  <button type="submit" className={styles.primaryBtn} disabled={!joinCode.trim() || !joinName.trim() || busy}>
                    Join Party
                  </button>
                </form>
              </section>
            </div>
          </main>
        ) : (
          <main className={styles.hero}>
            <div className={styles.lobbyHeader}>
              <div>
                <h1 className={styles.title}>{party.name}</h1>
                <p className={styles.lead}>
                  <Users size={16} aria-hidden="true" style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
                  {party.members.length} of {party.maxMembers} joined · {party.year} Edition
                </p>
              </div>
              <div className={styles.codeBadge} aria-label={`Party code ${party.code}`}>
                <span>{party.code}</span>
              </div>
            </div>

            <div className={styles.inviteRow}>
              <CopyAction label="Copy Code" value={party.code} ariaLabel={`Copy party code ${party.code}`} />
              {inviteUrl && <CopyAction label="Copy Invite Link" value={inviteUrl} ariaLabel="Copy party invite link" />}
            </div>

            {error && <p className={styles.error} role="alert">{error}</p>}

            <section className={styles.panel} aria-labelledby="roster-heading">
              <h2 id="roster-heading">In the Lobby</h2>
              <ul className={styles.roster} aria-live="polite">
                {party.members.map((m) => (
                  <li key={m.id} className={styles.memberCard}>
                    <img className={styles.avatar} src={m.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
                    <div className={styles.memberMeta}>
                      <p className={styles.memberName}>{m.name}</p>
                      <p className={styles.memberHandle}>@{m.username}</p>
                    </div>
                    {m.isHost ? <span className={styles.tag}>Host</span> : m.id === session?.memberId ? <span className={styles.tag}>You</span> : null}
                  </li>
                ))}
              </ul>
            </section>

            {!session?.memberToken ? (
              <section className={styles.panel} aria-labelledby="lobby-join-heading">
                <h2 id="lobby-join-heading">Join {party.name}</h2>
                <form className={styles.form} onSubmit={handleJoin}>
                  <div className={styles.field}>
                    <label htmlFor="lobby-username">Your GitHub username</label>
                    <input id="lobby-username" name="joinUsername" value={joinName} onChange={(e) => setJoinName(e.target.value)} placeholder="meera-builds" autoComplete="off" autoCapitalize="none" />
                  </div>
                  <button type="submit" className={styles.primaryBtn} disabled={!joinName.trim() || busy}>
                    Join Party
                  </button>
                </form>
              </section>
            ) : isHost ? (
              <div className={styles.inviteRow}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busy}
                  onClick={() => runHostAction(() => startParty({ baseUrl: BASE_URL, code: party.code, hostToken: session.hostToken }))}
                >
                  Start Wrapped Party
                </button>
                {party.members.length < 2 && (
                  <span className={styles.lead}>Invite friends with the link or code above, or start now to preview.</span>
                )}
              </div>
            ) : (
              <p className={styles.lead} role="status">
                Waiting for the host to start the Wrapped Party…
              </p>
            )}
          </main>
        )}
      </div>
    </div>
  );
}
