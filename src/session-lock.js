// Tabs on the same origin share cookies. Let one tab finish changing them before the next starts.
export function changeBrowserSession(action) {
  const locks=globalThis.navigator?.locks;
  return locks?locks.request('coinoy-session',action):action();
}
