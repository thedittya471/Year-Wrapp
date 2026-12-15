"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, Award, Bookmark, Calendar, Check, Code2, Compass, Copy, Crown, Download, Flame,
  Gem, MoonStar, Radio, Rocket, Shield, Sparkles, Star, Trophy, Users, X, Zap,
} from "lucide-react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  createParty, getParty, joinParty, loadPartySession, restartParty,
  savePartySession, startParty, subscribeParty, voteParty,
} from "../lib/party-api.js";
import { loadLogo } from "../lib/brand.js";
import { BrandMark, Wordmark } from "./Brand.jsx";
import { renderAwardPoster } from "../lib/party-card.js";
import { cardPalettes } from "../lib/card-designs.js";
import PendingScreen from "./PendingScreen.jsx";
import Aurora from "./reactbits/Aurora.jsx";
import GlareHover from "./reactbits/GlareHover.jsx";
import BorderGlow from "./reactbits/BorderGlow.jsx";
import CountUp from "./reactbits/CountUp.jsx";
import ShinyText from "./reactbits/ShinyText.jsx";
import ClickSpark from "./reactbits/ClickSpark.jsx";
import SlideHeadline from "./SlideHeadline.jsx";
import WrappedSlideBackdrop from "./WrappedSlideBackdrop.jsx";
import Confetti from "./Confetti.jsx";
import styles from "./PartyExperience.module.css";

const BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Same palettes, backdrops and reel motion as the solo wrap.
const PALETTES = Object.values(cardPalettes);
const RANK_CHAPTERS = ["activity", "projects", "season", "languages", "care"];
const ARRIVAL = [0.16, 1, 0.3, 1];
const REEL_VARIANTS = {
  enter: { y: 42, scale: 1.035, opacity: 0 },
  center: { y: 0, scale: 1, opacity: 1 },
  exit: { y: -38, scale: 0.975, opacity: 0 },
};

function chapterOf(slide, index) {
  if (slide.type === "party-intro") return "opening";
  if (slide.type === "party-poll") return "crossing";
  if (slide.type === "party-award") return "achievements";
  if (slide.type === "party-finale") return "ending";
  return RANK_CHAPTERS[index % RANK_CHAPTERS.length];
}

function ReelScene({ children, ...props }) {
  const present = useIsPresent();
  return <motion.div {...props} inert={!present} aria-hidden={!present || undefined}>{children}</motion.div>;
}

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

function PartyIntroSlide({ slide, members, reduced, look }) {
  if (slide.variant === "how") {
    return (
      <div className={styles.slideCard}>
        <p className={styles.kicker}>{slide.subtitle}</p>
        <h2 className={styles.slideHeadline}>
          <SlideHeadline id={slide.id} text={slide.title} {...look} />
        </h2>
        <ol className={styles.roster}>
          {HOW_IT_WORKS.map((step, idx) => (
            <motion.li
              key={step}
              className={styles.memberCard}
              initial={reduced ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: reduced ? 0 : 0.4, delay: reduced ? 0 : 0.2 + idx * 0.15 }}
            >
              <span className={styles.tag}>{idx + 1}</span>
              <p className={styles.memberName}>{step}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>Welcome · {slide.subtitle}</p>
      <h2 className={styles.slideHeadline}>
        <SlideHeadline id={slide.id} text={`Welcome to ${slide.title}`} {...look} />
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

const HOW_IT_WORKS = [
  "Watch the contributions race, month by month",
  "Vote in 10-second polls on who did it best",
  "Find out if you were right, then see the leaderboard",
  "Everyone gets a trophy at the end",
];

const RACE_MS = 4000;

// 0 -> 1 over RACE_MS; 1 straight away with reduced motion.
function useRaceProgress(reduced, key) {
  const [t, setT] = useState(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) { setT(1); return undefined; }
    setT(0);
    const started = performance.now();
    let frame;
    const tick = (now) => {
      const next = Math.min(1, Math.max(0, (now - started) / RACE_MS));
      setT(next);
      if (next < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, key]);
  return t;
}

// With monthly data, values grow month by month (so ranks can swap mid-race); otherwise all bars climb at one speed.
function raceValue(row, t, maxVal) {
  const total = row.months?.reduce((sum, v) => sum + v, 0) ?? 0;
  if (!total) return Math.min(row.value, Math.round(t * maxVal));
  const elapsed = t * 12;
  const done = row.months.reduce((sum, v, i) => sum + v * Math.min(1, Math.max(0, elapsed - i)), 0);
  return Math.round(row.value * (done / total));
}

function PartyRankSlide({ slide, reduced, look }) {
  const t = useRaceProgress(reduced, slide.id);
  const maxVal = Math.max(1, ...slide.rows.map((r) => r.value));
  const finalIndex = new Map(slide.rows.map((r, i) => [r.username, i]));
  const racing = slide.rows.some((r) => r.months);
  const live = slide.rows
    .map((r) => ({ ...r, shown: raceValue(r, t, maxVal) }))
    // ties go to whoever finishes lower, so the eventual leader overtakes on screen
    .sort((x, y) => y.shown - x.shown || finalIndex.get(y.username) - finalIndex.get(x.username));
  const finished = t >= 1;
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>
        {slide.subtitle}{racing && ` · ${finished ? "Final" : MONTH_NAMES[Math.min(11, Math.floor(t * 12))]}`}
      </p>
      <h2 className={styles.slideHeadline}>
        <SlideHeadline id={slide.id} text={slide.title} {...look} />
      </h2>
      <ol className="sr-only" aria-label={`${slide.title} ranking`}>
        {slide.rows.map((entry, idx) => (
          <li key={entry.username}>#{idx + 1} {entry.name} (@{entry.username}): {entry.value.toLocaleString("en-US")} {slide.unit}</li>
        ))}
      </ol>
      <ol className={styles.rankList} aria-hidden="true">
        {live.map((entry, idx) => {
          const pct = entry.shown > 0 ? Math.max(4, Math.round((entry.shown / maxVal) * 100)) : 2;
          return (
            <motion.li
              key={entry.username}
              layout={!reduced}
              className={styles.rankRow}
              data-winner={finished && idx === 0 && entry.value > 0}
              transition={{ layout: { type: "spring", stiffness: 380, damping: 32 } }}
            >
              <span className={styles.rankPlace}>{idx + 1}</span>
              <img className={styles.avatar} src={entry.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
              <div className={styles.rankBarWrap}>
                <div className={styles.memberName}>{entry.name} <span className={styles.memberHandle}>@{entry.username}</span></div>
                {entry.detail && <div className={styles.memberHandle}>{entry.detail}</div>}
                <span className={styles.rankTrack}>
                  <span className={styles.rankFill} style={{ width: `${pct}%` }} />
                </span>
              </div>
              <strong>{entry.shown.toLocaleString("en-US")} <small>{slide.unit}</small></strong>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

function PollVerdict({ outcome, myVote, reduced }) {
  if (!outcome) return null;
  const right = outcome === "right";
  const animate = reduced ? { opacity: 1 }
    : right ? { opacity: 1, scale: [0.6, 1.15, 1] }
    : { opacity: 1, scale: 1, x: [0, -12, 12, -8, 8, 0] };
  return (
    <motion.p
      className={styles.verdict}
      data-outcome={outcome}
      role="status"
      initial={reduced ? false : { opacity: 0, scale: 0.6 }}
      animate={animate}
      transition={{ duration: reduced ? 0 : 0.6, delay: reduced ? 0 : 0.25 }}
    >
      {right ? <Check size={22} aria-hidden="true" /> : outcome === "wrong" ? <X size={22} aria-hidden="true" /> : null}
      <span>
        {right ? "You got it right!" : outcome === "wrong" ? `Wrong! You picked @${myVote}.` : "You didn't vote this time."}
      </span>
    </motion.p>
  );
}

function PartyPollSlide({ slide, members, session, busy, remainingSec, progressPct, onVote, reduced, look }) {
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
    const winners = slide.winners ?? [];
    const outcome = !session?.memberId ? null : !myVote ? "missed" : winners.includes(myVote) ? "right" : "wrong";
    const winnerRows = (slide.ranking ?? []).filter((r) => winners.includes(r.username));
    const rightVoters = members.filter((m) => (slide.rightVoters ?? []).includes(m.username));
    return (
      <div className={styles.slideCard} data-layout="split">
        <div className={styles.revealCopy}>
          <p className={styles.kicker}>The answer · {slide.title}</p>
          <h2 className={styles.slideHeadline}>
            <SlideHeadline id={`${slide.id}-answer`} {...look} chapter="milestone"
              text={winners.length ? `${winners.map((u) => `@${u}`).join(" & ")} took #${slide.place ?? 1}!` : "Nobody took it this time!"} />
          </h2>
          <PollVerdict outcome={outcome} myVote={myVote} reduced={reduced} />
          <div className={styles.rightVoters}>
            {rightVoters.length > 0 && (
              <span className={styles.avatarStack} aria-hidden="true">
                {rightVoters.map((m) => <img key={m.id} src={m.avatarUrl} alt="" width="32" height="32" referrerPolicy="no-referrer" />)}
              </span>
            )}
            <p className={styles.lead}>{rightVoters.length} of {members.length} guessed right.</p>
          </div>
        </div>
        <ul className={styles.winnerStage} aria-label="Poll answer">
          {winnerRows.map((entry, idx) => (
            <motion.li
              key={entry.username}
              className={styles.winnerCard}
              initial={reduced ? false : { opacity: 0, y: 40, scale: 0.9, rotate: -3 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 220, damping: 18, delay: 0.35 + idx * 0.12 }}
            >
              <span className={styles.winnerAvatar}>
                <img src={entry.avatarUrl} alt="" width="112" height="112" referrerPolicy="no-referrer" />
                <span className={styles.winnerCrown} aria-hidden="true"><Crown size={20} /></span>
              </span>
              <p className={styles.memberName}>{entry.name}</p>
              <p className={styles.memberHandle}>@{entry.username}</p>
              <p className={styles.winnerValue}>
                <strong>{reduced ? entry.value.toLocaleString("en-US") : <CountUp to={entry.value} duration={0.9} separator="," />}</strong>
                <span>{slide.unit}{entry.detail ? ` · ${entry.detail}` : ""}</span>
              </p>
            </motion.li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className={styles.slideCard}>
      <div className={styles.pollHead}>
        <p className={styles.kicker}>Vote Now · {totalVotes} of {members.length} voted</p>
        {remainingSec !== null && (
          <span className={styles.countdown} style={{ "--left": `${100 - progressPct}%` }} data-urgent={remainingSec <= 3}
            aria-label={`${remainingSec} seconds left to vote`}>
            <span aria-hidden="true">{remainingSec}</span>
          </span>
        )}
      </div>
      <h2 className={styles.slideHeadline}>
        <SlideHeadline id={slide.id} text={slide.question} {...look} />
      </h2>
      <fieldset className={styles.pollFieldset}>
        <legend className="sr-only">{slide.question}</legend>
        <div className={styles.choiceGrid}>
          {members.map((m, idx) => {
            const picked = myVote === m.username;
            const count = voteCounts[m.username] ?? 0;
            return (
              <motion.label
                key={m.id}
                className={styles.choiceCard}
                style={{ "--share": `${totalVotes ? Math.round((count / totalVotes) * 100) : 0}%` }}
                initial={reduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                whileTap={reduced ? undefined : { scale: 0.97 }}
                transition={{ duration: reduced ? 0 : 0.35, delay: reduced ? 0 : 0.25 + idx * 0.06 }}
              >
                <input
                  type="radio"
                  className={styles.choiceInput}
                  name={`poll-${slide.id}`}
                  value={m.username}
                  checked={picked}
                  disabled={!session?.memberToken || busy}
                  onChange={() => onVote(slide.id, m.username)}
                />
                <span className={styles.choiceKey} aria-hidden="true">
                  {picked ? <Check size={16} /> : String.fromCharCode(65 + (idx % 26))}
                </span>
                <img className={styles.avatar} src={m.avatarUrl} alt="" width="48" height="48" referrerPolicy="no-referrer" />
                <span className={styles.memberMeta}>
                  <span className={styles.memberName}>{m.name}</span>
                  <span className={styles.memberHandle}>@{m.username}</span>
                </span>
                {count > 0 && <span className={styles.voterChips}>{count} {count === 1 ? "vote" : "votes"}</span>}
              </motion.label>
            );
          })}
        </div>
      </fieldset>
      <span className={styles.pollStatus} role="status">
        {myVote ? `Locked in: @${myVote}` : session?.memberToken ? "Pick a teammate before time runs out." : "Watching as guest."}
      </span>
    </div>
  );
}

function PartyAwardSlide({ slide, reduced, look }) {
  const Icon = TROPHY_ICONS[slide.award.trophy] ?? Trophy;
  return (
    <div className={styles.slideCard} style={{ "--award-accent": slide.award.accent }}>
      <div className={styles.trophyStage}>
        <motion.div
          className={styles.bigTrophy}
          aria-hidden="true"
          initial={reduced ? false : { scale: 0.2, rotate: -25, opacity: 0, y: 40 }}
          animate={reduced ? { opacity: 1 } : { scale: [0.2, 1.2, 1], rotate: [-25, 8, 0], opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }}
        >
          <Trophy size={84} />
          <span className={styles.trophyBadge}><Icon size={24} /></span>
        </motion.div>
        <motion.div
          className={styles.trophyCopy}
          initial={reduced ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : 0.5 }}
        >
          <p className={styles.kicker}>Trophy · {slide.award.badge}</p>
          <h2 className={styles.slideHeadline}><SlideHeadline id={slide.id} text={slide.award.title} {...look} /></h2>
          <p className={styles.awardee}>
            <img className={styles.avatar} src={slide.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
            <span>{slide.name} <span className={styles.memberHandle}>@{slide.username}</span></span>
          </p>
          <p className={styles.lead}>{slide.award.tagline}</p>
        </motion.div>
      </div>
      <div className={styles.totalsGrid}>
        {slide.highlights.map((item, idx) => (
          <motion.div
            key={item.label}
            className={styles.statTile}
            initial={reduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.4, delay: reduced ? 0 : 0.8 + idx * 0.08 }}
          >
            <strong className={styles.statValue}>{typeof item.value === "number" && !reduced
              ? <CountUp to={item.value} duration={0.65} separator="," />
              : item.value}</strong>
            <span className={styles.statLabel}>{item.label}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

async function downloadTrophy({ partyName, year, slide }) {
  renderAwardPoster({ partyName, year, slide, logo: await loadLogo() }, (blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slide.username}-party-trophy-${year}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function PartyFinaleSlide({ slide, slides, session, partyName, year, isHost, busy, onRestart, reduced, look }) {
  const awardSlides = slides.filter((s) => s.type === "party-award");
  const mine = awardSlides.find((s) => s.memberId === session?.memberId);
  return (
    <div className={styles.slideCard}>
      <p className={styles.kicker}>Wrapped Party Complete</p>
      <h2 className={styles.slideHeadline}><SlideHeadline id={slide.id} text="Squad Trophy Cabinet" {...look} chapter="projects" /></h2>
      {slide.oracleWinners?.length > 0 && (
        <p className={styles.lead}>
          Best Poll Oracle: {slide.oracleWinners.map((u) => `@${u}`).join(" & ")}
        </p>
      )}
      {mine && (
        <div className={styles.inviteRow}>
          <button type="button" className={styles.primaryBtn} onClick={() => downloadTrophy({ partyName, year, slide: mine })}>
            <Download size={18} aria-hidden="true" />
            <span>Download My Trophy</span>
          </button>
        </div>
      )}
      <ul className={styles.cabinet} aria-label="All party awards">
        {awardSlides.map((entry, idx) => (
          <motion.li
            key={entry.username}
            className={styles.cabinetCard}
            style={{ "--award-accent": entry.award.accent }}
            initial={reduced ? false : { opacity: 0, y: 24, rotate: idx % 2 ? 2 : -2 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : 0.3 + idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className={styles.cabinetIcon} aria-hidden="true"><Trophy size={20} /></span>
            <img className={styles.avatar} src={entry.avatarUrl} alt="" width="44" height="44" referrerPolicy="no-referrer" />
            <div className={styles.memberMeta}>
              <p className={styles.memberName}>{entry.award.title}</p>
              <p className={styles.memberHandle}>@{entry.username} · {entry.award.badge}</p>
            </div>
            <button
              type="button"
              className={styles.secondaryBtn}
              aria-label={`Download @${entry.username}'s trophy`}
              onClick={() => downloadTrophy({ partyName, year, slide: entry })}
            >
              <Download size={16} aria-hidden="true" />
            </button>
          </motion.li>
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
  const [loadingLabel, setLoadingLabel] = useState(null);
  const [optimisticVote, setOptimisticVote] = useState(null);
  const requestCtrl = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => () => requestCtrl.current?.abort(), []);

  useEffect(() => {
    if (initialCode) return;
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get("code") || params.get("party");
    if (codeParam) setJoinCode(codeParam.toUpperCase());
  }, [initialCode]);

  const cancelPending = useCallback(() => {
    requestCtrl.current?.abort();
    requestCtrl.current = null;
    setLoadingLabel(null);
    setBusy(false);
  }, []);

  const loadExisting = useCallback(async (code) => {
    if (!code) return;
    requestCtrl.current?.abort();
    const ctrl = new AbortController();
    requestCtrl.current = ctrl;
    setBusy(true);
    setLoadingLabel(`Opening party ${code.toUpperCase()}…`);
    const out = await getParty({ baseUrl: BASE_URL, code, signal: ctrl.signal });
    if (out.aborted) return;
    setBusy(false);
    setLoadingLabel(null);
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
        setOptimisticVote(null);
      },
      onError: () => {
        getParty({ baseUrl: BASE_URL, code: party.code }).then((res) => {
          if (res.ok) setParty(res.data.party);
        });
      },
    });
  }, [party?.code]);

  // If a phase is over and no update has arrived (dropped stream, late server timer), ask again; reading the party moves it on.
  useEffect(() => {
    if (!party?.phaseEndsAt || party.paused) return undefined;
    const wait = Math.max(0, Date.parse(party.phaseEndsAt) - Date.now()) + 1500;
    const id = setTimeout(() => {
      getParty({ baseUrl: BASE_URL, code: party.code }).then((res) => { if (res.ok) setParty(res.data.party); });
    }, wait);
    return () => clearTimeout(id);
  }, [party]);

  async function handleCreate(event) {
    event.preventDefault();
    const clean = hostName.trim().replace(/^@/, "");
    if (!clean || busy) return;
    requestCtrl.current?.abort();
    const ctrl = new AbortController();
    requestCtrl.current = ctrl;
    setBusy(true);
    setError(null);
    setLoadingLabel(`Creating party for @${clean}…`);
    const out = await createParty({
      baseUrl: BASE_URL,
      username: clean,
      partyName: partyTitle.trim() || undefined,
      signal: ctrl.signal,
    });
    if (out.aborted) return;
    setBusy(false);
    setLoadingLabel(null);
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
    const clean = joinName.trim().replace(/^@/, "");
    if (!targetCode || !clean || busy) return;
    requestCtrl.current?.abort();
    const ctrl = new AbortController();
    requestCtrl.current = ctrl;
    setBusy(true);
    setError(null);
    setLoadingLabel(`Joining party as @${clean}…`);
    const out = await joinParty({ baseUrl: BASE_URL, code: targetCode, username: clean, signal: ctrl.signal });
    if (out.aborted) return;
    setBusy(false);
    setLoadingLabel(null);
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
    if (!party || !session?.memberToken) return;
    setOptimisticVote({ slideId, targetUsername });
    const out = await voteParty({ baseUrl: BASE_URL, code: party.code, memberToken: session.memberToken, slideId, targetUsername });
    if (!out.ok) {
      setOptimisticVote(null);
      setError(out.error.message);
    } else {
      setParty(out.data.party);
    }
  }

  // Hooks before any early return, so the hook order never changes between renders.
  const surface = useRef(null);
  const activeIndex = party?.slideIndex ?? 0;
  const activeSlideId = party?.status === "playing" ? party.slides[activeIndex]?.id : undefined;
  const lobbyCode = party?.code;
  useGSAP(() => {
    if (!surface.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.from(surface.current, { y: 12, opacity: 0, duration: 0.32, ease: "power3.out" });
  }, { dependencies: [activeSlideId, lobbyCode, Boolean(loadingLabel)], revertOnUpdate: true });
  const { remainingSec, progressPct } = useReelClock(party?.phaseEndsAt, party?.phaseDurationMs, Boolean(party?.paused));

  if (loadingLabel) {
    return <PendingScreen title={loadingLabel} detail="Contacting the party server." onCancel={cancelPending} />;
  }

  if (party?.status === "playing") {
    const slide = party.slides[activeIndex] ?? party.slides[0];
    const [ground, ink, pop, flare, glow] = PALETTES[activeIndex % PALETTES.length];
    const chapter = chapterOf(slide, activeIndex);
    const look = { chapter, ink, pop, flare, reduced: Boolean(reduced) };
    const showConfetti = !reduced && (slide.type === "party-award" || (slide.type === "party-poll" && slide.revealed) || slide.type === "party-finale");
    const counter = `${String(activeIndex + 1).padStart(2, "0")} / ${String(party.slides.length).padStart(2, "0")}`;

    return (
      <ClickSpark sparkColor={pop} sparkSize={14} sparkRadius={28} sparkCount={8} duration={460} disabled={Boolean(reduced)}>
      <section className={styles.stageShell} style={{ "--ground": ground, "--ink": ink, "--pop": pop, "--flare": flare, "--glow": glow }} aria-label="Wrapped Party slideshow">
        <header className={styles.stageHeader}>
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
          <div className={styles.stageMeta}>
            <BrandMark />
            <h1 className={styles.stageTitle}>{party.name} · {party.code}</h1>
            <p className={styles.stageSub}>
              <span className="sr-only">Slide {activeIndex + 1} of {party.slides.length}</span>
              <span aria-hidden="true"><ShinyText key={activeIndex} text={counter} color={ink} shineColor={pop} trigger="view" speed={0.8} disabled={Boolean(reduced)} /></span>
            </p>
          </div>
          {error && <span className={styles.error} role="alert">{error}</span>}
        </header>

        <main className={styles.stageMain} aria-live="polite">
          <AnimatePresence initial={false} mode="sync">
            <ReelScene
              key={slide.id}
              variants={reduced ? undefined : REEL_VARIANTS}
              initial={reduced ? false : "enter"}
              animate={reduced ? undefined : "center"}
              exit={reduced ? undefined : "exit"}
              transition={reduced ? { duration: 0 } : { duration: 0.42, ease: ARRIVAL }}
              className={styles.scene}
              data-chapter={chapter}>
              <div className={styles.backdrop} aria-hidden="true">
                <WrappedSlideBackdrop chapter={chapter} slideId={slide.id} ground={ground} pop={pop} flare={flare}
                  reduced={Boolean(reduced)} feature={slide.type === "party-intro" || slide.type === "party-award"} />
              </div>
              <div className={styles.activeSlide}>
                {slide.type === "party-intro" && <PartyIntroSlide slide={slide} members={party.members} reduced={reduced} look={look} />}
                {slide.type === "party-rank" && <PartyRankSlide slide={slide} reduced={reduced} look={look} />}
                {slide.type === "party-poll" && (
                  <PartyPollSlide
                    slide={optimisticVote?.slideId === slide.id && session?.memberId
                      ? { ...slide, votes: { ...slide.votes, [session.memberId]: optimisticVote.targetUsername } }
                      : slide}
                    members={party.members}
                    session={session}
                    busy={busy}
                    remainingSec={remainingSec}
            progressPct={progressPct}
                    onVote={handleVote}
                    reduced={reduced}
                    look={look}
                  />
                )}
                {slide.type === "party-award" && <PartyAwardSlide slide={slide} reduced={reduced} look={look} />}
                {slide.type === "party-finale" && (
                  <PartyFinaleSlide
                    slide={slide}
                    slides={party.slides}
                    session={session}
                    partyName={party.name}
                    year={party.year}
                    isHost={isHost}
                    busy={busy}
                    onRestart={() => runHostAction(() => restartParty({ baseUrl: BASE_URL, code: party.code, hostToken: session.hostToken }))}
                    reduced={reduced}
                    look={look}
                  />
                )}
              </div>
            </ReelScene>
          </AnimatePresence>
          {showConfetti && (
            <div className={styles.wipe} aria-hidden="true">
              <Confetti key={`${slide.id}-${slide.revealed ?? "1"}`} colors={[pop, flare, glow, ink]} variant={slide.type === "party-finale" ? "both" : "burst"} delay={0.2} />
            </div>
          )}
        </main>
      </section>
      </ClickSpark>
    );
  }

  const inviteUrl = typeof window !== "undefined" && party ? `${window.location.origin}/party?code=${party.code}` : "";

  return (
    <div className={styles.partyPage}>
      <a className="wrap-skip" href="#party-main">Skip to party</a>
      <div className={styles.container}>
        <header className={styles.nav}>
          <a className={styles.wordmark} href="/">
            <Wordmark />
          </a>
          <a className={styles.navLink} href="/">Solo Wrap</a>
        </header>

        {!party ? (
          <main ref={surface} className={styles.hero} id="party-main" data-enter>
            <div className={styles.partyIntro}>
              <div>
                <p className={styles.kicker}>GitHub year in review · With friends</p>
                <h1 className={styles.title}>Wrapped <span className={styles.nowrap}><ShinyText text="Party" color="#d9f875" shineColor="#ffffff" speed={1.35} trigger="view" />.</span></h1>
                <p className={styles.lead}>Compare your 2026 GitHub stats, vote in 10-second polls, and see who takes home a trophy.</p>
              </div>
              <div className={styles.partyArt} aria-hidden="true">
                <GlareHover width="100%" borderRadius="var(--radius-card)" glareColor="var(--color-foil-ice)"
                  glareOpacity={.25} glareAngle={-32} variant="sheen">
                  <div className={styles.partyArtCanvas}>
                    <Aurora colorStops={["#d9f875", "#a1a2f7", "#ff785c"]} amplitude={0.85} blend={0.55} speed={0.55} intro={false} paused={Boolean(reduced)} />
                  </div>
                </GlareHover>
              </div>
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.entryGrid}>
              <section className={styles.panel} aria-labelledby="host-heading">
                <h2 id="host-heading"><Radio size={19} aria-hidden="true" /> Host a Party</h2>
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
                    Create Party <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </form>
              </section>

              <section className={styles.panel} aria-labelledby="join-heading">
                <h2 id="join-heading"><Users size={19} aria-hidden="true" /> Join with Code</h2>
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
          <main ref={surface} className={styles.hero} id="party-main">
            <div className={styles.lobbyHeader}>
              <div>
                <h1 className={styles.title}>{party.name}</h1>
                <p className={styles.lead}>
                  <Users size={16} aria-hidden="true" style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
                  {party.members.length} of {party.maxMembers} joined · {party.year} Edition
                </p>
              </div>
              <BorderGlow className={styles.lobbyCode} backgroundColor="#1f1f1f" borderRadius={16}
                glowColor="83 90 72" colors={["#d9f875", "#1ed760", "#a1a2f7"]} glowIntensity={0.5}>
                <div className={styles.codeBadge} aria-label={`Party code ${party.code}`}>
                  <span>{party.code}</span>
                </div>
              </BorderGlow>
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
