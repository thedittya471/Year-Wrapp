"use client";

import { useRef, useState } from "react";
import { canvasToBlob, cardData, downloadName, renderCard } from "../lib/render-card.js";
import styles from "./ShareCard.module.css";

export default function ShareCard({ wrap }) {
  const [selected, setSelected] = useState(wrap.defaultCardId);
  const [status, setStatus] = useState("idle"); // idle | working | error | done
  const blobs = useRef(new Map()); // cardId -> PNG blob, so downloading again needs no re-render and no API call

  const data = cardData(wrap, selected);
  if (wrap.cards.length === 0 || !data) {
    return <p className={styles.none}>This recap doesn’t have a share card, so there is nothing to download.</p>;
  }

  async function download() {
    setStatus("working");
    try {
      let blob = blobs.current.get(selected);
      if (!blob) {
        const canvas = document.createElement("canvas");
        await renderCard(canvas, data);
        blob = await canvasToBlob(canvas);
        blobs.current.set(selected, blob);
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName(data);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className={styles.share}>
      {wrap.cards.length > 1 && (
        <fieldset className={styles.choices}>
          <legend>Choose your ending</legend>
          {wrap.cards.map((c) => (
            <label key={c.id}>
              <input type="radio" name="card" value={c.id} checked={selected === c.id} onChange={() => { setSelected(c.id); setStatus("idle"); }} />
              {c.title}
            </label>
          ))}
        </fieldset>
      )}

      <div className={styles.preview} data-testid="card-preview">
        <span className={styles.year}>GITHUB WRAP {data.year}</span>
        <span className={styles.handle}>{data.handle}</span>
        <h3 className={styles.title}>{data.title}</h3>
        <p className={styles.proof}>{data.proof}</p>
        <span className={styles.label}>{data.label}</span>
      </div>

      <button type="button" onClick={download} disabled={status === "working"}>
        {status === "working" ? "Preparing…" : status === "error" ? "Retry download" : "Download PNG"}
      </button>
      <p role="status" className={styles.status}>
        {status === "error" && "We couldn’t create the image. Please try again."}
        {status === "done" && "Downloaded."}
      </p>
    </div>
  );
}
