import axios from 'axios';
import { API_BASE_URL } from '../config/api.config.js';
import { getAccessToken } from './tokens.js';
import { refreshTokens } from './refresh.js';
import { apiEvents, API_EVENTS } from './apiEvents.js';

/**
 * Tracks whether the server was previously unreachable
 * Used to only emit SERVER_RECOVERED when transitioning from unreachable → reachable
 */
let wasServerUnreachable = false;

/**
 * Axios instance with default configuration
 * Includes automatic token injection and refresh logic
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-Client-Type': 'mobile', // Identify as mobile client
  },
});

// Request interceptor to add access token to headers
apiClient.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh and server errors
apiClient.interceptors.response.use(
  (response) => {
    // Only emit recovery event if server was previously unreachable
    if (wasServerUnreachable) {
      wasServerUnreachable = false;
      apiEvents.emit(API_EVENTS.SERVER_RECOVERED);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Check for network error (no response) or 5xx server error
    const isNetworkError = !error.response;
    const isServerError = error.response?.status >= 500 && error.response?.status < 600;

    if (isNetworkError || isServerError) {
      wasServerUnreachable = true;
      // Only emit SERVER_ERROR if not a silent background request
      // Silent requests (like periodic sync) shouldn't show the banner repeatedly - only the first one should trigger it
      if (!originalRequest?.silent) {
        apiEvents.emit(API_EVENTS.SERVER_ERROR, {
          isNetworkError,
          status: error.response?.status,
          message: isNetworkError 
            ? 'Unable to reach the server' 
            : `Server error: ${error.response?.status}`,
        });
      }
    }

    // If error is 401 or 403 and we haven't retried yet
    if (
      (error.response?.status === 401 || error.response?.status === 403) &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      try {
        const newAccessToken = await refreshTokens();

        if (newAccessToken) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return apiClient(originalRequest);
        }
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
