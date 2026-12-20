"use client";

import { useAppForm } from "@/lib/tanstack/form/form";
import {
  createUserFormSchema,
  emptyCreateUserForm,
  type CreateUserFormValues,
} from "@/modules/users/user-form";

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
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit().catch(() => undefined);
      }}
    >
      <form.AppField name="email">
        {(field) => <field.TextField label="Email" type="email" required autoComplete="email" />}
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
      <form.AppForm>
        <form.SubscribeButton label="Create staff member" submittingLabel="Creating…" />
      </form.AppForm>
    </form>
  );
}
