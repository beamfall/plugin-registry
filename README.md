# Beamfall plugin registry

[Official registry](https://registry.beamfall.com/) · [Catalog](https://registry.beamfall.com/catalog-index.v2.json)

The official registry distributes Audiobook. Core release builds pin the author and
registry public keys. Never bootstrap trust from the download host. The
reviewer key is bound by the signed catalog policy. The test registry uses
separate keys under `/sample`. Re-register old Pages test clients at the
new test URL because the Beamfall registry client rejects redirects.

## Audiobook

On a Core-only release build, open Console → Plugin Store, refresh the official
catalog and install Audiobook. Restart the server to activate it. Standard
builds already include Audiobook. The Store package contains the declarative
bundle only. Compiled Go parsers and importers remain part of the bundled build.

The package version follows the [source tag](https://github.com/beamfall/plugin-audiobook/tags).
Both v0.1.27 and v0.1.28 declare 0.1.4 internally. To reproduce a package,
extract the corresponding `evidence/audiobook/<version>/source.tar.gz`
and run the following exporter from the extracted module using
`GOWORK=off go run /path/to/export.go <version> > bundle.json`.
The source digest covers the uncompressed Git archive.

```go
package main

import (
	"encoding/json"
	p "github.com/beamfall/plugin-audiobook"
	"os"
)

func main() {
	b := p.Bundle()
	if b.Version != "0.1.4" || b.ID != "audiobook" {
		panic("unexpected bundle")
	}
	b.Version = os.Args[1]
	if err := json.NewEncoder(os.Stdout).Encode(b); err != nil {
		panic(err)
	}
}
```

Run `beamfall-plugin pack --bundle bundle.json --out audiobook.bfp` with
[Core ca1acb16](https://github.com/beamfall/core/commit/ca1acb16a684ed3e91daa1be68035aeb8df9a2ff)
and compare its SHA-256 with the release provenance.

## Official publication

Work on a trusted signing machine with the CORE-4669 developer CLI.
Keep the three private keys outside the checkout and Actions. Verify source
ownership, license, notice contents, archive revision and reproducibility
before signing. For each approved package such as `dist/music.bfp`, provide
`evidence/music.bfp/source.tar`, the actual notice files and a
`provenance.json` containing `source_repository` (HTTPS), `source_commit`
(full Git revision), `artifact_sha256`, `source_sha256`, and `notices`
(an array of objects with relative `path` and `sha256`). Preserve the
evidence with the release. Use only SDK-approved first-party IDs.

```sh
beamfall-plugin repo build --dir dist --evidence-dir evidence --out candidate \
  --base-url https://registry.beamfall.com --sequence "$(date +%s)" \
  --sign-key "$KEYS/registry.key" --key-id beamfall-registry-1 \
  --author-key "$KEYS/author.key" --author-kid beamfall-author-1 \
  --reviewer-key "$KEYS/reviewer.key" --reviewer-kid beamfall-reviewer-1 \
  --checks-version 1
```

Use a fresh output directory. Review the signed catalog and package envelopes.
Preserve older versioned packages, never overwrite a version with changed bytes,
and retain the existing revocations file unless issuing a higher signed version.
For rollback, reissue the known good catalog at a higher sequence.
Rotate keys by shipping updated Core pins before switching signers.
Actions verifies the signed files and publishes only `site/` from main.

## Isolated sample registry

This public test registry distributes Sample Skin, a declarative dark theme.
It uses one test identity for registry, author and review signatures.
The Beamfall CLI generates demonstration provenance and review fields.
Use the Git history here for the actual source of each version.
Keep this key out of production trust roots.

## Try it

With a recent Beamfall CLI, use a new data directory and the sample public key below.
Verify the key independently before trusting it. Run the server on a free loopback port.

```sh
data=$(mktemp -d)
key=pages-sample=v1oriUo2nNQDx3B4Tfm64qJZKeJtnlfGKsQfTP5Nvnk
beamfall plugin registry add --data-dir "$data" --id pages-sample --name "Pages Sample" \
  --url https://registry.beamfall.com/sample \
  --public-key "$key" --author-key "$key" --checks-version 1 --allow-third-party
beamfall plugin search --data-dir "$data" --registry pages-sample
beamfall plugin install --data-dir "$data" --registry pages-sample sample-skin
beamfall serve --data-dir "$data" --addr 127.0.0.1:18236 --discovery-enabled=false
```

Once the server starts, stop it with Ctrl-C and check the active version with
`beamfall plugin list --data-dir "$data"`. To update, repeat search, install
and startup with the same data directory.

## Publish a sample update

Use Node.js 22+ and the Beamfall developer CLI. Use a CLI with the explicit `--test-only` option.
Bump both version fields in `sample-skin/`, then run
`sh build-sample.sh /absolute/path/to/registry.key` locally. Keep the key outside Git.
The build retains prior packages and the signed revocation list. Use an increasing
clock for catalog sequences. A revocation change needs a separately signed list
with a higher version.

Review and commit the sample and signed site together. GitHub Actions runs
`node verify.mjs` on pull requests and pushes to main. Only main deploys
the contents of `site/` to GitHub Pages. The private key stays on the signing
machine. Allow for Pages caching when checking updates.
