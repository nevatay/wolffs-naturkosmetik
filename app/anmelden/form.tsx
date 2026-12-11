"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form className="panel" action={action}>
      <fieldset disabled={pending}>
        <div className="field">
          <label htmlFor="admin-password">Passphrase *</label>
          <input id="admin-password" name="password" type="password" autoComplete="current-password"
            required maxLength={256} aria-invalid={Boolean(state.error)}
            aria-describedby={state.error ? "login-error" : undefined} />
        </div>
        {state.error && <p id="login-error" className="error" role="alert">{state.error}</p>}
        <button>{pending ? "Anmeldung läuft …" : "Anmelden"}</button>
      </fieldset>
    </form>
  );
}
