const getRequiredEnv = (key) => {
  const value = process.env[key];
  if (!value || typeof value !== 'string' || !value.trim()) {
    throw new Error(
      `Missing required environment variable: ${key}. Please configure it in server/.env.`
    );
  }
  return value.trim();
};

const getAllowedOrigins = () => {
  const origins = new Set();

  if (process.env.CORS_ORIGINS) {
    process.env.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
      .forEach((origin) => origins.add(origin));
  }

  if (process.env.CLIENT_URL) {
    process.env.CLIENT_URL.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
      .forEach((origin) => origins.add(origin));
  }

  // Safe local development defaults when no origin env vars are provided
  if (origins.size === 0 && process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }

  return Array.from(origins);
};

module.exports = {
  getRequiredEnv,
  getAllowedOrigins,
};
