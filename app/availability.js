// Keep service outages separate from input errors, sign-in prompts and access restrictions.
async function featureRequest(feature, url, options) {
  let response, data;
  try {
    response = await fetch(url, options);
    if (response.status >= 500) throw Error();
    data = await response.json();
    if (!data || typeof data !== 'object') throw Error();
  } catch {
    throw new Error(feature + ' is temporarily unavailable. Please try again.');
  }
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'Please try again.'), {status: response.status});
  }
  return data;
}
