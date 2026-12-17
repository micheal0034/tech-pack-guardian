// Minimal stand-in for @forge/api: `route` becomes a plain string builder
// that URL-encodes interpolated values like the real one.
export const route = (strings, ...values) =>
  strings.reduce((acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), '');
export const assumeTrustedRoute = (s) => s;
const api = {
  asUser: () => {
    throw new Error('asUser should not be called in unit tests; inject a fake client');
  },
  asApp: () => {
    throw new Error('asApp should not be called in unit tests');
  },
};
export default api;
