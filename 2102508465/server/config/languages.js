export const languages = [
  { id: 'python', name: 'Python', extension: '.py' },
  { id: 'javascript', name: 'JavaScript', extension: '.js' },
  { id: 'java', name: 'Java', extension: '.java' },
  { id: 'c', name: 'C', extension: '.c' },
  { id: 'cpp', name: 'C++', extension: '.cpp' },
]

const languageAliases = new Map([
  ['python', 'python'],
  ['py', 'python'],
  ['javascript', 'javascript'],
  ['js', 'javascript'],
  ['java', 'java'],
  ['c', 'c'],
  ['c++', 'cpp'],
  ['cpp', 'cpp'],
])

export function normalizeLanguage(value) {
  if (typeof value !== 'string') return null
  const id = languageAliases.get(value.trim().toLowerCase())
  return languages.find((language) => language.id === id) || null
}
