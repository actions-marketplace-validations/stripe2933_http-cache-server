# http-cache-server

Run a local HTTP server backed by `actions/cache` for storing and restoring cached files by key.

## Inputs

| Input      | Description                                                                                      |
|------------|--------------------------------------------------------------------------------------------------|
| `port`     | Port to listen on.                                                                               |
| `cacheDir` | Directory used to store cache files locally. Defaults to `${{ runner.temp }}/http-cache-server`. |

## Request behavior

Requests must use `http://localhost:<port>/<key>` style paths, where `<key>` is a valid `actions/cache` key.

The server skips the cache existence check when the file already exists in `cacheDir`, so deleting the cache externally while the server is running may cause unexpected behavior until the process restarts.

| Method        | Response                                                                                 |
|---------------|------------------------------------------------------------------------------------------|
| `HEAD`        | `200` if the cache exists, otherwise `404`.                                              |
| `GET`         | `200` with the cached file if it exists, otherwise `404`.                                |
| `PUT`         | `200` when the cache is saved, `403` if the cache already exists, `503` if saving fails. |
| Other methods | `405 Method Not Allowed`.                                                                |

Invalid cache keys return `400 Bad Request`.

## Usage

```yml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - name: Start cache server
        uses: stripe2933/http-cache-server@v0.1.0
        with:
          port: 8080

      - name: Use cache server
        run: |
          curl -X PUT --data-binary @artifact.tar http://localhost:8080/my-cache-key
```
