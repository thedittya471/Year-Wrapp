import { LOGO } from "../lib/brand.js";

export function BrandMark({ size = 24, alt = "DevClub" }) {
  return <img className="brand-mark" src={LOGO} alt={alt} width={size} height={size} />;
}

export function Wordmark() {
  return (
    <>
      <BrandMark size={32} alt="" />
      <span className="brand-name">GitHub Wrap<small>by DevClub</small></span>
    </>
  );
}
