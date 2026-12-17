import {
  ACCOUNT_SESSION_UNAVAILABLE_MARKER,
  getErrorCode,
} from "@blinkdisk/utils/error";

export function isSessionUnavailable(error: unknown) {
  return getErrorCode(error) === ACCOUNT_SESSION_UNAVAILABLE_MARKER;
}

export function retryAccountQuery(failureCount: number, error: unknown) {
  return failureCount < 3 && !isSessionUnavailable(error);
}
