import Stripe from 'npm:stripe@23.4.0';
import { handleEvent } from '../_shared/ai-billing/core.ts';
import { configuration,stripeClient,stripeApi,database } from '../_shared/ai-billing/runtime.ts';
import { createWebhookHandler } from '../_shared/ai-billing/webhook.ts';

// Stripe cannot supply a Supabase JWT; verify the Stripe signature on raw bytes/text,
// before accessing the database. Test events only; no live payment or Gemini access.
Deno.serve(async(req)=>{
  const config=configuration();
  if(!config)return Response.json({error:'disabled'},{status:503,headers:{'Cache-Control':'no-store'}});
  const stripe=stripeClient(config);
  return createWebhookHandler({
    verify:(raw,sig)=>stripe.webhooks.constructEventAsync(raw,sig,config.webhook,300,Stripe.createSubtleCryptoProvider()),
    process:event=>handleEvent(database(config),stripeApi(stripe),event)
  })(req);
});
