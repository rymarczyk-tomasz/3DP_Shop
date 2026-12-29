"use client";

import type { ComponentProps } from "react";
import { Button } from "./Button";

// The button of a form that checks a field when it loses focus. The field keeps the focus until the
// click: otherwise the message about it could move the button away from under the pointer, and the
// click would be lost.
export function SubmitButton(
  props: Omit<ComponentProps<typeof Button>, "type" | "onClick" | "onMouseDown">,
) {
  return <Button {...props} type="submit" onMouseDown={(event) => event.preventDefault()} />;
}
