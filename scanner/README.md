# COSKI local moderation

The scanner runs under the current Windows user. On the COSKI launch PC, a shortcut in the current user's Startup folder starts it at sign-in. The worker checks every 5 seconds when idle and after 1 second when busy. A transient network failure retries after 5 seconds. Review status.txt for the latest connection state and screening result. The PC must remain on and signed in for automatic scanning. If it is unavailable for an hour, the site moves a waiting upload to human review. Stop the running worker before updating its files. Screening duration also depends on video length and CPU speed; it cannot be guaranteed to finish within seconds.

This installation uses Python 3.13, av 19.1.0, numpy 2.5.5, pillow 13.0.0, onnxruntime 1.32.0, faster-whisper 1.2.1 and cryptography 51.0.1. Keep the local runtime patched. Copy the three scripts into the venv root alongside these model files from Hugging Face:

* onnx-community/vit-base-nsfw-detector-ONNX at 4476830a1258e8ae7e9e2899d0df97da9152ec0c, onnx/model_quantized.onnx. Based on AdamCodd/vit-base-nsfw-detector.
* Systran/faster-whisper-base at ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66, model.bin, config.json, vocabulary.txt and tokenizer.json.

The private Ed25519 seed in worker.key is hex encoded and protected with Windows ConvertFrom-SecureString for this user. Never commit it. To revoke access, remove or rotate the corresponding public key in api/_src/scan.js and redeploy. If the computer is lost or compromised, rotate the key immediately.

Only new submissions enter scanning. Previous review decisions, legacy uploads and reports stay under manual control. The server compares the signed result against the private snapshot and requires a complete low-risk verdict. A missing worker leaves uploads private. Scan failures go to review. Reports override automatic approval.

The reviewer account (`coski2025@gmail.com`) can open **Profile → Review uploads** to preview and decide on videos while automatic checks are running or after a video is held for review. **Profile → My videos** refreshes status every five seconds while open and shows whether a video is queued, being analyzed, live, or needs review. A reviewer decision prevents a later scanner result from replacing it.

Waiting short videos are selected before long course lessons so a backlog of course uploads does not delay new shorts. A lesson already being analyzed runs to completion before the worker picks another video.

The model samples two frames per second. Speech recognition supports English and Hindi for automatic clearance. The transcript is checked for selected restricted phrases and learning cues. Scores and thresholds are heuristics. Test on representative content before scaling. This cannot reliably detect brief inserts, non-verbal audio, exploitation, all illegal content or copyright violations. Continue monitoring reports. Temporary media is removed at normal job exit. Inspect scan-* directories after a forced shutdown.

