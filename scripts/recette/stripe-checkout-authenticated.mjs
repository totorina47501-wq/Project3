// Recette réseau isolée : un compte synthétique distinct par plan pour tester
// 3 sessions sans contourner la protection anti-double-souscription.
// En option, règlement Solo via carte de test et preuve fournisseur. Aucun appel IA.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';

const BASE='https://mentioncheck-staging.toto-rina47501.workers.dev';
const DB='https://ukvgnkxgzyhswgpnvyzz.supabase.co';
const {NEXT_PUBLIC_APP_URL,NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_KEY,
  STRIPE_MODE,BILLING_ENABLED,OPENAI_PAUSED}=process.env;
if(NEXT_PUBLIC_APP_URL!==BASE||NEXT_PUBLIC_SUPABASE_URL!==DB||
  !NEXT_PUBLIC_SUPABASE_ANON_KEY||!SUPABASE_SERVICE_KEY||
  STRIPE_MODE!=='test'||BILLING_ENABLED!=='false'||OPENAI_PAUSED!=='true') {
  throw Error('STAGING_CHECKOUT_BOUNDARY_FAILED');
}
const admin=createClient(DB,SUPABASE_SERVICE_KEY,{
  auth:{persistSession:false,autoRefreshToken:false}
});

const recipeKey=process.env.MENTIONCHECK_STAGING_STRIPE_TEST_SECRET_KEY;
if(recipeKey && !/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(recipeKey)) {
  throw Error('STAGING_STRIPE_TEST_KEY_REQUIRED');
}
const qaEmailPrefix='stripe-checkout-'+String(process.env.GITHUB_RUN_ID||Date.now())+'-'+
  String(process.env.GITHUB_RUN_ATTEMPT||1)+'-';

async function verifyPaidSolo(dest, email, userId, customerId) {
  const {default:Stripe}=await import('stripe');
  const {chromium}=await import('@playwright/test');
  const stripe=new Stripe(recipeKey, {timeout: 15000, maxNetworkRetries: 1});
  if(!/^\/c\/pay\/cs_test_[a-zA-Z0-9]+$/.test(dest.pathname)) {
    throw Error('STAGING_TEST_CHECKOUT_URL_REQUIRED');
  }
  const sessionId=dest.pathname.split('/').at(-1);
  const started=Date.now();
  const customer=await stripe.customers.retrieve(customerId);
  if(customer.deleted||customer.livemode!==false||customer.email!==email) {
    throw Error('STAGING_STRIPE_FIXTURE_CUSTOMER_MISMATCH');
  }
  const before=await stripe.checkout.sessions.retrieve(sessionId);
  if(before.livemode!==false||before.customer!==customerId||before.status!=='open'||
    before.mode!=='subscription'||before.amount_total!==900||before.currency!=='eur'||
    before.metadata?.user_id!==userId||before.metadata?.selected_plan!=='solo'){
    throw Error('STAGING_STRIPE_TEST_SESSION_MISMATCH');
  }
  let browser;
  try {
    for (const expected of [true,true,true,false]) {
      const {data,error}=await admin.rpc('consume_usage_quota',{p_user_id:userId,p_action:'check'});
      if(error||data!==expected)throw Error('STAGING_FREE_QUOTA_BASELINE_FAILED');
    }
    browser=await chromium.launch();
    const page=await browser.newPage({locale:'en-US'});
    await page.goto(dest.href,{waitUntil:'domcontentloaded',timeout:30000});
    if(new URL(page.url()).origin!==dest.origin)throw Error('STAGING_CHECKOUT_ORIGIN_CHANGED');
    if(await page.getByText(/confirm you are human|verify (that )?you are human|unusual traffic/i).count())
      throw Error('STAGING_CHECKOUT_INTERACTIVE_VERIFICATION');
    await page.locator('input[autocomplete="cc-number"]').fill('4242424242424242',{timeout:15000});
    await page.locator('input[autocomplete="cc-exp"]').fill('1234',{timeout:10000});
    await page.locator('input[autocomplete="cc-csc"]').fill('123',{timeout:10000});
    const name=page.locator('input[autocomplete="cc-name"]');
    if(await name.isVisible())await name.fill('MentionCheck QA');
    const zip=page.locator('input[autocomplete="postal-code"]');
    if(await zip.isVisible())await zip.fill('75001');
    if(new URL(page.url()).origin!==dest.origin)throw Error('STAGING_CHECKOUT_ORIGIN_CHANGED');
    await page.getByRole('button',{name:/^(subscribe|s.abonner)$/i}).click({timeout:15000});
    for(let n=0;n<12;n++){
      const paid=await stripe.checkout.sessions.retrieve(sessionId);
      if(paid.livemode!==false||paid.customer!==customerId)throw Error('STAGING_STRIPE_TEST_SESSION_MISMATCH');
      if(paid.status==='complete'&&paid.payment_status==='paid'&&typeof paid.subscription==='string'){
        const {data:events}=await stripe.events.list({
          type:'checkout.session.completed',created:{gte:Math.floor(started/1000)-5},limit:100
        });
        const evt=events.find(e=>e.livemode===false&&e.data.object.id===sessionId);
        if(evt){
          const {data:webhook,error:webhookError}=await admin.from('stripe_webhook_events')
            .select('status,event_type').eq('event_id',evt.id).maybeSingle();
          const {data:sub,error:subError}=await admin.from('subscriptions')
            .select('plan,status,stripe_subscription_id,current_period_end').eq('user_id',userId).maybeSingle();
          if(webhookError||subError)throw Error('STAGING_BILLING_DB_READ_FAILED');
          if(webhook?.status==='processed'&&webhook.event_type==='checkout.session.completed'&&
            sub?.stripe_subscription_id===paid.subscription&&sub.plan==='solo'&&
            sub.status==='active'&&Date.parse(sub.current_period_end)>Date.now()){
            const {data,error}=await admin.rpc('consume_usage_quota',{p_user_id:userId,p_action:'check'});
            if(error||data!==true)throw Error('STAGING_SOLO_PAID_QUOTA_NOT_GRANTED');
            console.log('STAGING_SOLO_TEST_PAYMENT_SIGNED_WEBHOOK_ACTIVE_SUBSCRIPTION_AND_QUOTA_PASS');
            return;
          }
        }
      }
      await new Promise(resolve=>setTimeout(resolve,3000));
    }
    throw Error('STAGING_TEST_PAYMENT_WEBHOOK_OR_SUBSCRIPTION_UNPROVEN');
  } finally {
    try {
      if(browser)await browser.close();
    } finally {
      // Only this exact disposable TEST checkout and customer may be changed.
      const last=await stripe.checkout.sessions.retrieve(sessionId);
      if(last.livemode!==false||last.customer!==customerId)throw Error('STAGING_STRIPE_TEST_CLEANUP_MISMATCH');
      if(last.status==='open')await stripe.checkout.sessions.expire(sessionId);
      if(typeof last.subscription==='string'){
        const sub=await stripe.subscriptions.retrieve(last.subscription);
        if(sub.livemode!==false||sub.customer!==customerId)throw Error('STAGING_STRIPE_TEST_CLEANUP_MISMATCH');
        if(sub.status!=='canceled')await stripe.subscriptions.cancel(sub.id);
      }
      await stripe.customers.del(customerId);
      console.log('STAGING_SOLO_TEST_STRIPE_FIXTURE_REMOVED');
    }
  }
}

const createdIds=[];
const post=async(route,cookie,body)=>fetch(BASE+route,{
  method:'POST',redirect:'manual',signal:AbortSignal.timeout(20000),
  headers:{'Content-Type':'application/json',Origin:BASE,Cookie:cookie},
  body:JSON.stringify(body),
});
try {
  for(const plan of ['solo','pro','studio']) {
    const email=qaEmailPrefix+plan+'@example.invalid';
    const password=randomBytes(32).toString('hex')+'xQ1!';
    const {data:created,error:createError}=await admin.auth.admin.createUser({
      email,password,email_confirm:true,
      user_metadata:{purpose:'stripe_checkout_staging_only'}
    });
    if(createError||!created.user)throw Error('STAGING_AUTH_CREATION_FAILED');
    const userId=created.user.id;
    createdIds.push(userId);
    const jar=new Map();
    const ssr=createServerClient(DB,NEXT_PUBLIC_SUPABASE_ANON_KEY,{
      cookies:{
        getAll:()=>Array.from(jar,([name,value])=>({name,value})),
        setAll:entries=>{for(const entry of entries){
          if(entry.options?.maxAge===0)jar.delete(entry.name);
          else jar.set(entry.name,entry.value);
        }}
      }
    });
    const {data:login,error:loginError}=await ssr.auth.signInWithPassword({email,password});
    if(loginError||login.user?.id!==userId)throw Error('STAGING_AUTH_LOGIN_FAILED');
    const cookie=Array.from(jar,([name,value])=>name+'='+value).join('; ');
    if(!cookie.includes('sb-')||!cookie)throw Error('STAGING_SSR_COOKIE_MISSING');
    const response=await post('/api/stripe/checkout',cookie,{plan});
    if(response.status!==200)
      throw Error('STAGING_CHECKOUT_'+plan.toUpperCase()+'_HTTP_'+response.status);
    const dest=new URL((await response.json()).url);
    assert.equal(dest.protocol,'https:');
    assert.equal(dest.hostname,'checkout.stripe.com');
    const {data:profile,error:profileError}=await admin
      .from('users').select('stripe_customer_id').eq('id',userId).single();
    if(profileError||!profile?.stripe_customer_id?.startsWith('cus_'))
      throw Error('STAGING_CUSTOMER_NOT_LINKED');
    console.log('CHECKOUT_AUTHENTICATED_'+plan.toUpperCase()+'_TEST_SESSION_CREATED');
    if(plan==='solo' && recipeKey) await verifyPaidSolo(dest,email,userId,profile.stripe_customer_id);
    if(plan==='studio') {
      const portalResponse=await post('/api/stripe/portal',cookie,{});
      if(portalResponse.status!==200)
        throw Error('STAGING_PORTAL_HTTP_'+portalResponse.status);
      const portalUrl=new URL((await portalResponse.json()).url);
      assert.equal(portalUrl.protocol,'https:');
      assert.equal(portalUrl.hostname,'billing.stripe.com');
      console.log('STRIPE_PORTAL_AUTHENTICATED_TEST_SESSION_CREATED');
    }
  }
  console.log('STAGING_CHECKOUT_AND_PORTAL_AUTHENTICATED_PASS');
  if(!recipeKey)console.log('STAGING_TEST_PAYMENT_NOT_RUN_MISSING_SANDBOX_KEY');
} catch(error){
  // Playwright and Stripe errors can embed session URLs or customer data.
  const known=typeof error?.message==='string' && /^STAGING_[A-Z0-9_]+$/.test(error.message);
  console.error(known?error.message:'STAGING_CHECKOUT_OR_PROVIDER_RECIPE_FAILED');
  process.exitCode=1;
} finally {
  let cleanupFailed=false;
  for(const id of createdIds) {
    const {error}=await admin.auth.admin.deleteUser(id);
    if(error)cleanupFailed=true;
    else console.log('STAGING_SYNTHETIC_USER_DELETED');
  }
  if(cleanupFailed)throw Error('STAGING_SYNTHETIC_USER_CLEANUP_FAILED');
}
