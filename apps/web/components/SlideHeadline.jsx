"use client";

import BlurText from "./reactbits/BlurText.jsx";
import FoldText from "./reactbits/FoldText.jsx";
import GradientText from "./reactbits/GradientText.jsx";
import ShinyText from "./reactbits/ShinyText.jsx";
import SplitText from "./reactbits/SplitText.jsx";

// Each chapter gets its own headline entrance; shared by the solo wrap and the party reel.
export default function SlideHeadline({ id, chapter, text, ink, pop, flare, reduced }) {
  if (reduced) return text;
  if (chapter === "activity" || chapter === "cadence" || chapter === "season") {
    return <SplitText key={id} text={text} splitType="words" effect="rise" trigger="mount" delay={30} duration={0.55} textAlign="inherit" tag="span" />;
  }
  if (chapter === "projects" || chapter === "launches") {
    return <GradientText key={id} colors={[ink, pop, flare]} animationSpeed={6}>{text}</GradientText>;
  }
  if (chapter === "languages" || chapter === "crossing") {
    return <ShinyText key={id} text={text} color={ink} shineColor={pop} speed={1.4} trigger="view" />;
  }
  if (chapter === "milestone" || chapter === "care" || chapter === "achievements") {
    return <FoldText key={id} text={text} fontSize="inherit" splitBy="word" trigger="mount" duration={0.48} stagger={0.04} />;
  }
  return <BlurText key={id} text={text} animateBy="words" direction="bottom" effect="blur" trigger="load" delay={25} stepDuration={0.2} />;
}
