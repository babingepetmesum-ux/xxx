@echo off
title Wind of Soltia: Shido Chronicles — Local Server
echo Menjalankan server lokal untuk Wind of Soltia di http://localhost:8788 ...
echo Catatan: Koneksi MetaMask ke Shido Network berjalan paling stabil lewat http://localhost:8788
echo Tekan Ctrl+C di jendela ini untuk menghentikan server.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$root = '%~dp0'.TrimEnd('\'); " ^
  "$listener = New-Object System.Net.HttpListener; " ^
  "$listener.Prefixes.Add('http://localhost:8788/'); " ^
  "$listener.Start(); " ^
  "Start-Process 'http://localhost:8788/index.html'; " ^
  "$mime = @{ '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.webp'='image/webp'; '.jpg'='image/jpeg'; '.sol'='text/plain; charset=utf-8'; '.md'='text/markdown; charset=utf-8' }; " ^
  "while ($listener.IsListening) { " ^
  "  $ctx = $listener.GetContext(); " ^
  "  $rel = $ctx.Request.Url.AbsolutePath.TrimStart('/'); " ^
  "  if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }; " ^
  "  $rel = $rel -replace '/', '\'; " ^
  "  $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel)); " ^
  "  if (-not $full.StartsWith($root) -or -not (Test-Path $full -PathType Leaf)) { " ^
  "    $ctx.Response.StatusCode = 404; " ^
  "    $buf = [System.Text.Encoding]::UTF8.GetBytes('Not Found'); " ^
  "    $ctx.Response.OutputStream.Write($buf, 0, $buf.Length); " ^
  "    $ctx.Response.Close(); continue; " ^
  "  }; " ^
  "  $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant(); " ^
  "  $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }; " ^
  "  $bytes = [System.IO.File]::ReadAllBytes($full); " ^
  "  $ctx.Response.ContentLength64 = $bytes.Length; " ^
  "  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length); " ^
  "  $ctx.Response.Close(); " ^
  "}"
