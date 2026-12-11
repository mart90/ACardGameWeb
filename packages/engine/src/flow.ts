import { getAbility, getCardHandler } from './abilities/registry';
import type { Choice, Handler, TriggerHook } from './abilities/types';
import {
  afterResolution,
  cleanupCombat,
  removeDeadCreatures,
  resolveCombat,
  resolveLanes,
} from './combat';
import type { Ctx } from './ops';
import { emit } from './ops';
import { afterPlay } from './play';
import { activeSources, instance, isActive, isFinished } from './queries';
import type { Decision, Frame, FrameData, FrameValue } from './state';
import type { InstanceId, PlayerId } from './types';

/*
 * Resolution framework.
 *
 * Work that has to wait (for a decision, or for other effects to finish first) is pushed as a
 * Frame on `state.pending.stack`. Frames are plain data naming a registered handler, so a game
 * paused mid-effect can be serialized, sent to the server, and resumed.
 *
 * After every action the reducer calls `drain`, which pops and runs frames until the stack is
 * empty or a decision is pending. A `decide` action resumes the decision's handler, then drains.
 */

export const NO_CHOICE: Choice = { cards: [], options: [] };

export function pushFrame(ctx: Ctx, handler: string, data: FrameData = {}): void {
  ctx.s.pending.stack.push({ handler, data });
}

export interface DecisionRequest {
  player: PlayerId;
  source: InstanceId;
  prompt: string;
  kind: 'cards' | 'options';
  cards?: InstanceId[];
  options?: string[];
  min: number;
  max: number;
  /** Cards shown to the deciding player only. */
  revealed?: InstanceId[];
  /** Handler to run with the choice. */
  resume: string;
  data?: FrameData;
}

/**
 * Asks a player to choose. `min` and `max` are clamped to what's available. If there is nothing
 * to choose (and nothing to look at), the handler runs straight away with an empty choice.
 * If another decision is already pending, the request is queued until that one is answered.
 */
export function requestDecision(ctx: Ctx, req: DecisionRequest): void {
  const cards = req.cards ?? [];
  const options = req.options ?? [];
  const revealed = req.revealed ?? [];
  const available = req.kind === 'cards' ? cards.length : options.length;
  const max = Math.min(req.max, available);
  const min = Math.min(req.min, max);
  const resume: Frame = { handler: req.resume, data: req.data ?? {} };

  if (max === 0 && revealed.length === 0) {
    runHandler(ctx, resume, NO_CHOICE);
    return;
  }
  if (ctx.s.pending.decision) {
    pushFrame(ctx, 'core:request', { request: req as unknown as FrameValue });
    return;
  }

  // A reveal of someone's cards (Spy, Scout, Plunder). Shop pile cards (Market) belong to nobody:
  // the decision shows them to the decider, and there's no hand knowledge to update.
  const owner = revealed.length > 0 ? instance(ctx.s, revealed[0]!).owner : null;
  if (owner !== null) {
    emit(ctx, {
      type: 'cardsRevealed',
      to: req.player,
      owner,
      count: revealed.length,
      iids: [...revealed],
    });
  }
  const decision: Decision = {
    id: ctx.s.seq++,
    player: req.player,
    source: req.source,
    prompt: req.prompt,
    kind: req.kind,
    cards,
    options,
    min,
    max,
    revealed,
    resume,
  };
  ctx.s.pending.decision = decision;
  emit(ctx, {
    type: 'decisionRequested',
    player: req.player,
    source: req.source,
    prompt: req.prompt,
  });
}

export function resolveDecision(ctx: Ctx, choice: Choice): void {
  const decision = ctx.s.pending.decision!;
  ctx.s.pending.decision = null;
  runHandler(ctx, decision.resume, choice);
}

function runHandler(ctx: Ctx, frame: Frame, choice: Choice): void {
  const handler = CORE_HANDLERS[frame.handler] ?? getCardHandler(frame.handler);
  handler(ctx, frame.data, choice);
}

/** Runs queued work until done, a decision is needed, or the game ends. */
export function drain(ctx: Ctx): void {
  const pending = ctx.s.pending;
  for (;;) {
    if (isFinished(ctx.s)) {
      pending.stack = [];
      pending.decision = null;
      return;
    }
    if (pending.decision) return;
    const frame = pending.stack.pop();
    if (!frame) break;
    runHandler(ctx, frame, NO_CHOICE);
  }
  if (ctx.s.combat) removeDeadCreatures(ctx);
}

/**
 * Queues a trigger for every active card that has this hook. Pushed oldest first, so the card
 * that entered play last resolves first (rulebook 4.6).
 */
export function fire(ctx: Ctx, hook: TriggerHook, args: FrameValue[] = []): void {
  for (const source of activeSources(ctx.s)) {
    if (getAbility(instance(ctx.s, source).defId)?.[hook]) {
      pushFrame(ctx, 'core:trigger', { source, hook, args });
    }
  }
}

const CORE_HANDLERS: Record<string, Handler> = {
  'core:trigger': (ctx, data) => {
    const source = data.source as InstanceId;
    // The source may have left play since the trigger was queued.
    if (!isActive(ctx.s, source)) return;
    const ability = getAbility(instance(ctx.s, source).defId)!;
    const args = data.args as never[];
    const hook = ability[data.hook as TriggerHook] as (...a: unknown[]) => void;
    hook.call(ability, ctx, source, ...args);
  },
  'core:request': (ctx, data) => {
    requestDecision(ctx, data.request as unknown as DecisionRequest);
  },
  'core:afterPlay': (ctx, data) => afterPlay(ctx, data.player as PlayerId),
  'core:resolveCombat': (ctx) => resolveCombat(ctx),
  'core:resolveLanes': (ctx) => resolveLanes(ctx),
  'core:afterResolution': (ctx, data) => afterResolution(ctx, data.damage as number),
  'core:cleanupCombat': (ctx, data) => cleanupCombat(ctx, data.damage as number),
};
