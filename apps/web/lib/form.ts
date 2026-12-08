import { createFormHook } from "@tanstack/react-form";

import {
  CheckboxField,
  NumberField,
  SelectField,
  SubscribeButton,
  TextAreaField,
  TextField,
} from "@/components/form-components";
import { fieldContext, formContext } from "@/lib/form-context";

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    CheckboxField,
    NumberField,
    SelectField,
    TextAreaField,
    TextField,
  },
  formComponents: {
    SubscribeButton,
  },
});
