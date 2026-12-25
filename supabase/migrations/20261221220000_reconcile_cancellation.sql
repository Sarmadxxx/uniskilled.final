-- Apply before deploying stripe-webhook and then cancel-session.
create or replace function public.reconcile_cancellation(
  p_payment uuid, p_intent text, p_refund text, p_status text, p_amount bigint, p_currency text
) returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  pay public.payments%rowtype;
  booking public.sessions%rowtype;
  actor text;
begin
  select * into strict pay from public.payments where id = p_payment for update;
  if pay.stripe_payment_intent_id is distinct from p_intent or nullif(p_intent,'') is null
     or nullif(p_refund,'') is null
     or (pay.stripe_refund_id is not null and pay.stripe_refund_id <> p_refund)
     or p_amount is distinct from round((pay.amount - coalesce(pay.discount_amount,0))*100)
     or upper(p_currency) is distinct from upper(pay.currency) then
    raise exception 'Cancellation refund mismatch';
  end if;
  if pay.status in ('refunded','refund_failed') and pay.stripe_refund_id = p_refund then
    if (pay.status = 'refunded' and p_status in ('failed','canceled'))
       or (pay.status = 'refund_failed' and p_status = 'succeeded') then
      raise exception 'Conflicting refund outcome requires review';
    end if;
    return pay.status;
  end if;
  actor := pay.metadata->'cancel_request'->>'actor';
  if pay.status is distinct from 'refund_processing' or actor is null or actor not in ('student','tutor') then
    raise exception 'Cancellation claim missing';
  end if;
  if p_status in ('failed','canceled') then
    update public.payments set status='refund_failed', stripe_refund_id=p_refund,
      flagged=true, flag_reason='Cancellation refund failed' where id=p_payment;
    return 'refund_failed';
  elsif p_status is distinct from 'succeeded' then
    update public.payments set stripe_refund_id=p_refund where id=p_payment;
    return 'refund_processing';
  end if;

  update public.sessions set status='cancelled', cancelled_by=actor, cancelled_at=now(),
    cancellation_reason=pay.metadata->'cancel_request'->>'reason', refund_outcome='full_refund'
    where id=pay.session_id and student_id=pay.payer_id and tutor_id=pay.payee_id
      and status='confirmed' returning * into strict booking;
  update public.payments set status='refunded', stripe_refund_id=p_refund where id=p_payment;
  if pay.discount_amount > 0 then
    perform public.add_credit_balance(booking.student_id, pay.discount_amount);
    insert into public.credit_transactions(user_id,amount,type,reference_session_id,description)
      values(booking.student_id,pay.discount_amount,'credit_restored',booking.id,'Credit restored after cancellation');
  end if;
  update public.reschedule_requests set status='cancelled', responded_at=now()
    where session_id=booking.id and status='pending';
  insert into public.notifications(user_id,type,title,body,link,read)
    select recipient,'session_cancelled','Session cancelled',
      coalesce(booking.subject,'Your session') || ' was cancelled. A full refund has been issued.', destination,false
    from (values (booking.student_id,'student-dashboard.html'),(booking.tutor_id,'tutor-dashboard.html')) as parties(recipient,destination);
  return 'refunded';
end;
$$;
revoke all on function public.reconcile_cancellation(uuid,text,text,text,bigint,text) from public, anon, authenticated;
grant execute on function public.reconcile_cancellation(uuid,text,text,text,bigint,text) to service_role;
