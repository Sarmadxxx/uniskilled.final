/* Shared existing group-seat reservation and checkout flow. Database guards remain authoritative. */
(function(root){
  async function reserve(sb,user,id){
    if(!user?.id)throw Error('Sign in to reserve a seat.');
    if(user.user_metadata?.role==='tutor')throw Error('Only student accounts can join group sessions.');
    const {data:existing,error:lookupError}=await sb.from('group_session_participants').select('id,status').eq('group_session_id',id).eq('student_id',user.id).maybeSingle();
    if(lookupError)throw lookupError;
    if(existing){if(existing.status==='awaiting_payment'||existing.status==='confirmed')return existing;throw Error('You already have a record for this group. Check My lessons.');}
    const {data:group,error:groupError}=await sb.from('group_sessions').select('tutor_id').eq('id',id).maybeSingle();
    if(groupError||!group)throw Error('This group lesson is not available.');
    if(group.tutor_id===user.id)throw Error("You can't join your own group session.");
    const {data:profile}=await sb.from('users').select('full_name').eq('id',user.id).maybeSingle();
    const {data,error}=await sb.from('group_session_participants').insert({group_session_id:id,student_id:user.id,student_name:profile?.full_name||'Student',status:'awaiting_payment',payment_due_at:new Date(Date.now()+24*3600000).toISOString()}).select().single();
    if(error){if(error.code==='23505'){const {data:seat}=await sb.from('group_session_participants').select('id,status').eq('group_session_id',id).eq('student_id',user.id).maybeSingle();if(seat&&['awaiting_payment','confirmed'].includes(seat.status))return seat;}throw error;}
    return data;
  }
  function destination(p){return p.status==='confirmed'?'studyhq.html#/sessions':'complete-payment.html?group_participant='+encodeURIComponent(p.id);}
  const api={reserve,destination};if(typeof module==='object'&&module.exports)module.exports=api;else root.GroupBooking=api;
})(typeof window==='object'?window:globalThis);
