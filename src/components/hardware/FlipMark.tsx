"use client";
/**
 * <FlipMark>: a hardware card (or ring) that turns over to show what the award is for.
 *
 * With a mouse it turns on hover; on a phone a tap turns it and another tap turns it back; Enter or Space do the
 * same from the keyboard. Visitors who ask for reduced motion get an instant swap instead of a spin.
 * The back is drawn in the same shape as the front (card or ring) and holds the award's name and rule.
 */
import { useState, type KeyboardEvent } from "react";
import { HardwareMark, type HardwareMarkProps } from "./HardwareMark";
import { viewBoxOf } from "./hardware-styles";

export type FlipMarkProps = HardwareMarkProps & { back: { title: string; rule: string } };

export function FlipMark({ back, ...mark }: FlipMarkProps) {
  const [flipped, setFlipped] = useState(false);
  const vb = viewBoxOf(mark.style);
  const height = Math.round((mark.width * vb[3]) / vb[2]);
  const ring = mark.style === "rings";
  const toggle = () => setFlipped((f) => !f);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  };
  return (
    <div
      className={`flip${flipped ? " flipped" : ""}${ring ? " ring" : ""}`}
      style={{ width: mark.width, height }}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      aria-label={`${back.title}: ${flipped ? "show the trophy" : "show what it's for"}`}
      onClick={toggle}
      onKeyDown={onKey}
    >
      <div className="flip-in">
        <div className="flip-face flip-front" aria-hidden={flipped}>
          <HardwareMark {...mark} />
        </div>
        <div className="flip-face flip-back" aria-hidden={!flipped}>
          <b>{back.title}</b>
          <span>{back.rule}</span>
        </div>
      </div>
    </div>
  );
}

export default FlipMark;
