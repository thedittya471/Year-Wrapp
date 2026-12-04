const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v) => typeof v === "string" && v.length > 0;
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

export const PARTY_STATUSES = ["lobby", "playing"];
export const PARTY_SLIDE_TYPES = [
  "party-intro",
  "party-rank",
  "party-poll",
  "party-peak-months",
  "party-compare",
  "party-award",
  "party-finale",
];

export function validateParty(p) {
  const errors = [];
  if (!isObj(p)) return { ok: false, errors: ["party must be an object"] };
  if (!isStr(p.code)) errors.push("code required");
  if (!isStr(p.name)) errors.push("name required");
  if (!Number.isInteger(p.year)) errors.push("year must be an integer");
  if (!PARTY_STATUSES.includes(p.status)) errors.push("invalid status");
  if (!isCount(p.slideIndex)) errors.push("slideIndex must be a count");
  if (!isStr(p.hostMemberId)) errors.push("hostMemberId required");
  if (!isCount(p.maxMembers) || p.maxMembers < 1) errors.push("maxMembers must be positive");
  if (!Array.isArray(p.members) || !p.members.length) {
    errors.push("members must be a non-empty array");
  } else {
    const ids = new Set();
    for (const m of p.members) {
      if (!isObj(m) || !isStr(m.id) || !isStr(m.username) || !isStr(m.name) || !isStr(m.avatarUrl) || typeof m.isHost !== "boolean") {
        errors.push("invalid member");
      } else if (ids.has(m.id)) {
        errors.push(`duplicate member id: ${m.id}`);
      } else {
        ids.add(m.id);
      }
    }
    if (!ids.has(p.hostMemberId)) errors.push("hostMemberId must match a member");
  }
  if (p.status === "playing") {
    if (!Array.isArray(p.slides) || !p.slides.length) {
      errors.push("playing party requires slides");
    } else {
      if (p.slideIndex >= p.slides.length) errors.push("slideIndex out of range");
      for (const s of p.slides) {
        if (!isObj(s) || !isStr(s.id) || !PARTY_SLIDE_TYPES.includes(s.type) || !isStr(s.title)) {
          errors.push("invalid party slide");
        }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
