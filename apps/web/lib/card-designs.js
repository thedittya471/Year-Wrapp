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
  Acid: ["#191a18", "#ffffff", "#d9f875", "#ff785c", "#71e6d8"],
  Thermal: ["#1b1819", "#ffffff", "#ff928b", "#ff785c", "#a1a2f7"],
  Periwinkle: ["#18181d", "#ffffff", "#a1a2f7", "#d9f875", "#ffb3b7"],
  Volt: ["#171b18", "#ffffff", "#1ed760", "#d9f875", "#71e6d8"],
  Iridescent: ["#1a191c", "#ffffff", "#f5ce6b", "#b6d0f2", "#6f9438"],
  Coral: ["#1c1817", "#ffffff", "#ff785c", "#d9f875", "#a1a2f7"],
  Aqua: ["#171b1c", "#ffffff", "#71e6d8", "#a1a2f7", "#ff785c"],
  Rose: ["#1b181b", "#ffffff", "#ffb3b7", "#a1a2f7", "#d9f875"],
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
