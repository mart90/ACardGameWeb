import { requestDecision } from '../flow';
import type { Ctx } from '../ops';
import { defOf, instance } from '../queries';
import type { FrameData, GameState } from '../state';
import type { InstanceId, PlayerId } from '../types';

interface ChooseBase {
  self: InstanceId;
  player: PlayerId;
  /** Content key for the prompt; defaults to "<cardId>.<then-name>". */
  prompt?: string;
  min: number;
  max: number;
  /** Handler key within the same card, e.g. "apply" → "<cardId>:apply". */
  then: string;
  revealed?: InstanceId[];
  data?: FrameData;
}

function handlerName(ctx: Ctx, self: InstanceId, then: string): string {
  return `${instance(ctx.s, self).defId}:${then}`;
}

/** Ask `player` to pick between min and max of `cards`. The handler gets data.self/data.player. */
export function chooseCards(ctx: Ctx, o: ChooseBase & { cards: InstanceId[] }): void {
  const resume = handlerName(ctx, o.self, o.then);
  requestDecision(ctx, {
    player: o.player,
    source: o.self,
    prompt: o.prompt ?? resume.replace(':', '.'),
    kind: 'cards',
    cards: o.cards,
    min: o.min,
    max: o.max,
    revealed: o.revealed ?? [],
    resume,
    data: { self: o.self, player: o.player, ...o.data },
  });
}

/** Ask `player` to pick between min and max of `options` (content keys). */
export function chooseOptions(ctx: Ctx, o: ChooseBase & { options: string[] }): void {
  const resume = handlerName(ctx, o.self, o.then);
  requestDecision(ctx, {
    player: o.player,
    source: o.self,
    prompt: o.prompt ?? resume.replace(':', '.'),
    kind: 'options',
    options: o.options,
    min: o.min,
    max: o.max,
    revealed: o.revealed ?? [],
    resume,
    data: { self: o.self, player: o.player, ...o.data },
  });
}

export const self = (data: FrameData): InstanceId => data.self as InstanceId;
export const who = (data: FrameData): PlayerId => data.player as PlayerId;

export function isType(s: GameState, iid: InstanceId, type: string): boolean {
  return defOf(s, iid).type === type;
}
