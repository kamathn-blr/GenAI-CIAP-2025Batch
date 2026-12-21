import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageMismatch } from './src/utils/languageDetector.js';

test('1. Python selected but Java code pasted -> Mismatch detected', () => {
  const javaCode = `
public class Sorter {
    public static void bubbleSort(int[] arr) {
        int n = arr.length;
        System.out.println("Sorting array");
        for (int i = 0; i < n; i++) {
            System.out.print(arr[i]);
        }
    }
}
`;
  const result = detectLanguageMismatch('python', javaCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'java');
  assert.equal(result.detectedLanguageLabel, 'Java');
  assert.equal(result.selectedLanguageLabel, 'Python');
});

test('2. Java selected but Python code pasted -> Mismatch detected', () => {
  const pythonCode = `
def has_duplicates(arr):
    # Inefficient O(n^2) nested loop approach
    for i in range(len(arr)):
        for j in range(i + 1, len(arr)):
            if arr[i] == arr[j]:
                return True
    return False
`;
  const result = detectLanguageMismatch('java', pythonCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'python');
  assert.equal(result.detectedLanguageLabel, 'Python');
  assert.equal(result.selectedLanguageLabel, 'Java');
});

test('3. C selected but JavaScript code pasted -> Mismatch detected', () => {
  const jsCode = `
function findPairWithSum(nums, target) {
    const map = new Map();
    console.log("Checking target sum:", target);
    for (let i = 0; i < nums.length; i++) {
        if (nums[i] === target) return [i];
    }
    return null;
}
`;
  const result = detectLanguageMismatch('c', jsCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'javascript');
  assert.equal(result.detectedLanguageLabel, 'JavaScript');
  assert.equal(result.selectedLanguageLabel, 'C');
});

test('4. JavaScript selected but Python code pasted -> Mismatch detected', () => {
  const pythonCode = `
def fib(n):
    if n <= 1:
        return n
    elif n == 2:
        return 1
    return fib(n - 1) + fib(n - 2)
`;
  const result = detectLanguageMismatch('javascript', pythonCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'python');
  assert.equal(result.detectedLanguageLabel, 'Python');
  assert.equal(result.selectedLanguageLabel, 'JavaScript');
});

test('5. C selected but C++ code pasted -> Mismatch detected', () => {
  const cppCode = `
#include <iostream>
#include <vector>

using namespace std;

int main() {
    vector<int> nums = {1, 2, 3};
    cout << "Size: " << nums.size() << endl;
    return 0;
}
`;
  const result = detectLanguageMismatch('c', cppCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'cpp');
  assert.equal(result.detectedLanguageLabel, 'C++');
  assert.equal(result.selectedLanguageLabel, 'C');
});

test('6. Python selected but JavaScript code pasted -> Mismatch detected', () => {
  const jsCode = `
const calculateSum = (arr) => {
    let total = 0;
    arr.forEach(x => { total += x; });
    console.log("Total is:", total);
    return total;
};
`;
  const result = detectLanguageMismatch('python', jsCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'javascript');
  assert.equal(result.detectedLanguageLabel, 'JavaScript');
});

test('7. JavaScript selected but Java code pasted -> Mismatch detected', () => {
  const javaCode = `
public class BinarySearch {
    public static int search(int[] arr, int target) {
        int low = 0, high = arr.length - 1;
        System.out.println("Starting binary search");
        while (low <= high) {
            int mid = low + (high - low) / 2;
            if (arr[mid] == target) return mid;
            if (arr[mid] < target) low = mid + 1;
            else high = mid - 1;
        }
        return -1;
    }
}
`;
  const result = detectLanguageMismatch('javascript', javaCode);
  assert.equal(result.isMismatch, true);
  assert.equal(result.detectedLanguage, 'java');
  assert.equal(result.detectedLanguageLabel, 'Java');
});

test('8. Matching language selected -> No mismatch', () => {
  const pythonCode = `
def process_data(items):
    total = 0
    for x in items:
        total += x
    return total
`;
  const result = detectLanguageMismatch('python', pythonCode);
  assert.equal(result.isMismatch, false);
});

test('9. Ambiguous short snippet -> No mismatch (do not falsely block)', () => {
  const ambiguousCode = `
int a = 10;
int b = 20;
int c = a + b;
return c;
`;
  const resultC = detectLanguageMismatch('c', ambiguousCode);
  assert.equal(resultC.isMismatch, false);

  const resultCpp = detectLanguageMismatch('cpp', ambiguousCode);
  assert.equal(resultCpp.isMismatch, false);

  const resultJava = detectLanguageMismatch('java', ambiguousCode);
  assert.equal(resultJava.isMismatch, false);
});

test('10. Very short code (< 35 chars) -> No mismatch', () => {
  const shortSnippet = 'x = 10\nprint(x)';
  const result = detectLanguageMismatch('java', shortSnippet);
  assert.equal(result.isMismatch, false);
});

test('11. Empty or whitespace code -> No mismatch', () => {
  assert.equal(detectLanguageMismatch('python', '').isMismatch, false);
  assert.equal(detectLanguageMismatch('python', '   \n\t  ').isMismatch, false);
  assert.equal(detectLanguageMismatch('python', null).isMismatch, false);
});

test('12. C++ selected with pure C code -> No mismatch (C is valid in C++)', () => {
  const cCode = `
#include <stdio.h>
#include <stdlib.h>

int main() {
    int *arr = (int *)malloc(10 * sizeof(int));
    printf("Allocated array\\n");
    free(arr);
    return 0;
}
`;
  const result = detectLanguageMismatch('cpp', cCode);
  assert.equal(result.isMismatch, false);
});

test('13. Built-in CODE_EXAMPLES match their designated languages', () => {
  const pyCode = `def has_duplicates(arr):
    for i in range(len(arr)):
        for j in range(i + 1, len(arr)):
            if arr[i] == arr[j]:
                return True
    return False`;
  assert.equal(detectLanguageMismatch('python', pyCode).isMismatch, false);

  const javaCode = `public class Sorter {
    public static void bubbleSort(int[] arr) {
        int n = arr.length;
        for (int i = 0; i < n - 1; i++) {
            for (int j = 0; j < n - i - 1; j++) {
                if (arr[j] > arr[j + 1]) {
                    int temp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = temp;
                }
            }
        }
    }
}`;
  assert.equal(detectLanguageMismatch('java', javaCode).isMismatch, false);

  const cppCode = `#include <vector>
#include <unordered_map>

bool hasDuplicate(const std::vector<int>& nums) {
    std::unordered_map<int, bool> seen;
    for (int num : nums) {
        if (seen[num]) return true;
        seen[num] = true;
    }
    return false;
}`;
  assert.equal(detectLanguageMismatch('cpp', cppCode).isMismatch, false);

  const jsCode = `function findPairWithSum(nums, target) {
    for (let i = 0; i < nums.length; i++) {
        for (let j = i + 1; j < nums.length; j++) {
            if (nums[i] + nums[j] === target) {
                return [nums[i], nums[j]];
            }
        }
    }
    return null;
}`;
  assert.equal(detectLanguageMismatch('javascript', jsCode).isMismatch, false);
});
