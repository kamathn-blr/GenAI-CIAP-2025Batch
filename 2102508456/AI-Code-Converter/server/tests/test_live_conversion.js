require('dotenv').config();
const geminiService = require('../services/gemini.service');

async function testLive() {
  console.log('Testing live conversion with Gemini API...');
  console.log('Model:', geminiService.modelName);

  const javaCode = `public class Calculator {
    public static int add(int a, int b) {
        return a + b;
    }
    public static void main(String[] args) {
        System.out.println("Result: " + add(10, 20));
    }
}`;

  console.log('\n--- Converting Java to Python ---');
  const resultPy = await geminiService.convertCode({
    sourceCode: javaCode,
    sourceLang: 'java',
    targetLang: 'python',
  });
  console.log('✅ Java -> Python SUCCESS:');
  console.log(resultPy.convertedCode);

  console.log('\n--- Converting Python to Java ---');
  const pyCode = `def multiply(x, y):
    return x * y

if __name__ == "__main__":
    print(f"Product: {multiply(6, 7)}")`;

  const resultJava = await geminiService.convertCode({
    sourceCode: pyCode,
    sourceLang: 'python',
    targetLang: 'java',
  });
  console.log('✅ Python -> Java SUCCESS:');
  console.log(resultJava.convertedCode);

  console.log('\n--- Testing Code Explanation ---');
  const resultExp = await geminiService.explainCode({
    code: pyCode,
    language: 'python',
  });
  console.log('✅ Explanation SUCCESS (preview):');
  console.log(resultExp.explanation.substring(0, 150) + '...');
}

testLive().catch((err) => {
  console.error('❌ Live test failed:', err);
  process.exit(1);
});
