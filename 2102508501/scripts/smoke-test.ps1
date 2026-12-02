param([string]$Base = "http://localhost:3000")
[System.Net.ServicePointManager]::Expect100Continue = $false
$Key = $env:TEST_KEY

function Call($body, $k = $Key) {
  try {
    $r = Invoke-RestMethod -Method Post -Uri "$Base/api/analyze" -Headers @{ "x-api-key" = $k } -ContentType "application/json" -Body ($body | ConvertTo-Json)
    return @{ status = 200; body = $r }
  } catch {
    return @{ status = [int]$_.Exception.Response.StatusCode; body = $_.ErrorDetails.Message }
  }
}

function Show($name, $res, $expected) {
  $ok = ($res.status -eq $expected)
  Write-Host ("[{0}] {1} (status {2}, expected {3})" -f ($(if ($ok) {"PASS"} else {"FAIL"})), $name, $res.status, $expected)
  if ($res.status -eq 200) { $res.body | ConvertTo-Json -Depth 8 } else { $res.body }
  Write-Host "-----"
}

Show "Safe URL" (Call @{ input = "https://www.microsoft.com" }) 200
Show "Phishing-style URL" (Call @{ input = "http://paypa1-secure-login.xyz/verify" }) 200
Show "Safe Browsing test URL" (Call @{ input = "https://testsafebrowsing.appspot.com/s/phishing.html" }) 200
Show "Message mode" (Call @{ type = "message"; input = "From: support@paypal.com`nDear customer, your account will be closed within 24 hours. Click https://paypal-verify.example.net/login and enter your password." }) 200
Show "Wrong API key" (Call @{ input = "https://example.com" } "wrong-key") 401
Show "Missing input" (Call @{ }) 400
Show "Bad type" (Call @{ type = "banana"; input = "hello" }) 400
Show "Too long input" (Call @{ input = ("a" * 5001) }) 400