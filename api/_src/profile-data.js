import { blockedMetadata } from './video-policy.js';

const validSkills = new Set(['chess','design','coding','speaking','finance','photography','other']);
const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const cleanIds = (value, max) => Array.isArray(value) ? [...new Set(value.filter(v => typeof v === 'string' && /^[a-z0-9-]{1,60}$/.test(v)))].slice(0,max) : [];
const cleanSkills = value => cleanIds(value, 7).filter(id => validSkills.has(id));
// Email sign-in has no display name, so never fall back to showing the address publicly.
export const publicName = value => {
  const name = cleanText(value, 60);
  return !name || /[^\s@]+@[^\s@]+/.test(name) ? 'COSKI member' : name;
};
const teaches = role => ['tutor','both'].includes(role);
// Public listings drop restricted text. Tell the author while saving instead of hiding the listing later.
export function profileProblem(profile, existing = {}) {
  const newlyPublic = teaches(profile.role) && !teaches(existing.role);
  const blocked = (value, before) => value && (newlyPublic || value !== before) && blockedMetadata(value);
  const problem = field => `Remove links or restricted terms from your ${field}.`;
  if (blocked(profile.name, existing.name)) return problem('name');
  if (teaches(profile.role)) {
    if (blocked(profile.bio, existing.bio)) return problem('bio');
    if (blocked(profile.tutorProfile.headline, existing.tutorProfile?.headline)) return problem('teaching headline');
    if (blocked(profile.tutorProfile.about, existing.tutorProfile?.about)) return problem('lesson description');
  }
  for (const course of profile.courses) {
    const before = existing.courses?.find(item => item.id === course.id);
    if (blocked(course.title, before?.title)) return problem('course title');
    if (blocked(course.description, before?.description)) return problem('course description');
  }
  return '';
}
export function cleanProfile(input, identity, existing = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid profile');
  const role = ['learner','tutor','both'].includes(input.role) ? input.role : (existing.role || 'learner');
  const tutor = input.tutorProfile && typeof input.tutorProfile === 'object' ? input.tutorProfile : {};
  const price = Number(tutor.price);
  const bookings = Array.isArray(input.bookings) ? input.bookings.slice(-50).map(b => ({tutor:cleanText(b?.tutor,40),skill:cleanText(b?.skill,40),date:cleanText(b?.date,20),message:cleanText(b?.message,300)})) : [];
  const courses = Array.isArray(input.courses) ? input.courses.slice(-10).map(course => ({
    id:cleanText(course?.id,60),
    skill:validSkills.has(course?.skill)?course.skill:'other',
    title:cleanText(course?.title,100),
    description:cleanText(course?.description,500),
    price:Math.max(0,Math.min(100000,Math.round(Number(course?.price)||0)))
  })).filter(course => course.id && course.title) : (existing.courses || []);
  return {
    id: identity.id,
    identityProvider: identity.provider,
    userId: identity.userId,
    accountName: cleanText(identity.accountName, 120),
    name: publicName(cleanText(input.name, 60) || cleanText(existing.name, 60) || cleanText(identity.accountName, 60)),
    bio: cleanText(input.bio, 220), role,
    tutorProfile: {skill:validSkills.has(tutor.skill)?tutor.skill:'',price:Number.isFinite(price)?Math.max(0,Math.min(100000,Math.round(price))):0,headline:cleanText(tutor.headline,80),about:cleanText(tutor.about,400)},
    journal:Array.isArray(input.journal) ? input.journal.slice(-28).map(entry=>({
      lesson:cleanIds([entry?.lesson],1)[0], note:cleanText(entry?.note,240), day:cleanText(entry?.day,10)
    })).filter(entry=>entry.lesson && entry.note && /^\d{4}-\d{2}-\d{2}$/.test(entry.day)) : existing.journal || [],
    goals:cleanSkills(input.goals),
    completed:cleanIds(input.completed,250),
    saved:cleanIds(input.saved,250),
    blockedCreators:cleanIds(input.blockedCreators??existing.blockedCreators,250),
    connections:cleanIds(input.connections,250),
    bookings,
    courses,
    verifiedSkills: cleanSkills(existing.verifiedSkills),
    certificates:Array.isArray(input.certificates)?input.certificates.slice(-20).map(c=>({skill:validSkills.has(c?.skill)?c.skill:'other',score:Math.max(0,Math.min(3,Number(c?.score)||0)),date:cleanText(c?.date,40)})):[],
    tutorRequests:Array.isArray(input.tutorRequests)?input.tutorRequests.slice(-50).map(r=>({skill:validSkills.has(r?.skill)?r.skill:'other',tutor:cleanText(r?.tutor,80),status:'pending'})):[],
    createdAt:existing.createdAt || new Date().toISOString(), updatedAt:new Date().toISOString()
  };
}
export function publicProfile(doc) {
  const {id,identityProvider,accountName,createdAt,updatedAt}=doc;
  const profile = Object.fromEntries([
    'name','bio','role','tutorProfile','goals','completed','saved','connections',
    'blockedCreators','journal','bookings','courses','verifiedSkills','certificates','tutorRequests'
  ].map(key => [key, doc[key]]).filter(([, value]) => value !== undefined));
  return {profile,account:{id,provider:identityProvider,name:accountName,createdAt,updatedAt}};
}
