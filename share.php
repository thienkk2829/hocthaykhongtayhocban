<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

$dir = __DIR__ . '/shared_exams';
if (!is_dir($dir)) {
  mkdir($dir, 0755, true);
  file_put_contents($dir . '/index.html', '');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $raw = file_get_contents('php://input');
  if (!$raw || strlen($raw) > 512000) {
    http_response_code(400);
    echo json_encode(['error' => 'Payload khong hop le hoac qua lon']);
    exit;
  }
  $data = json_decode($raw, true);
  if (!is_array($data) || !isset($data['r'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Thieu du lieu bo de']);
    exit;
  }

  $customId = isset($data['id']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$data['id']) : '';
  if ($customId !== '' && strlen($customId) <= 80) {
    file_put_contents("$dir/$customId.json", $raw);
    echo json_encode(['id' => $customId]);
    exit;
  }

  $chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  $id = '';
  for ($attempt = 0; $attempt < 10; $attempt++) {
    $cand = '';
    for ($i = 0; $i < 6; $i++) {
      $cand .= $chars[random_int(0, strlen($chars) - 1)];
    }
    if (!file_exists("$dir/$cand.json")) {
      $id = $cand;
      break;
    }
  }
  if ($id === '') {
    $id = substr(bin2hex(random_bytes(4)), 0, 8);
  }

  file_put_contents("$dir/$id.json", $raw);
  echo json_encode(['id' => $id]);
  exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  $id = isset($_GET['id']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', $_GET['id']) : '';
  $file = "$dir/$id.json";
  if ($id === '' || !file_exists($file)) {
    http_response_code(404);
    echo json_encode(['error' => 'Khong tim thay bo de']);
    exit;
  }
  echo file_get_contents($file);
  exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);