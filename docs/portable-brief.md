# Portable creative briefs

## Using the brief

In a project, expand **Brand guidelines** beside Design direction. Add requirements directly or append a short Markdown or text file, review it and save. Keep the source name with each rule. Unmarked lines apply to the whole project. Prefix individual lines with `[social]`, `[web]` or `[print]` to scope them. Name the medium in the task. An offer alone does not establish its format.

Mark standalone artwork with **This is our logo**. Specify a primary, secondary, light, dark or mark variant. Add placement rules in the designer note. To require a specific photo, choose **Use the actual file when selected**. For a particular set of files, use **I’ll pick** and select the logo too. Explicit lists remain exact. In automatic mode the requested variant or primary is preferred, with up to three marked logos as a fallback. Review ambiguity warnings and exclude unintended versions.

1. Generate the brief. Review the counts and any missing files.
2. **Copy for any AI chat** puts text on the clipboard. Attach the downloaded PDF and required originals. For the most reliable image access, unzip **Brief + assets** and attach the images directly with the text.
3. Check that the recipient can identify each file, distinguish inspiration from production artwork, and read the exact copy before continuing. If files are missing, retry or select them again. A JPEG preview cannot restore transparency.
4. For saved briefs from before this change, or a moved project, use **Use as a starting point** to generate a new package. Existing saved text remains readable.

The PDF contains previews. The ZIP includes Brief.txt, Brief.pdf, project guidelines when present, selected files and manifest.json. The manifest records the selection, stable IDs, order, title, original filename when known, roles, focus, notes and file status. Original uploads can contain metadata, including locations. Review every file and note before sending it outside the workspace. Downloads are independent copies and cannot be revoked.

## Audit and design

- The browser, hosted MCP and creative generation already use makeBrief, selectReferences and resolveDirection. The old chat path called writeText. Only MCP supplied image blocks and optional expiring links. A saved brief held text and image identities. No production files travelled with a paste.
- The app had a per-project logo flag, purpose, notes, automatic ranking, exclusions, exact ordering, Direction assignments, approved decisions and optional learned preferences. It had no separate brand manual store. Still uploads became flattened JPEGs up to 2,400 px. A filename cannot restore an original.
- Phase one keeps matching in makeBrief. Project rules live in the existing assignment JSON, follow rename and deletion and take precedence over general preferences. MCP retains image delivery, optional previews and review instructions. Portable output omits candidate pages, source URLs and unselected private picks from other projects. Saved snapshots carry metadata, never binary data or signed links.
- Phase two checks selected files through the authenticated library route. Its lookup uses the current owner’s library and verifies the reference’s project before reading either version. Only built-in samples use a static path. There is no arbitrary URL fetch. Three browser workers fetch checked bytes into memory. PDF and ZIP code loads on demand. Missing files remain identified and never shift subsequent filenames.
- Phase three enables private originals for new uploads. Local SQLite adds a nullable BLOB column on open. The hosted rollout requires the separate migration below. Historical JPEGs remain valid previews. Re-upload a standalone original to make it available. No production migration is part of testing.

## Compatibility and evidence

| Destination or method | What travels | Verification and limits |
| --- | --- | --- |
| Plain text | Instructions and attachment inventory | Headless Chrome 159 on macOS delivered text and zero files to a local paste target. |
| HTML plus text with an image URL | HTML and plain text | The same target received zero files. No automatic URL fetch is assumed. |
| ClipboardItem | One PNG alone or one PNG plus text | Chrome delivered one file in both cases. JPEG write and multiple items were rejected. SVG pasted as a MIME representation with zero files. Browser and receiver behavior varies. |
| PDF | Text with labeled preview images | Rendered with Poppler and checked visually. Characters outside the built-in PDF encoding are rendered as bitmap lines in the browser. Use Brief.txt for exact text. |
| ZIP | Standalone package with originals where available | Unpack locally. Archive ingestion and image visibility are independent. |
| ChatGPT | Paste text and attach PNG or JPEG files | [Image inputs](https://help.openai.com/en/articles/8400551-chatgpt-image-inputs-faq). Verify that embedded visuals are readable before relying on a PDF alone. |
| Claude | Attach images or a supported PDF and production files | [Upload support](https://support.claude.com/en/articles/8241126-upload-files-to-claude). |
| Gemini | Attach supported photos and documents | [Attachment support and limits](https://support.google.com/gemini/answer/14903178). Split larger sets if needed. |
| Expiring links | Access for anyone holding a live link | Retained only for connected MCP clients. Links can expire or be inaccessible to the receiving model. No link is generated for a download. |
| Native Share | Device and destination dependent | Chrome reported canShare for a text file. No receiver was invoked. No share sheet is required. |

The browser experiment used a local contenteditable target, a synthetic image and a test sentence. It checked paste event types, file counts and plain text separately from clipboard readback. It did not send messages to AI services. Other browsers, operating systems and live third-party conversations remain unverified. See [Clipboard.write](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/write) and [Navigator.canShare](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/canShare).

## Release checks

- Run the migration suite in tests/policies.sql only in an empty, disposable PostgreSQL instance. It verifies isolation across accounts, guest and OAuth sessions.
- After approval, apply 20261228150000_brief_originals.sql in staging. Enable SLOPLESS_ORIGINALS=1 for the server only after the private bucket exists. Keep the flag enabled on all servers handling the same library, including deletion and cleanup workers. The new bucket allows only owner-scoped first-party member access. It stores opaque bytes and never issues signed links. Confirm upload, download, project purge and account cleanup with two test accounts before production approval.
- The existing upload limits apply. Static SVGs accept a conservative subset of outlined shapes up to 1 MiB. PNG, JPEG and still WebP are capped at 4 MiB and 24 megapixels. GIF and MP4 contribute the stored frame. Attach moving files separately. The PDF and ZIP are assembled in browser memory, so large selections may need splitting on low-memory devices.
- Conflict checks are heuristics for logo and type guidance. Review other contradictions manually. Document import covers reviewed plain text and Markdown up to 12,000 characters total. No PDF manual extraction, external search or paid model call runs on export.
- In a fresh chat with connectors off, attach the selected images with the prompt. Ask the recipient to identify the subjects, logo version, project rules, exact copy and missing originals before generating anything. Repeat using the PDF and a separate transparent logo. Record the client, model and actual attachments received. Never treat a clipboard write or upload acknowledgement as proof of visual access.
