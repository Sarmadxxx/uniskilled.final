-- Recheck eligibility at claim time, even if the hourly job selected the row earlier.
create or replace function public.claim_tutor_payout(
  p_payment uuid, p_tutor uuid, p_session uuid, p_group uuid,
  p_status text, p_amount numeric, p_currency text
) returns boolean language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  cutoff timestamptz := statement_timestamp() - interval '48 hours';
begin
  if num_nonnulls(p_session,p_group) <> 1 then return false; end if;
  update public.payments p set status='releasing'
  where p.id=p_payment and p.payee_id=p_tutor and p.status=p_status
    and p.status in ('paid','partially_refunded') and p.flagged is not true
    and p.tutor_payout=p_amount and p_amount>0 and upper(p.currency)=upper(p_currency)
    and p.released_at is null and p.stripe_transfer_id is null and p.paypal_batch_id is null
    and p.session_id is not distinct from p_session and p.group_session_id is not distinct from p_group
    and (
      (exists(select from public.sessions s where s.id=p_session and s.tutor_id=p_tutor
        and s.payment_status='paid' and (
          (s.status='completed' and s.completed_at < cutoff) or
          (s.status='cancelled' and s.cancelled_by='student' and s.refund_outcome='no_refund'
            and s.cancelled_at < cutoff)))
       and not exists(select from public.disputes d where d.session_id=p_session
                       and d.status in ('open','under_review')))
      or exists(select from public.group_sessions g where g.id=p_group and g.tutor_id=p_tutor
                and g.status='completed' and g.completed_at < cutoff)
    );
  return found;
end;
$$;
revoke all on function public.claim_tutor_payout(uuid,uuid,uuid,uuid,text,numeric,text) from public, anon, authenticated;
grant execute on function public.claim_tutor_payout(uuid,uuid,uuid,uuid,text,numeric,text) to service_role;
