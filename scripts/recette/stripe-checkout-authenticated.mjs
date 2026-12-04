// Recette unique Solo : Checkout hébergé, carte TEST et droits staging.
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

const qaEmailPrefix='stripe-checkout-'+String(process.env.GITHUB_RUN_ID||Date.now())+'-'+
  String(process.env.GITHUB_RUN_ATTEMPT||1)+'-';

async function verifyPaidSolo(dest, userId) {
  // The existing application gate checks Stripe key mode and price. Only a
  // hosted test session created by this staging run can reach card entry.
  if(dest.origin!=='https://checkout.stripe.com'||
     !/^\/[cg]\/pay\/cs_test_[a-zA-Z0-9]+$/.test(dest.pathname)){
    throw Error('STAGING_TEST_CHECKOUT_URL_REQUIRED');
  }
  for(const expected of [true,true,true,false]){
    const {data,error}=await admin.rpc('consume_usage_quota',{p_user_id:userId,p_action:'check'});
    if(error||data!==expected)throw Error('STAGING_FREE_QUOTA_BASELINE_FAILED');
  }
  const {chromium}=await import('@playwright/test');
  const browser=await chromium.launch({
    env:Object.fromEntries(['HOME','PATH','LANG','TMPDIR'].filter(n=>process.env[n]).map(n=>[n,process.env[n]]))
  });
  try {
    const page=await browser.newPage({locale:'en-US'});
    await page.goto(dest.href,{waitUntil:'domcontentloaded',timeout:30000});
    if(new URL(page.url()).origin!==dest.origin)throw Error('STAGING_CHECKOUT_ORIGIN_CHANGED');
    console.log('STAGING_STRIPE_TEST_CHECKOUT_PAGE_REACHED');
    const cardFields='input#payment-numberInput,input[autocomplete="cc-number"],input[name="cardNumber"],input[name="cardnumber"],input[data-elements-stable-field-name="cardNumber"]';
    const challenges=async()=>{
      if(await page.getByText(/confirm you are human|verify (that )?you are human|unusual traffic|security verification/i).first().isVisible())
        throw Error('STAGING_CHECKOUT_INTERACTIVE_VERIFICATION');
      if(await page.locator('iframe[src*="hcaptcha.com/captcha"],iframe[title*="challenge" i]').first().isVisible())
        throw Error('STAGING_CHECKOUT_INTERACTIVE_VERIFICATION');
    };
    const visibleField=async selector=>{
      for(const frame of page.frames()){
        const url=new URL(frame.url()||'about:blank');
        if(url.protocol!=='https:'||!['checkout.stripe.com','js.stripe.com','hooks.stripe.com'].includes(url.hostname)) continue;
        const inputs=frame.locator(selector);
        for(let i=0,length=await inputs.count();i<length;i++){
          const input=inputs.nth(i);
          if(await input.isVisible())return input;
        }
      }
      return null;
    };
    const withInput=async(selector,value,label)=>{
      for(let i=0;i<20;i++){
        await challenges();
        const field=await visibleField(selector);
        if(field){
          try { await field.fill(value,{timeout:5000}); }
          catch { throw Error('STAGING_CHECKOUT_'+label+'_FILL_FAILED'); }
          return;
        }
        await page.waitForTimeout(500);
      }
      throw Error('STAGING_CHECKOUT_'+label+'_UNAVAILABLE');
    };
    await challenges();
    // Adaptive Pricing can default the runner to USD. Reproduce the EUR offer.
    for(const frame of page.frames()){
      const url=new URL(frame.url()||'about:blank');
      if(url.protocol!=='https:'||!['checkout.stripe.com','js.stripe.com','hooks.stripe.com'].includes(url.hostname)) continue;
      const eur=frame.getByRole('radio',{name:/^(?:EU )?EUR$/i});
      if(await eur.count()===1&&await eur.isVisible()){
        const next=frame.getByRole('radio',{name:/^(?:EU )?EUR$/i,checked:true});
        if(await next.count()!==1)await eur.click({timeout:5000});
        await next.waitFor({state:'visible',timeout:5000});
        break;
      }
    }
    const country=page.getByRole('combobox',{name:/^(country|pays)$/i});
    if(await country.count()===1&&await country.isVisible())
      await country.selectOption({value:'FR'},{timeout:5000});
    if(!(await visibleField(cardFields))){
      const choice=page.getByRole('button',{name:/^(Card|Carte|Card payment|Carte bancaire)$/i}).filter({visible:true});
      try { await choice.waitFor({state:'visible',timeout:8000}); }
      catch { await challenges(); throw Error('STAGING_CHECKOUT_CARD_METHOD_UNAVAILABLE'); }
      await challenges();
      if(!(await visibleField(cardFields)) && await choice.getAttribute('aria-expanded')!=='true'){
        try { await choice.click({timeout:5000}); }
        catch { await challenges(); throw Error('STAGING_CHECKOUT_CARD_METHOD_OPEN_FAILED'); }
        console.log('STAGING_CHECKOUT_CARD_METHOD_OPENED');
      }
    }
    await withInput(cardFields,'4242424242424242','CARD_NUMBER');
    console.log('STAGING_STRIPE_TEST_CARD_NUMBER_CONTROL_OK');
    await withInput('input#payment-expiryInput,input[autocomplete="cc-exp"],input[name="cardExpiry"],input[name="exp-date"],input[data-elements-stable-field-name="cardExpiry"]','1234','EXPIRY');
    await withInput('input#payment-cvcInput,input[autocomplete="cc-csc"],input[name="cardCvc"],input[name="cvc"],input[data-elements-stable-field-name="cardCvc"]','123','CVC');
    // Checkout varies the visible billing form with country and account settings.
    const semanticName=page.getByRole('textbox',{name:/name on card|nom sur la carte|nom du titulaire/i}).first();
    const name=await semanticName.isVisible()?semanticName:
      await visibleField('input#payment-nameInput,input[autocomplete="cc-name"],input[name="billingName"],input#billingName');
    if(name){
      await name.fill('MentionCheck QA',{timeout:5000});
      console.log('STAGING_STRIPE_TEST_CARDHOLDER_FILLED');
    }else{
      console.log('STAGING_STRIPE_TEST_CARDHOLDER_FIELD_NOT_RENDERED');
    }
    const zip=await visibleField('input[autocomplete="postal-code"],input[name="billingPostalCode"]');
    if(zip)await zip.fill('75001',{timeout:5000});
    await challenges();
    if(new URL(page.url()).origin!==dest.origin)throw Error('STAGING_CHECKOUT_ORIGIN_CHANGED');
    // Lire les montants réellement visibles du récapitulatif. Exclure les
    // options de devise et les contrôles du formulaire, qui ne sont pas le total.
    const expectedAmount = /^(?:€\s*9(?:[.,]00)?|9(?:[.,]00)?\s*(?:€|EUR))(?:\s*(?:\/|per|par)\s*(?:month|mois))?$/i;
    const foreignAmount = /^(?:[$£]\s*\d[\d.,]*|\d[\d.,]*\s*(?:[$£]|USD|GBP|CAD|AUD))(?:\s.*)?$/i;
    const visibleSummary = async pattern => {
      const matches = await page.getByText(pattern).all();
      for (const match of matches) {
        if (await match.isVisible() && await match.evaluate(element =>
          !element.closest('label, button, [role="radio"], [role="option"], select')
        )) return true;
      }
      return false;
    };
    for (let attempt = 0; attempt < 16; attempt++) {
      await challenges();
      if (await visibleSummary(expectedAmount) && !await visibleSummary(foreignAmount)) break;
      if (attempt === 15) throw Error('STAGING_CHECKOUT_EUR_900_NOT_CONFIRMED');
      await page.waitForTimeout(500);
    }
    console.log('STAGING_CHECKOUT_VISIBLE_EUR_900');
    const submits = await page.getByRole('button',{name:/^(pay and subscribe|subscribe|payer et s.abonner|s.abonner)$/i}).filter({visible:true}).all();
    if (submits.length !== 1) throw Error('STAGING_CHECKOUT_SUBMIT_ABSENT_OR_AMBIGUOUS');
    const [submit] = submits;
    // Inspecter le contrôle de souscription rendu avant toute action.
    const buttonName = await submit.evaluate(el => el.getAttribute('aria-label') ||
      (el instanceof HTMLInputElement ? el.value : el.innerText));
    if (!/subscribe|abonner/i.test(buttonName)) throw Error('STAGING_CHECKOUT_SUBMIT_PURPOSE_UNCONFIRMED');
    if (!await submit.isEnabled()) throw Error('STAGING_CHECKOUT_SUBMIT_DISABLED');
    await challenges();
    try {
      await submit.click({timeout:10000});
    } catch {
      await challenges();
      throw Error('STAGING_CHECKOUT_SUBMIT_CLICK_FAILED');
    }
    console.log('STAGING_STRIPE_TEST_SUBMITTED_AWAITING_WEBHOOK');
    for(let n=0;n<24;n++){
      await challenges();
      if (new URL(page.url()).origin === dest.origin) {
        const errors = page.locator('[role="alert"]:visible, [aria-invalid="true"]:visible');
        for (const error of await errors.all()) {
          if (await error.getAttribute('aria-invalid') === 'true' || (await error.innerText()).trim()) {
            throw Error('STAGING_CHECKOUT_SUBMISSION_REJECTED');
          }
        }
      }
      const {data:sub,error}=await admin.from('subscriptions')
        .select('plan,status,stripe_subscription_id,current_period_end').eq('user_id',userId).maybeSingle();
      if(error)throw Error('STAGING_BILLING_DB_READ_FAILED');
      if(/^sub_[A-Za-z0-9]+$/.test(sub?.stripe_subscription_id??'')&&sub.plan==='solo'&&
        sub.status==='active'&&Date.parse(sub.current_period_end)>Date.now()){
        const {data,error:quotaError}=await admin.rpc('consume_usage_quota',{p_user_id:userId,p_action:'check'});
        if(quotaError||data!==true)throw Error('STAGING_SOLO_PAID_QUOTA_NOT_GRANTED');
        // Stripe payment and exact event must be confirmed separately using
        // the connected Sandbox account. No session URL or account data in logs.
        console.log('STAGING_SOLO_ACTIVE_SUBSCRIPTION_AND_QUOTA_PASS',sub.stripe_subscription_id);
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,3000));
    }
    throw Error('STAGING_STRIPE_TEST_SUBSCRIPTION_UNPROVEN');
  } finally {
    await browser.close();
  }
}

const createdIds=[];
const post=async(route,cookie,body)=>fetch(BASE+route,{
  method:'POST',redirect:'manual',signal:AbortSignal.timeout(20000),
  headers:{'Content-Type':'application/json',Origin:BASE,Cookie:cookie},
  body:JSON.stringify(body),
});
try {
  {
    const plan='solo';
    const email=qaEmailPrefix+plan+'@example.invalid';
    const password=randomBytes(32).toString('hex')+'xQ1!';
    const {data:created,error:createError}=await admin.auth.admin.createUser({
      email,password,email_confirm:true,
      app_metadata:{mentioncheck_stripe_qa:'fixed_eur'},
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
    const sessionId=dest.pathname.match(/^\/[cg]\/pay\/(cs_test_[a-zA-Z0-9]+)$/)?.[1];
    if(!sessionId||!/^cus_[a-zA-Z0-9]+$/.test(profile.stripe_customer_id))
      throw Error('STAGING_TEST_CHECKOUT_FIXTURE_IDS_INVALID');
    // Identifiants TEST uniquement pour corrélation et nettoyage fournisseur.
    // Le lien de paiement, le fragment, le cookie et les données de carte sont exclus.
    console.log('STAGING_STRIPE_TEST_FIXTURE', sessionId, profile.stripe_customer_id);
    await verifyPaidSolo(dest,userId);
  }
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
