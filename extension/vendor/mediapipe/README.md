# Bundled MediaPipe head segmentation

Copyright Google LLC. Runtime and model licensed under Apache-2.0; see LICENSE.

- Runtime: `@mediapipe/tasks-vision` 1.2.3 from the official npm registry.
- Model: Google Selfie Multiclass 256 × 256, float32, version 1.
- Sources and npm tarball integrity: SOURCES.json.
- Included runtime files are the classic-worker JS bundle and its non-module WASM loader/binary. Unused ES-module variants are omitted.
- Hair, face-skin and connected accessories (such as glasses) are used to extract the dominant head; no face generation or recognition is performed.
- All runtime code and model weights load from this extension. Images are processed on-device, without remote scripts or photo uploads.

Official model documentation: https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter

SHA256SUMS pins every shipped upstream runtime/model file. `scripts/package.py` verifies these before packaging.
