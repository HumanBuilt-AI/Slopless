// Slopless cannot start a reviewer or prove that one began fresh. The agent has to do both, so
// every label says who looked.
export const levels = {
  self: 'self-reviewed',
  second: 'second opinion',
  measured: 'measured',
} as const
