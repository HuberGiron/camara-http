const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const handStatus = document.getElementById('handStatus');
const cameraPicker = document.getElementById('cameraPicker');
const modelPicker = document.getElementById('modelPicker');
const mjpegImg = document.getElementById('mjpegSource');

let hands, pose;
let currentModel = 'none';
let currentStream = null;

let useLocalCamera = false;
let useMjpeg = false;
let detecting = false;
let inFlight = false;

function setupModels() {
  hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
  });
  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.75,
    minTrackingConfidence: 0.75
  });
  hands.onResults(drawHandResults);

  pose = new Pose({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
  });
  pose.setOptions({
    modelComplexity: 1,
    smoothLandmarks: true,
    enableSegmentation: false,
    minDetectionConfidence: 0.6,
    minTrackingConfidence: 0.6
  });
  pose.onResults(drawPoseResults);
}

function drawHandResults(results) {
  if (!detecting) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (results.image) ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);

  if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
    handStatus.innerText = "No se detecta ninguna mano";
    return;
  }

  results.multiHandLandmarks.forEach((landmarks) => {
    drawConnectors(ctx, landmarks, HAND_CONNECTIONS, { color: 'red', lineWidth: 3 });
    drawLandmarks(ctx, landmarks, { color: 'white', radius: 5 });
  });

  handStatus.innerText = "Mano(s) detectada(s)";
}

function drawPoseResults(results) {
  if (!detecting) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (results.image) ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);

  if (!results.poseLandmarks || results.poseLandmarks.length === 0) {
    handStatus.innerText = "No se detecta ninguna persona";
    return;
  }

  // ✅ TODOS los nodos + conexiones completas
  drawConnectors(ctx, results.poseLandmarks, POSE_CONNECTIONS, { color: 'red', lineWidth: 3 });
  drawLandmarks(ctx, results.poseLandmarks, { color: 'white', radius: 4 });

  handStatus.innerText = "Persona detectada";
}

/* ===== Fuentes ===== */

function stopAllSources() {
  if (currentStream) {
    currentStream.getTracks().forEach(t => t.stop());
    currentStream = null;
  }
  useLocalCamera = false;

  useMjpeg = false;
  mjpegImg.src = "";

  inFlight = false;
}

function startDeviceCamera() {
  stopAllSources();
  navigator.mediaDevices.getUserMedia({ video: true })
    .then(stream => {
      currentStream = stream;
      useLocalCamera = true;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      video.play();

      video.onloadedmetadata = () => {
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        loopFromVideo(video);
      };
    })
    .catch(err => {
      console.error(err);
      handStatus.innerText = "Error: no se pudo abrir la cámara del dispositivo.";
    });
}

function loopFromVideo(video) {
  async function frameLoop() {
    if (!useLocalCamera) return;

    if (!detecting || currentModel === 'none') {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      requestAnimationFrame(frameLoop);
      return;
    }

    if (!inFlight) {
      inFlight = true;
      try {
        if (currentModel === 'hands') await hands.send({ image: video });
        else if (currentModel === 'pose') await pose.send({ image: video });
      } finally {
        inFlight = false;
      }
    }

    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
}

function startMjpegStream() {
  stopAllSources();
  useMjpeg = true;

  mjpegImg.src = "/mjpeg";

  const ensureSize = setInterval(() => {
    if (!useMjpeg) { clearInterval(ensureSize); return; }
    if (mjpegImg.naturalWidth > 0 && mjpegImg.naturalHeight > 0) {
      canvas.width = mjpegImg.naturalWidth;
      canvas.height = mjpegImg.naturalHeight;
      clearInterval(ensureSize);
      loopFromMjpeg();
    }
  }, 100);
}

function loopFromMjpeg() {
  async function frameLoop() {
    if (!useMjpeg) return;

    if (mjpegImg.naturalWidth === 0) {
      requestAnimationFrame(frameLoop);
      return;
    }

    if (!detecting || currentModel === 'none') {
      ctx.drawImage(mjpegImg, 0, 0, canvas.width, canvas.height);
      requestAnimationFrame(frameLoop);
      return;
    }

    if (!inFlight) {
      inFlight = true;
      try {
        if (currentModel === 'hands') await hands.send({ image: mjpegImg });
        else if (currentModel === 'pose') await pose.send({ image: mjpegImg });
      } finally {
        inFlight = false;
      }
    }

    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
}

/* ===== UI ===== */

cameraPicker.addEventListener('change', () => {
  const v = cameraPicker.value;
  if (v === 'device') startDeviceCamera();
  else if (v === 'mjpeg') startMjpegStream();
  else stopAllSources();
});

modelPicker.addEventListener('change', () => {
  currentModel = modelPicker.value;
  detecting = currentModel !== 'none';
  handStatus.innerText = detecting ? 'Esperando detección...' : 'Sin detección';
});

setupModels();

// Por defecto: stream del servidor
cameraPicker.value = 'mjpeg';
startMjpegStream();
