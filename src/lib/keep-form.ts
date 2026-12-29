import { startTransition, type FormEvent } from "react";

/**
 * React empties a form once its action has run, even when the action answers with an error.
 * Use next to `action` so people keep what they typed: <form action={action} onSubmit={keepForm(action)}>
 */
export function keepForm(action: (data: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const button = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, button);
    startTransition(() => action(data));
  };
}
