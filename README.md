# Beamfall sample plugin registry

[Registry](https://beamfall.github.io/plugin-registry/) · [Signed catalog](https://beamfall.github.io/plugin-registry/catalog-index.v2.json)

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
  --url https://beamfall.github.io/plugin-registry \
  --public-key "$key" --author-key "$key" --checks-version 1 --allow-third-party
beamfall plugin search --data-dir "$data" --registry pages-sample
beamfall plugin install --data-dir "$data" --registry pages-sample sample-skin
beamfall serve --data-dir "$data" --addr 127.0.0.1:18236 --discovery-enabled=false
```

Once the server starts, stop it with Ctrl-C and check the active version with
`beamfall plugin list --data-dir "$data"`. To update, repeat search, install
and startup with the same data directory.

## Publish a sample update

Use Node.js 22+ and the Beamfall developer CLI. This example targets the
`beamfall-plugin` tool from Core commit `01e4d28318d4abc0c0a26f435b3db89ff6518baf`.
Bump both version fields in `sample-skin/`, then run
`sh build.sh /absolute/path/to/registry.key` locally. Keep the key outside Git.
The build retains prior packages and the signed revocation list. Use an increasing
clock for catalog sequences. A revocation change needs a separately signed list
with a higher version.

Review and commit the sample and signed site together. GitHub Actions runs
`node verify.mjs` on pull requests and pushes to main. Only main deploys
the contents of `site/` to GitHub Pages. The private key stays on the signing
machine. Allow for Pages caching when checking updates.
