import { createFormHook } from "@tanstack/react-form";

import {
  CheckboxField,
  NumberField,
  PasswordField,
  SelectField,
  SubscribeButton,
  TextAreaField,
  TextField,
} from "@/components/form-components";
import { fieldContext, formContext } from "@/lib/tanstack/form/form-context";

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    CheckboxField,
    NumberField,
    PasswordField,
    SelectField,
    TextAreaField,
    TextField,
  },
  formComponents: {
    SubscribeButton,
  },
});
