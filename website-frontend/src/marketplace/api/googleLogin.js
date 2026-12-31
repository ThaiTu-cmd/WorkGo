import axiosClient, { adoptAccessToken, getSessionGeneration, setAccessToken } from './axiosClient';
const KEY = 'workgo-google-login';
const opaque = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
/** @param {string} locale @param {string | null} [next] */
export async function beginGoogleLogin(locale, next = null) {
  setAccessToken(null);
  const verifier = opaque(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = opaque(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const response = await axiosClient.post('/identity/auth/google/start', { challenge, channel: 'WEB', locale });
  if (!response?.result?.flowId || !response.result.authorizationUrl?.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')) throw new Error('googleUnavailable');
  sessionStorage.setItem(KEY, JSON.stringify({ verifier, flowId: response.result.flowId, generation: getSessionGeneration(), at: Date.now(), next }));
  window.location.assign(response.result.authorizationUrl);
}
export async function completeGoogleLogin(search) {
  const params = new URLSearchParams(search);
  const pending = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  sessionStorage.removeItem(KEY);
  if (!pending || pending.flowId !== params.get('flowId') || pending.generation !== getSessionGeneration() || Date.now() - pending.at > 360000 || params.has('error')) throw new Error(params.get('error') || 'googleRejected');
  const result = await axiosClient.post('/identity/auth/google/exchange', { flowId: pending.flowId, ticket: params.get('ticket'), verifier: pending.verifier });
  if (!result?.result?.token || pending.generation !== getSessionGeneration()) throw new Error('googleRejected');
  adoptAccessToken(result.result.token);
  return pending.next || undefined;
}
