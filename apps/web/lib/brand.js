export const LOGO = "/devclub.png";

let logo;
// The logo for canvas images. Resolves to null when it can't load, so a card is never blocked by branding.
export function loadLogo() {
  logo ??= new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { logo = undefined; resolve(null); };
    image.src = LOGO;
  });
  return logo;
}

// Logo and name in the bottom-right corner of a 540 x 960 card.
export function drawBrand(ctx, image) {
  if (image) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(394, 890, 32, 32, 8);
    ctx.clip();
    ctx.drawImage(image, 394, 890, 32, 32);
    ctx.restore();
  }
  ctx.font = "800 17px system-ui";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("DevClub", 436, 912, 72);
}
