import { createHash, randomBytes } from 'node:crypto';
import { CosmosClient } from '@azure/cosmos';

const SESSION_SECONDS = 7 * 24 * 60 * 60;
let client;
export function database() {
  if (!process.env.COSMOS_CONNECTION_STRING) throw new Error('Cosmos connection is missing');
  client ||= new CosmosClient(process.env.COSMOS_CONNECTION_STRING);
  return client.database('coski');
}
export const authStore = () => database().container('auth');
export const profileStore = () => database().container('profiles');
export const hash = value => createHash('sha256').update(value).digest('hex');
export function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export function originAllowed(request) {
  const expected = process.env.APP_ORIGIN;
  return Boolean(expected && request.headers.get('origin') === expected);
}
export function readCookie(request, name) {
  const cookies = request.headers.get('cookie') || '';
  for (const part of cookies.split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return null;
}
export const sessionCookie = token => `coski_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
export const clearSessionCookie = 'coski_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
export async function newSession(email, name, provider) {
  const token = randomBytes(32).toString('base64url');
  const id = `session:${hash(token)}`;
  await authStore().items.create({id, email, name: String(name || email).slice(0, 120), provider, expiresAt: Date.now() + SESSION_SECONDS * 1000, ttl: SESSION_SECONDS});
  return sessionCookie(token);
}
export async function readSession(request) {
  const token = readCookie(request, 'coski_session');
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const id = `session:${hash(token)}`;
  try {
    const {resource} = await authStore().item(id, id).read();
    if (!resource || resource.expiresAt <= Date.now()) return null;
    return {id:`email:${resource.email}`,provider:resource.provider,userId:resource.email,accountName:resource.name,email:resource.email};
  } catch (error) {
    if (error.code === 404 || error.statusCode === 404) return null;
    throw error;
  }
}
export async function endSession(request) {
  const token = readCookie(request, 'coski_session');
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const id = `session:${hash(token)}`;
  try { await authStore().item(id, id).delete(); }
  catch (error) { if (error.code !== 404 && error.statusCode !== 404) throw error; }
}
