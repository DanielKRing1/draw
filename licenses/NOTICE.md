# Background cutout

U2NetP salient-object model by Xuebin Qin and collaborators, U-2-Net (2020).
Source: https://github.com/xuebinqin/U-2-Net (Apache-2.0; full license included).
ONNX weights distributed by rembg: https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx
SHA-256: 309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8
MD5 matches rembg's published checksum: 8e83ca70e441ab06c318d82300c84806.
Our adapter uses ImageNet RGB normalization and normalized foreground predictions, with bilinear resizing. It is an independent browser implementation, not copied Python code.

ONNX Runtime Web 1.22.0, Microsoft Corporation (MIT; full license included).
Source: https://github.com/microsoft/onnxruntime/tree/v1.22.0

All inference executes locally. Model, runtime and licenses are bundled with the offline release. No inference service or runtime CDN is contacted.

# Anime2Sketch optional model

Anime2Sketch by Mukosame and contributors, MIT (full upstream license in Anime2Sketch-MIT.txt).
Source revision: https://github.com/Mukosame/Anime2Sketch/tree/47b520e02f478fa747031272fab7df7f4a072627
Official improved checkpoint: Google Drive file 1cf90_fPW-elGOKu5mTXT5N1dum-XY_46, linked by the upstream README.
Checkpoint SHA-256: d2913793286bdeb32f340e2f64e54154ab291daf43f5a352f73543cd3a5a3248.
Converted ONNX SHA-256: 9e87c13f83558a8aaa22131d63e9adb036bb93e5d27ed8962806052c3abab90f.
Conversion: benchmarks/export-anime2sketch.py, float32 opset 17, fixed 512×512 input. No retraining or quantization.
This model is served as an immutable optional static file and downloaded only when selected. It is not part of the mandatory offline release. Images never leave the device.
