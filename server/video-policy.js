// Server-side only. Never trust profile roles, display names or client flags.
export function canReview(identity) {
  return identity?.email === 'coski2025@gmail.com';
}

export function blockedMetadata(value) {
  const text = String(value).normalize('NFKC').toLowerCase()
    .replace(/[\p{Cf}\uFE00-\uFE0F]/gu,'');
  const plain = text.replace(/0/g,'o');
  const compact = plain.replace(/[\s\p{P}\p{S}]+/gu,'');
  // Rejoin spelled-out letters (p.o.r.n) but not whole words: "stop or not" is fine.
  const spelled = plain.replace(/[\s\p{P}\p{S}]+/gu,' ').replace(/(?<=(?:^| )\S) (?=\S(?: |$))/gu,'');
  return /porn|पोर्न/u.test(spelled)
    || plain.split(/\s+/).some(word => /^porn/u.test(word.replace(/[\p{P}\p{S}]+/gu,'')))
    || /sexchat|sextape|sendnudes|childsexualabusematerial|buyfollowers|freeonlyfans|realmoneycasino|अश्लीलवीडियो/u.test(compact)
    || /\b(?:xxx|nsfw|onlyfans|xvideos|nudes|betting tips)\b|https?:\/\/|(?:t\.me|wa\.me)\//u.test(text);
}

export const reasons = ['Sexual content','Child safety','Non-consensual or private material',
  'Hate, threats or graphic violence','Fraud or illegal promotion','Copyright or impersonation',
  'Spam or unrelated to learning','Other safety concern'];

// These reports hide a video at once, unless a person has already reviewed and cleared it.
const urgentReasons = ['Sexual content','Child safety','Non-consensual or private material'];
const REPORTS_TO_HIDE = 3;

export function decision(video, actor, input) {
  const approved = video.status === 'published' && video.review?.approved === true;
  const waiting = ['scanning','review'].includes(video.status) || (video.status === 'published' && (!approved || Boolean(video.report)));
  if (input.action === 'report') {
    if (!actor?.id || !approved || !reasons.includes(input.reason)) return null;
    const reporters=video.reporters||[];
    if(reporters.includes(actor.id))return null;
    const urgent=urgentReasons.includes(input.reason);
    const count=(video.report?.count||0)+1;
    const report={reason:video.report&&!urgent?video.report.reason:input.reason,at:Date.now(),count};
    const next={...video,reporters:[...reporters,actor.id],report};
    const cleared=String(video.review.by||'').startsWith('email:');
    return count>=REPORTS_TO_HIDE||(urgent&&!cleared)?{...next,status:'review',review:null}:next;
  }
  if (!canReview(actor)) return null;
  const accept = input.action === 'approve';
  if (accept) {
    if (!waiting || input.checked !== true || blockedMetadata(video.title) || blockedMetadata(video.creator)) return null;
  } else if (input.action !== 'reject' || !reasons.includes(input.reason) || (!waiting && !approved)) return null;
  return {...video,status:accept?'published':'rejected',review:{
    approved:accept,by:actor.id,at:Date.now(),reason:accept?'':input.reason
  },report:null};
}
