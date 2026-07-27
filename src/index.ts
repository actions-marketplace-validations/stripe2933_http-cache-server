import {constants, createReadStream, createWriteStream} from "node:fs";
import {access, mkdir} from "node:fs/promises";
import {spawn} from "node:child_process";
import {createServer, type IncomingMessage, type ServerResponse} from "node:http";
import {join} from "node:path";
import {finished} from "node:stream/promises";
import {fileURLToPath} from "node:url";

import {error, getInput, info, toPlatformPath} from "@actions/core";
import {restoreCache, saveCache} from "@actions/cache";

const port = Number(getInput("port"));
const cacheDir = toPlatformPath(getInput("cacheDir"));
const runMode = process.env.HTTP_CACHE_SERVER_RUN_MODE ?? "launcher";

function getRequestKey(pathname: string): string | null {
    if (!pathname.startsWith("/")) {
        return null;
    }

    const key = decodeURIComponent(pathname.slice(1));
    if (key.includes("/")) {
        return null;
    }

    return key;
}

async function isCacheExists(key: string, filename: string, download: boolean) {
    try {
        await access(filename, constants.F_OK);

        // There's already cached file.
        return true;
    } catch {
        // Use restoreCache with lookupOnly: true.
        const cacheKey = await restoreCache([filename], key, undefined, { lookupOnly: !download });
        return cacheKey !== undefined;
    }
}

function launchBackgroundServer() {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url)], {
        detached: true,
        stdio: "ignore",
        env: {
            ...process.env,
            HTTP_CACHE_SERVER_RUN_MODE: "server",
        },
        windowsHide: true,
    });

    child.unref();
    info(`Started background HTTP server process ${child.pid}`);
}

async function startServer() {
    await mkdir(cacheDir, { recursive: true });

    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
        const method = req.method ?? "";
        if (!["HEAD", "GET", "PUT"].includes(method)) {
            res.writeHead(405, { "Allow": "HEAD, GET, PUT" });
            res.end();

            return;
        }

        const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

        const key = getRequestKey(url.pathname);
        if (key === null) {
            res.statusCode = 400;
            res.end("Invalid cache key");

            return;
        }

        const filename = join(cacheDir, key);

        switch (method) {
            case "HEAD": {
                res.statusCode = (await isCacheExists(key, filename, false)) ? 200 : 404;
                res.end();
                break;
            }
            case "GET": {
                if (await isCacheExists(key, filename, true)) {
                    res.writeHead(200, { "Content-Type": "application/octet-stream" });
                    createReadStream(filename).pipe(res);
                } else {
                    res.statusCode = 404;
                    res.end();
                }
                break;
            }
            case "PUT": {
                if (await isCacheExists(key, filename, false)) {
                    // Cache is immutable.
                    res.statusCode = 403;
                } else {
                    const writeStream = createWriteStream(filename);
                    await finished(req.pipe(writeStream));

                    try {
                        await saveCache([filename], key);
                        res.statusCode = 200;
                    } catch (e: unknown) {
                        error(`Failed to save cache for ${filename}: ${e instanceof Error ? e.message : String(e)}`);
                        res.statusCode = 503;
                    }
                }
                res.end();

                break;
            }
        }
    });

    server.listen(port, () => {
        info(`Server is running on http://localhost:${port}`);
    });

    process.on("SIGTERM", () => {
        info("SIGTERM signal received: closing HTTP server");

        server.close((err?: Error) => {
            if (err) {
                error(`Error during server close: ${err}`);
                process.exit(1);
            }

            info("HTTP server closed cleanly.");
            process.exit(0);
        });

        setTimeout(() => {
            info("Forcing shutdown due to timeout");
            process.exit(1);
        }, 30000);
    });

    process.on("SIGINT", () => {
        process.emit("SIGTERM");
    });
}

if (runMode === "server") {
    void startServer();
} else {
    info("Launching HTTP server in background");
    launchBackgroundServer();
}
