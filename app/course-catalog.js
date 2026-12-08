let courseCatalog = [];

function coursesPage() {
  const canTeach = ['tutor', 'both'].includes(state.role);
  const listings = courseCatalog.map(course => {
    const courseSkill = skills.find(item => item.id === course.skill);
    return `<article class="card course-card"><div class="skill-icon" style="background:${courseSkill?.color || '#e3e0ff'}">${courseSkill?.icon || '✳'}</div><span class="eyebrow">${esc(courseSkill?.name || 'Skill')}</span><h3>${esc(course.title)}</h3><p>${esc(course.description)}</p><div class="course-footer"><span>By ${esc(course.tutorName)} ${course.skillChecked ? '<span class="skill-check">✓ COSKI skill check</span>' : ''}</span><strong>₹${Number(course.price).toLocaleString('en-IN')}</strong></div><p class="mini-note">Enrollment opens when checkout is available.</p></article>`;
  }).join('');

  return `<div class="page-head"><div><div class="eyebrow">LEARN AT YOUR PACE</div><h1>Courses</h1><p>Browse courses created by COSKI tutors.</p></div></div><div class="grid course-grid">${listings || '<div class="empty">No tutor courses have been published yet.</div>'}</div>${canTeach ? `<div class="section-title" style="margin-top:42px"><div><h2>Publish a course</h2><p>Describe what learners will get. Your listing appears in the course catalog.</p></div></div><form id="courseForm" class="card profile-panel"><label for="courseSkill">Skill</label><select id="courseSkill" name="skill" required>${skills.map(item => `<option value="${item.id}">${item.name}</option>`).join('')}</select><label for="courseTitle">Course title</label><input id="courseTitle" name="title" maxlength="100" required placeholder="e.g. Chess openings for beginners"><label for="courseDescription">What does the course cover?</label><textarea id="courseDescription" name="description" maxlength="500" required></textarea><label for="coursePrice">Price in INR</label><input id="coursePrice" name="price" type="number" min="0" max="100000" step="1" required><button class="btn orange" type="submit">Publish course listing</button><p class="mini-note">Checkout and learner enrollment are in development.</p></form><div class="card profile-panel" style="margin-top:24px"><h2>Check your teaching skill</h2><p>Pass a three-question COSKI knowledge check to show a skill check tag on your courses. This check covers basic knowledge.</p><label for="verifySkill">Skill</label><select id="verifySkill">${skills.map(item => `<option value="${item.id}">${item.name}</option>`).join('')}</select><button class="btn dark" data-verify-skill="start">Start skill check</button><p class="mini-note">An AI assessment is planned. The current test uses a fixed question bank.</p></div>` : ''}`;
}

let verification = null;

async function startVerification() {
  if (new URLSearchParams(location.search).get('demo') === '1') return notify('Sign in as a tutor to take a skill check.');
  const selectedSkill = document.getElementById('verifySkill')?.value;
  const response = await fetch(`/api/verification?skill=${encodeURIComponent(selectedSkill)}`);
  if (!response.ok) return notify('Skill check is temporarily unavailable.');
  verification = {...await response.json(), answers: []};
  showVerificationQuestion();
}

function showVerificationQuestion() {
  const question = verification.questions[verification.answers.length];
  openModal(`<div class="modal-header"><div><h2>${esc(verification.skill)} tutor skill check</h2><p>Question ${verification.answers.length + 1} of 3</p></div><button class="close" data-action="close-modal" aria-label="Close">×</button></div><div class="question">${esc(question.prompt)}</div>${question.options.map((option, index) => `<button class="answer" data-verification-answer="${index}">${esc(option)}</button>`).join('')}`);
}

async function submitVerificationAnswer(answer) {
  verification.answers.push(answer);
  if (verification.answers.length < 3) return showVerificationQuestion();
  const response = await fetch('/api/verification', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({skill: verification.skill, answers: verification.answers})});
  if (!response.ok) return notify('Could not save the skill check. Please try again.');
  const result = await response.json();
  if (result.passed) {
    state.verifiedSkills = [...new Set([...(state.verifiedSkills || []), result.skill])];
    await loadCourseCatalog();
  }
  openModal(`<div class="modal-header"><div><h2>Skill check complete</h2></div><button class="close" data-action="close-modal" aria-label="Close">×</button></div><p>You answered ${result.score} of 3 correctly. ${result.passed ? 'Your COSKI skill check tag is now shown on courses in this skill.' : 'Review the topic and try again.'}</p><button class="btn dark" data-action="close-modal">Done</button>`);
}

document.addEventListener('click', event => {
  if (event.target.closest('[data-verify-skill]')) startVerification();
  const answer = event.target.closest('[data-verification-answer]');
  if (answer) submitVerificationAnswer(Number(answer.dataset.verificationAnswer));
});

async function loadCourseCatalog() {
  try {
    const response = await fetch('/api/courses');
    if (!response.ok) throw new Error('Catalog unavailable');
    courseCatalog = (await response.json()).courses || [];
    if (page === 'courses') render();
  } catch {
    notify('Course catalog is temporarily unavailable.');
  }
}

document.addEventListener('submit', event => {
  if (event.target.id !== 'courseForm') return;
  event.preventDefault();
  const data = new FormData(event.target);
  const title = String(data.get('title') || '').trim();
  const description = String(data.get('description') || '').trim();
  if (!title || !description || !['tutor', 'both'].includes(state.role)) return;
  const course = {
    id: crypto.randomUUID(),
    skill: String(data.get('skill')),
    title,
    description,
    price: Number(data.get('price'))
  };
  state.courses = [...(state.courses || []), course].slice(-10);
  save();
  courseCatalog = [...courseCatalog, {...course, tutorName: state.name || 'COSKI tutor'}];
  render();
  notify('Course listing published');
});
