// Keep only counts and origin comparisons. Paths, query strings, fragments
// and full redirect URLs must never enter navigation evidence.
export function onOrigin(url, baseUrl) {
  try {
    const base = new URL(baseUrl);
    const dest = new URL(url);
    return /^https?:$/.test(base.protocol) && /^https?:$/.test(dest.protocol)
      && !dest.username && !dest.password && dest.origin === base.origin;
  } catch { return false; }
}

export function trackNavigation(page, baseUrl) {
  let departures = 0;
  let documents = 0;
  const observe = href => { if (!onOrigin(href, baseUrl)) departures++; };
  // A 30x hop can leave the origin without committing a new document.
  page.on('request', request => {
    try {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) observe(request.url());
    } catch { departures++; }
  });
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) {
      documents++;
      observe(frame.url());
    }
  });
  const current = () => {
    try { return onOrigin(page.url(), baseUrl); }
    catch { return false; }
  };
  return {
    current,
    summary: () => ({ sameOrigin: documents > 0 && departures === 0 && current(), documents, departures }),
  };
}

export function navigationEvidence(trials) {
  const unbound = [];
  let documents = 0;
  for (const [i, trial] of trials.entries()) {
    if (!trial.navigation?.sameOrigin) unbound.push(i);
    documents += trial.navigation?.documents ?? 0;
  }
  return { sameOrigin: trials.length > 0 && !unbound.length, documents, unbound };
}
