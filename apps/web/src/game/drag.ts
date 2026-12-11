import type { Action, InstanceId } from '@acg/engine';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Helpers } from './hooks';
import { useGame } from './store';

type PlayAction = Extract<Action, { type: 'playCard' }>;

/** How far (px) the pointer must move before a press on a card becomes a drag. */
const DRAG_START_PX = 8;
/** How long a dropped card waits at the drop point for the game to move it. */
const DROP_WAIT_MS = 1500;
/** How long a picked-up card takes to centre itself on the pointer. */
export const SNAP_MS = 120;
/** How long a card takes to slide back into the hand. */
export const RETURN_MS = 260;

export interface CardDrag {
  iid: InstanceId;
  /** Offset from where the card rests, in the card's own (unscaled) pixels. */
  dx: number;
  dy: number;
  /** Sideways tilt from the pointer's speed, in degrees. */
  tilt: number;
  /**
   * dragging: follows the pointer. dropped: played, waiting at the drop point so the card flies
   * on from there. returning: sliding back into the hand.
   */
  phase: 'dragging' | 'dropped' | 'returning';
  /** Releasing here would play the card. */
  valid: boolean;
  /** Just picked up: the card eases onto the pointer instead of jumping there. */
  snap?: boolean;
}

/** Battlefield cards a dragged card can be played on carry this attribute (their instance id). */
export const DROP_TARGET_ATTR = 'data-drop-target';

/**
 * The play a card dropped at (x, y) makes, if any: onto a target under the pointer, or (for cards
 * that need none) anywhere above your own area.
 */
function dropPlay(plays: PlayAction[], x: number, y: number, playLine: number): PlayAction | null {
  const target = document
    .elementsFromPoint(x, y)
    .find((el) => el.hasAttribute(DROP_TARGET_ATTR))
    ?.getAttribute(DROP_TARGET_ATTR);
  if (target != null) {
    const play = plays.find((p) => p.target === Number(target));
    if (play) return play;
  }
  const free = plays.find((p) => p.target === undefined);
  return free && y < playLine ? free : null;
}

/** Swallows the click a browser sends after a drag ends on the element it started on. */
function suppressNextClick() {
  const stop = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

/**
 * Dragging cards from your hand to play them. A press that moves becomes a drag; a press that
 * doesn't is still a click (click to play stays). Cards that need a target select themselves while
 * dragged, so the battlefield highlights targets and previews lanes as for a click-selected card.
 *
 * The card itself moves (not a copy), so when the play lands, the card's shared layout animation
 * starts from the drop point. While held, it moves inside the element Motion tracks (see GameCard's
 * dragStyle); only once dropped does it move that element, so the flight starts where it was let go.
 */
export function useHandDrag(
  h: Helpers,
  /** Your area: a card that needs no target plays when dropped above its top edge. */
  area: React.RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const [state, setDrag] = useState<CardDrag | null>(null);
  const select = useGame((s) => s.select);
  const dispatch = useGame((s) => s.dispatch);
  const version = useGame((s) => s.version);
  const cleanup = useRef<(() => void) | null>(null);
  const hand = h.view.players[h.me].hand ?? [];
  // A dropped card that the game has moved out of the hand is done with.
  const drag = state?.phase === 'dropped' && !hand.includes(state.iid) ? null : state;

  const slideBack = (from: CardDrag) => {
    // A dropped card sits on the element Motion tracks: releasing it lets Motion animate it home.
    if (from.phase === 'dropped') return setDrag(null);
    setDrag({ ...from, dx: 0, dy: 0, tilt: 0, phase: 'returning', valid: false });
    setTimeout(
      () => setDrag((d) => (d?.phase === 'returning' && d.iid === from.iid ? null : d)),
      RETURN_MS,
    );
  };

  // A dropped card waits for the game to move it. If it's still in the hand after the next update
  // (the move was refused) or after a while, it slides back.
  const droppedAt = useRef(version);
  useEffect(() => {
    if (drag?.phase !== 'dropped') return;
    const refused = version !== droppedAt.current;
    const timer = setTimeout(() => slideBack(drag), refused ? 0 : DROP_WAIT_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.phase, version]);

  useEffect(() => () => cleanup.current?.(), []);

  const onPointerDown = (iid: InstanceId, e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || e.button !== 0 || drag !== null) return;
    const plays = h.playsOf(iid);
    if (plays.length === 0) return;
    const needsTarget = plays.every((p) => p.target !== undefined);
    // Touch presses capture the pointer; release it so targets under the finger see it.
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const el = e.currentTarget;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let started = false;
    let startedAt = 0;
    let tilt = 0;
    let last = { x: x0, t: performance.now() };
    let settle: ReturnType<typeof setTimeout> | undefined;
    let current: CardDrag | null = null;

    const update = (x: number, y: number) => {
      const playLine = area.current?.getBoundingClientRect().top ?? 0;
      // The card centres on the pointer. Measured from where the card rests now (the hand raises
      // it as it's picked up); the hand scales a raised card up, and the offset applies inside
      // that scale.
      const rest = el.getBoundingClientRect();
      const scale = Number.parseFloat(getComputedStyle(el.parentElement ?? el).scale) || 1;
      current = {
        iid,
        dx: (x - (rest.left + rest.width / 2)) / scale,
        dy: (y - (rest.top + rest.height / 2)) / scale,
        tilt,
        phase: 'dragging',
        valid: dropPlay(plays, x, y, playLine) !== null,
        snap: performance.now() - startedAt < SNAP_MS,
      };
      setDrag(current);
    };

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      // The button came up without a pointerup reaching us (e.g. released outside the window).
      if (ev.pointerType === 'mouse' && ev.buttons === 0) return end(null);
      if (!started) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_START_PX) return;
        started = true;
        startedAt = performance.now();
        if (needsTarget) select(iid);
      }
      // Tilt toward the direction of travel, easing back once the pointer rests.
      const now = performance.now();
      const speed = (ev.clientX - last.x) / Math.max(1, now - last.t);
      last = { x: ev.clientX, t: now };
      tilt = Math.max(-12, Math.min(12, tilt * 0.6 + speed * 6 * 0.4));
      clearTimeout(settle);
      settle = setTimeout(() => {
        tilt = 0;
        if (current?.phase === 'dragging') setDrag((current = { ...current, tilt: 0 }));
      }, 90);
      update(ev.clientX, ev.clientY);
    };

    const end = (ev: PointerEvent | null) => {
      cleanup.current?.();
      if (!started || !current) return;
      suppressNextClick();
      const playLine = area.current?.getBoundingClientRect().top ?? 0;
      const play = ev ? dropPlay(plays, ev.clientX, ev.clientY, playLine) : null;
      if (play) {
        droppedAt.current = useGame.getState().version;
        // Put the card down at the drop point first (outside the element Motion tracks, and without
        // animating) and give Motion a couple of frames to record it there: then, when the play
        // moves the card, it flies on from the drop point.
        setDrag({ ...current, tilt: 0, phase: 'dropped', valid: true });
        requestAnimationFrame(() => requestAnimationFrame(() => dispatch(play)));
      } else {
        if (needsTarget) select(null);
        slideBack(current);
      }
    };
    const up = (ev: PointerEvent) => ev.pointerId === e.pointerId && end(ev);
    const cancel = (ev: PointerEvent) => ev.pointerId === e.pointerId && end(null);
    const blur = () => end(null);
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !started) return;
      ev.stopPropagation();
      end(null);
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, { capture: true });
    window.addEventListener('blur', blur);
    cleanup.current = () => {
      clearTimeout(settle);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, { capture: true });
      window.removeEventListener('blur', blur);
      cleanup.current = null;
    };
  };

  return { drag, onPointerDown };
}
