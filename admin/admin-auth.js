(function () {
  'use strict';

  const SIGN_IN_ERROR = 'Không thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại.';

  /** Use a dedicated Supabase browser client with persistSession and detectSessionInUrl disabled. */
  window.setupAdminAuth = function setupAdminAuth({ db, onAuthorized, onLocked = () => {} }) {
    const panel = document.getElementById('admin-panel');
    const form = document.getElementById('admin-auth-login-form');
    const usernameInput = document.getElementById('admin-auth-username');
    const passwordInput = document.getElementById('admin-auth-password');
    const submit = form.querySelector('button[type="submit"]');
    const status = document.getElementById('admin-auth-status');
    const signout = document.getElementById('admin-auth-signout');

    let generation = 0;
    let pendingRequest = null;
    let pendingSignOut = null;
    let signedInUserId = null;
    let authorization = null;

    function render() {
      const authorized = Boolean(authorization);
      form.hidden = authorized;
      panel.hidden = !authorized;
      panel.inert = !authorized;
      const busy = Boolean(pendingRequest || pendingSignOut);
      usernameInput.disabled = busy;
      passwordInput.disabled = busy;
      submit.disabled = busy;
    }

    async function signOut() {
      try {
        await db.auth.signOut({ scope: 'local' });
      } catch {
        // The page has already cleared access, even if Auth is unreachable.
      }
    }

    function reset(message = '') {
      if (pendingSignOut) return pendingSignOut;
      generation += 1;

      const previousAuthorization = authorization;
      // Any in-flight sign-in may still set a session. Sign out after it settles
      // and defer subsequent sign-ins until cleanup is complete.
      pendingSignOut = Promise.resolve(pendingRequest).then(signOut).finally(() => {
        pendingSignOut = null;
        render();
        usernameInput.focus();
        if (previousAuthorization) onLocked();
      });

      signedInUserId = null;
      authorization = null;
      passwordInput.value = '';
      status.textContent = message;
      render();
      previousAuthorization?.abort();
      return pendingSignOut;
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (authorization || pendingRequest || pendingSignOut) return;

      const username = usernameInput.value.trim();
      const password = passwordInput.value;
      passwordInput.value = '';
      if (!username || !password) {
        status.textContent = SIGN_IN_ERROR;
        return;
      }
      status.textContent = 'Đang đăng nhập…';

      const attempt = generation;
      pendingRequest = Promise.resolve().then(async () => {
        if (attempt !== generation) return;
        const { data, error } = await db.auth.signInWithPassword({ email: username, password });
        if (attempt !== generation) return;
        const userId = data?.user?.id;
        if (error || !data?.session || !userId) throw new Error('Sign-in failed');
        signedInUserId = userId;

        const access = await db.from('admin_users').select('user_id')
          .eq('user_id', userId).maybeSingle();
        if (attempt !== generation) return;
        if (access.error || access.data?.user_id !== userId) throw new Error('Admin access denied');

        authorization = new AbortController();
        const signal = authorization.signal;
        status.textContent = '';
        render();

        void Promise.resolve().then(() => {
          if (!signal.aborted) return onAuthorized({ userId, signal });
        }).catch(() => {
          if (!signal.aborted) void reset(SIGN_IN_ERROR);
        });
      }).catch(() => {
        if (attempt === generation) void reset(SIGN_IN_ERROR);
      }).finally(() => {
        pendingRequest = null;
        render();
      });
      render();
    });

    signout.addEventListener('click', () => { void reset('Đã đăng xuất.'); });
    db.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id;
      const changedUser = signedInUserId && nextUserId && nextUserId !== signedInUserId;
      if (changedUser || (event === 'SIGNED_OUT' && (pendingRequest || signedInUserId))) {
        void reset();
      }
    });

    render();
    return { reset: () => reset() };
  };
})();
