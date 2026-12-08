import { app } from '@azure/functions';
import { originAllowed, profileStore, readSession } from './auth-core.js';

const checks = {
  chess: [
    ['What is the purpose of developing pieces early?', ['Create active pieces and control squares','Move every pawn','Force a queen trade'], 0],
    ['A knight fork is', ['A pawn sacrifice','One knight attacking two targets','A checkmate pattern'], 1],
    ['Which move helps king safety in many openings?', ['Castling','Moving the queen repeatedly','Ignoring development'], 0]
  ],
  design: [
    ['What makes a screen easier to scan?', ['Clear hierarchy','More typefaces','Less contrast everywhere'], 0],
    ['A spacing system helps create', ['Random gaps','Consistent visual rhythm','Larger images only'], 1],
    ['Why test with users?', ['To learn where they struggle','To avoid iteration','To prove every assumption'], 0]
  ],
  coding: [
    ['What does a loop do?', ['Repeats an operation','Encrypts a password','Stores a page'], 0],
    ['What should a function return when its contract requires a value?', ['A value of the expected type','An unrelated string','Nothing always'], 0],
    ['What is a good first debugging step?', ['Read the error and reproduce it','Delete all code','Guess randomly'], 0]
  ],
  speaking: [
    ['Why pause after an important point?', ['Give listeners time to absorb it','Hide uncertainty','Skip feedback'], 0],
    ['Which opening gives listeners context?', ['A clear claim or story','An unrelated apology','Every detail at once'], 0],
    ['What improves delivery?', ['Practice and feedback','Reading dense slides','Speaking faster'], 0]
  ],
  finance: [
    ['A useful first budget step is', ['Track actual spending','Guess expenses','Ignore irregular costs'], 0],
    ['An emergency fund is for', ['Unexpected expenses','Guaranteed returns','Replacing insurance'], 0],
    ['A financial goal should specify', ['Amount and time frame','Only a wish','A stock tip'], 0]
  ],
  photography: [
    ['Where is soft natural light often available indoors?', ['Near a window','Under harsh direct flash','Inside a dark closet'], 0],
    ['Composition refers to', ['Arrangement of elements','Camera price','File extension'], 0],
    ['How can you improve a photo series?', ['Shoot, review, adjust','Only buy gear','Never compare frames'], 0]
  ]
};

export async function verificationHandler(request, context) {
    try {
      const identity = await readSession(request);
      if (!identity) return {status: 401, jsonBody: {error: 'Sign in required'}};
      const data = request.method === 'POST' ? await request.json() : {};
      const skill = request.method === 'POST' ? data.skill : new URL(request.url).searchParams.get('skill');
      if (!checks[skill]) return {status: 400, jsonBody: {error: 'Unknown skill'}};
      if (request.method === 'GET') return {status: 200, jsonBody: {skill, questions: checks[skill].map(([prompt, options]) => ({prompt, options}))}};
      if (!originAllowed(request)) return {status: 403, jsonBody: {error: 'Invalid request origin'}};
      const answers = data.answers;
      if (!Array.isArray(answers) || answers.length !== 3) return {status: 400, jsonBody: {error: 'Answer all questions'}};
      const db = profileStore();
      const {resource: profile} = await db.item(identity.id, identity.id).read();
      if (!profile || !['tutor', 'both'].includes(profile.role)) return {status: 403, jsonBody: {error: 'Tutor account required'}};
      const score = checks[skill].reduce((count, question, index) => count + Number(answers[index] === question[2]), 0);
      const passed = score === 3;
      if (passed && !(profile.verifiedSkills || []).includes(skill)) {
        profile.verifiedSkills = [...(profile.verifiedSkills || []), skill];
        await db.item(identity.id, identity.id).replace(profile);
      }
      return {status: 200, jsonBody: {score, passed, skill, label: 'COSKI skill check passed'}};
    } catch (error) {
      context.error('Verification check failed', error);
      return {status: 503, jsonBody: {error: 'Skill check is temporarily unavailable'}};
    }
}

app.http('verification', {
  route: 'verification',
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  handler: verificationHandler
});
/*
  handler: async (request, context) => {
    try {
      const identity = await readSession(request);
      if (!identity) return {status: 401, jsonBody: {error: 'Sign in required'}};
      const data = request.method === 'POST' ? await request.json() : {};
      const skill = request.method === 'POST' ? data.skill : new URL(request.url).searchParams.get('skill');
      if (!checks[skill]) return {status: 400, jsonBody: {error: 'Unknown skill'}};
      if (request.method === 'GET') return {status: 200, jsonBody: {skill, questions: checks[skill].map(([prompt, options]) => ({prompt, options}))}};
      if (!originAllowed(request)) return {status: 403, jsonBody: {error: 'Invalid request origin'}};
      const answers = data.answers;
      if (!Array.isArray(answers) || answers.length !== 3) return {status: 400, jsonBody: {error: 'Answer all questions'}};
      const db = profileStore();
      const {resource: profile} = await db.item(identity.id, identity.id).read();
      if (!profile || !['tutor', 'both'].includes(profile.role)) return {status: 403, jsonBody: {error: 'Tutor account required'}};
      const score = checks[skill].reduce((count, question, index) => count + Number(answers[index] === question[2]), 0);
      const passed = score === 3;
      if (passed && !(profile.verifiedSkills || []).includes(skill)) {
        profile.verifiedSkills = [...(profile.verifiedSkills || []), skill];
        await db.item(identity.id, identity.id).replace(profile);
      }
      return {status: 200, jsonBody: {score, passed, skill, label: 'COSKI skill check passed'}};
    } catch (error) {
      context.error('Verification check failed', error);
      return {status: 503, jsonBody: {error: 'Skill check is temporarily unavailable'}};
    }
  }
});
*/
