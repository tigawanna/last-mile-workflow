"use client";

import { useSelector } from "@tanstack/react-form";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFieldContext, useFormContext } from "@/lib/form-context";

type FieldWrapperProps = {
  label: string;
  required?: boolean;
  description?: string;
};

function useVisibleErrors() {
  const field = useFieldContext<unknown>();
  const errors = useSelector(field.store, (state) => state.meta.errors);
  const isTouched = useSelector(field.store, (state) => state.meta.isTouched);
  return isTouched ? formatErrors(errors) : [];
}

function formatErrors(errors: unknown[]): string[] {
  return errors.map((error) => {
    if (typeof error === "string") return error;
    if (error && typeof error === "object" && "message" in error) {
      return String(error.message);
    }
    return String(error);
  });
}

export function TextField({
  label,
  required,
  description,
  type = "text",
  placeholder,
  autoComplete,
  maxLength,
  minLength,
}: FieldWrapperProps & {
  type?: "text" | "email" | "password" | "date";
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  minLength?: number;
}) {
  const field = useFieldContext<string>();
  const errors = useVisibleErrors();

  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Input
        id={field.name}
        name={field.name}
        type={type}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        maxLength={maxLength}
        minLength={minLength}
      />
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {errors.length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordField({
  label,
  required,
  description,
  placeholder,
  autoComplete,
  minLength,
}: FieldWrapperProps & {
  placeholder?: string;
  autoComplete?: string;
  minLength?: number;
}) {
  const field = useFieldContext<string>();
  const errors = useVisibleErrors();
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={field.name}>
          {label}
          {required ? <span className="text-destructive"> *</span> : null}
        </Label>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          aria-pressed={showPassword}
          onClick={() => setShowPassword((value) => !value)}
        >
          {showPassword ? (
            <EyeOffIcon className="size-3.5" aria-hidden />
          ) : (
            <EyeIcon className="size-3.5" aria-hidden />
          )}
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>
      <Input
        id={field.name}
        name={field.name}
        type={showPassword ? "text" : "password"}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
      />
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {errors.length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

export function NumberField({
  label,
  required,
  description,
  min,
  step = 0.01,
}: FieldWrapperProps & { min?: number; step?: number }) {
  const field = useFieldContext<number>();
  const errors = useVisibleErrors();

  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <Input
        id={field.name}
        name={field.name}
        type="number"
        value={Number.isFinite(field.state.value) ? field.state.value : ""}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.valueAsNumber)}
        required={required}
        min={min}
        step={step}
      />
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {errors.length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

export type SelectOption = { value: string; label: string };

export function SelectField({
  label,
  required,
  description,
  options,
}: FieldWrapperProps & { options: SelectOption[] }) {
  const field = useFieldContext<string>();
  const errors = useVisibleErrors();

  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <select
        id={field.name}
        name={field.name}
        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        required={required}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {errors.length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

export function TextAreaField({
  label,
  required,
  description,
}: FieldWrapperProps) {
  const field = useFieldContext<string>();
  const errors = useVisibleErrors();

  return (
    <div className="space-y-2">
      <Label htmlFor={field.name}>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      <textarea
        id={field.name}
        name={field.name}
        className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm"
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        required={required}
      />
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {errors.length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

export function CheckboxField({ label, description }: FieldWrapperProps) {
  const field = useFieldContext<boolean>();
  const errors = useVisibleErrors();

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm" htmlFor={field.name}>
        <Checkbox
          id={field.name}
          name={field.name}
          checked={field.state.value}
          onBlur={field.handleBlur}
          onCheckedChange={(checked) => field.handleChange(checked === true)}
        />
        {label}
      </label>
      {description ? (
        <p className="text-xs text-muted-foreground">{description}</p>
      ) : null}
      {errors.length > 0 ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.join(", ")}
        </p>
      ) : null}
    </div>
  );
}

export function SubscribeButton({
  label,
  submittingLabel,
}: {
  label: string;
  submittingLabel?: string;
}) {
  const form = useFormContext();

  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? (submittingLabel ?? `${label}…`) : label}
        </Button>
      )}
    </form.Subscribe>
  );
}
