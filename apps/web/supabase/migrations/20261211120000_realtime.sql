-- Live dashboards: stream row changes to signed-in clients. Realtime applies each
-- table's RLS select policy per subscriber, so tenants only receive their own rows.
alter publication supabase_realtime add table
  public.payments,
  public.inbound_messages,
  public.tenants,
  public.payment_reviews;
