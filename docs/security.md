# Access model

The server is the only database client. Browsers receive projections produced by server/index.js. SQLite is a private file without database users or native row-level security. The authenticated server performs row and column authorisation. It binds the acting identity to the session, independent of the local profile preference. Never expose the database, data volume, worker directory, credentials file or repository through a static file server.

| Identity | Access |
| --- | --- |
| Public | Public branding, ticker and introductory material, login and temporary pairing requests |
| Family | Approved event records, assets and published results. Reactions and games. Official audience ballots require a redeemed personal pass. |
| Participant | Family features and voting with a fixed participant ID. Upload and retrieve own versions only. No self-rating or self-voting. |
| Judge | Current presenter, own draft and submission history. Final submission requires Q&A and judging. A confirmed sheet needs owner intervention to reopen. |
| Host | Family information, active deck images and show state. No source decks, original scores, unpublished rankings or edits to official information. |
| Paired TV | Display state, family event details and active deck images. No host actions. |
| OWNER | Site edits, credentials, review, approval, publication, file management, audit data and emergency exports |

## Controls

- Database migration 1 enforces unique topic assignments, foreign keys, one active version per researcher, one judge sheet per pair and one ballot per round and voter. Transactions use one SQLite writer. Production runs one persistent Node process. An expiring control lease and version counter reject stale host actions.
- The application hashes passwords and the shared invitation with salted scrypt. Only a digest of a random session token is held in SQLite. Cookies are HttpOnly and SameSite=Lax. The Secure flag is set when PUBLIC_ORIGIN starts with HTTPS. Default sessions last 12 hours, remembered sessions 14 days. New login passwords appear once on generation. The original local owner and family copy is outside the web root and should be transferred into a password manager and removed.
- State changes require the same origin and a custom request header. Login attempts, commands, pair attempts and socket taps have limits. An in-memory limit and the WebSocket channel require a single instance. The server revalidates roles for requests and disconnects revoked sockets. A guest pass is bound to that session. Do not issue additional passes to registered presenters, to someone who has voted or to unverified guests.
- The TV code expires in three minutes. The temporary audience join code expires after three hours or when a new lobby is opened or the show ends. This room code gives family viewing access to whoever sees the TV. Keep the display inside the private gathering.
- Private uploads are addressed by opaque keys. Slide previews, originals, resources and photos are separate routes with role checks. The converter runs as a bounded child process using either LibreOffice WASM or configured headless LibreOffice. The subprocess is not a separate OS security boundary. The original files are not malware-scanned. Accept submissions only from trusted family members. Isolate untrusted document processing in a dedicated restricted environment before offering this app more widely.
- Reactions are ephemeral. Aggregate counts are stored every ten seconds. Official records, file status, clock state, draw history and confirmed ballots persist. Session records and private ballots are sensitive. Treat the entire data directory and each export as confidential.
- To replay with the same roster, use the owner's **New Game** action. For an independent event, start the server with a fresh `DATA_DIR`. Retain a verified offline copy before making operational changes.
