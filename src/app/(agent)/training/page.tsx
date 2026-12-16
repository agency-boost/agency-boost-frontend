'use client';

import { TrainingLanding } from '@/components/training/training-catalog';

/**
 * `/training` (P18.2-T1 AC-4): replaced by the office's first category, as the prototype opens on its
 * first tab (the agent-app prototype at `:7872`); the empty state when the office offers none.
 */
export default function TrainingPage() {
  return <TrainingLanding />;
}
