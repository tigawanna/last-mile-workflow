"use client";

import { useAppForm } from "@/lib/form";
import {
  createUserFormSchema,
  emptyCreateUserForm,
  type CreateUserFormValues,
} from "@/lib/user-form";

export function CreateUserForm({
  onSubmit,
}: {
  onSubmit: (values: CreateUserFormValues) => Promise<void>;
}) {
  const form = useAppForm({
    defaultValues: emptyCreateUserForm(),
    validators: { onChange: createUserFormSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(value);
      form.reset(emptyCreateUserForm());
    },
  });

  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit().catch(() => undefined);
      }}
    >
      <form.AppField name="email">
        {(field) => (
          <field.TextField
            label="Email"
            type="email"
            required
            autoComplete="email"
          />
        )}
      </form.AppField>
      <form.AppField name="password">
        {(field) => (
          <field.TextField
            label="Temporary password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        )}
      </form.AppField>
      <form.AppField name="full_name">
        {(field) => <field.TextField label="Full name" />}
      </form.AppField>
      <form.AppField name="role">
        {(field) => (
          <field.SelectField
            label="Role"
            required
            options={[
              { value: "employee", label: "Employee" },
              { value: "admin", label: "Admin" },
            ]}
          />
        )}
      </form.AppField>
      <div className="md:col-span-2">
        <form.AppForm>
          <form.SubscribeButton
            label="Create user"
            submittingLabel="Creating…"
          />
        </form.AppForm>
      </div>
      <p className="text-sm text-muted-foreground md:col-span-2">
        Admins can create admins + employees. Employees cannot create users.
      </p>
    </form>
  );
}
