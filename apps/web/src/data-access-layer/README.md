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
  onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.payments }),
});

savePayment.mutate({ id, values });
```

Mutation options include `mutationKey`, `mutationFn`, + inferred input / output types. Invalidation + component-specific UI updates are added at the call site. Query keys live in `query-keys.ts`. Browser queries use `getSupabaseBrowserClient` from `@/lib/supabase/client`.

## Server reads

`<domain>/<domain>-server-queries.ts` files import `server-only` and take the `AdminClient` from `@/lib/supabase/admin`. Modules and API routes call them instead of writing `.from(...).select(...)` inline, e.g. `getInboundMessage`, `getTenant`, `getWorkspaceSettings`, `findPaymentIdByReference`. Each throws on a database error and returns `null` (or an empty list) when nothing matches.

## API boundary

The HTTP API is a single Elysia app (`src/modules/api/app.ts`) built from the route plugins in each module (`src/modules/<domain>/<domain>-routes.ts`) and mounted at `/api/*` by `app/api/[[...slugs]]/route.ts`. Its input, output, and error types flow to the browser through the Eden Treaty client: call `api()` from `api.ts` and pass the request to `unwrap()` (or `unwrapBlob()` for downloads) from `@/lib/elysia/eden`. Add new endpoints as route plugins in the module they belong to, not as separate Next.js route files.

Current domains:

- `auth`: session query + sign-in, OAuth, create-account, exchange-code, + sign-out mutations
- `payments`: payments, dashboard, save + delete + JSON dashboard query
- `profiles`: profile, profiles, + profile update
- `users`: admin create + delete user; profile update is shared from `profiles`
