-- Disposable empty database only. Insert the claim migration at the marker.
create role anon;
create role authenticated;
create role service_role;
create table payments(id uuid primary key,payee_id uuid,status text,flagged boolean,tutor_payout numeric,
 currency text,released_at timestamptz,stripe_transfer_id text,paypal_batch_id text,session_id uuid,group_session_id uuid);
create table sessions(id uuid,tutor_id uuid,payment_status text,status text,completed_at timestamptz,
 cancelled_by text,refund_outcome text,cancelled_at timestamptz);
create table group_sessions(id uuid,tutor_id uuid,status text,completed_at timestamptz);
create table disputes(session_id uuid,status text);
-- MIGRATION
do $$
declare
  p uuid := gen_random_uuid();
  s uuid := gen_random_uuid();
  t uuid := gen_random_uuid();
  boundary timestamptz := statement_timestamp() - interval '48 hours';
begin
  insert into payments values(p,t,'paid',false,10,'EUR',null,null,null,s,null);
  insert into sessions values(s,t,'paid','completed',boundary);
  assert not claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  update sessions set completed_at=boundary - interval '1 second';
  insert into disputes values(s,'under_review');
  assert not claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  update disputes set status='resolved';
  update payments set flagged=true;
  assert not claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  update payments set flagged=false;
  assert not claim_tutor_payout(p,t,s,null,'paid',11,'EUR');
  assert claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  assert not claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  update payments set status='paid';
  update sessions set status='cancelled',cancelled_by='student',refund_outcome='no_refund',cancelled_at=boundary;
  assert not claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  update sessions set cancelled_at=boundary - interval '1 second';
  assert claim_tutor_payout(p,t,s,null,'paid',10,'EUR');
  update payments set status='paid',session_id=null,group_session_id=s;
  insert into group_sessions values(s,t,'completed',boundary);
  assert not claim_tutor_payout(p,t,null,s,'paid',10,'EUR');
  update group_sessions set completed_at=boundary - interval '1 second';
  assert claim_tutor_payout(p,t,null,s,'paid',10,'EUR');
end $$;
