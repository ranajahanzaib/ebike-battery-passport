import { cva } from "class-variance-authority";
import * as React from "react";
import { twMerge } from "tailwind-merge";
const buttonVariants = cva("", {
  variants: { variant: { default: "primary", secondary: "" } },
  defaultVariants: { variant: "default" },
});
export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "default" | "secondary";
  }
>(({ className, variant, ...props }, ref) => (
  <button
    ref={ref}
    className={twMerge(buttonVariants({ variant }), className)}
    {...props}
  />
));
Button.displayName = "Button";
