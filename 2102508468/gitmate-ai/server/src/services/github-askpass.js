const token = process.env.GITHUB_TOKEN

if (!token) {
  process.exitCode = 1
} else {
  process.stdout.write(token)
}
