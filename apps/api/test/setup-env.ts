import 'dotenv/config';

// The e2e suite authenticates many times; keep the limiter out of the way so
// failures mean real authorization problems, not rate limiting.
process.env.THROTTLE_AUTH_LIMIT = '1000';
process.env.THROTTLE_DEFAULT_LIMIT = '10000';
process.env.THROTTLE_REFRESH_LIMIT = '1000';
process.env.THROTTLE_RESET_LIMIT = '1000';
process.env.NODE_ENV = 'test';
