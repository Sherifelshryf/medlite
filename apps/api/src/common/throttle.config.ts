/**
 * Rate-limit settings in one place. Reading them from the environment lets the
 * e2e suite authenticate repeatedly without weakening the production defaults,
 * and keeps the controller decorators from drifting from the module config.
 */
const num = (value: string | undefined, fallback: number): number =>
  Number.isFinite(Number(value)) && value !== undefined ? Number(value) : fallback;

export const throttleLimits = {
  default: () => num(process.env.THROTTLE_DEFAULT_LIMIT, 120),
  /** Login attempts per minute per IP. */
  login: () => num(process.env.THROTTLE_AUTH_LIMIT, 5),
  /** Token refreshes per minute per IP. */
  refresh: () => num(process.env.THROTTLE_REFRESH_LIMIT, 20),
  /** Password-reset requests per five minutes per IP. */
  passwordReset: () => num(process.env.THROTTLE_RESET_LIMIT, 3),
};
