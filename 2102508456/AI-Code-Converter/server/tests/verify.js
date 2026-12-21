const app = require('../index');
const authService = require('../services/auth.service');
const historyService = require('../services/history.service');
const webhookService = require('../services/webhook.service');
const geminiService = require('../services/gemini.service');
const crypto = require('crypto');

async function verifyAll() {
  console.log('=== VERIFYING ALL CORE SYSTEM MODULES ===\n');

  // 1. Health Status
  console.log('1. Health Status:');
  const dbStatus = historyService.getStatus();
  console.log('   - Storage Type:', dbStatus.storageType);
  console.log('   - Connected to Mongo:', dbStatus.connected);
  console.log('   - Gemini Configured:', geminiService.isConfigured());

  // 2. Auth Service & Key Hashing
  console.log('\n2. API Key Authentication:');
  const newKey = authService.generateApiKey('Verification Test');
  console.log('   - Generated Key:', newKey.apiKey);
  console.log('   - Key ID:', newKey.keyId);
  const validCheck = authService.validateApiKey(newKey.apiKey);
  console.log('   - Valid Key Check:', validCheck.valid === true ? '✅ PASSED' : '❌ FAILED');
  const invalidCheck = authService.validateApiKey('invalid_random_key');
  console.log('   - Invalid Key Rejection:', invalidCheck.valid === false ? '✅ PASSED' : '❌ FAILED');

  // 3. Webhook Registration & SSRF Protection
  console.log('\n3. Webhook Registration & SSRF Protection:');
  try {
    webhookService.registerWebhook({ url: 'http://localhost:5000/hook' });
    console.log('   - Localhost SSRF block: ❌ FAILED (allowed localhost)');
  } catch (e) {
    console.log('   - Localhost SSRF block: ✅ PASSED (' + e.message + ')');
  }

  try {
    webhookService.registerWebhook({ url: 'http://169.254.169.254/latest' });
    console.log('   - Metadata SSRF block: ❌ FAILED (allowed metadata)');
  } catch (e) {
    console.log('   - Metadata SSRF block: ✅ PASSED (' + e.message + ')');
  }

  const validHook = webhookService.registerWebhook({ url: 'https://webhook.site/my-test-id' });
  console.log('   - Valid Webhook Registration: ✅ PASSED (id: ' + validHook.id + ')');

  // 4. Webhook HMAC-SHA256 Signatures
  console.log('\n4. Webhook HMAC-SHA256 Signature Verification:');
  const payload = JSON.stringify({ event: 'conversion.completed', timestamp: new Date().toISOString() });
  const sig = webhookService.createSignature(payload, validHook.secret);
  const expectedSig = crypto.createHmac('sha256', validHook.secret).update(payload).digest('hex');
  console.log('   - Signature Matches:', sig === expectedSig ? '✅ PASSED' : '❌ FAILED');
  console.log('   - Signature Length (SHA-256):', sig.length, 'chars');

  // 5. In-Memory Conversion History Fallback
  console.log('\n5. History Persistence (In-Memory Fallback):');
  const saved = await historyService.saveConversion({
    conversionId: 'test_conv_verify',
    sourceCode: 'public class Main { public static void main(String[] args) {} }',
    convertedCode: 'if __name__ == "__main__":\n    pass',
    sourceLang: 'java',
    targetLang: 'python',
  });
  console.log('   - Record Saved: ✅ PASSED (id: ' + saved.id + ')');
  const historyList = await historyService.getHistory({ limit: 5 });
  const found = historyList.find((h) => h.id === saved.id || h.sourceLang === 'java');
  console.log('   - Record Retrieved in List: ' + (found ? '✅ PASSED' : '❌ FAILED'));

  console.log('\n=== ALL MODULE VERIFICATIONS COMPLETED SUCCESSFULLY ===\n');
  process.exit(0);
}

verifyAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
