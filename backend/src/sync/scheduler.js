const cron = require('node-cron');
const { syncTraxsource } = require('../services/traxsource');
const { syncBeatport } = require('../services/beatport');

async function runSync() {
  console.log(`[Sync] Starting full sync at ${new Date().toISOString()}`);
  const results = { traxsource: null, beatport: null, errors: [] };

  try {
    results.traxsource = await syncTraxsource();
    console.log('[Sync] Traxsource done:', results.traxsource);
  } catch (err) {
    console.error('[Sync] Traxsource failed:', err.message);
    results.errors.push({ source: 'traxsource', error: err.message });
  }

  try {
    results.beatport = await syncBeatport();
    console.log('[Sync] Beatport done:', results.beatport);
  } catch (err) {
    console.error('[Sync] Beatport failed:', err.message);
    results.errors.push({ source: 'beatport', error: err.message });
  }

  console.log(`[Sync] Completed at ${new Date().toISOString()}`);
  return results;
}

function startScheduler() {
  // Run daily at 6am UTC
  cron.schedule('0 6 * * *', async () => {
    console.log('[Scheduler] Running scheduled sync...');
    try {
      await runSync();
    } catch (err) {
      console.error('[Scheduler] Sync error:', err.message);
    }
  });
  console.log('[Scheduler] Daily sync scheduled for 6am UTC');
}

module.exports = { runSync, startScheduler };
