const jobTopics = {
 chess: 'chess',
 coding: 'software developer engineer programming frontend backend fullstack devops qa',
 speaking: 'speaker communications presentation trainer facilitator',
 design: 'designer ux ui graphic figma visual',
 finance: 'finance accountant accounting audit payroll bookkeeper banking',
 photography: 'photographer photography retoucher videographer',
};
const jobQueries = {
 chess: 'chess coach', coding: 'software developer', speaking: 'communications trainer',
 design: 'graphic designer', finance: 'finance analyst', photography: 'photographer',
};
const contestSites = {
 coding: [['Devpost', 'Hackathons', 'https://devpost.com/hackathons/'], ['Kaggle', 'Data and AI competitions', 'https://www.kaggle.com/competitions']],
 chess: [['Lichess', 'Chess arena calendar', 'https://lichess.org/tournament']],
 photography: [['Photocrowd', 'Photo contests', 'https://www.photocrowd.com/photo-competitions/']],
 speaking: [['Toastmasters', 'Speech contests', 'https://www.toastmasters.org/resources/speech-contests']],
};
const contestSources = {coding: 'Codeforces', chess: 'Lichess'};
const opportunityFeeds = new Map();
let opportunityView = 'jobs';
let opportunitySkill = null;
let opportunityKeywords = '';
let opportunityLimit = 12;

function openOpportunities(topic) {
 if (skill(topic)) {
  opportunitySkill = topic;
  opportunityKeywords = '';
  opportunityLimit = 12;
 }
 if (page === 'opportunities') {
  render();
  loadOpportunityFeeds();
 } else go('opportunities');
}

function selectedOpportunitySkill() {
 return opportunitySkill ?? state.goals.find(id => skill(id) && id !== 'other') ?? '';
}

function opportunitySources() {
 const topic = selectedOpportunitySkill();
 if (opportunityView === 'jobs') return ['jobs'];
 if (!topic) return Object.keys(contestSources);
 return contestSources[topic] ? [topic] : [];
}

async function loadOpportunityFeed(source, retry = false) {
 const previous = opportunityFeeds.get(source);
 if (previous?.loading || (!retry && previous && previous.until > Date.now())) return;
 opportunityFeeds.set(source, {loading: true});
 try {
  const data = await featureRequest('Live listings', '/api/opportunities?source=' + source);
  opportunityFeeds.set(source, {items: data.items, until: Date.now() + (source === 'chess' ? 60000 : 300000)});
 } catch {
  opportunityFeeds.set(source, {error: true, until: Date.now() + 15000});
 }
 if (page === 'opportunities') renderOpportunityResults();
}

function loadOpportunityFeeds() {
 opportunitySources().forEach(source => loadOpportunityFeed(source));
 renderOpportunityResults();
}

function opportunityStatus(source, emptyLabel, makeCards) {
 const feed = opportunityFeeds.get(source);
 if (!feed || feed.loading) return '<p class="lead">Loading listings…</p>';
 if (feed.error) return `<p class="lead">Live listings are temporarily unavailable. <button type="button" class="text-link" data-retry-opportunities="${source}">Retry</button></p>`;
 const cards = makeCards(feed.items);
 return cards || `<p class="lead">${emptyLabel}</p>`;
}

function searchWords(text) {
 return String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function jobsMarkup(topic) {
 const query = opportunityKeywords.trim();
 const topicWords = searchWords(jobTopics[topic] || '');
 const queryWords = searchWords(query);
 const keyword = query || jobQueries[topic] || (topic === 'other' ? '' : skill(topic)?.name) || '';
 const search = new URLSearchParams({location: 'India'});
 const indiaSearch = keyword ? '?' + new URLSearchParams({q: keyword}) : '';
 if (keyword) search.set('keywords', keyword);
 const live = opportunityStatus('jobs', 'No matching remote roles in this feed. Try a broader search or check jobs in India below.', items => {
  const matches = items.filter(job => {
   const title = new Set(searchWords([job.title, job.category].join(' ')));
   const details = new Set(searchWords([job.title, job.category, job.company, ...(job.tags || [])].join(' ')));
   return (!topicWords.length || topicWords.some(word => title.has(word))) && queryWords.every(word => details.has(word));
  });
  if (!matches.length) return '';
  return `<div class="op-grid">${matches.slice(0, opportunityLimit).map(job => `
    <article class="op-card"><p class="op-meta">${esc(job.company)}</p><h3>${esc(job.title)}</h3>
      <p>${esc(job.location || 'Check location eligibility')}${job.type ? ' · ' + esc(job.type.replaceAll('_', ' ')) : ''}</p>
      <a class="btn" href="${esc(job.url)}">View on Remotive${glyph('arrow-up-right')}</a></article>`).join('')}</div>
    ${matches.length > opportunityLimit ? '<button id="moreOpportunities" type="button" class="btn">Show more jobs</button>' : ''}`;
 });
 return `<h2>Remote jobs</h2><p class="op-meta">Listings from <a href="https://remotive.com/">Remotive</a>. Check the location requirements before applying.</p>${live}
  <div class="op-boards">
   <a class="btn" href="https://www.linkedin.com/jobs/search/?${esc(search)}">Search LinkedIn Jobs India${glyph('arrow-up-right')}</a>
   <a class="btn" href="https://in.indeed.com/jobs${esc(indiaSearch)}">Search Indeed India${glyph('arrow-up-right')}</a>
  </div>`;
}

function competitionsMarkup(topic) {
 const now = Date.now();
 const date = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
 const sections = opportunitySources().map(source => `<section class="op-source"><h2>${contestSources[source]} competitions</h2>
  ${opportunityStatus(source, 'No live or upcoming events in this feed.', items => {
   const upcoming = items.filter(event => event.end > now).slice(0, 6);
   return upcoming.length ? `<div class="op-grid">${upcoming.map(event => {
    const started = event.start <= now;
    return `<article class="op-card"><p class="op-meta">${started ? 'In progress' : 'Upcoming'} · Online</p>
     <h3>${esc(event.title)}</h3><p>${started ? 'Ends' : 'Starts'} ${esc(date.format(started ? event.end : event.start))}</p>
     <a class="btn" href="${esc(event.url)}">View event on ${contestSources[source]}${glyph('arrow-up-right')}</a></article>`;
   }).join('')}</div>` : '';
  })}</section>`).join('');
 const sites = topic ? (contestSites[topic] || []) : Object.values(contestSites).flat();
 const directories = [...sites, ['Unstop', 'Competitions and challenges across skills', 'https://unstop.com/competitions']];
 return `${sections}<section class="op-source"><h2>Browse competition sites</h2>
  <div class="op-grid">${directories.map(([label, description, url]) => `<article class="op-card">
   <h3>${label}</h3><p>${description}</p><a class="btn" href="${url}">Browse on ${label}${glyph('arrow-up-right')}</a></article>`).join('')}</div></section>`;
}

function renderOpportunityResults() {
 const target = document.getElementById('opportunityResults');
 if (!target) return;
 const topic = selectedOpportunitySkill();
 target.innerHTML = opportunityView === 'jobs' ? jobsMarkup(topic) : competitionsMarkup(topic);
}

function opportunitiesPage() {
 const topic = selectedOpportunitySkill();
 return `${learnTabs()}${pageHead('Opportunities','Put your skills to work. Explore jobs and online competitions, then apply or register on the source site.')}
  <section class="opportunities">
   <div class="op-controls">
    <div class="segments op-tabs" role="group" aria-label="Opportunity type">
      ${[['jobs','Jobs'],['competitions','Competitions']].map(([id,label]) => `<button type="button" data-opportunity-view="${id}" aria-pressed="${id === opportunityView}">${label}</button>`).join('')}
    </div>
    <form id="opportunitySearch" class="op-search">
     <label>Skill<select name="skill" id="opportunitySkill"><option value="">All skills</option>
     ${skills.map(item => `<option value="${item.id}" ${item.id === topic ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label>
     ${opportunityView === 'jobs' ? `<label>Job keyword<input name="keywords" type="search" maxlength="80" value="${esc(opportunityKeywords)}" placeholder="e.g. junior designer"></label><button class="btn primary" type="submit">Search jobs</button>` : ''}
    </form>
   </div>
   <div id="opportunityResults" class="op-results" aria-live="polite">${opportunityView === 'jobs' ? jobsMarkup(topic) : competitionsMarkup(topic)}</div>
  </section>`;
}

document.addEventListener('click', event => {
 const button = event.target.closest('button');
 if (!button) return;
 if (button.dataset.opportunitySkill) openOpportunities(button.dataset.opportunitySkill);
 if (button.dataset.opportunityView) {
  opportunityView = button.dataset.opportunityView;
  render();
  loadOpportunityFeeds();
  document.querySelector('[data-opportunity-view][aria-pressed="true"]')?.focus();
 }
 if (button.dataset.retryOpportunities) loadOpportunityFeed(button.dataset.retryOpportunities, true);
 if (button.id === 'moreOpportunities') {
  opportunityLimit += 12;
  renderOpportunityResults();
  const cards = document.querySelectorAll('.op-card a');
  cards[opportunityLimit - 12]?.focus();
 }
});
document.addEventListener('change', event => {
 if (event.target.id !== 'opportunitySkill') return;
 opportunitySkill = event.target.value;
 opportunityLimit = 12;
 loadOpportunityFeeds();
});
document.addEventListener('submit', event => {
 if (event.target.id !== 'opportunitySearch') return;
 event.preventDefault();
 opportunityKeywords = String(new FormData(event.target).get('keywords') || '').slice(0, 80);
 opportunityLimit = 12;
 loadOpportunityFeeds();
});
