## [0.11.3](https://github.com/OTSkit/OTSkit-MCP/compare/v0.11.2...v0.11.3) (2027-01-01)


### Bug Fixes

* **tools:** verify_timestamp no longer declares itself read-only ([ff3e2e1](https://github.com/OTSkit/OTSkit-MCP/commit/ff3e2e1643186561131a59997468b381b4c8373e))

## [0.11.2](https://github.com/OTSkit/OTSkit-MCP/compare/v0.11.1...v0.11.2) (2026-12-31)


### Bug Fixes

* **setup:** the setup commands answer in English ([06fe247](https://github.com/OTSkit/OTSkit-MCP/commit/06fe2479177988c31aeb2d79b6bb2170c69f2ee9))
* **upgrade:** the text for a proof with no calendar to ask does not say Bitcoin is missing ([a81aae0](https://github.com/OTSkit/OTSkit-MCP/commit/a81aae072dda89ea1d85b9e582ecb43f7108ad3d))

## [0.11.1](https://github.com/OTSkit/OTSkit-MCP/compare/v0.11.0...v0.11.1) (2026-12-27)


### Bug Fixes

* publish every release to the MCP registry ([#76](https://github.com/OTSkit/OTSkit-MCP/issues/76)) ([4788d4e](https://github.com/OTSkit/OTSkit-MCP/commit/4788d4ed3f5b699fcad36b3629f3cc5de8cf7f70))

# [0.11.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.10.1...v0.11.0) (2026-12-23)


### Bug Fixes

* a call to a tool that does not exist is answered with a protocol error ([3ee1218](https://github.com/OTSkit/OTSkit-MCP/commit/3ee1218f9555b8874053b2ec572ec627ccfd080f))
* a proof whose Bitcoin attestation does not match is asked again while it names a calendar ([286f89d](https://github.com/OTSkit/OTSkit-MCP/commit/286f89d5165a95b5753904fe64faa3313da86004))
* calendars says which calendars the proof names, not the configured ones ([4b36413](https://github.com/OTSkit/OTSkit-MCP/commit/4b36413e0c49744b919fe91d9e8903cd25a136e0))
* inspect_timestamp counts each kind of attestation and says when it cannot read the proof ([1abe945](https://github.com/OTSkit/OTSkit-MCP/commit/1abe945bcd9b226699180b5337563268c93c6aa8))
* the registry listing starts the server with serve, and the server announces its own version ([f2f7b24](https://github.com/OTSkit/OTSkit-MCP/commit/f2f7b2462070f437a3cc497caac73b2e290a7fec))
* the text of an error is ours, not that of a calendar, an explorer or a proof ([68f937f](https://github.com/OTSkit/OTSkit-MCP/commit/68f937f57432c9ab3b2d69d27836f44c22e930df))
* the Windows scheduled task runs a program that Windows can run ([759c547](https://github.com/OTSkit/OTSkit-MCP/commit/759c547f6ebd3e2aaf315a05e5e9a5d713467738))
* upgrade_timestamp and verify_timestamp read the stored proof within 1 MiB, and stop asking about one too costly to read ([312db85](https://github.com/OTSkit/OTSkit-MCP/commit/312db8522ecc7deb67c836a7585af6e52b0f8d57))
* verify_external_proof tells the agent when its directories are not limited ([bf662fc](https://github.com/OTSkit/OTSkit-MCP/commit/bf662fc1064bb3a66dd10fc33847be6802c87cce))
* watch opens its window on macOS, and says so when none opens ([0638849](https://github.com/OTSkit/OTSkit-MCP/commit/0638849d8b1fdd92bc604f53ee1291b4829ea32a))


### Features

* work with @otskit/client 2.0, keep saved restrictions, and say when there is no verdict ([d391a18](https://github.com/OTSkit/OTSkit-MCP/commit/d391a18f4257fbe83ffdbe8e61ac949902dfa9d6))

## [0.10.1](https://github.com/OTSkit/OTSkit-MCP/compare/v0.10.0...v0.10.1) (2026-10-14)


### Bug Fixes

* **deps:** patch the open security advisories ([#49](https://github.com/OTSkit/OTSkit-MCP/issues/49)) ([7d7a04d](https://github.com/OTSkit/OTSkit-MCP/commit/7d7a04d92faf6c4935b046779198b758b6b58330))

# [0.10.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.9.0...v0.10.0) (2026-09-13)


### Features

* require chain verification for timestamp confirmation ([aff5da0](https://github.com/OTSkit/OTSkit-MCP/commit/aff5da09cb9cba33c32b5123bec972a0f7b665ad))

# [0.9.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.8.5...v0.9.0) (2026-09-06)


### Features

* verify external OpenTimestamps proofs ([fb4bdd7](https://github.com/OTSkit/OTSkit-MCP/commit/fb4bdd74f45472cd9a7f6c125cca61b3c4b00734))

## [0.8.5](https://github.com/OTSkit/OTSkit-MCP/compare/v0.8.4...v0.8.5) (2026-08-05)


### Bug Fixes

* bump hono and undici to patch remaining security advisories ([0d16373](https://github.com/OTSkit/OTSkit-MCP/commit/0d16373e373392c06d776847bb3701c56660df18))

## [0.8.4](https://github.com/OTSkit/OTSkit-MCP/compare/v0.8.3...v0.8.4) (2026-08-05)


### Bug Fixes

* bump postcss to 8.5.18 to patch path traversal advisory ([07e9db9](https://github.com/OTSkit/OTSkit-MCP/commit/07e9db9528a89511f3d74b92c2e5b268ffd9b082))

## [0.8.3](https://github.com/OTSkit/OTSkit-MCP/compare/v0.8.2...v0.8.3) (2026-07-01)


### Bug Fixes

* patch hono/undici/vite security advisories and upgrade vitest to v4 ([d4f7a4f](https://github.com/OTSkit/OTSkit-MCP/commit/d4f7a4fc957b5bb372633ff842eeb009c4fa9e97))

## [0.8.2](https://github.com/OTSkit/OTSkit-MCP/compare/v0.8.1...v0.8.2) (2026-06-12)


### Bug Fixes

* Dockerfile entrypoint must run the serve command ([cceaa08](https://github.com/OTSkit/OTSkit-MCP/commit/cceaa088831a21d09ded2e778df1e2ee7f0157d5))

## [0.8.1](https://github.com/OTSkit/OTSkit-MCP/compare/v0.8.0...v0.8.1) (2026-06-12)


### Bug Fixes

* write scheduler task XML to a private random temp dir and clean it up ([6288e53](https://github.com/OTSkit/OTSkit-MCP/commit/6288e537f99bdd024b2cdd9811087308e8c554f7))

# [0.8.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.6...v0.8.0) (2026-06-12)


### Features

* require Node >=20 and upgrade @otskit/client to 0.5 ([1962673](https://github.com/OTSkit/OTSkit-MCP/commit/196267344379ba1164f21018a6ed2cf72abef757))

## [0.7.6](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.5...v0.7.6) (2026-06-11)


### Bug Fixes

* usar path.join en scheduler install para compatibilidad Linux/macOS ([c44f94a](https://github.com/OTSkit/OTSkit-MCP/commit/c44f94a92d88de3805dc5bfd171ee94ce9d5bb4c))

## [0.7.5](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.4...v0.7.5) (2026-06-11)


### Bug Fixes

* upgrade vitest to 3.2.6, remove direct @otskit/core dep ([9cf8eb6](https://github.com/OTSkit/OTSkit-MCP/commit/9cf8eb64c20472192064833ec4d8de6a585f5548))

## [0.7.4](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.3...v0.7.4) (2026-06-10)


### Bug Fixes

* align verify/upgrade tools with @otskit/client discriminated union ([905e4f7](https://github.com/OTSkit/OTSkit-MCP/commit/905e4f7461ed9f9c578692d5cb2e2eadc7d3a9da))

## [0.7.3](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.2...v0.7.3) (2026-06-07)


### Bug Fixes

* enforce stamp_enabled/preserve_enabled flags at the dispatcher ([0d6a2e2](https://github.com/OTSkit/OTSkit-MCP/commit/0d6a2e23cfc6298aafd38ec0cb27f919c35d93ca))
* guard against valid:true verify result missing blockHeight/timestamp ([8abaaf9](https://github.com/OTSkit/OTSkit-MCP/commit/8abaaf9af816518b5292aa5b66854fc708fd9d36))
* remove dead esplora_url and calendar_max_response_bytes config ([10dff16](https://github.com/OTSkit/OTSkit-MCP/commit/10dff168a9135558fe46ced24b0ab34f03a8d235))
* stop exposing absolute proof_path in tool responses (least privilege) ([9db406a](https://github.com/OTSkit/OTSkit-MCP/commit/9db406aede1f323f79a3022d64431e2d7d4d7baa))
* strict config validation with HTTPS calendar host allowlist (SSRF) ([fa6602a](https://github.com/OTSkit/OTSkit-MCP/commit/fa6602a18d1599ff17d8bf66dd374dfaeb41f4fb))
* type errors hidden by esbuild build (tsconfig types, module, SQLiteValue) ([a8b2ca0](https://github.com/OTSkit/OTSkit-MCP/commit/a8b2ca066f01315017a88e5043f5c13b60c0be55))
* use recoverable missing_proof status instead of permanent failed ([18e1fd2](https://github.com/OTSkit/OTSkit-MCP/commit/18e1fd25d5f09c74d65edf3489d6a7211858051a))
* validate all tool inputs with Zod at the MCP boundary ([b3f475d](https://github.com/OTSkit/OTSkit-MCP/commit/b3f475d92d3db67cf05b975dc14c66408b262964))
* validate file paths and stream-hash in hash_file/stamp_file ([af7fd8e](https://github.com/OTSkit/OTSkit-MCP/commit/af7fd8e095a3dce8c845e45c9ad3a956d3a3a259))
* verify against blockchain instead of trusting local attestation on UpgradeError ([b2c14ba](https://github.com/OTSkit/OTSkit-MCP/commit/b2c14ba132281d05fe032af2c19d95303ce01480))
* wire calendar_timeout_ms and retry_max_attempts into client resilience ([3ff4fbb](https://github.com/OTSkit/OTSkit-MCP/commit/3ff4fbb532f7117737a657438e533c92a3f532d0))
* wrap insertStamp + logOperation in a single transaction ([6942f03](https://github.com/OTSkit/OTSkit-MCP/commit/6942f031a11ae6b6eed3f2e494a4b69039ce096c))
* XML-escape binary path and bound interval in scheduler install (CWE-91) ([d4f9b95](https://github.com/OTSkit/OTSkit-MCP/commit/d4f9b9575cc4391871d36864c9f9be361e1bdc95))

## [0.7.2](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.1...v0.7.2) (2026-06-06)


### Bug Fixes

* verify_timestamp updates DB to confirmed when Bitcoin verification succeeds ([6d0199c](https://github.com/OTSkit/OTSkit-MCP/commit/6d0199cbc8b1d638f5f444134372575bd95e7759))

## [0.7.1](https://github.com/OTSkit/OTSkit-MCP/compare/v0.7.0...v0.7.1) (2026-06-06)


### Bug Fixes

* upgrade detects bitcoin attestation from existing .ots when calendar fails ([d9c2f5a](https://github.com/OTSkit/OTSkit-MCP/commit/d9c2f5adb29644c27f4255f8267edbfa3090d22c))

# [0.7.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.6.4...v0.7.0) (2026-06-06)


### Features

* watch now upgrades due pending stamps automatically ([ebb4666](https://github.com/OTSkit/OTSkit-MCP/commit/ebb46662857707aba621ab32204b0cc897117fec))

## [0.6.4](https://github.com/OTSkit/OTSkit-MCP/compare/v0.6.3...v0.6.4) (2026-06-05)


### Bug Fixes

* defer all filesystem access until first tool call ([4bbefb5](https://github.com/OTSkit/OTSkit-MCP/commit/4bbefb5e578e5deafbfac2485a91f6666dbfd359))

## [0.6.3](https://github.com/OTSkit/OTSkit-MCP/compare/v0.6.2...v0.6.3) (2026-06-05)


### Bug Fixes

* lazy-init database so tools/list works without filesystem access ([a90aec6](https://github.com/OTSkit/OTSkit-MCP/commit/a90aec644368784bf864c7899048a0bc625a61fc))

## [0.6.2](https://github.com/OTSkit/OTSkit-MCP/compare/v0.6.1...v0.6.2) (2026-06-05)


### Bug Fixes

* include README.md and LICENSE in npm package files ([ab343b9](https://github.com/OTSkit/OTSkit-MCP/commit/ab343b9872591bf8e31973659af7868b820aa9be))

## [0.6.1](https://github.com/OTSkit/OTSkit-MCP/compare/v0.6.0...v0.6.1) (2026-06-05)


### Bug Fixes

* exit process cleanly when stdin closes or SIGTERM received ([d43fde3](https://github.com/OTSkit/OTSkit-MCP/commit/d43fde3541876d9b886b7608288d24ad2ded39f7))
* replace better-sqlite3 with node-sqlite3-wasm for pure-WASM SQLite ([cdb594a](https://github.com/OTSkit/OTSkit-MCP/commit/cdb594adaad5c82bcaf70367e8c3d2fb4b6fc7c4))

# [0.6.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.5.0...v0.6.0) (2026-06-05)


### Bug Fixes

* update @otskit/client dependency to ^0.2.0 in package.json ([a2e916b](https://github.com/OTSkit/OTSkit-MCP/commit/a2e916bf6121ebc9e91c22fb73e6dc7e5b85fb7a))


### Features

* add hash_file tool using @otskit/client@0.2.0 hashFile ([9980088](https://github.com/OTSkit/OTSkit-MCP/commit/998008899b2352c97d154a00967062e8322cbca1))

# [0.5.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.4.3...v0.5.0) (2026-06-05)


### Features

* add stamp_file tool to compute SHA-256 and stamp a file on Bitcoin ([76d53c7](https://github.com/OTSkit/OTSkit-MCP/commit/76d53c763ceaa6c271d517d2bc1f553bc165c2a0))

## [0.4.3](https://github.com/OTSkit/OTSkit-MCP/compare/v0.4.2...v0.4.3) (2026-06-05)


### Bug Fixes

* add repository and homepage fields to package.json ([f827bfa](https://github.com/OTSkit/OTSkit-MCP/commit/f827bfafb7d37f124170637276a65c09dbc3e837))
* run build before semantic-release so dist/ is included in npm publish ([62cc592](https://github.com/OTSkit/OTSkit-MCP/commit/62cc592180e1bf8e2f1e6959cc4dfd85277b65ae))

## [0.4.2](https://github.com/OTSkit/OTSkit-MCP/compare/v0.4.1...v0.4.2) (2026-06-05)


### Bug Fixes

* add missing license field to package.json ([6aaa29f](https://github.com/OTSkit/OTSkit-MCP/commit/6aaa29f769909c4d75a38ac92ee4b0393b08924a))

## [0.4.1](https://github.com/OTSkit/OTSkit-MCP/compare/v0.4.0...v0.4.1) (2026-06-05)


### Bug Fixes

* auto-update server.json version on release ([78e27dd](https://github.com/OTSkit/OTSkit-MCP/commit/78e27dd8aae4aa366b1ee544ca7ba145ccbf2923))

# [0.4.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.3.0...v0.4.0) (2026-06-04)


### Features

* register in official MCP registry (v0.2.1) ([5abd8b6](https://github.com/OTSkit/OTSkit-MCP/commit/5abd8b62555054272a6bd9968ec74eebea4f6f65))

# [0.3.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.2.0...v0.3.0) (2026-06-04)


### Features

* add MCP registry manifest for official registration ([550ada9](https://github.com/OTSkit/OTSkit-MCP/commit/550ada9dbde74258ac72794015b0918cc375fb95))

# [0.2.0](https://github.com/OTSkit/OTSkit-MCP/compare/v0.1.7...v0.2.0) (2026-06-04)


### Features

* add setup support for Claude Code CLI ([11856e2](https://github.com/OTSkit/OTSkit-MCP/commit/11856e29a39ffd43050253f3c1002440fb98fd51))

## [0.1.7](https://github.com/OTSkit/OTSkit-MCP/compare/v0.1.6...v0.1.7) (2026-06-04)


### Bug Fixes

* remove internal retry fields from list_pending tool response ([613a01f](https://github.com/OTSkit/OTSkit-MCP/commit/613a01f3cee574537e6d10045e3be1e90c4e385f))

## [1.0.1](https://github.com/OTSkit/OTSkit-MCP/compare/v1.0.0...v1.0.1) (2026-06-04)


### Bug Fixes

* distinguish calendar vs bitcoin attestations in inspect_timestamp ([1ef5560](https://github.com/OTSkit/OTSkit-MCP/commit/1ef556001501b1933bfa64c689f811b2c10c9d33))

# 1.0.0 (2026-06-04)


### Bug Fixes

* add missing semantic-release plugins and use pnpm exec ([50d9f12](https://github.com/OTSkit/OTSkit-MCP/commit/50d9f1251d9a53a02db270da9ef0db55c3bef61d))
* bump @otskit/client to 0.1.1 to resolve file: dependency in lockfile ([8d5751c](https://github.com/OTSkit/OTSkit-MCP/commit/8d5751c03cf70cd19710681fb34e7eaa2a137a3a))
* clean CI with pnpm, semantic-release publish, and npm registry deps ([f553038](https://github.com/OTSkit/OTSkit-MCP/commit/f553038d20e8076d0944da6f4f357e86ac423d58))
* fix watch polling interval and add watch MCP tool ([daa9d68](https://github.com/OTSkit/OTSkit-MCP/commit/daa9d68a74016aa42fff7fe78b9c26719b2f4654))
* remove automatic release job from CI ([4f61af4](https://github.com/OTSkit/OTSkit-MCP/commit/4f61af4f70e2b612a41e024dce90f04b106988c3))
* remove preserve tests and source after dropping archiver ([887fb14](https://github.com/OTSkit/OTSkit-MCP/commit/887fb1478a09003df84323b6c9c7ccd1a70defb5))
* remove stale mock for renamed @alexalves87/opentimestamps package ([fb05a9e](https://github.com/OTSkit/OTSkit-MCP/commit/fb05a9eabd1ef8263d9158f0da806c35df13111c))
* replace missing @otskit/core helpers with DetachedTimestampFile API ([4d37ef0](https://github.com/OTSkit/OTSkit-MCP/commit/4d37ef0e1c5a7f4338f53e2ec087054f0f655356))
* respect next_retry_at in check-pending scheduler ([1d18ae1](https://github.com/OTSkit/OTSkit-MCP/commit/1d18ae150b3777ecbaa7e5b09572cdfef72091ae))
* update pnpm-lock.yaml with @otskit/client@0.1.1 ([b3f9114](https://github.com/OTSkit/OTSkit-MCP/commit/b3f91141b42fa7cc8516da1a8ec880fc90933cda))
* update test mocks from [@alexalves87](https://github.com/alexalves87) to [@otskit](https://github.com/otskit) package names ([ed1cbe0](https://github.com/OTSkit/OTSkit-MCP/commit/ed1cbe0a6e391f28a1ea1debf90ae69c480fc92d))
* upgrade semantic-release to v25 and add NPM_TOKEN secret ([297a6ca](https://github.com/OTSkit/OTSkit-MCP/commit/297a6ca15960fa21c72976978ef5727bb18ca891))
* use npm registry deps and pnpm in CI ([2f4f2b9](https://github.com/OTSkit/OTSkit-MCP/commit/2f4f2b95beff01fe54b49463770a7f0da6d7ccab))


### Features

* add install-claude command for automatic Claude Desktop setup ([717b9f1](https://github.com/OTSkit/OTSkit-MCP/commit/717b9f176816c8020e7d642867e79b9fa73a162c))
* add setup command for agent config (claude | codex) ([fea7dc8](https://github.com/OTSkit/OTSkit-MCP/commit/fea7dc8f313d613b1555121d4a79e5dc78894f81))
* add watch command for real-time pending stamp polling ([00a96a5](https://github.com/OTSkit/OTSkit-MCP/commit/00a96a51952a5dc2b71fd372629f1b335e2f9b7f))
* initial commit — OTSkit MCP server ([6de8ef4](https://github.com/OTSkit/OTSkit-MCP/commit/6de8ef45d50b803fa951eb77a078aacdc6d31b63))
