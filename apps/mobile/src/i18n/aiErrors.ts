import type { TranslationKey } from './zh-CN';

export function aiErrorKey(code: string): TranslationKey {
  switch (code) {
    case 'AI_NOT_CONFIGURED':
      return 'aiError.configMissing';
    case 'CONFIG_MISSING':
      return 'aiError.backgroundNotReady';
    case 'NETWORK_UNAVAILABLE':
      return 'aiError.networkUnavailable';
    case 'RATE_LIMITED':
      return 'aiError.rateLimited';
    case 'AI_UNAVAILABLE':
      return 'aiError.unavailable';
    case 'REFERENCE_LOGIN_REQUIRED':
      return 'aiError.referenceLoginRequired';
    case 'REFERENCE_UNAVAILABLE':
      return 'aiError.referenceUnavailable';
    case 'INVALID_RESPONSE':
      return 'aiError.invalidResponse';
    case 'INVALID_REQUEST':
      return 'aiError.invalidRequest';
    case 'STYLE_INPUT_TOO_LARGE':
      return 'aiError.styleInputTooLarge';
    case 'INVALID_STYLE_RESPONSE':
      return 'aiError.styleResponseTooLong';
    default:
      return 'aiError.requestFailed';
  }
}
