// The shared community database (Supabase). Reading is open to everyone; every write goes through the
// "share" edge function (supabase/functions/share), which validates, rate limits and safety-checks it.
// The key below is a publishable key: it is meant to be public. Row level security protects the data.
const URL_ = 'https://anrguxneshfmtueyhqgb.supabase.co';
const KEY = 'sb_publishable_FbjzC1UmCZttwFs2uW6yxQ_sCQb4nRE';

// Photos of the preset beaches ship with the app (preset/); the rest are in Supabase storage.
export const sharedPhotoUrl = path => (path.startsWith('preset/') ? path : `${URL_}/storage/v1/object/public/shared/${path}`);

// Reference surveys (preset/beaches.json) ship with the app and always come from there: the map is never empty
// when the database is unreachable or paused, and the data is versioned in git. The database adds the school
// visits (its own old copies of the presets are skipped). Only when the bundled file is missing does this throw.
// Without a connection, or an answer within two seconds, the school visits are as they were last time. later() gets the
// whole list if the answer comes after that and has something new.
export async function listShared(later) {
  const res = await fetch('./preset/beaches.json');
  if (!res.ok) throw new Error('list failed');
  const presets = await res.json(), all = rows => [...rows.filter(v => !isPreset(v)), ...presets];
  const last = localStorage.schoolVisits ?? '[]';
  let late = false;
  const visits = schoolVisits().then(rows => { if (late && JSON.stringify(rows) !== last) later(all(rows)); return rows; });
  const enough = new Promise((_, no) => setTimeout(() => { late = true; no(); }, 2000));
  return all(await Promise.race([visits, enough]).catch(() => JSON.parse(last)));
}
async function schoolVisits() {
  const cols = 'id,school,site,lat,lon,visited_at,stage,temp,ph,litter,notes,counts,items,shared_photos(path,class)', PAGE = 1000, rows = [];
  for (let page; page?.length !== 0;) { // the server sends up to 1000 at a time
    const res = await fetch(`${URL_}/rest/v1/shared_visits?select=${cols}&order=visited_at.desc,id&limit=${PAGE}&offset=${rows.length}`, { headers: { apikey: KEY } });
    if (!res.ok) throw new Error('list failed');
    rows.push(...(page = await res.json()));
    if (page.length < PAGE) break;
  }
  try { localStorage.schoolVisits = JSON.stringify(rows); } catch {}
  return rows;
}
// Reference beaches from a published survey, not school visits.
export const isPreset = v => v.school === 'Preset';

// Resolves to the function's JSON on success; throws an Error whose message is the server's error code.
async function call(body) {
  const res = await fetch(`${URL_}/functions/v1/share`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: KEY },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'server_error');
  return json;
}

export const shareVisit = (school, visit, photos, editKey) => call({ action: 'share', school, visit, photos, editKey });

export const unshareVisit = (id, editKey) => call({ action: 'delete', id, editKey });
export const reportVisit = id => call({ action: 'report', id });
// what: 'list' (every visit, hidden ones too), or 'hide' / 'show' / 'delete' one visit.
export const moderate = (key, what, id) => call({ action: 'moderate', key, do: what, id });
