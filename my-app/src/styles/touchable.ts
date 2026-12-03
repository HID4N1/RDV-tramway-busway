import { scale } from './responsive';

export const createHitSlop = (size: number = 8) => {
  const v = Math.max(0, Math.round(scale(size)));
  return { top: v, bottom: v, left: v, right: v } as const;
};

export const hitSlopSm = createHitSlop(6);
export const hitSlopMd = createHitSlop(8);
export const hitSlopLg = createHitSlop(12);

export default { createHitSlop, hitSlopSm, hitSlopMd, hitSlopLg };






