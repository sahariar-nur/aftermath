# Edge-count investigation

- The claimed previous count of 105 is not present in the current repository files or reachable Git history (`git log --all -S'105'` returned no matching commit).
- Current dependency-graph evidence is 29 verified edges for `fixtures/awesome-compose/nginx-nodejs-redis` and 51 verified edges for `fixtures/docker-multi-container-demo`.
- The local Graphify report currently records 155 AST edges across 108 nodes, which is a different graph and scope.
- No graph-generation data was altered to force a count.
- Conclusion: the previous 105-edge artifact cannot be reproduced from available evidence; the precise delta is unestablished.
