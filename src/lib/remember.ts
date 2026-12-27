// "Запомнить меня": when it is off, the sign-in lasts only until the browser tab is closed.
const FORGET_KEY = 'flash:forget-on-close';
const ALIVE_KEY = 'flash:tab-alive';

type Stores = { local: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>; session: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> };

function browserStores(): Stores | null {
  try {
    return { local: window.localStorage, session: window.sessionStorage };
  } catch {
    return null;
  }
}

/** Call right after a successful sign-in. */
export function setRememberMe(remember: boolean, stores: Stores | null = browserStores()): void {
  if (!stores) return;
  try {
    if (remember) {
      stores.local.removeItem(FORGET_KEY);
      stores.session.removeItem(ALIVE_KEY);
    } else {
      stores.local.setItem(FORGET_KEY, '1');
      stores.session.setItem(ALIVE_KEY, '1');
    }
  } catch {
    // Storage is blocked: the sign-in simply stays remembered.
  }
}

/** True when the app opens in a new tab after a sign-in that was not to be remembered. */
export function shouldForgetSession(stores: Stores | null = browserStores()): boolean {
  if (!stores) return false;
  try {
    if (stores.local.getItem(FORGET_KEY) !== '1') return false;
    if (stores.session.getItem(ALIVE_KEY) === '1') return false;
    stores.local.removeItem(FORGET_KEY);
    return true;
  } catch {
    return false;
  }
}
