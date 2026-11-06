/** Public pages. Env can override; these stay set so a store build never shows a missing-link placeholder. */
const PRIVACY_FALLBACK = 'https://partner.cafe-social.com/privacy';
const TERMS_FALLBACK = 'https://partner.cafe-social.com/terms';

/** Standard Apple EULA. No custom EULA is registered, so the subscription screen links here. */
export const APPLE_STANDARD_EULA_URL =
  'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export const PRIVACY_POLICY_URL =
  (process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL as string | undefined)?.trim() || PRIVACY_FALLBACK;

export const TERMS_OF_SERVICE_URL =
  (process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL as string | undefined)?.trim() || TERMS_FALLBACK;
