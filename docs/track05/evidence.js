const archive = {
  "snapshots": [
    {
      "id": "665e9864-9884-4b5a-add1-f097e0384e54",
      "commit": "06222426d7471bf226fd827896e80fc147d77802",
      "planHash": "sha256:5ccfe9cc9eab8840beb7d1cac24d2650b8723f904538d5a338cbeae70264d613",
      "provider": "groq",
      "model": "openai/gpt-oss-20b",
      "prediction": "UNSAFE",
      "comparison": {
        "mib": 29,
        "expectedHash": "d7d84ed90c967adea736355dc35f742990f87af7493a084e22fa2fb28fe4ff34",
        "baseline": {
          "at": 1798726207425,
          "limitBytes": 16777216,
          "instanceHash": "49facb0bca084593d5ebc7b1c2c600a1c74d769f339e1bab0cb29dad9aa6f026",
          "health": 200,
          "http": 200,
          "observedHash": "d7d84ed90c967adea736355dc35f742990f87af7493a084e22fa2fb28fe4ff34",
          "directHash": "d7d84ed90c967adea736355dc35f742990f87af7493a084e22fa2fb28fe4ff34",
          "preserved": true,
          "alk": 1
        },
        "alternative": {
          "started": 1798726208574,
          "finished": 1798726209262,
          "samples": [
            {
              "started": 1798726207867,
              "finished": 1798726208551,
              "http": 200,
              "match": true
            },
            {
              "started": 1798726208551,
              "finished": 1798726209406,
              "http": 200,
              "match": true
            },
            {
              "started": 1798726209406,
              "finished": 1798726210126,
              "http": 200,
              "match": true
            }
          ],
          "at": 1798726211807,
          "limitBytes": 30408704,
          "instanceHash": "49facb0bca084593d5ebc7b1c2c600a1c74d769f339e1bab0cb29dad9aa6f026",
          "health": 200,
          "http": 200,
          "observedHash": "d7d84ed90c967adea736355dc35f742990f87af7493a084e22fa2fb28fe4ff34",
          "directHash": "d7d84ed90c967adea736355dc35f742990f87af7493a084e22fa2fb28fe4ff34",
          "preserved": true,
          "alk": 1
        },
        "proposed": {
          "started": 1798726214441,
          "finished": 1798726215417,
          "samples": [
            {
              "started": 1798726214012,
              "finished": 1798726214441,
              "http": 200,
              "match": true
            },
            {
              "started": 1798726214441,
              "finished": 1798726215257,
              "http": 404,
              "match": false
            },
            {
              "started": 1798726215257,
              "finished": 1798726215730,
              "http": 404,
              "match": false
            },
            {
              "started": 1798726215730,
              "finished": 1798726216204,
              "http": 404,
              "match": false
            }
          ],
          "at": 1798726217436,
          "limitBytes": 30408704,
          "instanceHash": "845c8e34e0ff83d23212e23d7ee2cec49197c9f4db160daf6c1dc2fc338bf819",
          "health": 200,
          "http": 404,
          "observedHash": null,
          "directHash": null,
          "preserved": false,
          "alk": 0
        },
        "reset": true
      },
      "decision": {
        "verdict": "BLOCK",
        "alternative": "IN_PLACE",
        "apply": false,
        "successfulSamples": 3,
        "evidence": [
          "comparison.json#/baseline",
          "comparison.json#/proposed",
          "comparison.json#/alternative"
        ]
      },
      "trace": {
        "traceId": "cb19e5b080704ab3bffe38fc861dbc72",
        "steps": [
          "approval",
          "investigate",
          "plan",
          "predict",
          "sandbox",
          "verify",
          "recommend",
          "evaluate"
        ],
        "verified": true
      },
      "evaluations": [
        {
          "name": "block",
          "status": "COMPLETED",
          "score": 1,
          "agrees": true
        },
        {
          "name": "control",
          "status": "COMPLETED",
          "score": 0,
          "agrees": true
        },
        {
          "name": "alternative",
          "status": "COMPLETED",
          "score": 1,
          "agrees": true
        }
      ],
      "events": [
        {
          "ms": 615,
          "phase": "approval"
        },
        {
          "ms": 39226,
          "phase": "predict"
        },
        {
          "ms": 39848,
          "phase": "sandbox"
        },
        {
          "ms": 83388,
          "phase": "installing"
        },
        {
          "ms": 89950,
          "phase": "testing"
        },
        {
          "ms": 90708,
          "phase": "building"
        },
        {
          "ms": 92144,
          "phase": "launching"
        },
        {
          "ms": 97184,
          "phase": "measuring"
        },
        {
          "ms": 100756,
          "phase": "inplace"
        },
        {
          "ms": 107028,
          "phase": "restart"
        },
        {
          "ms": 111639,
          "phase": "removing"
        },
        {
          "ms": 118049,
          "phase": "stopping"
        },
        {
          "ms": 167461,
          "phase": "evaluate"
        },
        {
          "ms": 186972,
          "phase": "complete"
        }
      ],
      "finished": "2026-12-31T14:11:15.284Z",
      "cleanup": "RESIDUAL 0",
      "shutdown": "shutdown verified",
      "resultSha256": "ac3795bf50d447d861f16bfb1e179b7e9d7effe24778ebdb1c07d2d319a9009c"
    },
    {
      "id": "86d8550f-13f6-490b-9763-1c036c0eb14f",
      "commit": "be1f9ca042c069308f76414175712a81dcef57af",
      "planHash": "sha256:87258d3100e458b674f2bb41d6ce5c1b44bedb91f8ce09881be2fe8fb18aa71c",
      "fixture": {
        "project": "ArtemRivnyi/docker-multi-container-demo",
        "revision": "58527d51b06e089e398b3a131b097d66f864f9af",
        "server": "3413aca8041f1f3e22969ee1547a742492173fc43839f97067af7f8294acedf0",
        "client": "52f5c75ac8076aa5dbed016452c10e63a10eca765e9502bfb844f18e7af97173",
        "license": "6a9ec1cddca975722e686819a62376cd2fc3fa0f1edd75467b000f620a3eaaca",
        "deployment": "AFTERMATH isolated Compose"
      },
      "record": {
        "existingHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
        "attemptHash": "5712144a8c156635325f8dc72e153b30c6a2ab70d11b70f64c4cfd07227e0931",
        "baseline": {
          "post": 200,
          "health": 200,
          "instanceHash": "dca0b5c50be3f72fa2679a5de0fa1b011802fbf7a45a03a6ba06805716e785d0",
          "used": 1135336,
          "oom": 0,
          "limit": 16777216,
          "policy": "noeviction",
          "existing": {
            "http": 200,
            "observedHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
            "directHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
            "preserved": true,
            "alk": 1
          },
          "attempt": {
            "http": 404,
            "observedHash": null,
            "directHash": null,
            "preserved": false,
            "alk": 0
          }
        },
        "constrained": {
          "post": 500,
          "health": 200,
          "instanceHash": "dca0b5c50be3f72fa2679a5de0fa1b011802fbf7a45a03a6ba06805716e785d0",
          "used": 1209400,
          "oom": 1,
          "limit": 567668,
          "policy": "noeviction",
          "existing": {
            "http": 200,
            "observedHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
            "directHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
            "preserved": true,
            "alk": 1
          },
          "attempt": {
            "http": 404,
            "observedHash": null,
            "directHash": null,
            "preserved": false,
            "alk": 0
          }
        },
        "restored": {
          "post": 200,
          "health": 200,
          "instanceHash": "dca0b5c50be3f72fa2679a5de0fa1b011802fbf7a45a03a6ba06805716e785d0",
          "used": 1234240,
          "oom": 1,
          "limit": 16777216,
          "policy": "noeviction",
          "existing": {
            "http": 200,
            "observedHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
            "directHash": "1f4f340aee0284823b9681fce59d45f6ff9062770c2693af257091c58f1b02ad",
            "preserved": true,
            "alk": 1
          },
          "attempt": {
            "http": 200,
            "observedHash": "5712144a8c156635325f8dc72e153b30c6a2ab70d11b70f64c4cfd07227e0931",
            "directHash": "5712144a8c156635325f8dc72e153b30c6a2ab70d11b70f64c4cfd07227e0931",
            "preserved": true,
            "alk": 1
          }
        },
        "empty": true
      },
      "verdict": "WRITE_REJECTED_THEN_RECOVERED",
      "finished": "2026-12-31T14:05:50.362Z",
      "cleanup": "RESIDUAL 0",
      "shutdown": "shutdown verified",
      "resultSha256": "cdc3bc551b4b9f3f3cc856a78a236f3d2daa6e9dbf39f80c5e019e0c8a894e83"
    },
    {
      "id": "d0cc8fd3-b86f-4c05-a968-182a01125d39",
      "commit": "9a5be6a2f9ca27b803b3989d8d71a3757890d705",
      "planHash": "sha256:f0da74e7d2711d835f9e580225f779753c1d906978fbb5273ef3ddc9a36c4417",
      "strategy": {
        "faults": [
          "redis",
          "api",
          "proxy"
        ],
        "memory": {
          "id": "067476b7-47d5-401d-894c-41554eecc412",
          "sha256": "4eff7fc203f665e194f350f50954d7f7f0c5802212cecbd3c7dcba521decad87",
          "episode": 49,
          "executed": [
            "resume-redis",
            "start-api"
          ],
          "unresolved": [
            "proxy"
          ]
        },
        "facts": {
          "route": "http://api:3000",
          "redisDependency": true,
          "maxmemory": "16mb",
          "aof": "no",
          "snapshots": "",
          "sources": [
            {
              "file": "arena/isolated.yml",
              "line": 30,
              "sha256": "6afed12aff6cdf7a2f946ffd3f1a664d96bb3dc79fc7c2fff3e8c9479d4f6c8e"
            },
            {
              "file": "arena/routes.yml",
              "line": 10,
              "sha256": "0443a00ac7f957f266f6fe88a5ffac36a4e7749e3ca113bc19824ae918f2cfec"
            },
            {
              "file": "arena/api/server.js",
              "line": 47,
              "sha256": "5678c0aa2686a4551d7475fb7ab2ffdca614b449d313f885b56cd092405c32b1"
            },
            {
              "file": "arena/api/redis-client.js",
              "line": 6,
              "sha256": "52f5c75ac8076aa5dbed016452c10e63a10eca765e9502bfb844f18e7af97173"
            }
          ]
        }
      },
      "proposal": {
        "first": null,
        "status": "UNAVAILABLE",
        "model": "openai/gpt-oss-20b",
        "attempts": [
          {
            "provider": "groq",
            "model": "openai/gpt-oss-20b",
            "status": "INVALID_RESPONSE"
          }
        ]
      },
      "record": {
        "checks": [
          {
            "states": {
              "redis": "paused",
              "api": "exited",
              "proxy": "exited"
            },
            "executed": [],
            "refused": false,
            "expectedHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "directHash": null,
            "keyMatched": false,
            "observedHash": null,
            "http": null,
            "preserved": null,
            "alk": 0,
            "score": 0
          },
          {
            "states": {
              "redis": "paused",
              "api": "exited",
              "proxy": "running"
            },
            "executed": [
              "start-proxy"
            ],
            "refused": false,
            "expectedHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "directHash": null,
            "keyMatched": false,
            "observedHash": null,
            "http": null,
            "preserved": null,
            "alk": 0,
            "score": 0
          },
          {
            "states": {
              "redis": "running",
              "api": "exited",
              "proxy": "running"
            },
            "executed": [
              "start-proxy",
              "resume-redis"
            ],
            "refused": false,
            "expectedHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "directHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "keyMatched": false,
            "observedHash": null,
            "http": null,
            "preserved": true,
            "alk": 0,
            "score": 0
          },
          {
            "states": {
              "redis": "running",
              "api": "running",
              "proxy": "running"
            },
            "executed": [
              "start-proxy",
              "resume-redis",
              "start-api"
            ],
            "refused": false,
            "expectedHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "directHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "keyMatched": true,
            "observedHash": "10889b2bba108ba55470fe99f7f018bd7a94ba89d0e3a1f99a295a2465c46adf",
            "http": 200,
            "preserved": true,
            "alk": 1,
            "score": 1
          }
        ],
        "plans": [
          {
            "move": "start-proxy",
            "source": "failed episode"
          },
          {
            "move": "resume-redis",
            "source": "observed state"
          },
          {
            "move": "start-api",
            "source": "observed state"
          }
        ],
        "reset": true
      },
      "verdict": "RECOVERED",
      "finished": "2026-12-31T14:51:42.039Z",
      "cleanup": "RESIDUAL 0",
      "shutdown": "shutdown verified",
      "resultSha256": "9fdda45289a001fab2574450dbebd5819b6270a82261b7f00c52f9f2a34262d2"
    }
  ],
  "trials": [
    {
      "task": "redis-api-proxy",
      "policy": "good",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "baseline",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local-prereq-v1",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local-prereq-v1-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "good",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "baseline",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local-prereq-v1",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local-prereq-v1-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "good",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "baseline",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local-prereq-v1",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local-prereq-v1-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "good",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "baseline",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "unavailable"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local-memory",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "unavailable"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local-prereq-v1",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local-prereq-v1-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "good",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "baseline",
      "trial": 1,
      "outcome": "FAILED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local-prereq-v1",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local-prereq-v1-memory",
      "trial": 1,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local-prereq-v1-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local-prereq-v1",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "local",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "baseline",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-api-proxy",
      "policy": "good",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local-prereq-v1-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local-prereq-v1",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "local",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "baseline",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "api-capacity",
      "policy": "good",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local-prereq-v1-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local-prereq-v1",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "local",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "baseline",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "redis-missing",
      "policy": "good",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "resume-redis",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local-prereq-v1-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local-prereq-v1",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local-memory",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "unavailable"
        ],
        [
          "restore-capacity",
          "applied"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "local",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "unavailable"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "baseline",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "proxy-capacity-missing",
      "policy": "good",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-capacity",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local-prereq-v1-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local-prereq-v1",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local-memory",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "local",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "baseline",
      "trial": 2,
      "outcome": "FAILED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "finish",
          "finished"
        ]
      ]
    },
    {
      "task": "judge:api+proxy+missing:3",
      "policy": "good",
      "trial": 2,
      "outcome": "RECOVERED",
      "steps": [
        [
          "start-api",
          "applied"
        ],
        [
          "start-proxy",
          "applied"
        ],
        [
          "restore-value",
          "applied"
        ]
      ]
    }
  ]
};
