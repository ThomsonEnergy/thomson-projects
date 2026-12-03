# 79. AI one-shot answers cut off or empty (bug, found and fixed 12 Nov 2026, LIVE straight to `main`)

**Summary:** AI one-shot answers cut off or empty (scope of works and 13 other buttons)

**Status when moved to the archive:** Fixed and LIVE 12 Nov 2026

**High lead time:** N · **Depends on:** None

The owner saw Generate scope of works stop mid-sentence ("We supply and install a") and sometimes do nothing. Cause: these functions call Claude Sonnet 5.5, which thinks before answering by default, and the thinking counts against the answer's ceiling (`max_tokens`). With ceilings of 300 to 2000 tokens the thinking used most of the room, so the answer was cut off, came back empty, or (stage names, JSON) failed to parse. Every run returned OK in 11 to 16 seconds, so nothing showed in the logs. Fix: `_shared/claude-json.js` has `quickJson` (thinking off the way this model allows, `between_tools`, and a 4000 token ceiling) and `claudeText` (reads the answer and raises "The AI answer came back cut off. Try again." or "The AI declined this one" instead of saving half an answer). Used by `generate-sow`, `generate-scope`, `read-electricity-bill`, `generate-installer-summary`, `generate-invoice-notes`, `generate-lead-summary`, `generate-prebuild-description`, `extract-credential-doc`, `extract-email-job`, `analyze-csv-columns`, `cleanup-text`, `suggest-prebuild-components`, `suggest-stage-prebuilds` and `_shared/word-solar-tasks`. The functions that already handled thinking (polish text, writing style, the chat, email agents) are unchanged. Not test-called before release (no API key reaches the cloud session): the first live click on Q1017 was the test.
