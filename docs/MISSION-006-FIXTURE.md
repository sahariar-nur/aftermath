# Workload provenance

The API comes from Artem Rivnyi’s `docker-multi-container-demo`, revision `58527d51b06e089e398b3a131b097d66f864f9af`. The [API license](../arena/api/LICENSE) and [historical fixture license](../scripts/mission6-fixture/LICENSE) retain the 2025 MIT copyright and permission notice.

The [identity check](../arena/upstream.mjs) restores trimmed trailing whitespace in the server build payload and checks the SHA-256 digests of the original server, Redis client and license. The [regression test](../arena/upstream.test.mjs) checks this reconstruction without an external checkout.

## Deployment differences

AFTERMATH supplies its own [Compose configuration](../arena/isolated.yml), [routing](../arena/routes.yml), [Dockerfile](../arena/api/Dockerfile) and [dependency lock](../arena/api/package-lock.json). The workload uses volatile Redis storage for synthetic data. The [earlier demonstration](MISSION-006-DEMOS.md) used a separate [production dependency recipe](../scripts/mission6-fixture/package-lock.json).

The historical dependency review kept Express 4.22.1 and Redis 4.7.1 while updating transitive dependencies, including body-parser, path-to-regexp, proxy-addr and qs. The reviewed production lock excluded development packages. Package locks identify dependencies for installation. They do not attest to the current contents of image tags or to the security of every container layer.

The upstream MIT notices cover the fixture. The [Space Grotesk notice](../web/SPACE-GROTESK-LICENSE.txt) covers the bundled typeface. No project-wide license is implied by either notice.
