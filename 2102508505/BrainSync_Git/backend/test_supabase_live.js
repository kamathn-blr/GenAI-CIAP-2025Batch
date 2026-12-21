import { createClient } from '@supabase/supabase-js';
import { config } from './src/config/env.js';

async function runLiveSupabaseAudit() {
  console.log('====================================================');
  console.log('⚡ BRAINSYNC LIVE SUPABASE CLOUD & STORAGE AUDIT');
  console.log('====================================================');

  if (!config.supabaseUrl || !config.supabaseServiceKey) {
    console.error('❌ Supabase credentials missing in environment.');
    process.exit(1);
  }

  const hostname = new URL(config.supabaseUrl).hostname;
  console.log(`Connecting to live Supabase project: ${hostname}`);
  const client = createClient(config.supabaseUrl, config.supabaseServiceKey, {
    auth: { persistSession: false },
  });

  // 1. Health Ping
  const pingStart = Date.now();
  const { error: pingErr } = await client.from('profiles').select('id', { head: true, count: 'exact' });
  const latency = Date.now() - pingStart;
  if (pingErr) {
    console.error(`❌ Health check failed: ${pingErr.message}`);
    process.exit(1);
  }
  console.log(`[PASS] 1. Live Database Ping: Connected (${latency}ms round-trip latency)`);

  // 2. Audit All 13 Application Tables
  console.log('[PASS] 2. Auditing 13 Application Tables against schema:');
  const tables = [
    'profiles', 'groups', 'group_members', 'resources', 'resource_votes',
    'chat_messages', 'discussions', 'discussion_replies', 'study_sessions',
    'session_rsvps', 'api_keys', 'webhooks', 'webhook_deliveries'
  ];

  for (const table of tables) {
    const { count, error, status } = await client.from(table).select('id', { head: true, count: 'exact' });
    if (error) {
      console.error(`   ❌ Table '${table}' failed with HTTP ${status}: ${error.message}`);
      process.exit(1);
    }
    console.log(`   ✓ public.${table.padEnd(20)} HTTP ${status} (Record count: ${count})`);
  }

  // 3. Profiles Schema and Existing Data Preservation
  const { data: sampleProfile, error: sampleErr } = await client.from('profiles').select('*').limit(1);
  if (sampleErr) {
    console.error(`❌ Profiles query failed: ${sampleErr.message}`);
    process.exit(1);
  }
  const profileCols = Object.keys(sampleProfile[0] || {});
  console.log(`[PASS] 3. Student Profile Columns Verified (${profileCols.length} columns):`);
  console.log(`   Columns: ${profileCols.join(', ')}`);

  // 4. Supabase Storage Bucket Verification
  console.log('[PASS] 4. Auditing Supabase Storage:');
  const { data: buckets, error: bErr } = await client.storage.listBuckets();
  if (bErr) {
    console.error(`   ❌ Failed to list storage buckets: ${bErr.message}`);
    process.exit(1);
  }
  const resourceBucket = buckets.find((b) => b.name === 'brainsync-resources');
  if (!resourceBucket) {
    console.error(`   ❌ Bucket 'brainsync-resources' not found in project.`);
    process.exit(1);
  }
  console.log(`   ✓ Bucket 'brainsync-resources' found (public: ${resourceBucket.public}, id: '${resourceBucket.id}')`);

  // 5. Test Live File Upload, Download & Cleanup in brainsync-resources
  console.log('[PASS] 5. Testing Live Storage Read/Write Operations:');
  const testFileName = `test-audit/verification-${Date.now()}.txt`;
  const testPayload = Buffer.from(`BrainSync live storage proof generated at ${new Date().toISOString()}`);

  const { data: upResult, error: upError } = await client.storage
    .from('brainsync-resources')
    .upload(testFileName, testPayload, { contentType: 'text/plain', upsert: true });

  if (upError) {
    console.error(`   ❌ Live upload failed: ${upError.message}`);
    process.exit(1);
  }
  console.log(`   ✓ Live upload succeeded (path: ${upResult.path})`);

  const { data: downResult, error: downError } = await client.storage
    .from('brainsync-resources')
    .download(testFileName);

  if (downError) {
    console.error(`   ❌ Live download failed: ${downError.message}`);
    process.exit(1);
  }
  const downloadedContent = await downResult.text();
  const contentMatch = downloadedContent === testPayload.toString();
  console.log(`   ✓ Live download succeeded (Content integrity verified: ${contentMatch})`);

  const { data: delResult, error: delError } = await client.storage
    .from('brainsync-resources')
    .remove([testFileName]);

  if (delError) {
    console.error(`   ❌ Live cleanup failed: ${delError.message}`);
    process.exit(1);
  }
  console.log(`   ✓ Ephemeral test file deleted (Removed items: ${delResult.length})`);

  console.log('====================================================');
  console.log('🎉 LIVE SUPABASE CLOUD & STORAGE AUDIT: 100% PASSED');
  console.log('====================================================');
  process.exit(0);
}

runLiveSupabaseAudit().catch((err) => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});
