# uvicorn server:app --host 0.0.0.0 --port 8000
# pip install fastapi uvicorn opencv-python

import cv2
from fastapi import FastAPI
from fastapi.responses import HTMLResponse, StreamingResponse

app = FastAPI()

# Ajusta el índice si tu cámara no es 0
cap = cv2.VideoCapture(0)
cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
cap.set(cv2.CAP_PROP_FPS, 10)

JPEG_QUALITY = 70  # baja a 50–65 si te falta ancho de banda

def mjpeg_generator():
    while True:
        ok, frame = cap.read()
        if not ok:
            continue
        # Codifica a JPG
        ok, jpg = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), JPEG_QUALITY])
        if not ok:
            continue
        data = jpg.tobytes()
        yield (b"--frame\r\n"
               b"Content-Type: image/jpeg\r\n"
               b"Content-Length: " + str(len(data)).encode() + b"\r\n\r\n" +
               data + b"\r\n")

@app.get("/", response_class=HTMLResponse)
def index():
    return """
    <!doctype html>
    <html>
      <head><meta charset="utf-8"><title>Stream</title></head>
      <body style="margin:0; background:#111; display:grid; place-items:center; height:100vh;">
        <img src="/mjpeg" style="max-width:100vw; max-height:100vh;" />
      </body>
    </html>
    """

@app.get("/mjpeg")
def mjpeg():
    return StreamingResponse(
        mjpeg_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )
