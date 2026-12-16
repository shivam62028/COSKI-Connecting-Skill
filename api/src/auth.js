import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import { OAuth2Client } from 'google-auth-library';
import { authStore, clearSessionCookie, emailAddress, endSession, hash, newSession, originAllowed, readSession } from './auth-core.js';

const json = (status, body, headers = {}) => ({status, jsonBody:body, headers:{'Cache-Control':'no-store',...headers}});
const otpId = email => `otp:${hash(email)}`;
const otpHash = (email, code, salt) => createHmac('sha256', process.env.AUTH_SECRET).update(`${email}:${code}:${salt}`).digest('hex');
const coreSettings = () => ['AUTH_SECRET','SMTP_FROM','APP_ORIGIN'].every(key => process.env[key]);
const smtpSettings = () => process.env.SMTP_READY === 'true' && ['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD'].every(key => process.env[key]);
const otpReady = () => coreSettings() && Boolean(process.env.BREVO_API_KEY || smtpSettings());
async function bodyOf(request) {
  const raw = await request.text();
  if (raw.length > 10000) throw new Error('Request too large');
  return JSON.parse(raw);
}
async function sendCode(email, code) {
  const text=`Your COSKI code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`;
  if (process.env.BREVO_API_KEY) {
    const response=await fetch('https://api.brevo.com/v3/smtp/email',{
      method:'POST',
      headers:{'api-key':process.env.BREVO_API_KEY,'content-type':'application/json','accept':'application/json'},
      body:JSON.stringify({sender:{email:process.env.SMTP_FROM,name:'COSKI'},to:[{email}],subject:'Your COSKI sign-in code',textContent:text}),
      signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)throw new Error(`Brevo email API rejected request (${response.status})`);
    return;
  }
  const port = Number(process.env.SMTP_PORT);
  const transport = nodemailer.createTransport({host:process.env.SMTP_HOST,port,secure:port===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}});
  await transport.sendMail({from:process.env.SMTP_FROM,to:email,subject:'Your COSKI sign-in code',text});
}
async function requestOtp(input) {
  if (!otpReady()) return json(503,{error:'Email sign-in is not configured yet'});
  const email = emailAddress(input.email);
  if (!email) return json(400,{error:'Enter a valid email address'});
  const store = authStore();
  const id = otpId(email);
  let prior;
  try { prior = (await store.item(id,id).read()).resource; }
  catch (error) { if (error.code !== 404 && error.statusCode !== 404) throw error; }
  const now = Date.now();
  if (prior?.nextAllowedAt > now) return json(429,{error:'Please wait before requesting another code'});
  const windowStart = prior?.windowStart && now-prior.windowStart < 3600000 ? prior.windowStart : now;
  const requestCount = windowStart === prior?.windowStart ? prior.requestCount || 0 : 0;
  if (requestCount >= 5) return json(429,{error:'Too many codes requested. Try again later'});
  const code = String(randomInt(0,1000000)).padStart(6,'0');
  const salt = randomBytes(16).toString('hex');
  await sendCode(email,code);
  await store.items.upsert({id,email,codeHash:otpHash(email,code,salt),salt,attempts:0,expiresAt:now+600000,nextAllowedAt:now+60000,windowStart,requestCount:requestCount+1,ttl:3600});
  return json(200,{ok:true,message:'A six-digit code has been sent if this address can receive email.'});
}
async function verifyOtp(input) {
  if (!process.env.AUTH_SECRET) return json(503,{error:'Email sign-in is unavailable'});
  const email = emailAddress(input.email);
  const code = String(input.code || '');
  if (!email || !/^\d{6}$/.test(code)) return json(400,{error:'Enter your email and six-digit code'});
  const store = authStore();
  const id = otpId(email);
  let record;
  try { record = (await store.item(id,id).read()).resource; }
  catch (error) { if (error.code === 404 || error.statusCode === 404) return json(401,{error:'Invalid or expired code'}); throw error; }
  if (!record || record.expiresAt <= Date.now() || record.attempts >= 5) return json(401,{error:'Invalid or expired code'});
  const actual = Buffer.from(otpHash(email,code,record.salt),'hex');
  const expected = Buffer.from(record.codeHash,'hex');
  if (actual.length !== expected.length || !timingSafeEqual(actual,expected)) {
    record.attempts++;
    await store.items.upsert(record);
    return json(401,{error:'Invalid or expired code'});
  }
  await store.item(id,id).delete();
  const cookie = await newSession(email,email,'email');
  return json(200,{ok:true}, {'Set-Cookie':cookie});
}
async function googleLogin(input) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return json(503,{error:'Google sign-in is not configured yet'});
  if (typeof input.credential !== 'string' || input.credential.length > 10000) return json(400,{error:'Invalid Google credential'});
  let payload;
  try { payload = (await new OAuth2Client(clientId).verifyIdToken({idToken:input.credential,audience:clientId})).getPayload(); }
  catch { return json(401,{error:'Google sign-in could not be verified'}); }
  const email = emailAddress(payload?.email);
  if (!email || !payload.email_verified) return json(401,{error:'A verified Google email is required'});
  const cookie = await newSession(email,payload.name || email,'google');
  return json(200,{ok:true}, {'Set-Cookie':cookie});
}
export async function authHandler(request,context) {
  const action = request.params.action;
  if (request.method === 'GET' && action === 'config') return json(200,{googleClientId:process.env.GOOGLE_CLIENT_ID || '',otpEnabled:otpReady()});
  if (request.method === 'GET' && action === 'session') {
    try {const session = await readSession(request); return json(200,{authenticated:Boolean(session),account:session?{email:session.email,name:session.accountName,provider:session.provider}:null});}
    catch (error) {context.error('Session lookup failed',error);return json(503,{error:'Session unavailable'});}
  }
  if (request.method !== 'POST' || !['request-otp','verify-otp','google','logout'].includes(action)) return json(404,{error:'Not found'});
  if (!originAllowed(request)) return json(403,{error:'Invalid request origin'});
  try {
    if (action === 'logout') {await endSession(request);return json(200,{ok:true},{'Set-Cookie':clearSessionCookie});}
    const input = await bodyOf(request);
    if (action === 'request-otp') return await requestOtp(input);
    if (action === 'verify-otp') return await verifyOtp(input);
    return await googleLogin(input);
  } catch (error) {
    if (error instanceof SyntaxError || error.message === 'Request too large') return json(400,{error:'Invalid request'});
    context.error('Authentication request failed',error);
    return json(503,{error:'Authentication is temporarily unavailable'});
  }
}
