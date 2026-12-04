import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

async function testGemini() {
  console.log('================================================================');
  console.log('🤖 BRAINSYNC GOOGLE GEMINI API INTEGRATION VERIFICATION');
  console.log('================================================================');
  console.log(`Model Target: gemini-2.5-flash`);
  console.log(`SDK Package:  @google/genai (Official Google GenAI SDK)`);
  console.log(`API Key:      ${apiKey ? `${apiKey.substring(0, 8)}...${apiKey.slice(-4)} (Configured)` : 'NOT_SET (Missing in backend/.env)'}`);
  console.log('----------------------------------------------------------------');

  if (!apiKey || apiKey.trim() === '' || apiKey.includes('placeholder')) {
    console.log('⚠️  Status: PENDING GEMINI API KEY CREDENTIAL');
    console.log('');
    console.log('To activate and verify live AI responses:');
    console.log('1. Go to Google AI Studio: https://aistudio.google.com/app/apikey');
    console.log('2. Click "Create API Key" (100% free with no credit card required).');
    console.log('3. Open backend/.env and paste your key:');
    console.log('     GEMINI_API_KEY=AIzaSy...');
    console.log('4. Re-run this verification: npm run ai:verify');
    console.log('================================================================');
    return false;
  }

  try {
    console.log('Sending live test prompt to Google Gemini 2.5 Flash...');
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: 'Explain the difference between TCP and UDP in 2 sentences for computer engineering students.',
    });

    console.log('✅ LIVE GEMINI RESPONSE RECEIVED SUCCESSFULLY:');
    console.log('----------------------------------------------------------------');
    console.log(response.text);
    console.log('----------------------------------------------------------------');
    console.log('🎉 Google Gemini API integration is 100% operational!');
    console.log('================================================================');
    return true;
  } catch (error) {
    console.error('❌ Gemini API Error:', error.message);
    if (error.status === 400 || error.message.includes('API_KEY_INVALID')) {
      console.error('The provided GEMINI_API_KEY is invalid. Please check your key at https://aistudio.google.com/app/apikey');
    }
    console.log('================================================================');
    return false;
  }
}

testGemini();
