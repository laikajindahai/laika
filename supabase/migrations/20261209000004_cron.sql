-- Every minute: expire pending offers, then ping the app's dispatch route (when configured in Vault).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('laika-dispatch') where exists (select 1 from cron.job where jobname = 'laika-dispatch');
select cron.schedule('laika-dispatch', '* * * * *', $$select public.cron_expire_offers(); select public.cron_dispatch_ping();$$);
