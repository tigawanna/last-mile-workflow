# Data access layer

Shared Supabase query + mutation contracts live here. Components consume TanStack Query options instead of owning database calls or request construction.

## Query options

```ts
useQuery(paymentsQueryOptions);
useQuery(profileQueryOptions(userId));
queryClient.prefetchQuery(paymentsQueryOptions);
queryClient.ensureQueryData(dashboardQueryOptions);
```

## Mutation options

```ts
const savePayment = useMutation({
  ...savePaymentMutationOptions,
  onSuccess: () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
});

savePayment.mutate({ id, values });
```

Mutation options include `mutationKey`, `mutationFn`, + inferred input / output types. Invalidation + component-specific UI updates are added at the call site. Query keys live in `query-keys.ts`. Browser queries use `getSupabaseBrowserClient`; server-only operations stay behind authenticated API routes + `getSupabaseAdminClient`, never in exposed client components.

Current domains:

- `auth`: session query + sign-in, OAuth, create-account, exchange-code, + sign-out mutations
- `payments`: payments, dashboard, save + delete + JSON dashboard query
- `profiles`: profile, profiles, + profile update
- `users`: admin create + delete user; profile update is shared from `profiles`
