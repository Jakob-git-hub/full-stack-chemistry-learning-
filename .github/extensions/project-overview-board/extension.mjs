// Extension: project-overview-board
// Kanban-style project overview board for the ChemVibe repo.
// Board state lives per session/workspace so it survives iframe reloads and
// reopens under different instance IDs:
//
//   <workspacePath>/.copilot/project-overview-board/board.json
//
// Without a workspace path, state stays in memory for this provider process.

import { createServer } from "node:http";
import { join, dirname } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { joinSession, createCanvas, CanvasError } from "@microsoft/copilot-sdk/extension";
import manifest from "./extension.json" with { type: "json" };

const STATE_DIR = ".copilot/project-overview-board";
const STATE_FILE = "board.json";

const DEFAULT_COLUMNS = [
    { id: "todo", title: "To Do" },
    { id: "in-progress", title: "In Progress" },
    { id: "review", title: "Review" },
    { id: "done", title: "Done" },
];

const SEED_CARDS = [
    { id: "c-1", title: "Fix Appwrite white-screen bug on startup (PR #1)", columnId: "in-progress", assignee: "", priority: "high" },
    { id: "c-2", title: "Merge Zyte spider PR #2 after PR #1 lands", columnId: "todo", assignee: "", priority: "high" },
    { id: "c-3", title: "Add demo-mode fallback lessons and local state", columnId: "todo", assignee: "", priority: "medium" },
    { id: "c-4", title: "Run frontend lint + Vitest before every push", columnId: "review", assignee: "", priority: "medium" },
    { id: "c-5", title: "Call testAppwriteConnection() after React mount in main.jsx", columnId: "done", assignee: "", priority: "low" },
];

function nextId() {
    return `c-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function defaultState() {
    return {
        columns: DEFAULT_COLUMNS,
        cards: SEED_CARDS.map((card) => ({ ...card, updatedAt: new Date().toISOString() })),
        updatedAt: new Date().toISOString(),
    };
}

function stateFile(workspacePath) {
    return join(workspacePath, STATE_DIR, STATE_FILE);
}

async function readState(workspacePath) {
    if (!workspacePath) {
        return { state: defaultState(), ephemeral: true };
    }
    const file = stateFile(workspacePath);
    try {
        const raw = await readFile(file, "utf8");
        return { state: JSON.parse(raw), ephemeral: false };
    } catch (err) {
        if (err && err.code === "ENOENT") {
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, JSON.stringify(defaultState(), null, 2), "utf8");
            return { state: defaultState(), ephemeral: false };
        }
        throw err;
    }
}

async function writeState(workspacePath, state) {
    state.updatedAt = new Date().toISOString();
    if (!workspacePath) {
        return;
    }
    const file = stateFile(workspacePath);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(state, null, 2), "utf8");
}

function columnIds(state) {
    return new Set(state.columns.map((column) => column.id));
}

function cardIndex(state, cardId) {
    return state.cards.findIndex((card) => card.id === cardId);
}

function requireCard(state, cardId) {
    const index = cardIndex(state, cardId);
    if (index === -1) {
        throw new CanvasError("not_found", `card ${cardId} not found`);
    }
    return index;
}

// One handler per action declared in extension.json, keyed by action name.
// Handlers return the raw board state; throw CanvasError(...) for errors.
const actionHandlers = {
    refresh: async (ctx) => {
        const { state } = await readState(ctx.session?.workspacePath);
        return state;
    },

    add_card: async (ctx) => {
        const input = ctx.input ?? {};
        const title = String(input.title ?? "").trim();
        const columnId = input.columnId;
        if (!title) {
            throw new CanvasError("invalid_input", "title is required");
        }
        if (!columnId || typeof columnId !== "string") {
            throw new CanvasError("invalid_input", "columnId is required");
        }
        const { state } = await readState(ctx.session?.workspacePath);
        if (!columnIds(state).has(columnId)) {
            throw new CanvasError("invalid_input", `unknown column: ${columnId}`);
        }
        const card = {
            id: nextId(),
            title,
            columnId,
            assignee: String(input.assignee ?? ""),
            priority: input.priority ?? "medium",
            updatedAt: new Date().toISOString(),
        };
        state.cards.push(card);
        await writeState(ctx.session?.workspacePath, state);
        return state;
    },

    move_card: async (ctx) => {
        const input = ctx.input ?? {};
        const { state } = await readState(ctx.session?.workspacePath);
        if (!columnIds(state).has(input.columnId)) {
            throw new CanvasError("invalid_input", `unknown column: ${input.columnId}`);
        }
        const index = requireCard(state, input.cardId);
        state.cards[index].columnId = input.columnId;
        state.cards[index].updatedAt = new Date().toISOString();
        await writeState(ctx.session?.workspacePath, state);
        return state;
    },

    update_card: async (ctx) => {
        const input = ctx.input ?? {};
        const { state } = await readState(ctx.session?.workspacePath);
        const index = requireCard(state, input.cardId);
        const card = state.cards[index];
        if (typeof input.title === "string") card.title = input.title.trim();
        if (typeof input.assignee === "string") card.assignee = input.assignee;
        if (input.priority) card.priority = input.priority;
        card.updatedAt = new Date().toISOString();
        await writeState(ctx.session?.workspacePath, state);
        return state;
    },

    delete_card: async (ctx) => {
        const input = ctx.input ?? {};
        const { state } = await readState(ctx.session?.workspacePath);
        const index = requireCard(state, input.cardId);
        state.cards.splice(index, 1);
        await writeState(ctx.session?.workspacePath, state);
        return state;
    },
};

const [declaration] = manifest.canvases;

// One local HTTP server per open canvas instance. The iframe loads its URL and
// talks back over ordinary HTTP: GET /board, POST /action, GET /events (SSE).
const servers = new Map(); // instanceId → { server, url, workspacePath }
const clients = new Map(); // workspacePath → Set<ServerResponse>

function clientSet(workspacePath) {
    let set = clients.get(workspacePath);
    if (!set) {
        set = new Set();
        clients.set(workspacePath, set);
    }
    return set;
}

function notify(workspacePath) {
    const payload = `data: ${JSON.stringify({ type: "board-changed" })}\n\n`;
    for (const res of clientSet(workspacePath)) {
        try {
            res.write(payload);
        } catch {
            // swallowed; dead clients are removed when their request closes
        }
    }
}

async function startServer(instanceId, workspacePath) {
    const server = createServer((req, res) => {
        const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        if (req.method === "OPTIONS") {
            res.writeHead(204);
            res.end();
            return;
        }
        if (url.pathname === "/" && req.method === "GET") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(renderHtml(instanceId));
            return;
        }
        if (url.pathname === "/board" && req.method === "GET") {
            (async () => {
                try {
                    const { state } = await readState(workspacePath);
                    res.setHeader("Content-Type", "application/json; charset=utf-8");
                    res.end(JSON.stringify(state));
                } catch (err) {
                    res.writeHead(500, { "Content-Type": "text/plain" });
                    res.end(String(err?.message ?? err));
                }
            })();
            return;
        }
        if (url.pathname === "/action" && req.method === "POST") {
            (async () => {
                let body = "";
                for await (const chunk of req) {
                    body += String(chunk);
                }
                try {
                    const parsed = JSON.parse(body);
                    const handler = actionHandlers[parsed.action];
                    if (typeof handler !== "function") {
                        res.writeHead(400, { "Content-Type": "text/plain" });
                        res.end(`unknown action: ${parsed.action}`);
                        return;
                    }
                    const state = await handler({
                        session: { workspacePath },
                        instanceId,
                        actionName: parsed.action,
                        input: parsed.input,
                    });
                    res.setHeader("Content-Type", "application/json; charset=utf-8");
                    res.end(JSON.stringify(state));
                    notify(workspacePath);
                } catch (err) {
                    const message = err instanceof CanvasError ? err.message : String(err?.message ?? err);
                    res.writeHead(err instanceof CanvasError ? 400 : 500, { "Content-Type": "text/plain" });
                    res.end(message);
                }
            })();
            return;
        }
        if (url.pathname === "/events" && req.method === "GET") {
            res.writeHead(200, {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
            });
            const set = clientSet(workspacePath);
            set.add(res);
            req.on("close", () => set.delete(res));
            req.on("error", () => set.delete(res));
            res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);
            return;
        }
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("not found");
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    return { server, url: `http://127.0.0.1:${port}/`, workspacePath };
}

function renderHtml(instanceId) {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Project overview board</title>
<style>
    :root { --status-bar-color: var(--background-color-default, #fbf9f2); }
    html, body { margin: 0; height: 100%; background: var(--background-color-default, #fbf9f2);
        color: var(--text-color-default, #1a1a1a);
        font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
        font-size: var(--text-body-medium, 14px);
        line-height: var(--leading-body-medium, 20px); overflow: hidden; }
    .app { display: flex; flex-direction: column; height: 100%; }
    header { display: flex; align-items: center; justify-content: space-between; padding: 0 16px;
        height: 48px; border-bottom: 1px solid var(--border-color-default, #d9d9d9);
        background: var(--background-color-default, #fbf9f2); flex-shrink: 0; }
    h1 { margin: 0; font-size: var(--text-heading-medium, 18px);
        font-weight: var(--font-weight-semibold, 600); }
    .refresh-btn { background: none; border: none; color: var(--text-color-muted, #666);
        cursor: pointer; font: inherit; padding: 6px; line-height: 1; }
    .refresh-btn:hover { color: var(--text-color-default, #1a1a1a); }
    main { flex: 1; overflow: auto; padding: 16px; display: flex; gap: 16px; }
    .board { display: flex; gap: 12px; flex-shrink: 0; align-items: flex-start; }
    .column { width: 300px; min-width: 240px; display: flex; flex-direction: column; gap: 8px; }
    .col-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px;
        border-radius: 10px; background: #eef2e7; font-weight: 600; font-size: 13px;
        color: #333; user-select: none; }
    .cards { flex: 1; min-height: 60px; padding: 8px 4px 4px; display: flex; flex-direction: column;
        gap: 8px; border-radius: 10px; background: #f4f6f0; }
    .card { padding: 10px 12px; border-radius: 8px; background: #fff;
        border: 1px solid var(--border-color-default, #d9d9d9);
        box-shadow: 0 1px 2px rgba(0,0,0,0.06); cursor: grab; user-select: none;
        position: relative; font-size: 13px; }
    .card:active { cursor: grabbing; }
    .card-dragging { opacity: 0.5; }
    .card-title { margin: 0 0 6px 0; font-size: 14px; color: var(--text-color-default, #1a1a1a); white-space: pre-wrap; }
    .meta { display: flex; gap: 8px; flex-wrap: wrap; }
    .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 10px;
        font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    .chip.priority-high { background: #fecaca; color: #991b1b; }
    .chip.priority-medium { background: #fef3c7; color: #92400e; }
    .chip.priority-low { background: #d1fae5; color: #065f46; }
    .chip.assignee { background: #e0e7ff; color: #3730a3; }
    .delete { position: absolute; top: 6px; right: 6px; opacity: 0; background: transparent; border: none;
        color: #999; cursor: pointer; font-size: 16px; line-height: 1; padding: 2px; }
    .card:hover .delete { opacity: 0.6; }
    .delete:hover { color: var(--text-color-default, #1a1a1a); }
    .empty { padding: 16px; color: var(--text-color-muted, #666);
        font-size: 13px; text-align: center; }
    .add-card { display: flex; flex-direction: column; gap: 8px; width: 300px; min-width: 240px;
        flex-shrink: 0; }
    .add-card input, .add-card select { width: 100%; padding: 8px 10px;
        border: 1px solid var(--border-color-default, #d9d9d9); border-radius: 8px;
        background: var(--color-white, #ffffff); color: var(--text-color-default, #1a1a1a);
        font: inherit; box-sizing: border-box; }
    .add-card button { margin-top: 4px; align-self: start; padding: 6px 14px; border-radius: 8px;
        border: none; background: var(--true-color-blue, #2563eb); color: #fff; font: inherit;
        font-weight: 600; cursor: pointer; }
    .add-card button:hover { filter: brightness(0.9); }
    .note { margin-left: 16px; font-size: 12px; color: var(--text-color-muted, #666);
        white-space: pre-wrap; line-height: 1.5; }
</style>
</head>
<body>
<div class="app">
    <header>
        <h1>Project overview board</h1>
        <button class="refresh-btn" title="Refresh" aria-label="Refresh board">&#8635;</button>
    </header>
    <main>
        <div class="board" id="board"></div>
        <div class="add-card">
            <input id="card-title" placeholder="Card title" maxlength="120" />
            <select id="card-column"></select>
            <select id="card-priority">
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="low">Low</option>
            </select>
            <input id="card-assignee" placeholder="Assignee (optional)" />
            <button id="add-card">Add card</button>
        </div>
    </main>
    <p class="note">Tip: drag a card between columns to move it. State is saved per session/workspace under .copilot/project-overview-board/board.json.</p>
</div>
<script>
    const boardEl = document.getElementById("board");
    const titleInput = document.getElementById("card-title");
    const columnSelect = document.getElementById("card-column");
    const prioritySelect = document.getElementById("card-priority");
    const assigneeInput = document.getElementById("card-assignee");
    const addBtn = document.getElementById("add-card");
    let board = { columns: [], cards: [] };

    function escapeHtml(text) {
        return String(text ?? "").replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[ch]);
    }

    async function load() {
        const res = await fetch("/board");
        board = await res.json();
        render();
    }

    async function doAction(action, input) {
        const res = await fetch("/action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, input }),
        });
        if (!res.ok) {
            const text = await res.text().catch(() => "");
            alert("Action failed: " + text);
            return;
        }
        board = await res.json();
        render();
    }

    function render() {
        const byColumn = new Map();
        for (const column of board.columns) {
            byColumn.set(column.id, { ...column, cards: [] });
        }
        for (const card of board.cards) {
            const bucket = byColumn.get(card.columnId);
            if (bucket) bucket.cards.push(card);
        }
        boardEl.innerHTML = "";
        for (const column of board.columns) {
            const bucket = byColumn.get(column.id);
            const col = document.createElement("div");
            col.className = "column";
            col.dataset.id = column.id;
            col.innerHTML =
                '<div class="col-head">' + escapeHtml(column.title) +
                ' <span style="font-weight:400;font-size:11px;opacity:0.7">(' + bucket.cards.length + ')</span></div>' +
                '<div class="cards"></div>';
            const cardsEl = col.querySelector(".cards");
            for (const card of bucket.cards) {
                const cardEl = document.createElement("div");
                cardEl.className = "card";
                cardEl.dataset.id = card.id;
                cardEl.draggable = true;
                cardEl.innerHTML =
                    '<button class="delete" aria-label="Delete card">&times;</button>' +
                    '<div class="card-title">' + escapeHtml(card.title) + '</div>' +
                    '<div class="meta">' +
                    '<span class="chip priority-' + escapeHtml(card.priority || "medium") + '">' +
                    escapeHtml(card.priority || "medium") + '</span>' +
                    (card.assignee ? '<span class="chip assignee">' + escapeHtml(card.assignee) + '</span>' : "") +
                    '</div>';
                cardEl.querySelector(".delete").onclick = (ev) => {
                    ev.stopPropagation();
                    doAction("delete_card", { cardId: card.id });
                };
                cardEl.ondragstart = (ev) => {
                    cardEl.classList.add("card-dragging");
                    ev.dataTransfer.setData("text/plain", card.id);
                    ev.dataTransfer.effectAllowed = "move";
                };
                cardEl.ondragend = () => {
                    cardEl.classList.remove("card-dragging");
                    document.querySelectorAll(".column").forEach((c) => c.classList.remove("drag-over"));
                };
                cardsEl.appendChild(cardEl);
            }
            if (bucket.cards.length === 0) {
                const empty = document.createElement("div");
                empty.className = "empty";
                empty.textContent = "No cards";
                cardsEl.appendChild(empty);
            }
            col.ondragover = (ev) => { ev.preventDefault(); col.classList.add("drag-over"); };
            col.ondragleave = () => col.classList.remove("drag-over");
            col.ondrop = (ev) => {
                ev.preventDefault();
                col.classList.remove("drag-over");
                const cardId = ev.dataTransfer.getData("text/plain");
                if (cardId) doAction("move_card", { cardId, columnId: column.id });
            };
            boardEl.appendChild(col);
        }
        columnSelect.innerHTML = board.columns.map((c) =>
            '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.title) + "</option>"
        ).join("");
    }

    document.querySelector(".refresh-btn").onclick = load;
    addBtn.onclick = () => {
        const title = titleInput.value.trim();
        if (!title) return;
        doAction("add_card", {
            title,
            columnId: columnSelect.value,
            assignee: assigneeInput.value.trim(),
            priority: prioritySelect.value,
        });
        titleInput.value = "";
        assigneeInput.value = "";
    };

    const es = new EventSource("/events");
    es.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "board-changed") load();
    };
    load();
</script>
</body>
</html>`;
}

const [canvasDeclaration] = manifest.canvases;

await joinSession({
    canvases: { definitions: [
        createCanvas({
            ...declaration,
            actions: declaration.actions?.map((action) => {
                const handler = actionHandlers[action.name];
                if (typeof handler !== "function") {
                    throw new Error(`No handler for action "${action.name}" declared in extension.json`);
                }
                return { ...action, handler: async (ctx) => handler(ctx) };
            }),
            open: async (ctx) => {
                let entry = servers.get(ctx.instanceId);
                if (!entry) {
                    entry = await startServer(ctx.instanceId, ctx.session?.workspacePath);
                    servers.set(ctx.instanceId, entry);
                }
                return { title: declaration.displayName, url: entry.url };
            },
            onClose: async (ctx) => {
                const entry = servers.get(ctx.instanceId);
                if (entry) {
                    servers.delete(ctx.instanceId);
                    try {
                        await new Promise((resolve) => entry.server.close(() => resolve()));
                    } catch {
                        // ignore close errors
                    }
                }
            },
        }),
    ] },
});
