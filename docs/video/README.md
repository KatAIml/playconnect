# How the demo video is made

The film in `docs/media/PlayConnect_Demo_and_Pitch.mp4` is generated from code, so it can be rebuilt after any UI change.

1. `capture.py`, `capture2.py`: Playwright drives the running app (`npm run demo` or `npm run dev`) and saves phone-sized and desktop screenshots.
2. `script.json` + `tts.py`: the narration, one paragraph per scene, read by a neural text-to-speech voice (edge-tts).
3. `render.py`: draws each scene at 1920×1080 and 30 fps. It uses 3D-tilted phone mockups, eased camera moves, animated captions, the architecture diagram, the pattern cards and the test counters. It then mixes the narration with a generated ambient soundtrack and encodes the result with ffmpeg.
4. `hero.py`: the README banner and screenshot strip.

```bash
pip install playwright edge-tts opencv-python pillow numpy imageio-ffmpeg
python capture.py <dir>/shots && python capture2.py <dir>/shots
python tts.py <dir>          # writes <dir>/audio/*.mp3
python render.py <dir> out.mp4
```
