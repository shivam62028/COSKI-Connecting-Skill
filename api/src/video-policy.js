// Server-side only. Never trust profile roles, display names or client flags.
export function canReview(identity) {
  return identity?.email === 'coski2025@gmail.com';
}

export function blockedMetadata(value) {
  const text = String(value).normalize('NFKC').toLowerCase()
    .replace(/[\p{Cf}\uFE00-\uFE0F]/gu,'');
  const compact = text.replace(/0/g,'o').replace(/[\s\p{P}\p{S}]+/gu,'');
  return /porn(?:o|hub|ography|videos?)?|sexchat|sextape|sendnudes|childsexualabusematerial|buyfollowers|freeonlyfans|realmoneycasino|पोर्न|अश्लीलवीडियो/u.test(compact)
    || /\b(?:xxx|nsfw|onlyfans|xvideos|nudes|betting tips)\b|https?:\/\/|(?:t\.me|wa\.me)\//u.test(text);
}

export const reasons = ['Sexual content','Child safety','Non-consensual or private material',
  'Hate, threats or graphic violence','Fraud or illegal promotion','Copyright or impersonation',
  'Spam or unrelated to learning','Other safety concern'];

export function decision(video, actor, input) {
  const approved = video.status === 'published' && video.review?.approved === true;
  const waiting = ['scanning','review'].includes(video.status) || (video.status === 'published' && !approved);
  if (input.action === 'report') {
    if (!actor?.id || !approved || !reasons.includes(input.reason)) return null;
    const reporters=video.reporters||[];
    if(reporters.includes(actor.id))return null;
    return {...video,status:'review',reporters:[...reporters,actor.id],report:{reason:input.reason,at:Date.now()},review:null};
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
