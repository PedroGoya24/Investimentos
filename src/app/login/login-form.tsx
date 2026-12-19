"use client";
import { useActionState } from "react";
import { loginAction } from "../actions";
import { Button, Card, Field, Input } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <div style={{ width: "min(380px, 100%)" }}>
      <Card title="Caderno de aportes" subtitle="Uso pessoal. Entre com a senha definida em APP_PASSWORD.">
        <form action={action} style={{ display: "grid", gap: 16 }}>
          <input type="hidden" name="next" value={next} />
          <Field label="Senha" htmlFor="password" error={state?.error}>
            <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
          </Field>
          <Button variant="primary" type="submit" loading={pending}>Entrar</Button>
        </form>
      </Card>
    </div>
  );
}
