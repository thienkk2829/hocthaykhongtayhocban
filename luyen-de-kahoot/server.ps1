param(
  [int]$Port = 8787
)

$ErrorActionPreference = "Stop"
$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataRoot = Join-Path $rootDir "data\users"
$utf8 = New-Object System.Text.UTF8Encoding($false)

if (!(Test-Path $dataRoot)) {
  New-Item -ItemType Directory -Path $dataRoot -Force | Out-Null
}

function Is-SafeUser($name) {
  return ($name -match '^[a-zA-Z0-9._-]{2,32}$') -and ($name -notmatch '\.\.')
}

function Is-SafeId($id) {
  return ($id -match '^[a-zA-Z0-9._-]{1,80}$') -and ($id -notmatch '\.\.')
}

function Ensure-UserDirs($username) {
  $uDir = Join-Path $dataRoot $username
  $examsDir = Join-Path $uDir "exams"
  $trashDir = Join-Path $uDir "trash"
  foreach ($d in @($uDir, $examsDir, $trashDir)) {
    if (!(Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
  }
  return $uDir
}

function Read-BodyUtf8($req) {
  $reader = New-Object System.IO.StreamReader($req.InputStream, $utf8)
  try { return $reader.ReadToEnd() } finally { $reader.Close() }
}

function Send-Bytes($res, [byte[]]$bytes, [string]$contentType, [int]$status = 200) {
  $res.StatusCode = $status
  $res.ContentType = $contentType
  $res.Headers["Cache-Control"] = "no-store"
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
  $res.OutputStream.Close()
}

function Send-Json($res, [string]$jsonText, [int]$status = 200) {
  Send-Bytes $res ($utf8.GetBytes($jsonText)) "application/json; charset=utf-8" $status
}

function Get-MimeType($ext) {
  switch ($ext.ToLower()) {
    ".html" { return "text/html; charset=utf-8" }
    ".css"  { return "text/css; charset=utf-8" }
    ".js"   { return "application/javascript; charset=utf-8" }
    ".json" { return "application/json; charset=utf-8" }
    ".svg"  { return "image/svg+xml" }
    ".png"  { return "image/png" }
    ".jpg"  { return "image/jpeg" }
    ".jpeg" { return "image/jpeg" }
    ".gif"  { return "image/gif" }
    ".webp" { return "image/webp" }
    ".ico"  { return "image/x-icon" }
    default { return "application/octet-stream" }
  }
}

$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)

try {
  $listener.Start()
} catch {
  Write-Host "Cong $Port dang chay san. Dang mo trinh duyet..." -ForegroundColor Yellow
  Start-Process "http://localhost:$Port/home"
  exit 0
}

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  QuizPop dang chay tai: http://localhost:$Port/" -ForegroundColor Green
Write-Host "  Thu muc luu User & De: $dataRoot" -ForegroundColor Green
Write-Host "  Giu cua so nay mo khi dang dung app (Ctrl+C de tat)" -ForegroundColor Yellow
Write-Host "====================================================" -ForegroundColor Cyan

Start-Process "http://localhost:$Port/home"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    try {
      $method = $req.HttpMethod.ToUpper()
      $path = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)

      if ($path -eq "/api/health" -and $method -eq "GET") {
        Send-Json $res '{"ok":true,"storage":"disk","dataDir":"data/users"}'
        continue
      }

      if ($path -eq "/api/bootstrap" -and $method -eq "GET") {
        $usersFile = Join-Path $dataRoot "users.json"
        $sessFile = Join-Path $dataRoot "session.json"
        $usersJson = "[]"
        $sessJson = '{"activeUserId":null}'
        if (Test-Path $usersFile) {
          $t = ([System.IO.File]::ReadAllText($usersFile, $utf8)).Trim()
          if ($t.StartsWith("[")) { $usersJson = $t }
        }
        if (Test-Path $sessFile) {
          $t = ([System.IO.File]::ReadAllText($sessFile, $utf8)).Trim()
          if ($t.StartsWith("{")) { $sessJson = $t }
        }
        Send-Json $res ("{`"users`":$usersJson,`"session`":$sessJson}")
        continue
      }

      if ($path -eq "/api/users-index" -and $method -eq "POST") {
        $body = Read-BodyUtf8 $req
        [System.IO.File]::WriteAllText((Join-Path $dataRoot "users.json"), $body, $utf8)
        Send-Json $res '{"ok":true}'
        continue
      }

      if ($path -eq "/api/session" -and $method -eq "POST") {
        $body = Read-BodyUtf8 $req
        [System.IO.File]::WriteAllText((Join-Path $dataRoot "session.json"), $body, $utf8)
        Send-Json $res '{"ok":true}'
        continue
      }

      if ($path -match '^/api/user/([^/]+)/profile$' -and $method -eq "PUT") {
        $uname = $Matches[1]
        if (!(Is-SafeUser $uname)) { Send-Json $res '{"ok":false,"error":"Invalid username"}' 400; continue }
        $uDir = Ensure-UserDirs $uname
        $body = Read-BodyUtf8 $req
        [System.IO.File]::WriteAllText((Join-Path $uDir "profile.json"), $body, $utf8)
        Send-Json $res '{"ok":true}'
        continue
      }

      if ($path -match '^/api/user/([^/]+)$' -and $method -eq "DELETE") {
        $uname = $Matches[1]
        if (!(Is-SafeUser $uname)) { Send-Json $res '{"ok":false,"error":"Invalid username"}' 400; continue }
        $uDir = Join-Path $dataRoot $uname
        if (Test-Path $uDir) { Remove-Item -Path $uDir -Recurse -Force }
        Send-Json $res '{"ok":true}'
        continue
      }

      if ($path -match '^/api/user/([^/]+)/data$' -and $method -eq "GET") {
        $uname = $Matches[1]
        if (!(Is-SafeUser $uname)) { Send-Json $res '{"ok":false,"error":"Invalid username"}' 400; continue }
        $uDir = Ensure-UserDirs $uname
        $stateFile = Join-Path $uDir "state.json"
        $stateJson = '{"currentExamId":null}'
        if (Test-Path $stateFile) {
          $st = ([System.IO.File]::ReadAllText($stateFile, $utf8)).Trim()
          if ($st.StartsWith("{")) { $stateJson = $st }
        }

        $examList = New-Object System.Collections.Generic.List[string]
        foreach ($f in (Get-ChildItem -Path (Join-Path $uDir "exams") -Filter "*.json" -File -ErrorAction SilentlyContinue)) {
          $txt = ([System.IO.File]::ReadAllText($f.FullName, $utf8)).Trim()
          if ($txt.StartsWith("{")) { $examList.Add($txt) }
        }

        $trashList = New-Object System.Collections.Generic.List[string]
        foreach ($f in (Get-ChildItem -Path (Join-Path $uDir "trash") -Filter "*.json" -File -ErrorAction SilentlyContinue)) {
          $txt = ([System.IO.File]::ReadAllText($f.FullName, $utf8)).Trim()
          if ($txt.StartsWith("{")) { $trashList.Add($txt) }
        }

        $examsArr = "[" + ($examList -join ",") + "]"
        $trashArr = "[" + ($trashList -join ",") + "]"
        Send-Json $res ("{`"state`":$stateJson,`"library`":$examsArr,`"trash`":$trashArr}")
        continue
      }

      if ($path -match '^/api/user/([^/]+)/state$' -and $method -eq "PUT") {
        $uname = $Matches[1]
        if (!(Is-SafeUser $uname)) { Send-Json $res '{"ok":false}' 400; continue }
        $uDir = Ensure-UserDirs $uname
        $body = Read-BodyUtf8 $req
        [System.IO.File]::WriteAllText((Join-Path $uDir "state.json"), $body, $utf8)
        Send-Json $res '{"ok":true}'
        continue
      }

      if ($path -match '^/api/user/([^/]+)/exams/([^/]+)$') {
        $uname = $Matches[1]; $eid = $Matches[2]
        if (!(Is-SafeUser $uname) -or !(Is-SafeId $eid)) { Send-Json $res '{"ok":false}' 400; continue }
        $uDir = Ensure-UserDirs $uname
        $examFile = Join-Path (Join-Path $uDir "exams") "$eid.json"
        $trashFile = Join-Path (Join-Path $uDir "trash") "$eid.json"
        if ($method -eq "PUT") {
          $body = Read-BodyUtf8 $req
          [System.IO.File]::WriteAllText($examFile, $body, $utf8)
          if (Test-Path $trashFile) { Remove-Item $trashFile -Force }
          Send-Json $res '{"ok":true}'
          continue
        }
        if ($method -eq "DELETE") {
          if (Test-Path $examFile) { Remove-Item $examFile -Force }
          Send-Json $res '{"ok":true}'
          continue
        }
      }

      if ($path -match '^/api/user/([^/]+)/trash/([^/]+)$') {
        $uname = $Matches[1]; $eid = $Matches[2]
        if (!(Is-SafeUser $uname) -or !(Is-SafeId $eid)) { Send-Json $res '{"ok":false}' 400; continue }
        $uDir = Ensure-UserDirs $uname
        $examFile = Join-Path (Join-Path $uDir "exams") "$eid.json"
        $trashFile = Join-Path (Join-Path $uDir "trash") "$eid.json"
        if ($method -eq "PUT") {
          $body = Read-BodyUtf8 $req
          [System.IO.File]::WriteAllText($trashFile, $body, $utf8)
          if (Test-Path $examFile) { Remove-Item $examFile -Force }
          Send-Json $res '{"ok":true}'
          continue
        }
        if ($method -eq "DELETE") {
          if (Test-Path $trashFile) { Remove-Item $trashFile -Force }
          Send-Json $res '{"ok":true}'
          continue
        }
      }

      if ($path -match '^/api/user/([^/]+)/trash$' -and $method -eq "DELETE") {
        $uname = $Matches[1]
        if (!(Is-SafeUser $uname)) { Send-Json $res '{"ok":false}' 400; continue }
        $uDir = Ensure-UserDirs $uname
        Get-ChildItem -Path (Join-Path $uDir "trash") -Filter "*.json" -File -ErrorAction SilentlyContinue | Remove-Item -Force
        Send-Json $res '{"ok":true}'
        continue
      }

      if ($path -match '^/api/shared-exam/([^/]+)$' -and $method -eq "GET") {
        $eid = $Matches[1]
        if (!(Is-SafeId $eid)) { Send-Json $res '{"ok":false}' 400; continue }
        $foundFile = $null
        $ownerName = ""
        foreach ($uDir in (Get-ChildItem -Path $dataRoot -Directory -ErrorAction SilentlyContinue)) {
          $cand = Join-Path (Join-Path $uDir.FullName "exams") "$eid.json"
          if (Test-Path $cand) {
            $foundFile = $cand
            $ownerName = $uDir.Name
            $profPath = Join-Path $uDir.FullName "profile.json"
            if (Test-Path $profPath) {
              try {
                $prof = [System.IO.File]::ReadAllText($profPath, $utf8) | ConvertFrom-Json
                if ($prof -and $prof.displayName) { $ownerName = [string]$prof.displayName }
              } catch {}
            }
            break
          }
        }
        if ($foundFile) {
          try {
            $examObj = [System.IO.File]::ReadAllText($foundFile, $utf8) | ConvertFrom-Json
            $examObj | Add-Member -NotePropertyName "ownerDisplayName" -NotePropertyValue $ownerName -Force
            $outJson = $examObj | ConvertTo-Json -Depth 20 -Compress
            Send-Json $res $outJson 200
          } catch {
            $raw = [System.IO.File]::ReadAllText($foundFile, $utf8)
            Send-Json $res $raw 200
          }
          continue
        }
        Send-Json $res '{"ok":false,"error":"NotFound"}' 404
        continue
      }

      if ($path -match '^/api/shared-exam/([^/]+)/attempt$' -and $method -eq "POST") {
        $eid = $Matches[1]
        if (!(Is-SafeId $eid)) { Send-Json $res '{"ok":false}' 400; continue }
        $body = Read-BodyUtf8 $req
        try { $att = $body | ConvertFrom-Json } catch { Send-Json $res '{"ok":false}' 400; continue }
        $foundFile = $null
        foreach ($uDir in (Get-ChildItem -Path $dataRoot -Directory -ErrorAction SilentlyContinue)) {
          $cand = Join-Path (Join-Path $uDir.FullName "exams") "$eid.json"
          if (Test-Path $cand) { $foundFile = $cand; break }
        }
        if ($foundFile) {
          $examObj = [System.IO.File]::ReadAllText($foundFile, $utf8) | ConvertFrom-Json
          $list = New-Object System.Collections.ArrayList
          if ($examObj.attempts) {
            foreach ($item in $examObj.attempts) { [void]$list.Add($item) }
          }
          $exists = $false
          if ($att.id) {
            foreach ($item in $list) {
              if ($item.id -eq $att.id) { $exists = $true; break }
            }
          }
          if (!$exists) { [void]$list.Add($att) }
          $examObj | Add-Member -NotePropertyName "attempts" -NotePropertyValue @($list) -Force
          [System.IO.File]::WriteAllText($foundFile, ($examObj | ConvertTo-Json -Depth 20), $utf8)
          Send-Json $res ('{"ok":true,"attemptNumber":' + $list.Count + '}') 200
          continue
        }
        $fallbackDir = Join-Path (Split-Path $dataRoot -Parent) "shared_attempts"
        if (!(Test-Path $fallbackDir)) { New-Item -ItemType Directory -Path $fallbackDir -Force | Out-Null }
        $fbFile = Join-Path $fallbackDir "$eid.json"
        $fbList = New-Object System.Collections.ArrayList
        if (Test-Path $fbFile) {
          try {
            $oldFb = [System.IO.File]::ReadAllText($fbFile, $utf8) | ConvertFrom-Json
            foreach ($item in $oldFb) { [void]$fbList.Add($item) }
          } catch {}
        }
        [void]$fbList.Add($att)
        [System.IO.File]::WriteAllText($fbFile, ($fbList | ConvertTo-Json -Depth 10), $utf8)
        Send-Json $res ('{"ok":true,"attemptNumber":' + $fbList.Count + '}') 200
        continue
      }
      if ($path -eq "/" -or $path -eq "") { $path = "/index.html" }
      $rel = $path.TrimStart("/").Replace("/", "\")
      if ($rel -match '\.\.' -or $rel.StartsWith("data\")) {
        Send-Json $res '{"error":"Forbidden"}' 403
        continue
      }
      $filePath = Join-Path $rootDir $rel
      # SPA_FALLBACK
      if (!(Test-Path $filePath -PathType Leaf) -and !([System.IO.Path]::HasExtension($filePath))) { $filePath = Join-Path $rootDir 'index.html' }
      if (Test-Path $filePath -PathType Leaf) {
        $ext = [System.IO.Path]::GetExtension($filePath)
        $bytes = [System.IO.File]::ReadAllBytes($filePath)
        Send-Bytes $res $bytes (Get-MimeType $ext) 200
      } else {
        Send-Json $res '{"error":"Not found"}' 404
      }
    } catch {
      Write-Host "Loi xu ly yeu cau: $_" -ForegroundColor Red
      try { Send-Json $res '{"ok":false,"error":"Internal server error"}' 500 } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}