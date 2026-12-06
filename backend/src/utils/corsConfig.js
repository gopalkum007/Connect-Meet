const DEFAULT_ALLOWED_ORIGINS = [
    "https://connect-meet-wk21.onrender.com",
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173"
];

const LOCAL_OR_LAN_ORIGIN_REGEX =
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

/**
 * Checks whether an incoming request origin is permitted for Express & Socket.IO CORS.
 */
export function isOriginAllowed(origin) {
    if (!origin) return true;

    const envAllowedOrigins = (process.env.CORS_ORIGIN || "")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);

    const allowedOriginsSet = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envAllowedOrigins]);

    if (allowedOriginsSet.has("*") || allowedOriginsSet.has(origin)) {
        return true;
    }

    return LOCAL_OR_LAN_ORIGIN_REGEX.test(origin);
}
