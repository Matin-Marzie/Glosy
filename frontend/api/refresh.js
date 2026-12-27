import axios from 'axios';
import { API_BASE_URL } from '../config/api.config.js';
import { getRefreshToken, setAccessToken, storeRefreshToken } from './tokens.js';
import { apiEvents, API_EVENTS } from './apiEvents.js';

// The refresh under way, or null
let refreshInFlight = null;

/**
 * Whether the server definitively rejected the refresh token (invalid, reused
 * or expired). Any other failure (offline, 5xx, rate limited) says nothing
 * about the token, so the session may still be fine.
 */
export const isRefreshTokenRejected = (error) =>
  error.response?.status === 401 || error.response?.status === 403;

const requestNewTokens = async () => {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  try {
    // Send refresh token in request body (not cookies)
    const response = await axios.post(
      `${API_BASE_URL}/refresh`,
      { refreshToken },
      { headers: { 'Content-Type': 'application/json' } }
    );

    // TO DO: remove the extra data wrapper in the backend's refresh response
    const tokens = response.data?.data;
    if (!tokens?.accessToken) return null;

    setAccessToken(tokens.accessToken);
    if (tokens.refreshToken) await storeRefreshToken(tokens.refreshToken);
    return tokens.accessToken;
  } catch (error) {
    if (isRefreshTokenRejected(error)) apiEvents.emit(API_EVENTS.AUTH_SESSION_EXPIRED);
    throw error;
  }
};

/**
 * Get a new access token, rotating the refresh token.
 *
 * Every refresh must go through here. A refresh token works only once: sending
 * it twice looks like theft to the backend, which then ends the session. So
 * callers that need a refresh at the same time (at app start: initApp, the sync
 * of offline changes and the streak) all share a single request.
 *
 * @returns {Promise<string|null>} - New access token, or null without a refresh token
 */
export const refreshTokens = () => {
  if (!refreshInFlight) {
    refreshInFlight = requestNewTokens().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
};
