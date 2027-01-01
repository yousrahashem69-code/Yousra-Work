import { supabase } from './supabase.js';
import { $ } from './constants.js';

/* ============================================================
   SIGN-IN SCREEN
   ============================================================ */
let mode = 'in';   // 'in' = sign in, 'up' = create account

export function showView(view){ document.body.dataset.view = view; }   // loading | auth | app

function message(text, kind = 'error'){
  const el = $('#authMessage');
  el.textContent = text;
  el.dataset.kind = kind;
  el.hidden = !text;
}

function setMode(next){
  mode = next;
  const up = mode === 'up';
  $('#authTitle').textContent  = up ? 'Create your account' : 'Sign in to Flowlane';
  $('#authSubmit').textContent = up ? 'Create account' : 'Sign in';
  $('#authSwitchText').textContent = up ? 'Already have an account?' : 'New here?';
  $('#authSwitch').textContent = up ? 'Sign in' : 'Create an account';
  $('#authHint').hidden = !up;
  $('#authPassword').autocomplete = up ? 'new-password' : 'current-password';
  message('');
}

function explain(error){
  switch (error.code){
    case 'invalid_credentials':  return 'That email and password do not match an account.';
    case 'email_not_confirmed':  return 'Confirm your email first: open the link we sent you, then sign in.';
    case 'user_already_exists':
    case 'email_exists':         return 'There is already an account for this email. Sign in instead.';
    case 'weak_password':        return 'Choose a stronger password: ' + error.message;
    case 'email_address_not_authorized': return 'This Supabase project cannot send email to that address yet.';
    case 'over_email_send_rate_limit':   return 'Too many emails were sent recently. Try again in an hour.';
  }
  if (error.name === 'AuthRetryableFetchError') return 'Could not reach the server. Check your connection and try again.';
  return error.message;
}

/** Calls onSignedIn(user) after a successful sign-in. */
export function wireAuth(onSignedIn){
  $('#authSwitch').onclick = () => setMode(mode === 'in' ? 'up' : 'in');
  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#authEmail').value.trim(), password = $('#authPassword').value;
    const btn = $('#authSubmit');
    btn.disabled = true;
    message('');
    try {
      const { data, error } = mode === 'up'
        ? await supabase.auth.signUp({ email, password, options:{ emailRedirectTo: location.origin + location.pathname } })
        : await supabase.auth.signInWithPassword({ email, password });
      if (error) return message(explain(error));
      $('#authPassword').value = '';
      if (data.session) return await onSignedIn(data.user);
      setMode('in');
      message('Check your email and open the confirmation link, then come back here and sign in.', 'info');
    } finally {
      btn.disabled = false;
    }
  });
}
