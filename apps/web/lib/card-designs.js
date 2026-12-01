const preferredCards = {
  opening: ["orbit", "aurora", "blueprint"],
  activity: ["heatmap", "signal", "terminal"],
  projects: ["blueprint", "summit", "field-notes"],
  languages: ["terminal", "blueprint", "signal"],
  crossing: ["signal", "ticket", "orbit"],
  milestone: ["ticket", "field-notes", "summit"],
  ending: ["medal", "aurora", "orbit"],
  base: ["field-notes", "aurora"],
  cadence: ["heatmap", "summit", "signal"],
  season: ["aurora", "signal", "heatmap"],
  launches: ["blueprint", "orbit", "ticket"],
  care: ["field-notes", "terminal", "signal"],
  achievements: ["medal", "aurora", "orbit"],
};

export const cardTypes = [...new Set(Object.values(preferredCards).flat())];

export const cardPalettes = {
  Fern: ["#e8efd6", "#162e20", "#285742", "#fba73d", "#60bd8c"],
  Canyon: ["#f7c09b", "#402319", "#6d2e16", "#f46241", "#ffd447"],
  Glacier: ["#dbf2f5", "#142d3c", "#205368", "#58b8ef", "#a6ea83"],
  Parchment: ["#f4ead1", "#362715", "#744217", "#ffad51", "#e77566"],
  Pine: ["#112d27", "#f2f3e3", "#d9f879", "#30b99e", "#d5fc73"],
  Midnight: ["#192942", "#eff6ff", "#a4e5ff", "#5988f0", "#46e2d3"],
  Ember: ["#3a2227", "#fff0e7", "#ffbe8b", "#fc6c62", "#ffbd55"],
  Mineral: ["#262e31", "#eef6f2", "#b3efd4", "#55cdbb", "#f9c965"],
};

function hash(value) {
  let result = 2166136261;
  for (const char of value) result = Math.imul(result ^ char.codePointAt(0), 16777619);
  return result >>> 0;
}

export function styleStory(slides, username, year) {
  const seed = `${username.toLowerCase()}:${year}`;
  const palettes = Object.keys(cardPalettes);
  const uses = Object.fromEntries(cardTypes.map((type) => [type, 0]));
  let previousPalette;
  let previousType;

  return slides.map((slide) => {
    const key = `${seed}:${slide.id}`;
    const minimum = Math.min(...Object.values(uses));
    const available = cardTypes.filter((type) => uses[type] === minimum && type !== previousType);
    const pool = available.length ? available : cardTypes.filter((type) => type !== previousType);
    const preferred = preferredCards[slide.chapter].filter((type) => pool.includes(type));
    const candidates = preferred.length ? preferred : pool;
    const type = candidates[hash(key) % candidates.length];
    uses[type]++;
    previousType = type;
    const colors = palettes.filter((name) => name !== previousPalette);
    const palette = colors[hash(`palette:${key}`) % colors.length];
    previousPalette = palette;
    return { ...slide, type, palette };
  });
}
