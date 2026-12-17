-- The terms of sale promise that the New Year's Eve bookings are erased on 31 January 2027.
-- The job empties the table that day (03:00 UTC), then removes itself so it never runs again.
create extension if not exists pg_cron;
select cron.schedule('newyear_tickets_purge', '0 3 31 1 *',
  $$delete from public.newyear_tickets where now() >= '2027-01-31'; select cron.unschedule('newyear_tickets_purge') where now() >= '2027-01-31';$$);
