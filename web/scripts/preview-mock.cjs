// Tangkapan layar dengan data contoh (tanpa login). Jalankan: npm run build && npx vite preview --port 4173, lalu node scripts/preview-mock.cjs
const { chromium } = require('playwright');
const me = { id: 'p1', full_name: 'Arief Suwardiman', nick_name: 'Abah', is_active: true, user_id: 'u1' };
const wi = [
  { id: 'w1', name: 'Phase-Out PK-GLE', type: 'project', status: 'In progress', plan_start: '2026-11-01', plan_end: '2026-12-20', archived: false, category: { id: 'c1', name: 'Aircraft Phase Out' }, customer: { id: 'k1', name: 'Lessor A' }, unit: { id: 'o1', code: 'TEL-2' }, pm: { id: 'p1', full_name: 'Arief Suwardiman', nick_name: 'Abah' } },
  { id: 'w2', name: 'Records audit PK-XYZ', type: 'project', status: 'Not started', plan_start: '2026-12-10', plan_end: '2027-01-15', archived: false, category: { id: 'c2', name: 'Lessor Audit' }, customer: { id: 'k2', name: 'Lessor B' }, unit: { id: 'o2', code: 'TEL-1' }, pm: null },
];
const tasks = [
  { id: 't1', name: 'Review engine records', status: 'Doing', progress: 0.4, task_end: '2026-12-05', priority: 'High', work_item: { id: 'w1', name: 'Phase-Out PK-GLE' } },
  { id: 't2', name: 'Prepare redelivery checklist', status: 'Not started', progress: 0, task_end: '2026-12-18', priority: 'Medium', work_item: { id: 'w1', name: 'Phase-Out PK-GLE' } },
];
const taskDetail = { id: 't1', name: 'Review engine records', status: 'Doing', progress: 0.4, task_start: '2026-11-20', task_end: '2026-12-05', priority: 'High', weight: 2, remarks: 'Waiting LLP sheet from lessor', pic_id: 'p1', parent_id: null, work_item_id: 'w1', work_item: { id: 'w1', name: 'Phase-Out PK-GLE' }, pic: me };
function body(url, single) { const r_list = false;
  const u = new URL(url); const t = u.pathname.split('/').pop(); const p = u.searchParams;
  if (t === 'work_item_members') return url.includes('select=work_item_id') ? [{ work_item_id: 'w1' }, { work_item_id: 'w2' }] : [{ role: 'pm', person: me }];
  if (t === 'personnel') return single ? me : [me];
  if (t === 'work_items') return single ? { ...wi[0], description: 'Phase-out support for lease return.', actual_start: '2026-11-03', actual_end: null, priority: 'High', progress_type: 'weighted', category: { name: 'Aircraft Phase Out' }, customer: { name: 'Lessor A' } } : wi;
  if (t === 'v_work_item_progress') return single ? { progress: 0.62, task_count: 14, progress_type: 'weighted' } : [{ work_item_id: 'w1', progress: 0.62 }, { work_item_id: 'w2', progress: 0 }];
  if (t === 'tasks') return single ? taskDetail : (p.get('parent_id') ? [] : tasks);
  if (t === 'v_time_log_minutes') return [{ id: 'l1', started_at: new Date(Date.now()-86400000).toISOString(), minutes: 95, running: false }, { id: 'l2', started_at: new Date(Date.now()-10*86400000).toISOString(), minutes: 240, running: false }];
  if (t === 'time_logs') return (single && !r_list) ? null : [{ id: 'l1', started_at: new Date(Date.now()-86400000).toISOString(), ended_at: new Date(Date.now()-86400000+95*60000).toISOString(), source: 'timer', activity: 'LLP check', personnel_id: 'p1', person: me, task: { id: 't1', name: 'Review engine records' } }];
  return single ? null : [];
}
(async () => {
  const b = await chromium.launch();
  for (const [name, vp, path] of [['home-desktop', { width: 1280, height: 800 }, '/'], ['projects-desktop', { width: 1280, height: 800 }, '/projects'], ['task-mobile', { width: 390, height: 1400 }, '/tasks/t1'], ['project-desktop', { width: 1280, height: 900 }, '/projects/w1']]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
    await ctx.route('**/rest/v1/**', (r) => {
      const u0 = new URL(r.request().url()); const single = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object') || u0.searchParams.get('id')?.startsWith('eq.') || !!u0.searchParams.get('work_item_id')?.startsWith('eq.') && u0.pathname.endsWith('v_work_item_progress');
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-1/2' }, body: JSON.stringify((()=>{const v=body(r.request().url(), single); const objHdr=(r.request().headers()['accept']||'').includes('vnd.pgrst.object'); return (single && !objHdr) ? (v==null?[]:(Array.isArray(v)?v:[v])) : v;})()) });
    });
    await ctx.route('**/auth/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'content-range': '0-1/2' }, body: '{}' }));
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(() => {
      const s = { access_token: 'x', refresh_token: 'y', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, user: { id: 'u1', email: 'abah@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' } };
      localStorage.setItem('sb-ovyzhsyttwfffdlizaji-auth-token', JSON.stringify(s));
    });
    await page.goto('http://localhost:4173' + path); await page.waitForTimeout(1500);
    await page.screenshot({ path: `./shots/${name}.png`, fullPage: false });
    console.log(name, errs);
    await ctx.close();
  }
  await b.close();
})();
