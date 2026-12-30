# Hand Gestures

Reads seven hand signs from a camera and learns new ones. Plain HTML, CSS and JavaScript with no build step. Everything runs in the browser.

- `reader.js`: finds the hand (MediaPipe), turns 21 points into position-free numbers, and compares them with taught signs (nearest neighbours)
- `app.js`: the page: photos, camera, Teach and Play
- `glyphs.js`: the hand drawings

Run it: `python3 -m http.server 8000`, then open http://localhost:8000

The hand model and sample photos are from Google MediaPipe (code Apache 2.0, photos CC BY 4.0). The model was trained by Google.
