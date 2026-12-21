-- Disposable empty PostgreSQL database only. Load the migration at the marker.
create role anon;
create role authenticated;
create role service_role;
create table payments(id uuid primary key, stripe_payment_intent_id text, stripe_refund_id text,
 amount numeric, discount_amount numeric, currency text, status text, metadata jsonb, flagged boolean,
 flag_reason text, session_id uuid, payer_id uuid, payee_id uuid);
create table sessions(id uuid primary key, student_id uuid, tutor_id uuid, subject text, status text,
 cancelled_by text, cancelled_at timestamptz, cancellation_reason text, refund_outcome text);
create table reschedule_requests(session_id uuid,status text,responded_at timestamptz);
create table credit_transactions(user_id uuid,amount numeric,type text,reference_session_id uuid,description text);
create table notifications(user_id uuid,type text,title text,body text,link text,read boolean);
create table balances(account uuid, amount numeric);
create function add_credit_balance(uuid,numeric) returns void language sql as
  'insert into balances values ($1,$2)';
-- MIGRATION
do $$
declare
  p uuid := gen_random_uuid();
  s uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
begin
  insert into payments values(p,'pi',null,10,1,'EUR','refund_processing',
    '{"cancel_request":{"actor":"student"}}',false,null,s,a,b);
  insert into sessions(id,student_id,tutor_id,status) values(s,a,b,'confirmed');
  perform reconcile_cancellation(p,'pi','re','pending',900,'eur');
  assert (select stripe_refund_id='re' and status='refund_processing' from payments);
  begin
    perform reconcile_cancellation(p,'pi','re','succeeded',800,'eur');
    raise exception 'accepted wrong amount' using errcode='22000';
  exception when raise_exception then
    assert sqlerrm='Cancellation refund mismatch';
  end;
  alter table notifications add constraint injected_failure check (false);
  begin
    perform reconcile_cancellation(p,'pi','re','succeeded',900,'eur');
  exception when check_violation then null;
  end;
  assert (select status='confirmed' from sessions);
  assert (select status='refund_processing' from payments);
  assert not exists(select from balances);
  alter table notifications drop constraint injected_failure;
  perform reconcile_cancellation(p,'pi','re','succeeded',900,'eur');
  perform reconcile_cancellation(p,'pi','re','succeeded',900,'eur');
  perform reconcile_cancellation(p,'pi','re','pending',900,'eur');
  assert (select status='cancelled' from sessions);
  assert (select status='refunded' from payments);
  assert (select sum(amount)=1 from balances);
  assert (select count(*)=1 from credit_transactions);
  assert (select count(*)=2 from notifications);
end $$;
