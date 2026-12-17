# Beamfall plugin registry

[Official registry](https://registry.beamfall.com/) · [Catalog](https://registry.beamfall.com/catalog-index.full.v2.json)

The official registry distributes first-party packages. Core release builds pin the author and
registry public keys. Never bootstrap trust from the download host. The
reviewer key is bound by the signed catalog policy. The test registry uses
separate keys under `/sample`. Re-register old Pages test clients at the
new test URL because the Beamfall registry client rejects redirects.

## Compatibility

On a Core-only release build, open Console → Plugin Store and choose
**Refresh list**. Select **Install** or **Update**, then **Apply now**.
Refresh again after restart to confirm the installed version. Plugins
compiled into the server update with the server.

Store packages provide declarative definitions. Compiled parsers, importers,
live providers and other Go hooks require a build that includes them.
The Requests package contains the host bundle only. Its source archive
contains the complete host build inputs from v0.0.5 (bundle.go, go.mod,
go.sum and LICENSE). No provider workers are included. Both 0.0.5-rc.1
and 0.0.5 use the same source because v0.0.4 excludes SDK 0.7.1.

Core builds with [#312](https://github.com/beamfall/core/pull/312) can
install all nine packages together, including Archive. Older builds use the
[eight-package catalog](https://registry.beamfall.com/catalog-index.v2.json)
and may reject bundles with overlapping entity names. Upgrade Core before
combining them. The Store still rejects conflicting archetypes and shared
names claimed by third-party or sideloaded packages.

## Reproduce a package

Extract `evidence/<id>/<version>/source.tar.gz`. The digest in provenance
covers the uncompressed Git archive. Save this exporter outside the module,
replacing both occurrences of `audiobook` with the desired ID. From the
extracted module run `GOWORK=off go run /path/to/export.go <version> > bundle.json`.
The package version is set during export because bundle versions may differ
from release tags.

```go
package main

import (
	"encoding/json"
	p "github.com/beamfall/plugin-audiobook"
	"os"
)

func main() {
	b := p.Bundle()
	if b.ID != "audiobook" {
		panic("unexpected bundle")
	}
	b.Version = os.Args[1]
	if err := json.NewEncoder(os.Stdout).Encode(b); err != nil {
		panic(err)
	}
}
```

Run `beamfall-plugin pack --bundle bundle.json --out package.bfp` with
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

Publish two independently signed schema 2 catalogs. Build the full set with
the CLI from Core #312 or later and copy its index to
`site/catalog-index.full.v2.json`. Build the original eight packages separately
for `site/catalog-index.v2.json`. Keep those packages identical across indexes.
Older clients reject the entire index if they encounter Archive. When updating
both, sign the full index at a higher sequence than the legacy one so upgraded
clients advance their cached catalog. Preserve the signed snapshot under
`site/snapshots/` for upgrade tests on fresh server data only. Its sequence
predates both active catalogs. No shipping client selects it.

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
