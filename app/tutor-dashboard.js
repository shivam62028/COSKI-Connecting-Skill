const profileSections = [
  ['courses', 'grid', 'Courses'],
  ['uploads', 'clapperboard', 'Uploads'],
  ['insights', 'chart', 'Insights'],
  ['earnings', 'wallet', 'Earnings']
];

function tutorDashboard() {
  const offer = state.tutorProfile || {};
  const initials = state.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const specialty = skill(offer.skill)?.name;
  const bio = state.bio || offer.about;
  const courses = state.courses || [];
  return `<div class="tutor-dashboard">
    <header class="identity">
      <div class="landscape"></div>
      <div class="identity-content">
        <div class="portrait" aria-hidden="true">${esc(initials || 'T')}</div>
        <div class="identity-actions">
          <button class="btn outline" data-edit-profile aria-expanded="false" aria-controls="profileEditor">${glyph('notebook-pen')} Edit profile</button>
          <button class="btn dark" data-page="studio">${glyph('panels-top-left')} Tutor Studio</button>
        </div>
        <div class="profile-bio">
          <h1>${esc(state.name || 'My profile')}</h1>
          <div class="specialty">${glyph('graduation-cap')} ${esc(specialty ? specialty + ' tutor' : 'Tutor')}</div>
          ${offer.headline ? `<strong>${esc(offer.headline)}</strong>` : ''}
          ${bio ? `<p>${esc(bio)}</p>` : ''}
        </div>
        <div class="profile-counts">
          <button data-section="courses"><b>${courses.length}</b>Courses</button>
          <button data-section="uploads"><b data-counter="published">—</b>Live videos</button>
          <button data-network><b data-counter="connections">—</b>Connections</button>
        </div>
      </div>
    </header>
    <section id="profileEditor" hidden>${editProfilePage()}</section>
    <div class="profile-switch" role="group" aria-label="Teaching dashboard">
      ${profileSections.map(([id, icon, label]) => `<button data-section="${id}" aria-pressed="${id === 'courses'}">${glyph(icon)}${label}${id === 'earnings' ? developmentBadge : ''}</button>`).join('')}
    </div>
    <section data-panel="courses">
      <div class="workspace-heading">
        <h2>My courses</h2>
        <button class="btn orange" data-new-course>${glyph('plus')} New course</button>
      </div>
      ${courses.some(course => Number(course.price) > 0) ? developmentStatus('Paid enrollment and checkout') : ''}
      <div class="teaching-grid">
        ${courses.length ? courses.slice().reverse().map(tutorCourse).join('') :
          `<div class="profile-empty">${glyph('graduation-cap')}<h3>Create your first course</h3>
          <p>Start with a title and outline. Add video lessons whenever you’re ready.</p></div>`}
      </div>
    </section>
    <section data-panel="uploads" hidden>
      <div class="workspace-heading">
        <h2>My uploads</h2>
        <button class="btn orange" data-gallery>${glyph('upload')} Upload video</button>
      </div>
      <div class="upload-toolbar">
        <span>Latest 25 uploads</span>
        <button class="text-link" id="reviewVideos" ${videoPermissions?.reviewer ? '' : 'hidden'}>Review uploads</button>
        <button class="text-link" data-refresh-uploads>${glyph('refresh')} Refresh</button>
      </div>
      <div id="profileUploads" aria-live="polite"></div>
    </section>
    <section data-panel="insights" hidden>
      <div class="workspace-heading">
        <h2>Teaching activity</h2>
        <button class="btn outline" data-reload-insights>${glyph('refresh')} Refresh</button>
      </div>
      <div class="activity" aria-live="polite">
        ${[
          ['audience', 'users', 'Members engaged'], ['likes', 'heart', 'Likes'],
          ['comments', 'message', 'Comments'], ['shares', 'share-2', 'In-app shares'],
          ['published', 'play', 'Live videos'], ['members', 'profile', 'Total COSKI members']
        ].map(([key, icon, label]) => `<div>${glyph(icon)}<b data-counter="${key}">—</b>${label}</div>`).join('')}
      </div>
      <p class="workspace-note">All-time engagement counts each member who liked, commented on or shared your videos once. Your own activity is excluded.</p>
    </section>
    <section data-panel="earnings" hidden>
      <div class="workspace-heading"><h2>Earnings</h2></div>
      <div class="profile-empty">${glyph('wallet')}<h3>Payments and tutor payouts</h3>${developmentBadge}
        <p>Course prices are shown on your listings. COSKI doesn’t collect payments or issue payouts yet.</p>
      </div>
    </section>
    <div class="insights-error" role="status" hidden>Teaching activity is temporarily unavailable. <button class="text-link" data-reload-insights>Retry</button></div>
  </div>`;
}

function tutorCourse(course) {
  const topic = skill(course.skill) || skill('other');
  const price = Number(course.price);
  return `<article class="teaching-card">
    <div class="course-art" style="--topic: ${topic.color}">
      <span>${esc(topic.name)}</span><b aria-hidden="true">${glyph('topic-' + topic.id)}</b>
    </div>
    <div class="course-details">
      <h3>${esc(course.title)}</h3>
      <p>${esc(course.description)}</p>
      <div data-curriculum="${esc(course.id)}"></div>
      <footer>
        <strong>${price ? '₹' + price.toLocaleString('en-IN') : 'Free'}</strong>
        <button class="btn light" data-profile-lesson="${esc(course.id)}">${glyph('plus')} Add lesson</button>
      </footer>
    </div>
  </article>`;
}

function courseLessons(lessons) {
  if (!lessons.length) return '<span>No live lessons yet</span>';
  return `<details>
    <summary>${lessons.length} live lesson${lessons.length === 1 ? '' : 's'}</summary>
    ${lessons.map(v => `<button class="lesson-play" data-course-video="${esc(v.id)}">${glyph('play')}${esc(v.title)} <small>${videoTime(v.duration)}</small></button>`).join('')}
  </details>`;
}

async function loadTutorMetrics(root) {
  const error = root.querySelector('.insights-error');
  if (root.dataset.loading) return;
  root.dataset.loading = 'true';
  error.hidden = true;
  try {
    const response = await fetch('/api/profile?view=insights', {cache: 'no-store'});
    if (!response.ok) throw Error();
    const stats = await response.json();
    if (!Number.isInteger(stats.published)) throw Error();
    root.querySelectorAll('[data-counter]').forEach(element => {
      element.textContent = stats[element.dataset.counter].toLocaleString('en-IN');
    });
    for (const list of root.querySelectorAll('[data-curriculum]')) {
      const lessons = (stats.lessons || []).filter(video => video.courseId === list.dataset.curriculum);
      list.innerHTML = courseLessons(lessons);
    }
  } catch {
    error.hidden = false;
  } finally {
    delete root.dataset.loading;
  }
}

function tutorUpload(video) {
  const course = state.courses?.find(item => item.id === video.courseId);
  const labels = {
    published: 'Live', pending: 'Incomplete', rejected: 'Not approved',
    review: 'Needs review', scanning: video.scanStartedAt ? 'Screening' : 'Queued'
  };
  const live = video.status === 'published';
  const detail = !live && video.reason && video.reason !== 'Clear' ? video.reason : '';
  const kind = video.kind === 'long' ? 'Lesson' : 'Short';
  return `<article class="upload-row">
    <div class="upload-mark">${glyph(video.kind === 'long' ? 'graduation-cap' : 'clapperboard')}</div>
    <div class="upload-copy">
      <strong>${esc(video.title)}</strong>
      <small>${esc(course?.title || kind)}${videoTime(video.duration) ? ' · ' + videoTime(video.duration) : ''} · ${new Date(video.createdAt).toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'})}</small>
      ${detail ? `<small>${esc(detail)}</small>` : ''}
    </div>
    <span class="upload-state" data-status="${esc(video.status)}">${labels[video.status] || 'Processing'}</span>
    ${live ? `<button class="btn light" data-course-video="${esc(video.id)}" aria-label="Play ${esc(video.title)}">${glyph('play')}</button>` : ''}
  </article>`;
}

function bindTutorDashboard() {
  const root = app.querySelector('.tutor-dashboard');
  const uploads = root.querySelector('#profileUploads');
  const editor = root.querySelector('#profileEditor');
  let timer;
  let loading = false;

  async function refreshUploads() {
    clearTimeout(timer);
    if (loading || !root.isConnected || uploads.closest('[hidden]')) return;
    if (document.hidden) {
      timer = setTimeout(refreshUploads, 5000);
      return;
    }
    loading = true;
    if (!uploads.children.length) uploads.textContent = 'Loading uploads…';
    try {
      const videos = await getMyVideos();
      uploads.innerHTML = videos.map(tutorUpload).join('') ||
        `<div class="profile-empty">${glyph('video')}<h3>No uploads yet</h3><p>Record a short or upload your first lesson.</p>
        <button class="btn light" data-create>${glyph('video')} Record video</button></div>`;
      if (videos.some(v => v.status === 'scanning')) timer = setTimeout(refreshUploads, 5000);
    } catch {
      uploads.textContent = 'Uploads are temporarily unavailable. Tap Refresh to try again.';
    } finally {
      loading = false;
    }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-reload-insights')) loadTutorMetrics(root);
    if (button.hasAttribute('data-refresh-uploads')) refreshUploads();
    if (button.hasAttribute('data-edit-profile')) {
      editor.hidden = !editor.hidden;
      button.setAttribute('aria-expanded', String(!editor.hidden));
      if (!editor.hidden) editor.querySelector('#profileName').focus();
    }
    if (button.hasAttribute('data-new-course')) openCourseCreator();
    if (button.hasAttribute('data-profile-lesson')) {
      const course = state.courses.find(item => item.id === button.dataset.profileLesson);
      if (course) openCourseLessonForm(course);
    }
    const section = button.dataset.section;
    if (!section) return;
    root.querySelectorAll('[data-panel]').forEach(panel => panel.hidden = panel.dataset.panel !== section);
    root.querySelectorAll('.profile-switch button').forEach(tab => {
      tab.setAttribute('aria-pressed', String(tab.dataset.section === section));
    });
    if (button.closest('.profile-counts')) {
      root.querySelector('.profile-switch').scrollIntoView({block: 'start'});
    }
    if (section === 'uploads') refreshUploads();
    else if (section === 'insights' || section === 'courses') loadTutorMetrics(root);
  });
  loadTutorMetrics(root);
}
