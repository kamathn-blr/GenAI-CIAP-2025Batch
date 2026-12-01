import test from 'node:test';
import assert from 'node:assert/strict';
import { deterministicAstFallback } from '../lib/gemini.js';
import { analyzeJavaSyntax } from '../lib/self-healing.js';
import { analyzePythonCompatibility } from '../lib/compatibility.js';
import { validatePythonSource } from '../lib/security.js';

const supportedCorpus = [
  ['Hello World', 'print("Hello, World!")'],
  ['variables and arithmetic', 'a = 12\nb = 5\nprint(a + b)'],
  ['conditional statements', 'x = 7\nif x > 5:\n    print("large")\nelse:\n    print("small")'],
  ['for and while loops', 'total = 0\nfor i in range(5):\n    total += i\nwhile total < 12:\n    total += 1\nprint(total)'],
  ['functions', 'def square(x: int) -> int:\n    return x * x\nprint(square(6))'],
  ['recursion', 'def fact(n: int) -> int:\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nprint(fact(5))'],
  ['lists and dictionaries', 'items = [1, 2, 3]\ncounts = {"a": 1}\ncounts["b"] = 2\nprint(len(items))'],
  ['classes and constructors', 'class Person:\n    def __init__(self, name: str):\n        self.name = name\n    def greet(self) -> str:\n        return "Hi " + self.name\np = Person("Ada")\nprint(p.greet())'],
  ['inheritance', 'class Animal:\n    def speak(self) -> str:\n        return "sound"\nclass Dog(Animal):\n    def speak(self) -> str:\n        return "woof"\nd = Dog()\nprint(d.speak())'],
  ['exception handling', 'try:\n    raise ValueError("bad")\nexcept ValueError:\n    print("handled")'],
  ['nested loops', 'for i in range(2):\n    for j in range(2):\n        print(i, j)'],
];

test('final 11-case supported conversion corpus produces structurally valid Java', () => {
  for (const [name, source] of supportedCorpus) {
    const input = validatePythonSource(source);
    assert.equal(input.valid, true, `${name}: Python input should validate`);
    const java = deterministicAstFallback(source);
    const structural = analyzeJavaSyntax(java);
    assert.equal(structural.isValid, true, `${name}: ${structural.issues.join('; ')}`);
    assert.match(java, /public class Solution/);
  }
});

test('final corpus rejects malformed Python, Java, C++, and empty input', () => {
  for (const source of [
    'def broken(:\n    print("never")',
    'public class Wrong { public static void main(String[] args) {} }',
    '#include <iostream>\nint main() { std::cout << "wrong"; }',
    '   ',
  ]) {
    assert.equal(validatePythonSource(source).valid, false);
  }
});

test('final corpus labels unsupported Python libraries for manual migration', () => {
  const report = analyzePythonCompatibility('import definitely_unknown_package\nprint("x")');
  assert.equal(report.dependencies.length, 1);
  assert.equal(report.dependencies[0].classification, 'Unknown');
  assert.equal(report.dependencies[0].compileVerified, false);
  assert.match(report.dependencies[0].manualMigration, /manually/i);
});
